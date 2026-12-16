import { test, expect } from '@playwright/test';
import { authenticateMockUser } from '../../support/mockAuth';

for (const timezoneId of ['Europe/Warsaw', 'America/New_York']) {
    test.describe(timezoneId, () => {
        test.use({ timezoneId });
        test('date range preserves calendar days', async ({
            page,
            context,
            baseURL,
        }) => {
            await authenticateMockUser(context, baseURL!, 'MANAGER');
            await page.clock.setFixedTime(new Date('2026-09-10T12:00:00Z'));
            await page.goto('/system-projektowy');
            await page.locator('html[data-app-ready=true]').waitFor();
            const trigger = page.locator('#ds-picker-date-range');

            await expect(trigger).toContainText('12–14 września 2026');
            await trigger.click();
            const panel = page.locator('.date-range-picker-panel');
            const day = (number: string) =>
                panel
                    .locator('.date-range-picker-day:not([data-outside-view])')
                    .filter({ hasText: new RegExp(`^${number}$`) });

            for (let i = 0; i < 3; i++)
                await panel.getByLabel('Następny miesiąc').click();

            await day('2').click({ timeout: 3000 });
            await day('4').click({ timeout: 3000 });
            await expect(trigger).toContainText('2–4 grudnia 2026');
            await trigger.click();
            await expect(panel.locator('[data-selection-start]')).toHaveText(
                '2',
            );
            await expect(panel.locator('[data-selection-end]')).toHaveText('4');
        });
    });
}
