import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { authenticateMockUser } from '../../support/mockAuth';

const school = {
    id: '123e4567-e89b-12d3-a456-426614174000',
    name: 'OSK Warszawa',
    city: 'Warszawa',
    address: null,
};
const instructorId = '123e4567-e89b-12d3-a456-426614174001';
const version = 'a'.repeat(64);

for (const role of ['MANAGER', 'INSTRUCTOR'] as const) {
    test(`rozliczenie miesiąca i pobranie CSV z widoku ${role}`, async ({
        context,
        page,
        baseURL,
    }) => {
        const profile = {
            id: instructorId,
            schoolId: school.id,
            firstName: 'Jan',
            lastName: 'Instruktor',
            email: 'instructor@example.test',
            qualifiedCourseTypes: [],
        };

        await page.setViewportSize(
            role === 'MANAGER'
                ? { width: 1280, height: 850 }
                : { width: 390, height: 844 },
        );
        await page.route(`**/api/instructors/${instructorId}`, (route) =>
            route.fulfill({ json: { success: true, data: profile } }),
        );
        const reportId = role === 'INSTRUCTOR' ? 'me' : instructorId;

        await page.route(
            `**/api/instructors/${reportId}/monthly-report?**`,
            async (route) => {
                const query = new URL(route.request().url()).searchParams;

                expect(query.get('schoolId')).toBe(school.id);
                const month = query.get('month')!;

                if (query.get('format') === 'csv') {
                    expect(query.get('reportVersion')).toBe(version);
                    await route.fulfill({
                        contentType: 'text/csv; charset=utf-8',
                        body: `\uFEFFData;Początek;Koniec;Status;Czas (min);Zaliczono (min)\r\n03.${month.slice(
                            5,
                        )}.${month.slice(
                            0,
                            4,
                        )};09:00;09:45;Zrealizowana;45;45\r\n\r\nPodsumowanie;Minuty\r\nZaliczono;45\r\n`,
                    });

                    return;
                }

                await route.fulfill({
                    json: {
                        success: true,
                        data: {
                            month,
                            instructorId,
                            schoolId: school.id,
                            schoolName: school.name,
                            instructorName: 'Jan Instruktor',
                            reportVersion: version,
                            summary: {
                                completedMinutes: 45,
                                noShowMinutes: 0,
                                cancelledMinutes: 0,
                                creditedMinutes: 45,
                            },
                            rows: [
                                {
                                    lessonId:
                                        '123e4567-e89b-12d3-a456-426614174002',
                                    startTime: `${month}-03T08:00:00Z`,
                                    endTime: `${month}-03T08:45:00Z`,
                                    status: 'COMPLETED',
                                    durationMinutes: 45,
                                    creditedMinutes: 45,
                                },
                            ],
                        },
                    },
                });
            },
        );

        if (role === 'MANAGER') {
            await authenticateMockUser(context, baseURL!, role);
            await page.goto(`/menedzer/instruktorzy/${instructorId}`);
        } else {
            await page.goto('/logowanie?redirect=/moje-lekcje');
            await page.locator('html[data-app-ready=true]').waitFor();
            await authenticateMockUser(context, baseURL!, role);
            const user = {
                id: '4',
                name: 'Jan Instruktor',
                firstName: 'Jan',
                lastName: 'Instruktor',
                email: 'instructor@example.test',
                role,
                drivingSchools: [
                    { ...school, name: 'OSK Warszawa Demo 1' },
                    {
                        ...school,
                        id: '123e4567-e89b-12d3-a456-426614174002',
                        name: 'OSK Kraków',
                    },
                ],
                defaultOskId: null,
            };

            await page.route(/\/api\/auth\/(login|me)$/, (route) =>
                route.fulfill({ json: { success: true, data: { user } } }),
            );
            await page.getByLabel('Adres e-mail').fill(user.email);
            await page
                .getByLabel('Hasło', { exact: true })
                .fill('test-password-123');
            await page.getByRole('button', { name: 'Zaloguj się' }).click();
        }

        await page.getByRole('link', { name: 'Rozliczenie miesiąca' }).click();
        await expect(
            page.getByRole('heading', { name: 'Rozliczenie miesiąca' }),
        ).toBeVisible();
        await expect(
            page.getByText('45 min', { exact: true }).first(),
        ).toBeVisible();

        if (role === 'INSTRUCTOR') {
            const selector = page.locator('#report-school');

            await expect(selector).toContainText('OSK Warszawa Demo 1');
            expect(
                await selector.evaluate(
                    (el) => el.scrollWidth <= el.clientWidth,
                ),
            ).toBeTruthy();
        }

        const downloadPromise = page.waitForEvent('download');

        await page.getByRole('button', { name: 'Pobierz CSV' }).click();
        const download = await downloadPromise;

        expect(download.suggestedFilename()).toContain(instructorId);
        const csv = await readFile((await download.path())!, 'utf8');

        expect(csv).toContain('Zrealizowana;45;45');
        expect(csv).toContain('Zaliczono;45');
    });
}
