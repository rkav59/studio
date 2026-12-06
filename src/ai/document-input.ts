import { z } from 'zod';
import { validateAiInput } from './input-policy';
export const MAX_AI_DOCUMENT_BYTES = 3 * 1024 * 1024;
export const MAX_AI_DOCUMENT_TEXT_BYTES = 192000;
export const MAX_AI_REQUEST_BYTES = 4300000;
export const DocumentFieldInput = z.object({
  fieldLabel: z.string().trim().min(1).max(200),
  context: z.string().max(4000).optional(),
  maxCharacters: z.number().int().min(1).max(5000),
  documentText: z.string().min(1).optional(),
  pdfBase64: z.string().min(1).optional(),
}).strict();
export const DocumentConversionInput = z.object({filename:z.string().min(1).max(255),mimeType:z.enum(["application/pdf","image/png","image/jpeg"]),fileBase64:z.string().min(1).max(4*Math.ceil(10*1024*1024/3))}).strict();
export function validateTaskInput(task: string, input: unknown) {
  if (task === 'generateSheInductionGuide') { const value=z.object({title:z.string().trim().min(1).max(200),sourceText:z.string().trim().min(100).max(64000)}).strict().parse(input);if(new TextEncoder().encode(value.sourceText).length>192000)throw Error('Split the guide into a shorter source document.');return; }
  if (task === 'convertDocument') { const data=DocumentConversionInput.parse(input); if(data.fileBase64.length%4!==0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(data.fileBase64)) throw Error('Choose a valid document.'); return; }
  if (task !== 'extractDocumentField') { validateAiInput(input); return; }
  const data = DocumentFieldInput.parse(input);
  if (Boolean(data.documentText) === Boolean(data.pdfBase64)) throw Error('Choose one document source.');
  if (data.documentText && new TextEncoder().encode(data.documentText).length > MAX_AI_DOCUMENT_TEXT_BYTES) throw Error('Choose a shorter document (maximum 192 KB of text).');
  if (data.pdfBase64 && (data.pdfBase64.length > 4 * Math.ceil(MAX_AI_DOCUMENT_BYTES / 3) || data.pdfBase64.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(data.pdfBase64) || !atob(data.pdfBase64.slice(0,8)).startsWith('%PDF-'))) throw Error('Choose a valid PDF smaller than 3 MB.');
}


