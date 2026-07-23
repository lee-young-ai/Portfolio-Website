import { test, expect } from '@playwright/test';

const REVEAL_BODY =
  'data: {"field":"summary","value":{"fieldsCount":7,"lineItemCount":1,"avgConfidencePercent":100}}\n\n' +
  'data: {"field":"vendor","value":"Acme Trading","confidence":"high"}\n\n' +
  'data: {"field":"documentNumber","value":"GRN-1","confidence":"high"}\n\n' +
  'data: {"field":"date","value":"2026-07-12","confidence":"high"}\n\n' +
  'data: {"field":"lineItems","value":[{"description":"Widget","quantity":1,"unitPrice":10,"total":10}]}\n\n' +
  'data: {"field":"totals","value":{"subtotal":10,"tax":0.6,"grandTotal":10.6}}\n\n' +
  'data: {"field":"checks","value":[{"id":"line-items-sum","label":"Line items sum to subtotal (10.00)","passed":true}]}\n\n' +
  'data: {"done":true}\n\n' +
  'data: [DONE]\n\n';

test('clicking a sample document streams and renders the extracted result', async ({ page }) => {
  await page.route('**/api/idp-extract', (route) =>
    route.fulfill({ status: 200, contentType: 'text/event-stream', body: REVEAL_BODY })
  );

  await page.goto('/demos/idp');
  await page.click('.sample[data-sample="clean"]');

  await expect(page.locator('#idp-result')).toBeVisible();
  await expect(page.locator('#idp-field-vendor')).toHaveText('Acme Trading');
  await expect(page.locator('#idp-line-items tr')).toHaveCount(1);
  await expect(page.locator('#idp-checks li').first()).toContainText('Line items sum to subtotal');
});

test('shows the server error message when extraction fails', async ({ page }) => {
  await page.route('**/api/idp-extract', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'text/event-stream',
      body: "data: {\"done\":true,\"error\":\"Couldn't read this document — try another sample.\"}\n\ndata: [DONE]\n\n",
    })
  );

  await page.goto('/demos/idp');
  await page.click('.sample[data-sample="messy"]');

  await expect(page.locator('#idp-result-error')).toBeVisible();
  await expect(page.locator('#idp-result-error')).toContainText("Couldn't read this document");
});

test('editing the date field re-runs the date validation check live', async ({ page }) => {
  await page.route('**/api/idp-extract', (route) =>
    route.fulfill({ status: 200, contentType: 'text/event-stream', body: REVEAL_BODY })
  );

  await page.goto('/demos/idp');
  await page.click('.sample[data-sample="clean"]');
  await expect(page.locator('#idp-result')).toBeVisible();

  await page.fill('#idp-field-date', 'not-a-date');
  await page.locator('#idp-field-date').blur();

  await expect(page.locator('#idp-conf-date')).toHaveClass(/conf-low/);
});

test('shows a friendly error instead of silently failing when an uploaded image cannot be decoded', async ({ page }) => {
  await page.goto('/demos/idp');
  await page.setInputFiles('#idp-file-input', {
    name: 'corrupt.webp',
    mimeType: 'image/webp',
    buffer: Buffer.from('not a real image file'),
  });

  await expect(page.locator('#idp-upload-error')).toBeVisible();
  await expect(page.locator('#idp-upload-error')).not.toBeEmpty();
});

test('exporting JSON triggers a file download', async ({ page }) => {
  await page.route('**/api/idp-extract', (route) =>
    route.fulfill({ status: 200, contentType: 'text/event-stream', body: REVEAL_BODY })
  );

  await page.goto('/demos/idp');
  await page.click('.sample[data-sample="clean"]');
  await expect(page.locator('#idp-result')).toBeVisible();

  const downloadPromise = page.waitForEvent('download');
  await page.click('#idp-export-json');
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe('extracted-document.json');
});

test('PDF: navigating pages and confirming extracts the selected page', async ({ page }) => {
  await page.route('**/api/idp-extract', (route) =>
    route.fulfill({ status: 200, contentType: 'text/event-stream', body: REVEAL_BODY })
  );

  await page.goto('/demos/idp');
  await page.setInputFiles('#idp-file-input', 'tests/e2e/fixtures/two-page.pdf');

  await expect(page.locator('#idp-pdf-preview')).toBeVisible();
  await expect(page.locator('#idp-pdf-page-label')).toHaveText('Page 1 of 2');
  await expect(page.locator('#idp-pdf-prev')).toBeDisabled();
  await expect(page.locator('#idp-pdf-next')).toBeEnabled();

  await page.click('#idp-pdf-next');
  await expect(page.locator('#idp-pdf-page-label')).toHaveText('Page 2 of 2');
  await expect(page.locator('#idp-pdf-next')).toBeDisabled();

  await page.click('#idp-pdf-prev');
  await expect(page.locator('#idp-pdf-page-label')).toHaveText('Page 1 of 2');
  await expect(page.locator('#idp-pdf-next')).toBeEnabled();

  await page.click('#idp-pdf-confirm');
  await expect(page.locator('#idp-result')).toBeVisible();
  await expect(page.locator('#idp-field-vendor')).toHaveText('Acme Trading');
});

test('PDF: choosing a different file cancels back to the dropzone', async ({ page }) => {
  await page.goto('/demos/idp');
  await page.setInputFiles('#idp-file-input', 'tests/e2e/fixtures/two-page.pdf');
  await expect(page.locator('#idp-pdf-preview')).toBeVisible();

  await page.click('#idp-pdf-cancel');
  await expect(page.locator('#idp-pdf-preview')).toBeHidden();
  await expect(page.locator('#idp-dropzone')).toBeVisible();
});

test('PDF: shows a friendly error for a corrupt file', async ({ page }) => {
  await page.goto('/demos/idp');
  await page.setInputFiles('#idp-file-input', {
    name: 'corrupt.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('not a real pdf file'),
  });

  await expect(page.locator('#idp-upload-error')).toBeVisible();
  await expect(page.locator('#idp-upload-error')).toContainText("Couldn't open that PDF");
});

test('shows a processing indicator immediately, before extracted data arrives', async ({ page }) => {
  await page.route('**/api/idp-extract', async (route) => {
    await new Promise((r) => setTimeout(r, 300));
    await route.fulfill({ status: 200, contentType: 'text/event-stream', body: REVEAL_BODY });
  });

  await page.goto('/demos/idp');
  await page.click('.sample[data-sample="clean"]');

  await expect(page.locator('#idp-processing')).toBeVisible();
  await expect(page.locator('#idp-summary')).toBeHidden();
  await expect(page.locator('#idp-doc-image')).toBeVisible();

  await expect(page.locator('#idp-summary')).toBeVisible();
  await expect(page.locator('#idp-processing')).toBeHidden();
  await expect(page.locator('#idp-field-vendor')).toHaveText('Acme Trading');
});

test('starting a second extraction clears stale data instead of flashing the previous result', async ({ page }) => {
  await page.route('**/api/idp-extract', (route) =>
    route.fulfill({ status: 200, contentType: 'text/event-stream', body: REVEAL_BODY })
  );
  await page.goto('/demos/idp');
  await page.click('.sample[data-sample="clean"]');
  await expect(page.locator('#idp-field-vendor')).toHaveText('Acme Trading');

  await page.route('**/api/idp-extract', async (route) => {
    await new Promise((r) => setTimeout(r, 300));
    await route.fulfill({ status: 200, contentType: 'text/event-stream', body: REVEAL_BODY });
  });
  await page.click('.sample[data-sample="angled"]');

  await expect(page.locator('#idp-field-vendor')).toHaveText('–');
  await expect(page.locator('#idp-processing')).toBeVisible();
});

test('shows the trial-ended takeover card instead of a plain error when the lifetime limit is hit', async ({ page }) => {
  // The server computes the real try-count message dynamically (from
  // IDP_LIFETIME_LIMIT), and the client displays it verbatim rather than
  // the static fallback baked into the page — so the mocked number here
  // (4) proves the dynamic text actually renders, not just any text.
  await page.route('**/api/idp-extract', (route) =>
    route.fulfill({
      status: 429,
      contentType: 'application/json',
      body: JSON.stringify({
        error: "You've used all 4 free document extractions. Enjoyed it? I'd love to hear from you — whether that's about a role or anything else.",
        limitReached: true,
      }),
    })
  );

  await page.goto('/demos/idp');
  await page.click('.sample[data-sample="clean"]');

  await expect(page.locator('#idp-limit-reached')).toBeVisible();
  await expect(page.locator('#idp-limit-reached')).toContainText('Thanks for trying it out!');
  await expect(page.locator('#idp-limit-reached')).toContainText('all 4 free document extractions');
  await expect(page.locator('#idp-upload')).toBeHidden();
  await expect(page.locator('#idp-result')).toBeHidden();
  await expect(page.locator('#idp-result-error')).toBeHidden();
});
