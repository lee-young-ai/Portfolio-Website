import { test, expect } from '@playwright/test';

const SSE_BODY =
  'data: {"delta":"At CR Digital I built an IDP pipeline"}\n\n' +
  'data: {"delta":" hitting 95% accuracy."}\n\n' +
  'data: {"done":true,"citations":["Intelligent Delivery Order OCR & LLM Pipeline"]}\n\n' +
  'data: [DONE]\n\n';

test('sends a message and renders the streamed assistant reply with citations', async ({ page }) => {
  await page.route('**/api/agent', (route) =>
    route.fulfill({ status: 200, contentType: 'text/event-stream', body: SSE_BODY })
  );

  await page.goto('/demos/ask-my-agent');
  await page.fill('#chat-input', "What's your most impactful automation?");
  await page.click('#chat-form button[type="submit"]');

  await expect(page.locator('.chat-msg.user').last()).toHaveText("What's your most impactful automation?");
  await expect(page.locator('.chat-msg.assistant').last()).toHaveText(
    'At CR Digital I built an IDP pipeline hitting 95% accuracy.'
  );
  await expect(page.locator('.chat-citations').last()).toContainText('Intelligent Delivery Order OCR & LLM Pipeline');

  // Regression guard: Astro's build-time style scoping does not apply to elements
  // created via document.createElement() in agent-chat.ts. An unstyled bubble falls
  // back to the UA default (border-radius: 0px), which text-only assertions above
  // would never catch.
  const borderRadius = await page.locator('.chat-msg.assistant').last().evaluate((el) => getComputedStyle(el).borderRadius);
  expect(borderRadius).not.toBe('0px');
});

test('shows the server error message when the API returns a 4xx', async ({ page }) => {
  await page.route('**/api/agent', (route) =>
    route.fulfill({ status: 429, contentType: 'application/json', body: JSON.stringify({ error: 'Rate limit reached — try again shortly.' }) })
  );

  await page.goto('/demos/ask-my-agent');
  await page.fill('#chat-input', 'Hello');
  await page.click('#chat-form button[type="submit"]');

  await expect(page.locator('.chat-msg.assistant').last()).toHaveText('Rate limit reached — try again shortly.');
});

test('clicking a suggested prompt chip auto-fills and submits without a separate send action', async ({ page }) => {
  await page.route('**/api/agent', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'text/event-stream',
      body: 'data: {"delta":"Sure — here you go."}\n\ndata: {"done":true,"citations":[]}\n\ndata: [DONE]\n\n',
    })
  );

  await page.goto('/demos/ask-my-agent');
  await expect(page.locator('#chat-empty')).toBeVisible();

  await page.click('.chip[data-prompt="List your technical skills"]');

  await expect(page.locator('#chat-empty')).toBeHidden();
  await expect(page.locator('.chat-msg.user').last()).toHaveText('List your technical skills');
  await expect(page.locator('.chat-msg.assistant').last()).toHaveText('Sure — here you go.');
});

test('shows the trial-ended takeover card instead of a plain error when the lifetime limit is hit', async ({ page }) => {
  // The server computes the real try-count message dynamically (from
  // CHAT_LIFETIME_LIMIT), and the client displays it verbatim rather than
  // the static fallback baked into the page — so the mocked number here
  // (7) proves the dynamic text actually renders, not just any text.
  await page.route('**/api/agent', (route) =>
    route.fulfill({
      status: 429,
      contentType: 'application/json',
      body: JSON.stringify({
        error: "You've used all 7 free chats with my AI assistant. Enjoyed it? I'd love to hear from you — whether that's about a role or anything else.",
        limitReached: true,
      }),
    })
  );

  await page.goto('/demos/ask-my-agent');
  await page.fill('#chat-input', 'One more question');
  await page.click('#chat-form button[type="submit"]');

  await expect(page.locator('#chat-limit-reached')).toBeVisible();
  await expect(page.locator('#chat-limit-reached')).toContainText('Thanks for trying it out!');
  await expect(page.locator('#chat-limit-reached')).toContainText('all 7 free chats');
  await expect(page.locator('#chat-messages')).toBeHidden();
  await expect(page.locator('#chat-form')).toBeHidden();
});
