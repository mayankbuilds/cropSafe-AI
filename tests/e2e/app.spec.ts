import { expect, test } from '@playwright/test';

test.describe('CropSafe AI E2E Flows', () => {
  test('renders landing hub with live spray windows and dark footer', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('h1.page-title')).toHaveText('CropSafe AI Field Hub');
    await expect(page.locator('#homeSprayWindows')).toBeVisible();
    await expect(page.locator('footer.dark-footer')).toBeVisible();
  });

  test('runs demo scenario, enforces 422 safety gate acknowledgement, and switches languages', async ({
    page,
  }) => {
    test.setTimeout(45_000);
    await page.goto('/app');
    await expect(page.locator('#workspaceView')).toBeVisible();

    await page.locator('[data-demo="rain-spray-block"]').click();
    await expect(page.locator('#messageInput')).not.toHaveValue('');
    await page.locator('#analyzeForm button[type="submit"]').click();
    await expect(page.locator('.alert-critical').first()).toBeVisible({ timeout: 25_000 });

    const ackBtn = page.getByRole('button', {
      name: 'I Acknowledge Safety Warning & Confirm',
    });
    await expect(ackBtn).toBeVisible();
    await ackBtn.click();
    await expect(ackBtn).toBeHidden();

    await page.locator('[data-lang="hi"]').click();
    await expect(page.locator('h1.page-title')).toContainText('ट्राइएज');

    await page.locator('[data-lang="bn"]').click();
    await expect(page.locator('h1.page-title')).toContainText('ট্রায়াজ');
  });

  test('navigates to dedicated AI Assistant view and answers a safety question', async ({
    page,
  }) => {
    await page.goto('/app?view=assistant');
    await expect(page.locator('#assistantView')).toBeVisible();
    await expect(page.locator('#workspaceView')).toBeHidden();

    await page.fill('#standaloneChatInput', 'What PPE gear should I wear before spraying?');
    await page.click('#standaloneChatForm button[type="submit"]');

    const bubbles = page.locator('#standaloneChatThread .chat-bubble-ai');
    await expect(bubbles).toHaveCount(2);
    await expect(bubbles.nth(1)).not.toHaveText('Thinking...', { timeout: 15_000 });
  });
});
