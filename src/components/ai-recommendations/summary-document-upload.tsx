"use client";

import { useId, useState } from 'react';
import { Input } from '@/components/ui/input';
import { readSummaryDocument, SUMMARY_DOCUMENT_ACCEPT } from '@/lib/documents/read-summary-document';

export function SummaryDocumentUpload({ label, disabled, onImport, onBusyChange }: {
  label: string;
  disabled?: boolean;
  onImport: (text: string) => void;
  onBusyChange: (busy: boolean) => void;
}) {
  const id = useId();
  const [reading, setReading] = useState(false);
  const [message, setMessage] = useState('');
  const [failed, setFailed] = useState(false);
  return (
    <div className="min-w-0 space-y-2">
      <label htmlFor={id} className="block text-sm font-medium">Upload {label} document</label>
      <Input id={id} type="file" accept={SUMMARY_DOCUMENT_ACCEPT} disabled={disabled || reading}
        aria-describedby={`${id}-help ${id}-status`} className="h-auto min-h-11 max-w-full"
        onChange={async event => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (!file) return;
          setReading(true);
          onBusyChange(true);
          setFailed(false);
          setMessage(`Reading ${file.name}…`);
          try {
            const text = await readSummaryDocument(file);
            onImport(text);
            setMessage(`${file.name} imported. Review and edit the summary below.${text.length > 5000 ? ' Shorten it to 5,000 characters before generating recommendations.' : ''}`);
          } catch (error) {
            setFailed(true);
            setMessage(error instanceof Error && /Choose|No readable/.test(error.message)
              ? error.message : 'Unable to read this document. It may be damaged or password-protected. Try another file or paste a summary.');
          } finally {
            setReading(false);
            onBusyChange(false);
          }
        }} />
      <p id={`${id}-help`} className="text-sm text-muted-foreground">PDF, Word (.docx), TXT, CSV or Markdown · up to 5 MB. Import replaces this summary. Documents are read on your device.</p>
      <p id={`${id}-status`} role={failed ? 'alert' : 'status'} className={`break-words text-sm ${failed ? 'text-destructive' : 'text-muted-foreground'}`}>{message}</p>
    </div>
  );
}
