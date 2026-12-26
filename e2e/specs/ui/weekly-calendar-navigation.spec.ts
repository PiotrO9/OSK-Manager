import { expect, test } from '@playwright/test';
import { authenticateMockUser } from '../../support/mockAuth';

const instructor = '123e4567-e89b-12d3-a456-426614174001';
const school = { id: 'school', name: 'OSK', isDefault: true };
const envelope = (data: unknown) => ({ json: { success: true, data } });

for (const calendar of [
    {
        name: 'school schedule',
        url: '/menedzer/harmonogram?view=week&date=2026-12-07',
        endpoint: '**/api/driving-schools/*/schedule?*',
    },
    {
        name: 'school availability',
        url: '/',
        endpoint: '**/api/driving-schools/*/availability/slots?*',
    },
    {
        name: 'instructor availability',
        url: `/menedzer/instruktorzy/${instructor}/dostepnosc`,
        endpoint: '**/api/instructors/*/availability/slots?*',
    },
    {
        name: 'student booking',
        url: '/rezerwuj-jazde',
        endpoint: '**/api/driving-schools/*/availability/slots?*',
    },
]) {
    test(`${calendar.name}: pointer, Enter and Space move exactly one week`, async ({
        page,
        context,
        baseURL,
    }) => {
        const student = calendar.name === 'student booking';

        await authenticateMockUser(
            context,
            baseURL!,
            student ? 'STUDENT' : 'MANAGER',
        );
        await page.clock.setFixedTime(new Date('2026-12-07T12:00:00Z'));
        await page.route('**/api/driving-schools', (route) =>
            route.fulfill(envelope([school])),
        );
        await page.route('**/api/driving-schools/default', (route) =>
            route.fulfill(envelope(school)),
        );
        await page.route('**/api/me/courses', (route) =>
            route.fulfill(
                envelope([
                    {
                        id: 'course',
                        schoolId: school.id,
                        name: 'Kurs B',
                        type: 'PRACTICAL',
                        status: 'ACTIVE',
                        totalHours: 30,
                        remainingBookableMinutes: 120,
                    },
                ]),
            ),
        );
        const requested: string[] = [];

        await page.route(calendar.endpoint, (route) => {
            requested.push(
                new URL(route.request().url()).searchParams.get('dateFrom')!,
            );

            return route.fulfill(
                envelope({
                    items: [],
                    instructors: [],
                    failedInstructorIds: [],
                    slots: [],
                    total: 0,
                }),
            );
        });
        await page.goto(calendar.url);
        const toolbar = student
            ? page.getByRole('group', { name: 'Przejdź między tygodniami' })
            : page;
        const previous = toolbar.getByRole('button', {
            name: /^Poprzedni tydzie[ńn]$/,
        });
        const next = toolbar.getByRole('button', {
            name: /^Nast[eę]pny tydzie[ńn]$/,
        });

        await expect(next).toBeEnabled();
        await expect(previous).toBeVisible();
        await expect.poll(() => requested.at(-1)).toBe('2026-12-07');

        if (
            calendar.name === 'school schedule' ||
            calendar.name === 'instructor availability'
        ) {
            await expect(page.getByText(/^7\s*–\s*13 grudnia$/)).toBeVisible();
            await previous.click();
            await expect(
                page.getByText('30 listopada – 6 grudnia', { exact: true }),
            ).toBeVisible();
            await expect.poll(() => requested.at(-1)).toBe('2026-11-30');
            await next.click();
            await expect.poll(() => requested.at(-1)).toBe('2026-12-07');
        }

        if (student) {
            await expect(previous).toBeDisabled();
            await previous.evaluate((element) =>
                (element as HTMLButtonElement).click(),
            );
        }

        const before = requested.length;

        await next.click();
        await expect
            .poll(() => requested.slice(before))
            .toEqual(['2026-12-14']);
        await expect(previous).toBeEnabled();
        await previous.press('Enter');
        await expect
            .poll(() => requested.slice(before))
            .toEqual(['2026-12-14', '2026-12-07']);
        await expect(next).toBeEnabled();
        await next.press('Space');
        await expect
            .poll(() => requested.slice(before))
            .toEqual(['2026-12-14', '2026-12-07', '2026-12-14']);
    });
}

for (const role of ['STUDENT', 'MANAGER'] as const) {
    test(`${role} can select either of two touching lesson slots`, async ({
        page,
        context,
        baseURL,
    }) => {
        await authenticateMockUser(context, baseURL!, role);
        await page.clock.setFixedTime(new Date('2026-12-07T06:00:00Z'));
        await page.route('**/api/me/courses', (route) =>
            route.fulfill(
                envelope([
                    {
                        id: 'course',
                        schoolId: school.id,
                        name: 'Kurs B',
                        type: 'PRACTICAL',
                        status: 'ACTIVE',
                        totalHours: 30,
                        remainingBookableMinutes: 120,
                    },
                ]),
            ),
        );
        await page.route(`**/api/instructors/${instructor}`, (route) =>
            route.fulfill(
                envelope({
                    id: instructor,
                    schoolId: school.id,
                    firstName: 'Anna',
                    lastName: 'Nowak',
                }),
            ),
        );
        await page.route('**/api/courses?*', (route) =>
            route.fulfill(envelope([])),
        );
        await page.route('**/api/vehicles?*', (route) =>
            route.fulfill(envelope([])),
        );
        await page.route('**/api/lessons/booking-options?*', (route) =>
            route.fulfill(
                envelope({
                    items: [],
                    total: 0,
                    page: 1,
                    limit: 20,
                    totalPages: 0,
                }),
            ),
        );
        const slots = [
            ['10:00', '11:00'],
            ['11:00', '12:00'],
        ].map(([startTime, endTime]) => ({
            date: '2026-12-08',
            startTime,
            endTime,
            instructorId: instructor,
            instructorFirstName: 'Anna',
            instructorLastName: 'Nowak',
        }));

        await page.route('**/availability/slots?*', (route) =>
            route.fulfill(envelope({ slots, total: slots.length })),
        );
        const student = role === 'STUDENT';

        await page.goto(
            student
                ? '/rezerwuj-jazde'
                : `/menedzer/instruktorzy/${instructor}/wolne-terminy`,
        );

        for (const slot of slots) {
            const name = student
                ? new RegExp(
                      `Zarezerwuj termin .* ${slot.startTime}–${slot.endTime}, instruktor Anna Nowak`,
                  )
                : `Zarezerwuj jazdę ${slot.date}, ${slot.startTime} do ${slot.endTime}`;

            await page.getByRole('button', { name }).click();
            const dialog = page.getByRole('dialog', {
                name: student
                    ? 'Potwierdź rezerwację jazdy'
                    : 'Rezerwuj lekcję',
            });

            await expect(dialog).toContainText(
                new RegExp(`${slot.startTime}\\s*–\\s*${slot.endTime}`),
            );
            await dialog
                .getByRole('button', { name: 'Anuluj', exact: true })
                .click();
        }
    });
}

test('po konflikcie 409 kursant wraca do wyboru bez ponowienia rezerwacji zajętego terminu', async ({
    page,
    context,
    baseURL,
}) => {
    await authenticateMockUser(context, baseURL!, 'STUDENT');
    await page.clock.setFixedTime(new Date('2026-12-07T06:00:00Z'));
    const slot = {
        date: '2026-12-08',
        startTime: '10:00',
        endTime: '11:00',
        instructorId: instructor,
        instructorFirstName: 'Anna',
        instructorLastName: 'Nowak',
    };

    await page.route('**/api/me/courses', (route) =>
        route.fulfill(
            envelope([
                {
                    id: 'course',
                    schoolId: school.id,
                    name: 'Kurs B',
                    type: 'PRACTICAL',
                    status: 'ACTIVE',
                    totalHours: 30,
                    remainingBookableMinutes: 120,
                },
            ]),
        ),
    );
    let bookings = 0;
    let refreshed = false;

    await page.route('**/availability/slots?*', (route) => {
        if (bookings > 0) refreshed = true;

        const slots = bookings ? [] : [slot];

        return route.fulfill(envelope({ slots, total: slots.length }));
    });
    await page.route('**/api/schedule/availability-check', (route) =>
        route.fulfill(
            envelope({
                available: bookings === 0,
                issues: bookings
                    ? [{ code: 'INSTRUCTOR_BUSY', field: 'instructorId' }]
                    : [],
                policy: { minDurationMinutes: 60, maxDurationMinutes: 180 },
            }),
        ),
    );
    await page.route('**/api/lessons/me', (route) => {
        expect(route.request().method()).toBe('POST');
        bookings++;

        return route.fulfill({
            status: 409,
            json: { success: false, message: 'Termin zajęty' },
        });
    });
    await page.goto('/rezerwuj-jazde');
    await page.locator('html[data-app-ready=true]').waitFor();
    const availableSlot = page.getByRole('button', {
        name: /Zarezerwuj termin .*10:00–11:00/,
    });

    await availableSlot.click();
    const dialog = page.getByRole('dialog');
    const confirm = dialog.getByRole('button', {
        name: 'Zarezerwuj jazdę',
        exact: true,
    });

    await confirm.click();
    await expect.poll(() => refreshed).toBe(true);
    await expect(confirm).toHaveCount(0);
    await dialog
        .getByRole('button', {
            name: 'Wybierz inny termin',
        })
        .click();
    await expect(dialog).toBeHidden();
    await expect(availableSlot).toHaveCount(0);
    expect(bookings).toBe(1);
});

for (const role of ['MANAGER', 'STUDENT', 'INSTRUCTOR'] as const) {
    for (const width of [390, 1366]) {
        test(`week picker ${role} ${width}`, async ({
            page,
            context,
            baseURL,
        }) => {
            await page.setViewportSize({ width, height: 900 });
            await authenticateMockUser(context, baseURL!, role);
            await page.clock.setFixedTime(new Date('2026-12-14T12:00:00Z'));
            await page.route('**/api/driving-schools', (route) =>
                route.fulfill(envelope([school])),
            );
            await page.route('**/api/driving-schools/default', (route) =>
                route.fulfill(envelope(school)),
            );
            await page.route('**/api/me/courses', (route) =>
                route.fulfill(
                    envelope([
                        {
                            id: 'course',
                            schoolId: school.id,
                            name: 'Kurs B',
                            type: 'PRACTICAL',
                            status: 'ACTIVE',
                            totalHours: 30,
                            remainingBookableMinutes: 120,
                        },
                    ]),
                ),
            );
            await page.route(
                /\/api\/.*(schedule|availability\/slots)/,
                (route) =>
                    route.fulfill(
                        envelope({
                            items: [],
                            instructors: [],
                            failedInstructorIds: [],
                            slots: [],
                            total: 0,
                        }),
                    ),
            );

            if (role === 'STUDENT') {
                await page.route('**/availability/slots?*', (route) => {
                    const params = new URL(route.request().url()).searchParams;
                    const date = params.get('dateFrom');

                    return route.fulfill(
                        envelope({
                            slots: [
                                {
                                    date,
                                    startTime: '10:00',
                                    endTime: '11:00',
                                    instructorId: instructor,
                                    instructorFirstName: 'Anna',
                                    instructorLastName: date,
                                },
                            ],
                            total: 1,
                        }),
                    );
                });
            }

            await page.goto(
                role === 'MANAGER'
                    ? '/menedzer/harmonogram?view=week&date=2026-12-14'
                    : role === 'STUDENT'
                      ? '/rezerwuj-jazde'
                      : '/moje-lekcje',
            );
            await page.locator('html[data-app-ready=true]').waitFor();

            if (role === 'INSTRUCTOR')
                await page.locator('#my-schedule-calendar-tab').click();

            const move = async (name: string) =>
                page
                    .getByRole('toolbar')
                    .getByRole('button', { name, exact: true })
                    .click({ timeout: 5000 });
            const check = async (month: string, monday: string) => {
                const open = page.getByRole('button', {
                    name: /Wybierz tydzień/,
                });

                await open.click({ timeout: 5000 });
                await expect(
                    page.locator('[data-slot=calendar-heading]'),
                ).toHaveText(month);
                const selected = page.locator(
                    '[data-slot=calendar-cell-trigger][data-selected]',
                );

                await expect(selected).toHaveCount(7);
                await expect(selected.first()).toHaveText(monday);
                await page.keyboard.press('Escape');
                await expect(selected).toHaveCount(0);
            };

            for (let i = 0; i < 4; i++) await move('Następny tydzień');

            await check('styczeń 2027', '11');

            if (role === 'STUDENT') {
                const selectDay = async (day: string) => {
                    await page
                        .getByRole('button', { name: /Wybierz tydzień/ })
                        .click();
                    const cell = page.locator(`[data-value="2027-01-${day}"]`);

                    await cell.click();
                    await expect(cell).toBeHidden();
                };

                await selectDay('05');
                await expect(
                    page.getByText(/^4\s*–\s*10 stycznia$/),
                ).toBeVisible();
                await expect(
                    page.getByRole('button', { name: /Anna 2027-01-04/ }),
                ).toBeVisible();
                await check('styczeń 2027', '4');
                await selectDay('12');
                await expect(
                    page.getByRole('button', { name: /Anna 2027-01-11/ }),
                ).toBeVisible();
                await expect(
                    page.getByText('Kurs B', { exact: true }).first(),
                ).toBeVisible();
            }

            await check('styczeń 2027', '11');
            await move('Poprzedni tydzień');
            await move('Poprzedni tydzień');
            await check('grudzień 2026', '28');
        });
    }
}

for (const width of [390, 1440]) {
    test(`instructor weekly header labels and navigation at ${width}`, async ({
        page,
        context,
        baseURL,
    }) => {
        await authenticateMockUser(context, baseURL!, 'MANAGER');
        await page.setViewportSize({ width, height: 900 });
        await page.clock.setFixedTime(new Date('2026-12-07T12:00:00Z'));
        await page.route('**/api/instructors/*/availability/slots?*', (route) =>
            route.fulfill(envelope({ items: [], slots: [], total: 0 })),
        );
        const loaded = page.waitForResponse(
            '**/api/instructors/*/availability/slots?*',
        );

        await page.goto(`/menedzer/instruktorzy/${instructor}/dostepnosc`);
        await loaded;

        if (width < 768) {
            const tab = page.getByRole('tab', { name: 'Wolne terminy' });

            await expect(async () => {
                await tab.click();
                await expect(tab).toHaveAttribute('aria-selected', 'true', {
                    timeout: 500,
                });
            }).toPass({ timeout: 6000 });
        }

        const header = page.getByRole('toolbar', {
            name: 'Nawigacja tygodnia kalendarza slotów',
        });
        const prev = header.getByRole('button', {
            name: 'Poprzedni tydzień',
            exact: true,
        });
        const next = header.getByRole('button', {
            name: 'Następny tydzień',
            exact: true,
        });

        await expect(prev).toHaveText('Poprzedni');
        await expect(next).toHaveText('Następny');
        await next.click();
        await expect(header).toContainText(/14\s*–\s*20 grudnia/);
        await prev.click();
        await expect(header).toContainText(/7\s*–\s*13 grudnia/);
    });
}
