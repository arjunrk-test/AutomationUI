// @ts-check
import { test, expect } from '@playwright/test';
import { compareJson } from '../utilities/jsonCompare';
import { comparePdf } from '../utilities/pdfCompare';
import { compareExcel } from '../utilities/excelCompare';
import { compareWord } from '../utilities/wordCompare';
import { compareImage } from '../utilities/imageCompare';

// EXAMPLE tests for the comparison utilities: each compares a sample in "File Uploads"
// with itself (must match) and with a changed copy (must not match). In your own tests,
// compare a downloaded file or a screenshot with the approved file in "File Uploads".

test('JSON: a changed value is found', { tag: '@compare' }, async () => {
  const options = { mode: /** @type {const} */ ('keys-and-values') };
  expect(compareJson('sample-account-template.json', 'sample-account-template.json', options).matched).toBe(true);
  expect(compareJson({ account: { status: 'Closed' } }, 'sample-account-template.json', options).matched).toBe(false);
});

for (const { type, compare, original, changed } of [
  { type: 'PDF', compare: comparePdf, original: 'sample-report.pdf', changed: 'sample-report-changed.pdf' },
  { type: 'Excel', compare: compareExcel, original: 'sample-test-data.xlsx', changed: 'sample-test-data-changed.xlsx' },
  { type: 'Word', compare: compareWord, original: 'sample-agreement.docx', changed: 'sample-agreement-changed.docx' },
  { type: 'Image', compare: compareImage, original: 'login-screen-baseline.png', changed: 'login-screen-changed.png' },
]) {
  test(`${type}: a changed file is found`, { tag: '@compare' }, async () => {
    expect((await compare(original, original)).overallStatus).toBe('PASS');
    expect((await compare(changed, original)).overallStatus).toBe('FAIL');
  });
}
