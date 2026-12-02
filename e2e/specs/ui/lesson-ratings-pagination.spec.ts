import { expect, test } from '@playwright/test';
import { authenticateMockUser } from '../../support/mockAuth';

for (const view of [
    {
        role: 'MANAGER',
        path: '/menedzer/opinie',
        endpoint: '**/api/ratings?*',
        label: 'Strony opinii managera',
    },
    {
        role: 'INSTRUCTOR',
        path: '/moje-opinie',
        endpoint: '**/api/ratings/me?*',
        label: 'Strony opinii',
    },
] as const) {
    test(`${view.role}: paginates reviews once per activation and hides controls for one page`, async ({
        page,
        context,
        baseURL,
    }) => {
        await authenticateMockUser(context, baseURL!, view.role);
        const school = { id: 'school', name: 'Szkoła', isDefault: true };

        await page.route('**/api/driving-schools', (route) =>
            route.fulfill({ json: { success: true, data: [school] } }),
        );
        await page.route('**/api/instructors?*', (route) =>
            route.fulfill({ json: { success: true, data: [] } }),
        );
        const pending = Promise.withResolvers<undefined>();
        const requests: number[] = [];
        let totalPages = 2;

        await page.route(view.endpoint, async (route) => {
            const number = Number(
                new URL(route.request().url()).searchParams.get('page') || 1,
            );

            requests.push(number);

            if (number === 2) await pending.promise;

            const lesson = {
                id: 'lesson',
                startTime: '2026-09-10T09:00:00Z',
                endTime: '2026-09-10T10:00:00Z',
            };
            const rating = {
                id: 'rating',
                lessonId: lesson.id,
                rating: 5,
                createdAt: lesson.endTime,
                comment: `Opinia nr ${number}`,
                lesson,
                instructor: {
                    id: 'instructor',
                    userId: 'user',
                    firstName: 'Anna',
                    lastName: 'Nowak',
                    avatarUrl: null,
                },
            };

            await route.fulfill({
                json: {
                    success: true,
                    data: {
                        ratings: [rating],
                        summary: {
                            averageRating: 5,
                            totalCount: totalPages === 2 ? 21 : 1,
                        },
                        pagination: { page: number, limit: 20, totalPages },
                    },
                },
            });
        });
        await page.goto(view.path);
        const nav = page.getByRole('navigation', {
            name: view.label,
            exact: true,
        });
        const current = nav.locator('[aria-live="polite"]');
        const prev = nav.getByRole('button', { name: 'Poprzednia' });
        const next = nav.getByRole('button', { name: 'Następna' });

        await expect(current).toContainText('Strona 1 z 2');
        await expect(prev).toBeDisabled();
        await next.click();
        await expect.poll(() => requests).toEqual([1, 2]);
        await expect(prev).toBeDisabled();
        await expect(next).toBeDisabled();
        await prev.evaluate((element) =>
            (element as HTMLButtonElement).click(),
        );
        await next.evaluate((element) =>
            (element as HTMLButtonElement).click(),
        );
        pending.resolve(undefined);
        await expect(current).toContainText('Strona 2 z 2');
        await expect(prev).toBeEnabled();
        await expect(next).toBeDisabled();
        await prev.click();
        await expect(current).toContainText('Strona 1 z 2');
        await expect(next).toBeEnabled();
        expect(requests).toEqual([1, 2, 1]);
        totalPages = 1;
        await page.reload();
        await expect(page.getByText('Opinia nr 1').first()).toBeVisible();
        await expect(nav).toHaveCount(0);
    });
}
