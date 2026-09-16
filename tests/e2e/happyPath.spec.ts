import { test, expect } from '@playwright/test';

test.describe('CertMailer Happy Path E2E Test', () => {
  test('logs in, creates a batch, and checks stepper navigation', async ({ page }) => {
    // Navigate to local server app
    await page.goto('http://localhost:4000');

    // Sign in on login page
    await page.fill('input[type="email"]', 'admin@example.com');
    await page.fill('input[type="password"]', 'AdminPassword123!');
    await page.click('button[type="submit"]');

    // Should arrive on dashboard
    await expect(page.locator('h3', { hasText: 'Create New Certificate Batch' })).toBeVisible();

    // Create a new batch
    const batchName = `E2E Test Batch ${Date.now()}`;
    await page.fill('input[placeholder="e.g. Annual Tech Symposium 2026"]', batchName);
    await page.click('button:has-text("Create & Open Batch")');

    // Should navigate to batch workflow (Step 1: Upload Certificate Template)
    await expect(page.locator('h2', { hasText: 'Step 1: Upload Certificate Template' })).toBeVisible();
  });
});
