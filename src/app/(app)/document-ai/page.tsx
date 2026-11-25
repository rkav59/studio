"use client";

import { useRef, useState } from "react";
import { FileText, Loader2, ScanText, Upload, Download, Copy, Check } from "lucide-react";
import { getSupabase } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

type Conversion = {
  filename: string;
  markdown: string;
  ocr_used: boolean;
  ocr_pages: number;
  warning?: string | null;
};

export default function DocumentAiPage() {
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [result, setResult] = useState<Conversion | null>(null);
  const [error, setError] = useState("");
  const [isProcessing, setIsProcessing] = useState(false);
  const [copied, setCopied] = useState(false);

  async function processDocument(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file) {
      setError("Choose a document first.");
      return;
    }
    setError("");
    setResult(null);
    setCopied(false);
    setIsProcessing(true);
    try {
      const { data, error: sessionError } = await getSupabase().auth.getSession();
      if (sessionError || !data.session?.access_token) {
        throw new Error("Sign in again to process a document.");
      }
      const body = new FormData();
      body.append("file", file);
      const response = await fetch("/api/documents/convert", {
        method: "POST",
        headers: { Authorization: "Bearer " + data.session.access_token },
        body,
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "The document could not be processed.");
      setResult(payload as Conversion);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "The document could not be processed.");
    } finally {
      setIsProcessing(false);
    }
  }

  async function copyMarkdown() {
    if (!result) return;
    await navigator.clipboard.writeText(result.markdown);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  }

  function downloadMarkdown() {
    if (!result) return;
    const blob = new Blob([result.markdown], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = result.filename.replace(/\.[^.]+$/, "") + ".md";
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
          <FileText className="h-6 w-6 text-primary" /> Document AI
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Convert safety documents into Markdown for easier AI reading and analysis.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Extract document text</CardTitle>
          <CardDescription>
            MarkItDown preserves useful document structure. OCR reads scanned PDFs and image files when text extraction is insufficient.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={processDocument} className="space-y-4">
            <label
              htmlFor="document-upload"
              className="flex min-h-36 cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed border-muted-foreground/30 bg-muted/20 p-5 text-center transition-colors hover:border-primary/60"
            >
              <Upload className="mb-2 h-6 w-6 text-primary" aria-hidden="true" />
              <span className="font-medium">{file ? file.name : "Choose a document"}</span>
              <span className="mt-1 text-sm text-muted-foreground">
                PDF, Word, PowerPoint, Excel, text, or image; up to 10 MB
              </span>
            </label>
            <input
              ref={inputRef}
              id="document-upload"
              type="file"
              className="sr-only"
              accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.csv,.txt,.html,.htm,.md,.png,.jpg,.jpeg,.tif,.tiff,.bmp"
              onChange={(event) => {
                setFile(event.target.files?.[0] || null);
                setResult(null);
                setError("");
              }}
              aria-label="Choose a document to convert"
            />
            {error && <p role="alert" className="text-sm font-medium text-destructive">{error}</p>}
            <Button type="submit" disabled={!file || isProcessing} className="w-full sm:w-auto">
              {isProcessing ? (
                <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Processing document…</>
              ) : (
                <><ScanText className="mr-2 h-4 w-4" /> Convert to Markdown</>
              )}
            </Button>
          </form>
        </CardContent>
      </Card>

      {result && (
        <Card>
          <CardHeader className="gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <CardTitle>Extracted Markdown</CardTitle>
              <CardDescription className="mt-1">
                {result.ocr_used
                  ? "OCR recovered text from " + result.ocr_pages + " page(s) or image."
                  : "Text extracted from the document."}
              </CardDescription>
              {result.warning && <p className="mt-2 text-sm text-amber-700">{result.warning}</p>}
            </div>
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" onClick={copyMarkdown}>
                {copied ? <Check className="mr-2 h-4 w-4" /> : <Copy className="mr-2 h-4 w-4" />}
                {copied ? "Copied" : "Copy"}
              </Button>
              <Button type="button" variant="outline" onClick={downloadMarkdown}>
                <Download className="mr-2 h-4 w-4" /> Download .md
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            <pre className="max-h-[60vh] overflow-auto whitespace-pre-wrap break-words rounded-md bg-muted/40 p-4 text-sm leading-6">
              {result.markdown}
            </pre>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
