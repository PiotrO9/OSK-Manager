import { test, expect } from '@playwright/test';
import { authenticateMockUser } from '../../support/mockAuth';

for (const width of [390, 1440]) {
    test(`theory participant count after refresh ${width}`, async ({
        page,
        context,
        baseURL,
    }) => {
        await authenticateMockUser(context, baseURL!, 'STUDENT');
        await page.setViewportSize({ width, height: 900 });
        let participantCount = 1;

        await page.route('**/api/schedule/me?*', (route) => {
            const date = new URL(route.request().url()).searchParams.get(
                'dateFrom',
            );

            return route.fulfill({
                json: {
                    success: true,
                    data: {
                        items: [
                            {
                                id: 'theory',
                                kind: 'instructor_event',
                                type: 'THEORY',
                                status: 'ACTIVE',
                                startTime: `${date}T10:00:00Z`,
                                endTime: `${date}T10:45:00Z`,
                                instructor: {
                                    id: 'teacher',
                                    firstName: 'Julia',
                                    lastName: 'Nowak',
                                },
                                participantCount,
                            },
                        ],
                    },
                },
            });
        });
        await page.goto('/moje-lekcje');

        for (const [count, label] of [
            [1, '1 uczestnik'],
            [2, '2 uczestników'],
            [5, '5 uczestników'],
        ] as const) {
            participantCount = count;

            if (count !== 1) await page.reload();

            if (width >= 768)
                await expect(
                    page.getByRole('tab', { name: 'Kalendarz' }),
                ).toHaveAttribute('aria-selected', 'true');

            await page.getByRole('tab', { name: 'Lista' }).click();
            await page
                .getByRole('button', { name: 'Następny tydzień' })
                .click();
            await expect(
                page.getByText(label, { exact: true }).first(),
            ).toBeVisible();
        }
    });
}
