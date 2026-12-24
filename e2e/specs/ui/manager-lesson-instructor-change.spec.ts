import { expect, test } from '@playwright/test';
import { authenticateMockUser } from '../../support/mockAuth';

const lessonId = '123e4567-e89b-42d3-a456-426614174099';
const schoolId = '123e4567-e89b-42d3-a456-426614174000';
const currentInstructorId = '123e4567-e89b-42d3-a456-426614174001';
const substituteId = '123e4567-e89b-42d3-a456-426614174002';
const busyInstructorId = '123e4567-e89b-42d3-a456-426614174003';
const vehicleId = '123e4567-e89b-42d3-a456-426614174004';
const substituteVehicleId = '123e4567-e89b-42d3-a456-426614174005';

function lessonTimes(started = false) {
    const start = new Date(
        Date.now() + (started ? -30 * 60_000 : 7 * 24 * 60 * 60_000),
    );

    if (!started) start.setUTCHours(10, 0, 0, 0);

    return {
        startTime: start.toISOString(),
        endTime: new Date(start.getTime() + 60 * 60_000).toISOString(),
    };
}

function lesson(
    times: ReturnType<typeof lessonTimes>,
    instructorId = currentInstructorId,
) {
    return {
        id: lessonId,
        courseId: 'course-1',
        courseType: { id: 'type-b', code: 'B', name: 'B' },
        schoolId,
        student: { id: 'student-1', firstName: 'Kamil', lastName: 'Kursant' },
        instructor: {
            id: instructorId,
            firstName: instructorId === substituteId ? 'Anna' : 'Jan',
            lastName: instructorId === substituteId ? 'Nowak' : 'Kowalski',
            email: 'instruktor@example.test',
        },
        vehicle: {
            id: vehicleId,
            supportedCourseTypes: [{ id: 'type-b', code: 'B', name: 'B' }],
            name: 'Toyota Yaris',
            registrationNumber: 'WA12345',
            status: 'ACTIVE',
        },
        assignedCourseInstructor: {
            id: currentInstructorId,
            name: 'Jan Kowalski',
        },
        bookingMaxDaysAhead: 30,
        lessonType: 'PRACTICE',
        status: 'SCHEDULED',
        ...times,
    };
}

async function mockLessonApis(
    page: import('@playwright/test').Page,
    started = false,
) {
    const times = lessonTimes(started);
    let currentLesson = lesson(times);
    let patchBody: Record<string, unknown> | null = null;
    let optionsRequests = 0;
    let writeCount = 0;
    const availabilityRequests: Record<string, unknown>[] = [];

    await page.route(`**/api/lessons/${lessonId}`, async (route) => {
        if (route.request().method() === 'PATCH') {
            writeCount += 1;
            patchBody = route.request().postDataJSON();
            currentLesson = lesson(
                {
                    startTime: String(patchBody?.startTime ?? times.startTime),
                    endTime: String(patchBody?.endTime ?? times.endTime),
                },
                String(patchBody?.instructorId ?? currentInstructorId),
            );

            if (patchBody?.vehicleId === substituteVehicleId) {
                currentLesson.vehicle = {
                    ...currentLesson.vehicle,
                    id: substituteVehicleId,
                    name: 'Skoda Fabia',
                    registrationNumber: 'WA23456',
                };
            }
        }

        await route.fulfill({
            json: { success: true, data: { lesson: currentLesson } },
        });
    });
    await page.route(
        `**/api/lessons/${lessonId}/instructor-options?*`,
        async (route) => {
            optionsRequests += 1;

            await route.fulfill({
                json: {
                    success: true,
                    data: {
                        instructors: [
                            {
                                id: substituteId,
                                firstName: 'Anna',
                                lastName: 'Nowak',
                                email: 'anna@example.test',
                                qualifiedCourseTypes: [{ id: 'type-1' }],
                            },
                        ],
                    },
                },
            });
        },
    );
    await page.route('**/api/instructors?*', (route) =>
        route.fulfill({
            json: {
                success: true,
                data: {
                    instructors: [
                        {
                            id: currentInstructorId,
                            firstName: 'Jan',
                            lastName: 'Kowalski',
                        },
                        {
                            id: substituteId,
                            firstName: 'Anna',
                            lastName: 'Nowak',
                        },
                        {
                            id: busyInstructorId,
                            firstName: 'Ola',
                            lastName: 'Zajęta',
                        },
                    ],
                },
            },
        }),
    );
    await page.route('**/api/vehicles?*', (route) =>
        route.fulfill({
            json: {
                success: true,
                data: {
                    vehicles: [
                        {
                            id: vehicleId,
                            supportedCourseTypes: [
                                { id: 'type-b', code: 'B', name: 'B' },
                            ],
                            name: 'Toyota Yaris',
                            registrationNumber: 'WA12345',
                            status: 'ACTIVE',
                        },
                        {
                            id: substituteVehicleId,
                            supportedCourseTypes: [
                                { id: 'type-b', code: 'B', name: 'B' },
                            ],
                            name: 'Skoda Fabia',
                            registrationNumber: 'WA23456',
                            status: 'ACTIVE',
                        },
                    ],
                },
            },
        }),
    );
    await page.route('**/api/instructors/*/availability/weekly', (route) =>
        route.fulfill({ json: { success: true, data: { weekly: [] } } }),
    );
    await page.route(
        '**/api/instructors/*/availability/exceptions?*',
        (route) =>
            route.fulfill({
                json: { success: true, data: { exceptions: [] } },
            }),
    );
    await page.route('**/api/schedule/availability-options', (route) => {
        const request = route.request().postDataJSON();

        availabilityRequests.push(request);
        const starts = [8, 9, 13, 14, 15, 16];

        return route.fulfill({
            json: {
                success: true,
                data: {
                    stepMinutes: 15,
                    policy: { minDurationMinutes: 60, maxDurationMinutes: 180 },
                    options: starts.map((hour) => ({
                        startTime: `${String(hour).padStart(2, '0')}:00`,
                        endTimes: (request.keepDuration
                            ? ['00']
                            : ['00', '30']
                        ).map(
                            (minutes) =>
                                `${String(hour + 1).padStart(2, '0')}:${minutes}`,
                        ),
                    })),
                    availableVehicleIds: [vehicleId, substituteVehicleId],
                },
            },
        });
    });
    await page.route('**/api/schedule/availability-check', (route) =>
        route.fulfill({
            json: {
                success: true,
                data: {
                    available: true,
                    issues: [],
                    policy: { minDurationMinutes: 60, maxDurationMinutes: 180 },
                },
            },
        }),
    );

    return {
        times,
        getPatchBody: () => patchBody,
        getOptionsRequests: () => optionsRequests,
        availabilityRequests,
        getWriteCount: () => writeCount,
    };
}

test('manager changes the instructor on one future practice lesson', async ({
    context,
    page,
    baseURL,
}) => {
    await authenticateMockUser(context, baseURL!, 'MANAGER');

    const mocked = await mockLessonApis(page);

    await page.goto(`/menedzer/lekcje/${lessonId}/edytuj`);
    await expect(page.locator('#lesson-instructor')).toBeEnabled();
    await expect.poll(mocked.getOptionsRequests).toBeGreaterThan(0);
    await page.locator('#lesson-instructor').click();
    await expect(page.getByRole('option', { name: 'Ola Zajęta' })).toHaveCount(
        0,
    );
    await page.getByRole('option', { name: 'Anna Nowak' }).click();
    await page.getByRole('button', { name: 'Zapisz', exact: true }).click();

    await expect.poll(mocked.getPatchBody).not.toBeNull();
    expect(mocked.getPatchBody()).toEqual({
        instructorId: substituteId,
        expectedLessonState: {
            instructorId: currentInstructorId,
            startTime: mocked.times.startTime,
            endTime: mocked.times.endTime,
            vehicleId,
        },
    });
    await expect(page.locator('#lesson-instructor')).toHaveAttribute(
        'aria-label',
        'Instruktor: Anna Nowak',
    );
});

test('manager cannot change the instructor after the lesson has started', async ({
    context,
    page,
    baseURL,
}) => {
    await authenticateMockUser(context, baseURL!, 'MANAGER');

    const mocked = await mockLessonApis(page, true);

    await page.goto(`/menedzer/lekcje/${lessonId}/edytuj`);
    await expect(page.locator('#lesson-instructor')).toBeDisabled();
    await expect(
        page.getByText(
            'Jazda już się rozpoczęła. Nie można zmienić instruktora.',
        ),
    ).toBeVisible();
    expect(mocked.getPatchBody()).toBeNull();
});

test('the lesson editor keeps a selected time local until Save and submits the edited resources and duration together', async ({
    context,
    page,
    baseURL,
}) => {
    await authenticateMockUser(context, baseURL!, 'MANAGER');
    const mocked = await mockLessonApis(page);

    await page.goto(`/menedzer/lekcje/${lessonId}/edytuj`);
    await expect.poll(mocked.getOptionsRequests).toBeGreaterThan(0);
    await page.locator('#lesson-instructor').click();
    await page.getByRole('option', { name: 'Anna Nowak' }).click();
    await page.locator('#lesson-vehicle').click();
    await page.getByRole('option', { name: /Skoda Fabia/ }).click();
    await page.getByRole('button', { name: 'Zmień termin' }).click();

    const sheet = page.getByRole('dialog');
    const slots = sheet.getByRole('button', { name: /^\d{2}:\d{2}$/ });

    await expect(slots).toHaveCount(3);
    expect(mocked.availabilityRequests).toContainEqual(
        expect.objectContaining({
            instructorId: substituteId,
            vehicleId: substituteVehicleId,
            lessonId,
            keepDuration: true,
        }),
    );
    await sheet.getByRole('button', { name: /Zmień czas trwania/ }).click();
    await sheet
        .getByRole('button', { name: /Pokaż wszystkie godziny/ })
        .click();
    await sheet.getByRole('button', { name: '14:00', exact: true }).click();
    await sheet.getByLabel('Koniec jazdy').selectOption('15:30');
    await sheet.getByRole('button', { name: 'Wybierz termin' }).click();
    await expect(sheet).toHaveCount(0);
    await expect(page.getByText(/14:00.*15:30/).last()).toBeVisible();
    expect(mocked.getWriteCount()).toBe(0);

    await page.getByRole('button', { name: 'Zapisz', exact: true }).click();
    await expect.poll(mocked.getWriteCount).toBe(1);
    const patch = mocked.getPatchBody();

    expect(patch).toMatchObject({
        instructorId: substituteId,
        vehicleId: substituteVehicleId,
        expectedLessonState: {
            instructorId: currentInstructorId,
            vehicleId,
            ...mocked.times,
        },
    });
    const start = new Date(String(patch?.startTime));
    const end = new Date(String(patch?.endTime));
    const clock = new Intl.DateTimeFormat('pl-PL', {
        timeZone: 'Europe/Warsaw',
        hour: '2-digit',
        minute: '2-digit',
    });

    expect(clock.format(start)).toBe('14:00');
    expect(clock.format(end)).toBe('15:30');
    expect(end.getTime() - start.getTime()).toBe(90 * 60_000);
});

test('closing the time drawer on mobile preserves the last applied draft and sends no PATCH', async ({
    context,
    page,
    baseURL,
}) => {
    await authenticateMockUser(context, baseURL!, 'MANAGER');
    await page.setViewportSize({ width: 390, height: 844 });
    const mocked = await mockLessonApis(page);

    await page.goto(`/menedzer/lekcje/${lessonId}/edytuj`);
    const trigger = page.getByRole('button', { name: 'Zmień termin' });
    const sheet = page.getByRole('dialog');

    await trigger.click();
    await sheet
        .getByRole('button', { name: /Pokaż wszystkie godziny/ })
        .click();
    await sheet.getByRole('button', { name: '14:00', exact: true }).click();
    await sheet.getByRole('button', { name: 'Wybierz termin' }).click();
    await expect(sheet).toHaveCount(0);
    await trigger.click();
    await sheet
        .getByRole('button', { name: /Pokaż wszystkie godziny/ })
        .click();
    await sheet.getByRole('button', { name: '15:00', exact: true }).click();
    await page.keyboard.press('Escape');
    await expect(sheet).toHaveCount(0);
    await expect(page.getByText(/14:00.*15:00/).last()).toBeVisible();
    await expect(
        page.getByRole('button', { name: 'Zapisz', exact: true }),
    ).toBeEnabled();
    expect(mocked.getWriteCount()).toBe(0);
});

for (const width of [414, 1366]) {
    test(`student cancels while manager edits the lesson at ${width}`, async ({
        page,
        browser,
        baseURL,
    }) => {
        await page.setViewportSize({ width, height: 900 });
        await authenticateMockUser(page.context(), baseURL!, 'MANAGER');
        const mocked = await mockLessonApis(page);
        const student = await browser.newPage({
            baseURL,
            timezoneId: 'Europe/Warsaw',
        });

        try {
            await authenticateMockUser(student.context(), baseURL!, 'STUDENT');
            await student.clock.install();
            const item = {
                ...lesson(mocked.times),
                kind: 'lesson',
                type: 'PRACTICE',
                studentCancellation: {
                    allowed: true,
                    noticeHours: 24,
                    deadline: new Date(
                        Date.parse(mocked.times.startTime) - 86400000,
                    ).toISOString(),
                },
            };
            let cancellations = 0;

            await student.route('**/api/schedule/me?**', (route) =>
                route.fulfill({
                    json: {
                        success: true,
                        data: { items: cancellations ? [] : [item] },
                    },
                }),
            );
            await student.route(
                `**/api/lessons/${lessonId}/cancel`,
                (route) => {
                    cancellations++;
                    item.status = 'CANCELLED';

                    return route.fulfill({
                        json: { success: true, data: { lesson: item } },
                    });
                },
            );
            await page.route(`**/api/lessons/${lessonId}`, (route) =>
                item.status === 'CANCELLED' &&
                route.request().method() === 'GET'
                    ? route.fulfill({
                          json: { success: true, data: { lesson: item } },
                      })
                    : route.fallback(),
            );
            await page.route('**/api/schedule/availability-check', (route) =>
                cancellations
                    ? route.fulfill({
                          status: 400,
                          json: {
                              message: 'Only scheduled lessons can be edited',
                          },
                      })
                    : route.fallback(),
            );
            await page.goto(`/menedzer/lekcje/${lessonId}/edytuj`);
            await page.getByRole('button', { name: 'Zmień termin' }).click();
            const sheet = page.getByRole('dialog');

            await sheet
                .getByRole('button', { name: /Pokaż wszystkie godziny/ })
                .click();
            await sheet
                .getByRole('button', { name: '14:00', exact: true })
                .click();
            await sheet.getByRole('button', { name: 'Wybierz termin' }).click();
            await student.goto('/moje-lekcje');
            await student.locator('html[data-app-ready=true]').waitFor();
            await student.getByRole('tab', { name: 'Lista' }).click();
            await student
                .getByRole('button', { name: 'Następny tydzień' })
                .click();
            await student
                .getByRole('button', { name: /Odwołaj jazdę/ })
                .click();
            await student.clock.fastForward(5100);
            await student
                .getByRole('dialog')
                .getByRole('button', { name: /Odwołaj jazdę/ })
                .click();
            await expect.poll(() => cancellations).toBe(1);
            const save = page.getByRole('button', {
                name: 'Zapisz',
                exact: true,
            });

            await save.click();
            await expect(
                page
                    .getByText('Jazda została odwołana', { exact: true })
                    .first(),
            ).toBeVisible();
            await expect(page).toHaveURL(/menedzer\/harmonogram/);
            await expect(save).toHaveCount(0);
            await expect(
                page.getByRole('button', { name: 'Anuluj rezerwację' }),
            ).toHaveCount(0);
            expect(mocked.getWriteCount()).toBe(0);
        } finally {
            await student.close();
        }
    });
}

for (const width of [1440, 390]) {
    test(`unavailable vehicle and retry at ${width}`, async ({
        context,
        page,
        baseURL,
    }) => {
        await authenticateMockUser(context, baseURL!, 'MANAGER');
        await page.setViewportSize({ width, height: 900 });
        const mocked = await mockLessonApis(page);
        let mode = 'unavailable';

        await page.route('**/api/schedule/availability-options', (r) => {
            if (
                mode === 'ok' ||
                r.request().postDataJSON().vehicleId === substituteVehicleId
            )
                return r.fallback();

            if (mode === 'network') return r.abort();

            return r.fulfill({
                status: 400,
                json: {
                    statusCode: 400,
                    statusMessage:
                        mode === 'other'
                            ? 'Invalid date'
                            : 'Vehicle is unavailable',
                    data:
                        width === 1440 && mode === 'unavailable'
                            ? { code: 'VEHICLE_UNAVAILABLE' }
                            : {},
                },
            });
        });
        await page.goto(`/menedzer/lekcje/${lessonId}/edytuj`);
        const open = page.getByRole('button', { name: 'Zmień termin' });
        const sheet = page.getByRole('dialog');
        const retry = sheet.getByRole('button', {
            name: 'Spróbuj ponownie',
        });
        const slots = sheet.getByRole('button', { name: /^\d{2}:\d{2}$/ });

        await open.click();
        await expect(sheet).toContainText('Przypisany pojazd jest niedostępny');
        await expect(sheet).toContainText('przywróć jego dostępność');
        await expect(retry).toHaveCount(0);
        await page.keyboard.press('Escape');
        await expect(sheet).toHaveCount(0);
        expect(mocked.getWriteCount()).toBe(0);
        mode = 'network';
        await open.click();
        await expect(retry).toBeVisible();
        mode = 'other';
        await Promise.all([
            page.waitForResponse(
                (r) =>
                    r.url().includes('availability-options') &&
                    r.status() === 400,
            ),
            retry.click(),
        ]);
        await expect(retry).toBeVisible();
        await expect(sheet).not.toContainText('pojazd jest niedostępny');
        mode = 'ok';
        await retry.click();
        await expect(slots).toHaveCount(3);
        await page.keyboard.press('Escape');
        await expect(sheet).toHaveCount(0);
        mode = 'unavailable';
        await page.locator('#lesson-vehicle').click();
        await page.getByRole('option', { name: /Skoda Fabia/ }).click();
        await open.click();
        await expect(slots).toHaveCount(3);
        await expect(sheet).not.toContainText('pojazd jest niedostępny');
        await page.keyboard.press('Escape');
        expect(mocked.getWriteCount()).toBe(0);
    });
}
