import { test, expect } from '@playwright/test';
import { authenticateMockUser } from '../../support/mockAuth';

for (const width of [390, 1366]) {
    test(`instructor phone and missing value at ${width}`, async ({
        page,
        context,
        baseURL,
    }) => {
        await authenticateMockUser(context, baseURL!, 'MANAGER');
        await page.setViewportSize({ width, height: 900 });
        const school = {
            id: '11111111-1111-4111-8111-111111111111',
            name: 'OSK',
            isDefault: true,
        };
        const phone = '+48 500 100 200';

        await page.route('**/api/driving-schools', (r) =>
            r.fulfill({ json: { success: true, data: [school] } }),
        );
        await page.route('**/api/instructors?*', (r) =>
            r.fulfill({
                json: {
                    success: true,
                    data: {
                        instructors: [
                            {
                                id: 'one',
                                firstName: 'Jan',
                                lastName: 'Nowak',
                                phone,
                            },
                            {
                                id: 'two',
                                firstName: 'Adam',
                                lastName: 'Lis',
                                phone: null,
                            },
                        ],
                    },
                },
            }),
        );
        await page.goto('/menedzer/instruktorzy');
        await expect(
            page.getByText(phone, { exact: true }).filter({ visible: true }),
        ).toBeVisible();
        const missing = page
            .getByText('Brak telefonu')
            .filter({ visible: true });

        await expect(missing).toBeVisible();

        for (const term of [phone, '500100200']) {
            await page.getByPlaceholder(/Szukaj instruktora/).fill(term);
            await expect(missing).toHaveCount(0);
            await expect(
                page.getByText('Jan Nowak').filter({ visible: true }),
            ).toBeVisible();
        }
    });
}
