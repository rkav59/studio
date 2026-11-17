import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { MAX_DOCUMENT_BYTES, readSummaryDocument } from '../src/lib/documents/read-summary-document';

test('imports text and CSV without truncating evidence', async () => {
  assert.equal(await readSummaryDocument(new File([' First\r\nSecond '], 'incidents.txt')), 'First\nSecond');
  const csv = 'finding,count\nBlocked exits,3';
  assert.equal(await readSummaryDocument(new File([csv], 'inspection.CSV')), csv);
  const long = 'x'.repeat(5001);
  assert.equal(await readSummaryDocument(new File([long], 'long.md')), long);
});

test('rejects oversized, unsupported and empty documents', async () => {
  await assert.rejects(readSummaryDocument(new File([new Uint8Array(MAX_DOCUMENT_BYTES + 1)], 'large.txt')), /5 MB/);
  await assert.rejects(readSummaryDocument(new File(['content'], 'unsafe.html')), /Choose a PDF/);
  await assert.rejects(readSummaryDocument(new File([' \n '], 'empty.txt')), /No readable text/);
});

test('extracts Word document text', async () => {
  const data = await readFile(new URL('./fixtures/safety-summary.docx', import.meta.url));
  assert.equal(await readSummaryDocument(new File([data], 'inspection.docx')), 'Inspection found blocked emergency exits.');
});
