"use client";

import { useRef } from "react";
import { Copy, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { requiredEvidenceFor } from "@/lib/checklist-evidence";
import type { ChecklistTemplate } from "@/lib/types";

const documentStyles = `
  [data-checklist-document] {
    --document-border: hsl(var(--border, 214 32% 82%));
    --document-ink: hsl(var(--foreground, 222 47% 11%));
    --document-accent: hsl(var(--primary, 216 52% 31%));
    color: var(--document-ink);
    background: hsl(var(--card, 0 0% 100%));
    border: 1px solid var(--document-border);
    border-top: 4px solid var(--document-accent);
    border-radius: .5rem;
    padding: clamp(.75rem, 3vw, 2rem);
    font-size: 0.609375rem;
    line-height: 1.5;
    overflow-wrap: anywhere;
  }
  [data-checklist-document] :is(h3, h4, h5, p, dl, dd, ol, ul) { margin: 0; }
  [data-checklist-document] h3 { font-size: 0.9750000000000001rem; font-weight: 700; line-height: 1.25; margin-block: .25rem .75rem; }
  [data-checklist-document] h4 { font-size: 0.6825000000000001rem; font-weight: 700; margin-bottom: .65rem; }
  [data-checklist-document] h5 { font-size: 0.65rem; font-weight: 650; line-height: 1.4; }
  [data-checklist-document] dt { font-weight: 650; }
  [data-checklist-document] dd { white-space: pre-wrap; }
  [data-checklist-document] header { padding-bottom: 1rem; border-bottom: 1px solid var(--document-border); }
  [data-checklist-document] section { margin-top: 1.25rem; }
  [data-document-kind] { color: var(--document-accent); font-size: 0.5281250000000001rem; font-weight: 700; }
  [data-document-fields] { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 11rem), 1fr)); gap: .65rem 1.25rem; }
  [data-writing-line] { min-height: 1.35rem; border-bottom: 1px solid var(--document-border); }
  [data-checklist-document] [data-checklist-questions] { display: grid; gap: .85rem; margin-top: .65rem; padding: 0; list-style: none; }
  [data-checklist-question] { padding: .8rem; border: 1px solid var(--document-border); border-radius: .375rem; }
  [data-question-heading] { display: flex; gap: .5rem; align-items: baseline; margin-bottom: .65rem; }
  [data-question-heading] span { flex: none; color: var(--document-accent); font-weight: 700; }
  [data-question-guidance] { display: grid; gap: .5rem; }
  [data-question-evidence] { border-left: 3px solid var(--document-accent); padding: .35rem .6rem; }
  [data-question-results] { display: flex; flex-wrap: wrap; gap: .3rem .8rem; padding: 0; list-style: none; font-size: 0.56875rem; }
  [data-question-results] li { display: inline-flex; align-items: baseline; gap: .35rem; }
  [data-question-results] li::before { content: ""; width: .65em; height: .65em; flex: none; border: 1px solid currentColor; }
  [data-checklist-question] [data-response-fields] { display: grid; gap: .45rem; margin-top: .75rem; border-top: 1px solid var(--document-border); padding-top: .6rem; }
`;

const printableStyles = `
  * { box-sizing: border-box; }
  body { font-family: system-ui, sans-serif; margin: 1rem auto; padding: 0 1rem; max-width: 53rem; }
  .checklist-print-button { margin-bottom: .75rem; padding: .5rem .8rem; font: inherit; cursor: pointer; }
  @page { size: A4; margin: 14mm; }
  @media print {
    body { max-width: none; margin: 0; padding: 0; }
    .checklist-print-button { display: none; }
    [data-checklist-document] { border: 0; padding: 0; font-size: 10pt; }
    [data-checklist-document] :is(header, h3, h4, h5) { break-after: avoid; }
    [data-checklist-document] [data-checklist-questions] { display: block; }
    [data-checklist-question] { margin-bottom: 8pt; }
    [data-checklist-question], [data-checklist-signoff] { break-inside: avoid; }
  }
`;

const inspectionFields = ["Site or work area", "Inspection date", "Auditor or inspector", "Inspection scope"];
const signOffFields = ["Completed by", "Date completed", "Reviewed by", "Date reviewed"];
const possibleResults = ["Compliant", "Non-compliant", "Not applicable"];

function WritingFields({ labels }: { labels: string[] }) {
  return (
    <dl data-document-fields="">
      {labels.map(label => (
        <div key={label}>
          <dt>{label}</dt>
          <dd data-writing-line="" />
        </div>
      ))}
    </dl>
  );
}

interface ChecklistDocumentPreviewProps {
  template: ChecklistTemplate;
  onClose: () => void;
  onCopy: () => void;
  returnFocusTo: HTMLButtonElement | null;
}

export function ChecklistDocumentPreview({ template, onClose, onCopy, returnFocusTo }: ChecklistDocumentPreviewProps) {
  const documentRef = useRef<HTMLElement>(null);
  const { toast } = useToast();

  function openPrintCopy() {
    if (!documentRef.current) return;
    const printWindow = window.open("", "_blank");
    if (!printWindow) {
      toast({ title: "Could not open the printable checklist", description: "Allow pop-ups for this site to print or save a PDF.", variant: "destructive" });
      return;
    }

    printWindow.opener = null;
    const printDocument = printWindow.document;
    printDocument.title = template.name;
    printDocument.documentElement.lang = "en";
    const viewport = printDocument.createElement("meta");
    viewport.name = "viewport";
    viewport.content = "width=device-width, initial-scale=1";
    const styles = printDocument.createElement("style");
    styles.textContent = documentStyles + printableStyles;
    printDocument.head.append(viewport, styles);

    const printButton = printDocument.createElement("button");
    printButton.type = "button";
    printButton.className = "checklist-print-button";
    printButton.textContent = "Print or save PDF";
    printButton.addEventListener("click", () => printWindow.print());
    // React already renders question and evidence text as DOM text nodes.
    printDocument.body.replaceChildren(printButton, printDocument.importNode(documentRef.current, true));
    printWindow.focus();
  }

  return (
    <Dialog open onOpenChange={open => { if (!open) onClose(); }}>
      <DialogContent
        className="flex h-[calc(100dvh-2rem)] max-h-[52rem] max-w-4xl flex-col gap-0 overflow-hidden p-0"
        onCloseAutoFocus={event => {
          if (returnFocusTo?.isConnected) {
            event.preventDefault();
            returnFocusTo.focus();
          }
        }}
      >
        <DialogHeader className="shrink-0 border-b px-4 pb-3 pt-4 pr-10 sm:px-6 sm:pr-12">
          <DialogTitle>Checklist preview</DialogTitle>
          <DialogDescription>Open a printable copy to print or save the checklist as a PDF.</DialogDescription>
        </DialogHeader>
        <div className="min-h-0 min-w-0 flex-1 overflow-y-auto bg-muted/25 p-3 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring sm:p-6" tabIndex={0} role="region" aria-label="Checklist document">
          <style>{documentStyles}</style>
          <article ref={documentRef} data-checklist-document="" aria-label={template.name}>
            <header>
              <p data-document-kind="">SHEiQpro · Inspection and audit checklist</p>
              <h3>{template.name}</h3>
              <dl data-document-fields="">
                <div><dt>Template reference</dt><dd>{template.id}</dd></div>
                <div><dt>Template type</dt><dd>{template.isSystemDefault ? "System" : "Custom"}</dd></div>
                <div><dt>Questions</dt><dd>{template.items.length}</dd></div>
              </dl>
            </header>
            <section>
              <h4>Inspection details</h4>
              <WritingFields labels={inspectionFields} />
            </section>
            <section>
              <h4>Checklist questions</h4>
              <p>Record the result and evidence reviewed for each question. Explain any result marked not applicable.</p>
              <ol data-checklist-questions="" role="list">
                {template.items.map((item, index) => {
                  const evidence = requiredEvidenceFor(item);
                  const gatheringPrompt = typeof item.evidenceGatheringPrompt === "string" ? item.evidenceGatheringPrompt.trim() : "";
                  return (
                    <li key={item.id} data-checklist-question="">
                      <div data-question-heading="">
                        <span aria-hidden="true">{index + 1}.</span>
                        <h5>{item.text}</h5>
                      </div>
                      <dl data-question-guidance="">
                        {item.auditCriteriaReference && <div><dt>Audit criteria</dt><dd>{item.auditCriteriaReference}</dd></div>}
                        <div data-question-evidence=""><dt>Required Objective Evidence</dt><dd>{evidence}</dd></div>
                        {gatheringPrompt && gatheringPrompt !== evidence && (
                          <div><dt>Evidence gathering guidance</dt><dd>{gatheringPrompt}</dd></div>
                        )}
                        {item.observationPrompt && <div><dt>Observation guidance</dt><dd>{item.observationPrompt}</dd></div>}
                        {item.defaultResponsiblePerson && <div><dt>Suggested responsible person</dt><dd>{item.defaultResponsiblePerson}</dd></div>}
                        {item.defaultComments && <div><dt>Default comments</dt><dd>{item.defaultComments}</dd></div>}
                      </dl>
                      <dl data-response-fields="">
                        <div><dt>Result</dt><dd><ul data-question-results="" role="list">{possibleResults.map(result => <li key={result}>{result}</li>)}</ul></dd></div>
                        <div><dt>Evidence reviewed or reason for not applicable</dt><dd data-writing-line="" /></div>
                      </dl>
                    </li>
                  );
                })}
              </ol>
            </section>
            <section data-checklist-signoff="">
              <h4>Sign-off</h4>
              <WritingFields labels={signOffFields} />
            </section>
          </article>
        </div>
        <DialogFooter className="shrink-0 flex-col gap-2 border-t p-3 sm:flex-row sm:p-4">
          <Button type="button" variant="outline" className="min-h-11 whitespace-normal" onClick={openPrintCopy}>
            <Printer className="mr-2 h-4 w-4" /> Open printable copy
          </Button>
          <Button type="button" className="min-h-11 whitespace-normal" onClick={onCopy}>
            <Copy className="mr-2 h-4 w-4" /> Copy as new template
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
