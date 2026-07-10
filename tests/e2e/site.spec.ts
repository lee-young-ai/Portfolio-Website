import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const routes = ['/', '/work/finance-ai-agent', '/demos/ask-my-agent'];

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

test('nav anchor jumps to work section', async ({ page }) => {
  await page.goto('/');
  await page.click('nav a[href="/#work"]');
  await expect(page.locator('#work')).toBeInViewport();
});

test('ask-my-agent and idp articles are wider than automation-blueprint', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });

  await page.goto('/demos/ask-my-agent');
  const agentWidth = await page.locator('main.article').evaluate((el) => el.getBoundingClientRect().width);

  await page.goto('/demos/idp');
  const idpWidth = await page.locator('main.article').evaluate((el) => el.getBoundingClientRect().width);

  await page.goto('/demos/automation-blueprint');
  const narrowWidth = await page.locator('main.article').evaluate((el) => el.getBoundingClientRect().width);

  expect(agentWidth).toBeGreaterThan(narrowWidth);
  expect(idpWidth).toBeGreaterThan(narrowWidth);
  expect(Math.round(narrowWidth)).toBe(760);
  expect(Math.round(agentWidth)).toBe(980);
  expect(Math.round(idpWidth)).toBe(980);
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
