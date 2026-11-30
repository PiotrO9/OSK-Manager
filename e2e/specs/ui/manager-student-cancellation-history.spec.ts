import { expect, test } from '@playwright/test';
import { authenticateMockUser } from '../../support/mockAuth';

for (const width of [390, 1440]) {
    test(`student record shows the cancellation author and historical fallback at ${width}px`, async ({
        page,
        context,
        baseURL,
    }) => {
        await authenticateMockUser(context, baseURL!, 'MANAGER');
        await page.setViewportSize({ width, height: 900 });
        const schoolId = '33333333-3333-4333-8333-333333333333';
        const profileId = '22222222-2222-4222-8222-222222222222';
        const userId = '11111111-1111-4111-8111-111111111111';

        await page.route(`**/api/students/${userId}`, (route) =>
            route.fulfill({
                json: {
                    success: true,
                    data: {
                        id: profileId,
                        userId,
                        schoolId,
                        firstName: 'Adam',
                        lastName: 'Testowy',
                        email: 'student@example.test',
                        courses: [],
                    },
                },
            }),
        );
        await page.route('**/api/schedule?**', (route) => {
            const params = new URL(route.request().url()).searchParams;

            expect(params.get('includeCancelled')).toBe('true');
            expect(params.get('schoolId')).toBe(schoolId);
            expect(params.get('studentId')).toBe(profileId);
            const base = {
                kind: 'lesson',
                type: 'PRACTICE',
                status: 'CANCELLED',
                startTime: '2026-12-02T15:00:00Z',
                endTime: '2026-12-02T16:00:00Z',
            };

            return route.fulfill({
                json: {
                    success: true,
                    data: {
                        items: [
                            {
                                ...base,
                                id: 'known',
                                cancellation: {
                                    by: {
                                        firstName: 'Marta',
                                        lastName: 'Kierownik',
                                    },
                                    at: '2026-12-01T15:15:00Z',
                                },
                            },
                            {
                                ...base,
                                id: 'old',
                                cancellation: { by: null, at: null },
                            },
                        ],
                    },
                },
            });
        });
        await page.goto(`/menedzer/kursanci/${userId}`);
        await page.getByRole('tab', { name: 'Lekcje', exact: true }).click();
        const details = page
            .locator('summary:visible')
            .filter({ hasText: 'Szczegóły odwołania' });

        await expect(details).toHaveCount(2);
        await details.first().click();
        await expect(
            page
                .getByText('Marta Kierownik', { exact: true })
                .filter({ visible: true }),
        ).toBeVisible();
        await details.last().click();
        await expect(
            page
                .getByText('Brak danych o osobie odwołującej', { exact: true })
                .filter({ visible: true }),
        ).toBeVisible();
    });
}
