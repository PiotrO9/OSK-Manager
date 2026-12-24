import { expect, test } from '@playwright/test';
import { authenticateMockUser } from '../../support/mockAuth';

for (const width of [1440, 390]) {
    test(`profile reviews ${width}`, async ({ context, page, baseURL }) => {
        await authenticateMockUser(context, baseURL!, 'MANAGER');
        await page.setViewportSize({ width, height: 900 });
        const schoolId = '123e4567-e89b-12d3-a456-426614174000';
        const instructors = ['Anna', 'Jan'].map((firstName, i) => ({
            id: `123e4567-e89b-12d3-a456-42661417401${i}`,
            userId: `user${i}`,
            schoolId,
            firstName,
            lastName: 'Nowak',
            email: 'a@example.org',
            qualifiedCourseTypes: [],
        }));

        await page.route('**/api/driving-schools', (r) =>
            r.fulfill({
                json: {
                    success: true,
                    data: [
                        { id: 'other', name: 'Domyślna', isDefault: true },
                        { id: schoolId, name: 'OSK B' },
                    ],
                },
            }),
        );
        await page.route('**/api/instructors?*', (r) =>
            r.fulfill({ json: { success: true, data: instructors } }),
        );
        const ids: (string | null)[] = [];

        await page.route('**/api/ratings?*', (r) => {
            const params = new URL(r.request().url()).searchParams;
            const id = params.get('instructorId');

            ids.push(id);
            const instructor = instructors.find((i) => i.id === id);
            const rating = id === instructors[0]!.id ? 4 : 5;
            const lesson = {
                id: 'lesson',
                startTime: '2026-09-10T09:00:00Z',
                endTime: '2026-09-10T10:00:00Z',
            };
            const ratings =
                params.get('period') === 'all'
                    ? [
                          {
                              id: 'rating',
                              lessonId: lesson.id,
                              lesson,
                              rating,
                              createdAt: lesson.endTime,
                              comment: `Ocena ${rating}`,
                              instructor,
                          },
                      ]
                    : [];

            return r.fulfill({
                json: {
                    success: true,
                    data: {
                        ratings,
                        summary: {
                            averageRating: ratings.length ? rating : null,
                            totalCount: ratings.length,
                        },
                        pagination: { page: 1, limit: 20, totalPages: 1 },
                    },
                },
            });
        });

        for (const [i, person] of instructors.entries()) {
            ids.length = 0;
            await page.route(`**/api/instructors/${person.id}`, (r) =>
                r.fulfill({ json: { success: true, data: person } }),
            );
            await page.goto(`/menedzer/instruktorzy/${person.id}`);
            await page
                .locator('main a[href*="opinie"]')
                .first()
                .click({ timeout: 20000 });
            const filter = page.locator('#ratings-instructor-filter');

            await expect(filter).toContainText(person.firstName);
            await expect(page.getByText(/Brak opinii/).first()).toBeVisible();
            expect(ids).toEqual([person.id]);
            await page.locator('#ratings-period-filter').click();
            await page
                .getByRole('option', { name: 'Wszystkie', exact: true })
                .click();
            await expect(
                page.getByText(`Ocena ${4 + i}`, { exact: true }).first(),
            ).toBeVisible();
            expect(ids).toEqual([person.id, person.id]);
            await filter.click();
            await page
                .getByRole('option', { name: 'Wszyscy instruktorzy' })
                .click();
            await expect.poll(() => ids.at(-1)).toBeNull();
        }
    });
}
