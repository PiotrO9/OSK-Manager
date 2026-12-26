import { expect, test } from '@playwright/test';
import { authenticateMockUser } from '../../support/mockAuth';

const eventId = '123e4567-e89b-12d3-a456-426614174099';
const instructorId = '123e4567-e89b-12d3-a456-426614174001';
const schoolId = '123e4567-e89b-12d3-a456-426614174000';
const vehicleId = '123e4567-e89b-12d3-a456-426614174002';
const event = {
    id: eventId,
    instructorId,
    type: 'DRIVE',
    startTime: '2026-08-16T08:00:00.000Z',
    endTime: '2026-08-16T09:00:00.000Z',
    vehicleId,
    capacity: 2,
    status: 'ACTIVE',
};

for (const viewport of [
    { width: 1440, height: 1000 },
    { width: 390, height: 844 },
]) {
    test(`QA-04 loads availability options and saves a changed end time at ${viewport.width}px`, async ({
        context,
        page,
        baseURL,
    }) => {
        await authenticateMockUser(context, baseURL!, 'MANAGER');
        await page.setViewportSize(viewport);
        let optionsRequests = 0;
        let patchBody: Record<string, unknown> | null = null;
        let savedEvent = event;
        let rejectStatus = true;

        await page.route(`**/api/events/${eventId}`, async (route) => {
            if (route.request().method() === 'PATCH') {
                patchBody = route.request().postDataJSON();

                if (rejectStatus && route.request().postDataJSON().status) {
                    rejectStatus = false;
                    await route.fulfill({
                        status: 404,
                        json: {
                            success: false,
                            error: 'Nie znaleziono wydarzenia',
                        },
                    });

                    return;
                }

                savedEvent = {
                    ...savedEvent,
                    ...(patchBody as Partial<typeof event>),
                };
                await route.fulfill({
                    json: { success: true, data: { event: savedEvent } },
                });

                return;
            }

            await route.fulfill({
                json: { success: true, data: { event: savedEvent } },
            });
        });
        await page.route(`**/api/instructors/${instructorId}`, (route) =>
            route.fulfill({
                json: {
                    success: true,
                    data: {
                        id: instructorId,
                        schoolId,
                        firstName: 'Anna',
                        lastName: 'Nowak',
                    },
                },
            }),
        );
        await page.route('**/api/instructors?*', (route) =>
            route.fulfill({ json: { success: true, data: [] } }),
        );
        await page.route('**/api/vehicles?*', (route) =>
            route.fulfill({ json: { success: true, data: [] } }),
        );
        await page.route('**/api/schedule/availability-options', (route) => {
            optionsRequests++;

            return route.fulfill({
                json: {
                    success: true,
                    data: {
                        stepMinutes: 15,
                        policy: {
                            minDurationMinutes: 60,
                            maxDurationMinutes: 180,
                        },
                        options: [
                            {
                                startTime: '10:00',
                                endTimes: ['11:00', '11:30'],
                            },
                        ],
                        availableVehicleIds: [vehicleId],
                    },
                },
            });
        });
        const checking = Promise.withResolvers<undefined>();

        await page.route(
            '**/api/schedule/availability-check',
            async (route) => {
                await checking.promise;

                return route.fulfill({
                    json: {
                        success: true,
                        data: {
                            available: true,
                            issues: [],
                            policy: {
                                minDurationMinutes: 60,
                                maxDurationMinutes: 180,
                            },
                        },
                    },
                });
            },
        );

        await page.goto(`/menedzer/wydarzenia/${eventId}/edytuj`);
        await expect(
            page.getByRole('heading', { name: 'Edytuj wydarzenie' }),
        ).toBeVisible();
        await expect(
            page.getByRole('button', { name: 'Godzina początku wydarzenia' }),
        ).toHaveText('10:00');
        await expect(
            page.getByRole('button', { name: 'Godzina końca wydarzenia' }),
        ).toHaveText('11:00');
        await expect.poll(() => optionsRequests).toBeGreaterThan(0);

        await page
            .getByRole('button', { name: 'Godzina końca wydarzenia' })
            .click();
        await page.locator('.time-picker-preset').getByText('30').click();
        await page.getByRole('button', { name: 'Zastosuj' }).click();
        await expect(
            page.getByRole('button', { name: 'Godzina końca wydarzenia' }),
        ).toHaveText('11:30');
        const status = page.locator('#edit-event-status');

        await expect(page.getByText(/Zmiana statusu zapisuje/)).toBeVisible();
        await status.click();
        await page.getByRole('option', { name: 'Anulowane' }).click();
        await expect(
            page.getByText(/Nie znaleziono wydarzenia/).first(),
        ).toBeVisible();
        await expect(status).toContainText('Zaplanowane');
        await expect(page.getByText('Zapisano status wydarzenia')).toHaveCount(
            0,
        );
        await status.click();
        await page.getByRole('option', { name: 'Zrealizowane' }).click();
        await expect(
            page.getByText('Zapisano status wydarzenia').first(),
        ).toBeVisible();
        expect(patchBody).toEqual({ status: 'DONE' });
        patchBody = null;
        await expect(
            page.getByRole('button', { name: 'Godzina końca wydarzenia' }),
        ).toHaveText('11:30');
        await page
            .getByRole('group', { name: 'Akcje formularza' })
            .getByRole('button', { name: 'Zapisz zmiany' })
            .click();
        await expect(
            page
                .getByRole('status')
                .filter({ hasText: 'Sprawdzanie dostępności...' }),
        ).toBeVisible();
        await expect(
            page
                .getByRole('group', { name: 'Akcje formularza' })
                .getByRole('button', { name: 'Zapisz zmiany' }),
        ).toBeDisabled();
        checking.resolve(undefined);
        await expect.poll(() => patchBody).not.toBeNull();
        expect(patchBody).toMatchObject({
            startTime: '2026-08-16T08:00:00.000Z',
            endTime: '2026-08-16T09:30:00.000Z',
        });
        await page.goto(`/menedzer/wydarzenia/${eventId}/edytuj`);
        await expect(status).toContainText('Zrealizowane');
        await status.click();
        await page.getByRole('option', { name: 'Anulowane' }).click();
        await expect.poll(() => patchBody).toEqual({ status: 'CANCELLED' });
        await page.reload();
        await expect(status).toContainText('Anulowane');
        await expect(
            page.getByRole('button', { name: 'Godzina końca wydarzenia' }),
        ).toHaveText('11:30');
    });
}

for (const width of [390, 1440]) {
    test(`theory duration shows one error and accepts correction at ${width}`, async ({
        page,
        context,
        baseURL,
    }) => {
        await authenticateMockUser(context, baseURL!, 'MANAGER');
        await page.setViewportSize({ width, height: 900 });
        const theory = {
            ...event,
            type: 'THEORY',
            vehicleId: null,
            startTime: '2026-08-16T09:00:00.000Z',
            endTime: '2026-08-16T09:45:00.000Z',
            studentUserIds: [],
        };
        const policy = { minDurationMinutes: 45, maxDurationMinutes: 90 };

        await page.route(`**/api/events/${eventId}`, (r) => {
            if (r.request().method() === 'PATCH')
                Object.assign(theory, r.request().postDataJSON());

            return r.fulfill({
                json: { success: true, data: { event: theory } },
            });
        });
        await page.route(`**/api/instructors/${instructorId}`, (r) =>
            r.fulfill({
                json: {
                    success: true,
                    data: {
                        id: instructorId,
                        schoolId,
                        firstName: 'Anna',
                        lastName: 'Nowak',
                    },
                },
            }),
        );
        await page.route('**/api/schedule/availability-options', (r) =>
            r.fulfill({
                json: {
                    success: true,
                    data: {
                        policy,
                        stepMinutes: 15,
                        options: [
                            { startTime: '10:00', endTimes: ['10:45'] },
                            { startTime: '11:00', endTimes: ['11:45'] },
                        ],
                    },
                },
            }),
        );
        await page.route('**/api/schedule/availability-check', (r) => {
            const body = JSON.stringify(r.request().postDataJSON());
            const invalid = body.includes('10:00') && body.includes('11:45');

            return r.fulfill({
                json: {
                    success: true,
                    data: {
                        policy,
                        available: !invalid,
                        issues: invalid ? [{ code: 'DURATION_TOO_LONG' }] : [],
                    },
                },
            });
        });
        const change = async (part: string) => {
            await page
                .getByRole('button', {
                    name: `Godzina ${part} wydarzenia`,
                })
                .click();
            await page
                .locator('[data-clock-option]')
                .getByText('10', { exact: true })
                .click();
            await page.getByRole('button', { name: 'Zastosuj' }).click();
            await expect(page.locator('[data-clock-option]')).toHaveCount(0);
        };

        const save = page
            .getByRole('group', { name: 'Akcje formularza' })
            .getByRole('button', { name: 'Zapisz zmiany' });
        const error = page.getByText(
            'Wybrany blok przekracza maksymalny czas szkoły.',
        );

        await page.goto(`/menedzer/wydarzenia/${eventId}/edytuj`);

        for (let i = 0; i < 2; i++) {
            await expect(
                page.getByRole('button', {
                    name: 'Godzina początku wydarzenia',
                }),
            ).toHaveText('11:00');
            await change('początku');
            await save.click();
            await expect(error).toHaveCount(1);

            if (!i) await page.reload();
        }

        await change('końca');
        await expect(error).toHaveCount(0);
        await save.click();
        await expect.poll(() => theory.endTime).toContain('08:45');
        await page.waitForURL('**/terminarz*');
        await page.goto(`/menedzer/wydarzenia/${eventId}/edytuj`);
        await expect(
            page.getByRole('button', { name: 'Godzina końca wydarzenia' }),
        ).toHaveText('10:45');
    });
}

for (const width of [390, 1440]) {
    test(`missing course explanation at ${width}px`, async ({
        page,
        context,
        baseURL,
    }) => {
        await authenticateMockUser(context, baseURL!, 'MANAGER');
        await page.setViewportSize({ width, height: 900 });
        let courseId: string | null = null;

        await page.route(`**/api/events/${eventId}`, (route) =>
            route.fulfill({
                json: {
                    success: true,
                    data: {
                        event: {
                            ...event,
                            type: 'THEORY',
                            vehicleId: null,
                            courseId,
                            studentUserIds: [],
                        },
                    },
                },
            }),
        );
        await page.route('**/api/events/*/students', (route) =>
            route.fulfill({
                json: { success: true, data: { studentUserIds: [] } },
            }),
        );
        await page.goto(`/menedzer/wydarzenia/${eventId}/edytuj`);
        const message = page.getByText(
            'Do tych zajęć nie przypisano kursu, dlatego lista kursantów jest niedostępna.',
            { exact: true },
        );

        await expect(message).toBeVisible();
        expect(
            await message.evaluate(
                (el) =>
                    el.scrollWidth <= el.clientWidth &&
                    el.scrollHeight <= el.clientHeight,
            ),
        ).toBe(true);
        courseId = schoolId;
        const eligible = page.waitForRequest(
            '**/api/events/*/eligible-students*',
        );

        await page.reload();
        await eligible;
        await expect(page.getByText('Kurs:', { exact: true })).toBeVisible();
        await expect(message).toHaveCount(0);
    });
}
