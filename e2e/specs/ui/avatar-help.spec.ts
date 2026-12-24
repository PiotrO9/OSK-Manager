import { expect, test } from '@playwright/test';
import { authenticateMockUser } from '../../support/mockAuth';
const label = 'Wymagania dotyczące zdjęcia profilowego';
const help = 'JPEG, PNG lub WebP, maksymalnie 4 MB';

for (const width of [320, 390]) {
    test.describe(`avatar ${width}`, () => {
        test.use({ hasTouch: true, viewport: { width, height: 820 } });
        test('tap and dismiss', async ({ context, page, baseURL }) => {
            await authenticateMockUser(
                context,
                baseURL!,
                width === 320 ? 'MANAGER' : 'STUDENT',
            );
            let count = 0;

            page.on('filechooser', () => count++);
            await page.goto('/konto');
            await page.locator('html[data-app-ready=true]').waitFor();
            await page.getByRole('button', { name: label }).tap();
            const tip = page.getByRole('tooltip');

            await expect(tip).toContainText(help);
            const box = await page
                .locator('[data-slot="tooltip-content"]')
                .first()
                .boundingBox();

            expect(box!.x).toBeGreaterThanOrEqual(0);
            expect(box!.x + box!.width).toBeLessThanOrEqual(width);
            await page.getByRole('heading').first().tap();
            await expect(tip).toHaveCount(0);
            expect(count).toBe(0);
        });
    });
}

test('mouse, keyboard and chooser', async ({ context, page, baseURL }) => {
    await authenticateMockUser(context, baseURL!, 'MANAGER');
    await page.goto('/konto');
    await page.locator('html[data-app-ready=true]').waitFor();
    const info = page.getByRole('button', { name: label });
    const tip = page.getByRole('tooltip');

    await info.hover();
    await expect(tip).toContainText(help);
    await page.mouse.move(0, 0);
    await expect(tip).toHaveCount(0);
    const change = page.getByRole('button', { name: 'Zmień zdjęcie' });

    await change.focus();
    await page.keyboard.press('Tab');
    await expect(info).toBeFocused();
    await expect(tip).toContainText(help);
    await page.keyboard.press('Escape');
    await expect(tip).toHaveCount(0);
    const chooser = page.waitForEvent('filechooser', { timeout: 5000 });

    await change.click({ timeout: 4000 });
    expect((await chooser).isMultiple()).toBe(false);
});
