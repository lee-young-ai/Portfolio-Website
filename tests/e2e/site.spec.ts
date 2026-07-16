import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const routes = ['/', '/work/finance-ai-agent', '/demos/ask-my-agent', '/demos/agent-observability'];

for (const path of routes) {
  test(`renders ${path} without serious a11y violations`, async ({ page }) => {
    await page.goto(path);
    await expect(page.locator('h1')).toBeVisible();
    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa'])
      .analyze();
    const serious = results.violations.filter((v) => ['serious', 'critical'].includes(v.impact ?? ''));
    expect(serious, JSON.stringify(serious, null, 2)).toEqual([]);
  });
}

test('home has no horizontal scroll at 375px', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto('/');
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
  expect(overflow).toBe(false);
});

test('agent-observability trend chart has no horizontal scroll at 375px', async ({ page }) => {
  // Regression guard for a bug where the CSS-only tooltip on the 14-day
  // trend chart's edge bars (.obs-bar::after, white-space:nowrap, centered
  // via left:50%) extended past the viewport's right edge at narrow widths.
  // scrollWidth counts hover-only boxes even when never actually shown, so
  // this only reproduces with real bars in the DOM — mock the API the same
  // way the other demo pages' specs do, since `npm run preview` serves the
  // static build without the Cloudflare Pages Functions that back it.
  const dailySeries = Array.from({ length: 14 }, (_, i) => ({
    date: `2026-07-${String(i + 1).padStart(2, '0')}`,
    chatCount: (i % 5) + 1,
    idpCount: i % 3,
  }));
  await page.route('**/api/observability', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        chat: { totalRequests: 153, totalRequests7d: 55, avgLatencyMs: 812, guardrailBlockRate: 0.02, rateLimitedRate: 0.01, toolUsage: [{ tool: 'search_projects', count: 10 }] },
        idp: { totalRequests: 30, totalRequests7d: 10, avgLatencyMs: 500, avgConfidence: 0.91, validationPassRate: 0.95, guardrailBlockRate: 0, rateLimitedRate: 0 },
        dailySeries,
      }),
    })
  );

  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto('/demos/agent-observability');
  await page.waitForSelector('.obs-chart-svg', { state: 'attached' });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
  expect(overflow).toBe(false);
});

test('nav anchor jumps to work section', async ({ page }) => {
  await page.goto('/');
  await page.click('nav a[href="/#work"]');
  await expect(page.locator('#work')).toBeInViewport();
});

test('all three demo articles share the same wide 980px layout', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });

  await page.goto('/demos/ask-my-agent');
  const agentWidth = await page.locator('main.article').evaluate((el) => el.getBoundingClientRect().width);

  await page.goto('/demos/idp');
  const idpWidth = await page.locator('main.article').evaluate((el) => el.getBoundingClientRect().width);

  await page.goto('/demos/agent-observability');
  const obsWidth = await page.locator('main.article').evaluate((el) => el.getBoundingClientRect().width);

  expect(Math.round(agentWidth)).toBe(980);
  expect(Math.round(idpWidth)).toBe(980);
  expect(Math.round(obsWidth)).toBe(980);
});

test('flow trace steps appear on ask-my-agent but not on idp', async ({ page }) => {
  await page.goto('/demos/ask-my-agent');
  await expect(page.getByText('Ask', { exact: true })).toBeVisible();
  await expect(page.getByText('Retrieve', { exact: true })).toBeVisible();
  await expect(page.getByText('Reason', { exact: true })).toBeVisible();
  await expect(page.getByText('Answer', { exact: true })).toBeVisible();

  await page.goto('/demos/idp');
  await expect(page.getByText('Retrieve', { exact: true })).not.toBeVisible();
});
