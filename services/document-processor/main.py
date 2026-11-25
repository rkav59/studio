import hmac
import io
import os
import re
from pathlib import Path

import pypdfium2 as pdfium
import pytesseract
from fastapi import FastAPI, File, Header, HTTPException, UploadFile
from markitdown import MarkItDown, StreamInfo
from PIL import Image, ImageOps
from pydantic import BaseModel

MAX_FILE_BYTES = 10 * 1024 * 1024
MAX_OCR_PDF_PAGES = 6
MAX_MARKDOWN_CHARS = 2_000_000
ALLOWED_EXTENSIONS = {
    ".pdf", ".docx", ".doc", ".pptx", ".ppt", ".xlsx", ".xls",
    ".csv", ".txt", ".html", ".htm", ".md", ".png", ".jpg", ".jpeg",
    ".tif", ".tiff", ".bmp",
}
PROCESSOR_TOKEN = os.environ.get("PROCESSOR_SHARED_TOKEN", "")

app = FastAPI(title="SHEiQpro document processor", docs_url=None, redoc_url=None)


class ConversionResult(BaseModel):
    filename: str
    markdown: str
    ocr_used: bool
    ocr_pages: int
    warning: str | None = None


def require_processor_token(authorization: str | None) -> None:
    if not PROCESSOR_TOKEN:
        raise HTTPException(status_code=503, detail="Document processor is not configured.")
    provided = (authorization or "").removeprefix("Bearer ").strip()
    if not hmac.compare_digest(provided, PROCESSOR_TOKEN):
        raise HTTPException(status_code=401, detail="Unauthorized.")


def ocr_image(data: bytes) -> str:
    image = ImageOps.exif_transpose(Image.open(io.BytesIO(data))).convert("RGB")
    return pytesseract.image_to_string(image, lang="eng", timeout=12).strip()


def ocr_pdf(data: bytes) -> tuple[str, int, bool]:
    pdf = pdfium.PdfDocument(io.BytesIO(data))
    total_pages = len(pdf)
    pages_to_process = min(total_pages, MAX_OCR_PDF_PAGES)
    sections: list[str] = []
    for index in range(pages_to_process):
        page = pdf[index]
        bitmap = page.render(scale=1.75)
        image = bitmap.to_pil().convert("RGB")
        text = pytesseract.image_to_string(image, lang="eng", timeout=12).strip()
        if text:
            sections.append(f"### Page {index + 1}\n\n{text}")
        page.close()
    pdf.close()
    return "\n\n".join(sections), pages_to_process, total_pages > pages_to_process


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.post("/convert", response_model=ConversionResult)
async def convert_document(
    file: UploadFile = File(...),
    authorization: str | None = Header(default=None),
) -> ConversionResult:
    require_processor_token(authorization)
    filename = Path(file.filename or "upload").name
    extension = Path(filename).suffix.lower()
    if extension not in ALLOWED_EXTENSIONS:
        raise HTTPException(status_code=415, detail="This file type is not supported.")
    data = await file.read(MAX_FILE_BYTES + 1)
    await file.close()
    if not data:
        raise HTTPException(status_code=400, detail="The uploaded file is empty.")
    if len(data) > MAX_FILE_BYTES:
        raise HTTPException(status_code=413, detail="Documents must be 10 MB or smaller.")

    safe_filename = re.sub(r"[^a-zA-Z0-9._-]", "_", filename)[:180] or "document"
    markdown = ""
    conversion_error: Exception | None = None
    try:
        converter = MarkItDown(enable_plugins=False)
        result = converter.convert_stream(
            io.BytesIO(data),
            stream_info=StreamInfo(extension=extension, filename=safe_filename),
        )
        markdown = (result.markdown or "").strip()
    except Exception as error:
        conversion_error = error

    wants_ocr = (extension == ".pdf" and len(markdown) < 120) or (
        extension in {".png", ".jpg", ".jpeg", ".tif", ".tiff", ".bmp"}
        and len(markdown) < 40
    )
    ocr_used = False
    ocr_pages = 0
    warning = None

    if wants_ocr:
        try:
            if extension == ".pdf":
                ocr_text, ocr_pages, truncated = ocr_pdf(data)
                if truncated:
                    warning = (
                        f"OCR processed the first {MAX_OCR_PDF_PAGES} pages. "
                        "Split larger scanned PDFs for complete extraction."
                    )
            else:
                ocr_text = ocr_image(data)
                ocr_pages = 1
            if ocr_text:
                markdown = f"{markdown}\n\n## OCR-extracted text\n\n{ocr_text}".strip()
                ocr_used = True
        except Exception as error:
            if not markdown:
                raise HTTPException(
                    status_code=422,
                    detail="The file could not be converted or OCR processed.",
                ) from error
            warning = "OCR could not be completed; showing text extracted from the original file."

    if not markdown and conversion_error:
        raise HTTPException(
            status_code=422,
            detail="The file could not be converted. Check that it is a valid, readable document.",
        ) from conversion_error
    if not markdown:
        raise HTTPException(status_code=422, detail="No readable text was found in this file.")
    if len(markdown) > MAX_MARKDOWN_CHARS:
        markdown = markdown[:MAX_MARKDOWN_CHARS].rstrip()
        warning = "Output was shortened because the extracted text exceeded the limit."

    return ConversionResult(
        filename=safe_filename,
        markdown=markdown,
        ocr_used=ocr_used,
        ocr_pages=ocr_pages,
        warning=warning,
    )
