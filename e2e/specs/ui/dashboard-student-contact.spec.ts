import { expect, test, type Page } from '@playwright/test';
import { authenticateMockUser } from '../../support/mockAuth';

const lesson = {
    id: '55f00249-bdeb-4e88-86d7-618ffbbee08e',
    kind: 'lesson',
    type: 'PRACTICE',
    status: 'SCHEDULED',
    startTime: '2026-07-13T12:00:00Z',
    endTime: '2026-07-13T13:00:00Z',
    student: { id: '1', firstName: 'Kamil', lastName: 'Kursant' },
    instructor: { id: '4', firstName: 'Jan', lastName: 'Instruktor' },
};
const contactPath = `**/api/lessons/${lesson.id}/student-contact`;
const callLabel = 'Zadzwoń do kursanta';

async function mockSchedule(page: Page, item = lesson) {
    await page.clock.setFixedTime(new Date('2026-07-13T11:00:00Z'));
    await page.route('**/api/schedule/me?*', (route) =>
        route.fulfill({ json: { success: true, data: { items: [item] } } }),
    );
}

test.describe('OSK-11 kontakt z karty zajęć', () => {
    test('instruktor może wybrać właściwy numer dotykiem i klawiaturą', async ({
        baseURL,
        context,
        page,
    }) => {
        await authenticateMockUser(context, baseURL!, 'INSTRUCTOR');
        await mockSchedule(page);
        await page.setViewportSize({ width: 375, height: 812 });
        await page.route(contactPath, (route) =>
            route.fulfill({
                json: { success: true, data: { phone: '+44 7700 900123' } },
            }),
        );
        await page.goto('/');
        const card = page.getByRole('region', { name: 'Najbliższe zajęcia' });
        const call = card.getByRole('link', { name: callLabel });

        await expect(card).toContainText('Kamil Kursant');
        await expect(call).toHaveAttribute('href', 'tel:+447700900123');
        await card.getByRole('link', { name: 'Wszystkie' }).focus();
        await page.keyboard.press('Tab');
        await expect(call).toBeFocused();
        await call.tap({ trial: true });
    });

    for (const scenario of [
        {
            name: 'brak numeru',
            status: 200,
            json: { success: true, data: { phone: null } },
        },
        { name: 'utrata dostępu', status: 403, json: { success: false } },
    ]) {
        test(`pozostawia kartę bez telefonu: ${scenario.name}`, async ({
            baseURL,
            context,
            page,
        }) => {
            await authenticateMockUser(context, baseURL!, 'INSTRUCTOR');
            await mockSchedule(page);
            await page.route(contactPath, (route) =>
                route.fulfill({ status: scenario.status, json: scenario.json }),
            );
            const response = page.waitForResponse(contactPath);

            await page.goto('/');
            await response;
            const card = page.getByRole('region', {
                name: 'Najbliższe zajęcia',
            });

            await expect(card).toContainText('Kamil Kursant');
            await expect(card).toContainText('14:00–15:00');
            await expect(
                card.getByRole('link', { name: callLabel }),
            ).toHaveCount(0);
        });
    }

    for (const [role, type, kind] of [
        ['STUDENT', 'PRACTICE', 'lesson'],
        ['INSTRUCTOR', 'THEORY', 'lesson'],
        ['INSTRUCTOR', 'PRACTICE', 'instructor_event'],
    ] as const) {
        test(`pomija akcję i odczyt kontaktu dla ${role}, ${type}, ${kind}`, async ({
            baseURL,
            context,
            page,
        }) => {
            await authenticateMockUser(context, baseURL!, role);
            await mockSchedule(page, { ...lesson, type, kind });
            let contactRequests = 0;

            await page.route('**/api/lessons/*/student-contact', (route) => {
                contactRequests++;

                return route.fulfill({
                    json: { success: true, data: { phone: '+447700900123' } },
                });
            });
            await page.goto('/');
            const card = page.getByRole('region', {
                name: 'Najbliższe zajęcia',
            });

            await expect(card).toContainText('14:00–15:00');
            await expect(
                card.getByRole('link', { name: callLabel }),
            ).toHaveCount(0);
            expect(contactRequests).toBe(0);
        });
    }

    test.use({ hasTouch: true });
});
