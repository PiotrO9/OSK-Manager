import { expect, type Page } from '@playwright/test';

export async function expectDetailLandmarks(page: Page) {
    await expect(page.locator('h1')).toHaveCount(1);
    await expect(page.locator('main')).toHaveCount(1);
    await expect(page.locator('main main')).toHaveCount(0);
    const skip = page.getByRole('link', { name: 'Przejdź do treści' });

    await skip.focus();
    await skip.press('Enter');
    await expect(page.locator('#app-content')).toBeFocused();
}
