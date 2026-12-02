import { expect, test } from '@playwright/test';
import { authenticateMockUser } from '../../support/mockAuth';

const dashboardSections = {
    payments: {
        endpoint: '**/api/me/payments',
        card: /Do opłacenia/,
        recovered: /150,50\s*zł/,
        empty: /Brak zaległości|\b0\s*zł/,
    },
    courses: {
        endpoint: '**/api/me/courses',
        card: /Postęp kursu/,
        recovered: /Kurs audytowy/,
        empty: /Brak aktywnego kursu|\b0%/,
    },
    schedule: {
        endpoint: '**/api/schedule/me?*',
        card: /Najbliższe 14 dni/,
        recovered: /1\s*Zaplanowane zajęcia/i,
        empty: /0\s*Zaplanowane zajęcia/i,
    },
};

for (const [section, failed] of Object.entries(dashboardSections)) {
    test(`pulpit kursanta pokazuje awarię i odzyskuje dane: ${section}`, async ({
        baseURL,
        context,
        page,
    }) => {
        await authenticateMockUser(context, baseURL!, 'STUDENT');
        const tomorrow = Date.now() + 86_400_000;
        const data = {
            courses: [
                {
                    id: 'course',
                    schoolId: 'school',
                    name: 'Kurs audytowy',
                    type: 'PRACTICAL',
                    status: 'ACTIVE',
                    progress: 50,
                    totalHours: 20,
                },
            ],
            payments: {
                payments: [],
                summary: {
                    unpaidAmount: '150.50',
                    overdueCount: 1,
                    currency: 'PLN',
                },
            },
            schedule: {
                items: [
                    {
                        id: 'lesson',
                        type: 'PRACTICAL',
                        status: 'PLANNED',
                        startTime: new Date(tomorrow).toISOString(),
                        endTime: new Date(tomorrow + 3_600_000).toISOString(),
                    },
                ],
            },
        };

        let unavailable = true;

        for (const [name, payload] of Object.entries(data)) {
            const { endpoint } = dashboardSections[name as keyof typeof data];

            await page.route(endpoint, (route) =>
                name === section && unavailable
                    ? route.fulfill({ status: 503, json: { success: false } })
                    : route.fulfill({ json: { success: true, data: payload } }),
            );
        }

        await page.goto('/');
        await page.locator('html[data-app-ready="true"]').waitFor();
        const retry = page.getByRole('button', { name: /Odśwież|Ponów/ });

        await expect(retry).toBeVisible();

        const card = page.getByRole('link', { name: failed.card });

        await expect(card).toBeVisible();
        await expect(card).toContainText(/niedostępne/i);
        await expect(card).not.toContainText(failed.empty);

        for (const other of Object.values(dashboardSections)) {
            if (other !== failed) {
                await expect(
                    page.getByRole('link', { name: other.card }),
                ).toContainText(other.recovered);
            }
        }

        const nextLesson = page.getByRole('region', {
            name: 'Najbliższe zajęcia',
        });

        if (section === 'schedule') {
            await expect(nextLesson).toContainText(/niedostępne/i);
            await expect(nextLesson).not.toContainText(
                'Brak zaplanowanych zajęć',
            );
        }

        unavailable = false;
        await retry.click();
        await expect(card).toContainText(failed.recovered);
        await expect(nextLesson).toContainText('Jazda praktyczna');
        await expect(retry).toBeHidden();
    });
}
