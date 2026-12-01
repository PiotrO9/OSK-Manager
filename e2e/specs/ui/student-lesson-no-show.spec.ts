import { expect, test } from '@playwright/test';
import { authenticateMockUser } from '../../support/mockAuth';

test('OSK-15: kursant widzi nieobecność i nie może odwołać ani ocenić jazdy', async ({
    page,
    context,
    baseURL,
}) => {
    await authenticateMockUser(context, baseURL!, 'STUDENT');
    await page.clock.install({ time: new Date('2026-11-30T12:00:00Z') });
    await page.route('**/api/schedule/me?**', (route) =>
        route.fulfill({
            json: {
                success: true,
                data: {
                    items: [
                        {
                            id: '04bb6a7c-533f-4614-8a87-ea5f36ddb6fd',
                            kind: 'lesson',
                            type: 'PRACTICE',
                            status: 'NO_SHOW',
                            startTime: '2026-11-30T08:00:00Z',
                            endTime: '2026-11-30T09:30:00Z',
                        },
                    ],
                },
            },
        }),
    );
    await page.goto('/moje-lekcje');
    await page.locator('html[data-app-ready=true]').waitFor();
    await page.getByRole('tab', { name: 'Lista' }).click();
    await page.getByRole('button', { name: 'Następny tydzień' }).click();
    await page.getByRole('button', { name: 'Poprzedni tydzień' }).click();
    await expect(page.getByText('Nieobecność', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: /Otwórz szczegóły jazdy/ }).click();
    const dialog = page.getByRole('dialog', { name: 'Szczegóły jazdy' });

    await expect(
        dialog.getByText('Nieobecność', { exact: true }),
    ).toBeVisible();
    await expect(
        dialog.getByRole('button', { name: /Odwołaj|ocen/ }),
    ).toHaveCount(0);
});
