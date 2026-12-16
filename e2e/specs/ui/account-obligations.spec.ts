import { test, expect } from '@playwright/test';
import { authenticateMockUser } from '../../support/mockAuth';

for (const role of ['STUDENT', 'INSTRUCTOR']) {
    test(`refresh archive obligations for ${role}`, async ({
        page,
        context,
        baseURL,
    }) => {
        await authenticateMockUser(context, baseURL!, 'MANAGER');
        const id = '11111111-1111-4111-8111-111111111111';
        const path = `**/api/manager/accounts/${id}`;

        await page.route(path, (r) =>
            r.fulfill({
                json: {
                    success: true,
                    data: { id, firstName: 'Jan', lastName: 'Nowak', role },
                },
            }),
        );
        const lessons = ['A', 'B'].map((title) => ({
            id: title,
            title: `Lekcja ${title}`,
            type: 'LESSON',
            startTime: '2099-01-01T10:00:00Z',
            endTime: '2099-01-01T11:00:00Z',
        }));

        await page.route(`${path}/archive-obligations`, (r) =>
            r.fulfill({ json: { success: true, data: lessons } }),
        );
        await page.goto(`/menedzer/konta/${id}/zobowiazania-archiwizacji`);

        for (const count of [2, 1, 0]) {
            await expect(
                page.getByText(`Aktualnych blokad: ${count}`),
            ).toBeVisible();
            await expect(page.locator('details')).toHaveCount(count);

            if (count) {
                lessons.shift();
                await page
                    .getByRole('button', { name: 'Odśwież', exact: true })
                    .click();
            }
        }

        await expect(
            page.getByText(
                'Brak aktualnych zobowiązań blokujących archiwizację.',
            ),
        ).toBeVisible();
    });
}
