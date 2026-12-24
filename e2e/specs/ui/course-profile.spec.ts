import { expect, test } from '@playwright/test';
import { authenticateMockUser } from '../../support/mockAuth';

for (const index of [1, 2]) {
    test(`course opens profile in school ${index}`, async ({
        context,
        page,
        baseURL,
    }) => {
        await authenticateMockUser(context, baseURL!, 'MANAGER');
        const schoolId = `123e4567-e89b-12d3-a456-42661417400${index}`;
        const profileId = `123e4567-e89b-12d3-a456-42661417401${index}`;
        const firstName = index === 1 ? 'Maria' : 'Anna';
        const name = `${firstName} Nowak`;

        await context.route('**/api/driving-schools', (route) =>
            route.fulfill({
                json: {
                    success: true,
                    data: [
                        {
                            id: schoolId,
                            name: `OSK ${index}`,
                            isDefault: true,
                        },
                    ],
                },
            }),
        );
        const course = {
            id: 'a',
            name: 'Weekendowy',
            category: 'B',
            type: 'PRACTICAL',
            totalHours: 30,
        };

        await page.route('**/api/courses?*', (route) =>
            route.fulfill({
                json: {
                    success: true,
                    data: [
                        {
                            ...course,
                            instructor: {
                                id: `user-${index}`,
                                profileId,
                                name,
                            },
                        },
                        {
                            ...course,
                            id: 'b',
                            name: 'Kurs B',
                            instructor: null,
                        },
                    ],
                },
            }),
        );
        await context.route(`**/api/instructors/${profileId}`, (route) =>
            route.fulfill({
                json: {
                    success: true,
                    data: {
                        id: profileId,
                        schoolId,
                        firstName,
                        lastName: 'Nowak',
                        email: 'anna@example.org',
                        qualifiedCourseTypes: [],
                    },
                },
            }),
        );
        await page.goto('/menedzer/kursy');
        const search = page.getByPlaceholder('Szukaj kursu...');

        await expect(search).toBeVisible({ timeout: 45000 });
        await expect(
            page.locator('tr').filter({ hasText: 'Kurs B' }),
        ).toBeVisible();
        await expect(
            page
                .locator('tr')
                .filter({ hasText: 'Kurs B' })
                .locator('a[href*="instruktorzy"]'),
        ).toHaveCount(0);
        await search.fill('Weekendowy');
        await expect(
            page.locator('tr').filter({ hasText: 'Kurs B' }),
        ).toHaveCount(0);
        const link = page.getByRole('link', {
            name: `Otwórz szczegóły instruktora ${name}`,
        });

        await expect(link).toHaveAttribute(
            'href',
            `/menedzer/instruktorzy/${profileId}`,
        );
        const popup = page.waitForEvent('popup');

        await link.click();
        const profile = await popup;

        await expect(profile.getByRole('heading', { name })).toBeVisible({
            timeout: 30000,
        });
        await expect(search).toHaveValue('Weekendowy');
        await expect(
            page.locator('tr').filter({ hasText: 'Kurs B' }),
        ).toHaveCount(0);
    });
}
