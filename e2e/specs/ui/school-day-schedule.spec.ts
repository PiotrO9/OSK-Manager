import { expect, test, type Page } from '@playwright/test';
import { authenticateMockUser } from '../../support/mockAuth';

const schoolId = '90000000-0000-4000-8000-000000000001';
const date = '2026-07-13';
const route = `/menedzer/harmonogram?schoolId=${schoolId}&view=day&date=${date}`;
const anna = {
    id: '90000000-0000-4000-8000-000000000002',
    firstName: 'Anna',
    lastName: 'Nowak',
};
const jan = {
    id: '90000000-0000-4000-8000-000000000003',
    firstName: 'Jan',
    lastName: 'Kowalski',
};
const student = {
    firstName: 'Kamil',
    lastName: 'Kursant',
    userId: '90000000-0000-4000-8000-000000000004',
};
const vehicleId = '90000000-0000-4000-8000-000000000005';
const courseId = '90000000-0000-4000-8000-000000000006';
const courseType = {
    id: '90000000-0000-4000-8000-000000000007',
    name: 'B',
    code: 'B',
};
const slotName = '15:00–16:00 · Jan Kowalski';

function lesson(instructor: typeof jan, studentName: string) {
    return {
        id: `lesson-${instructor.id}`,
        instructor,
        student: {
            id: student.userId,
            firstName: studentName,
            lastName: 'Kursant',
        },
        kind: 'lesson',
        type: 'PRACTICE',
        status: 'SCHEDULED',
        startTime: `${date}T13:00:00.000Z`,
        endTime: `${date}T14:00:00.000Z`,
    };
}

async function mockDay(page: Page, conflict = false) {
    let occupied = false;
    let submitted: Record<string, unknown> | undefined;
    let scheduleReads = 0;
    let slotReads = 0;
    const bookingFilters: {
        studentUserId: string | null;
        courseId: string | null;
    }[] = [];

    await page.route('**/api/driving-schools', (request) =>
        request.fulfill({
            json: {
                success: true,
                data: [
                    { id: 'other', name: 'Szkoła domyślna', isDefault: true },
                    { id: schoolId, name: 'Szkoła jazdy' },
                ],
            },
        }),
    );
    await page.clock.install({ time: new Date('2026-07-12T22:10:00Z') });
    await page.route('**/api/driving-schools/*/schedule?*', (request) => {
        scheduleReads++;
        const items = [lesson(anna, 'Ewa')];

        if (occupied) items.push(lesson(jan, conflict ? 'Ola' : 'Kamil'));

        return request.fulfill({
            json: {
                success: true,
                data: {
                    items,
                    instructors: [
                        anna,
                        jan,
                        { id: 'empty', firstName: 'Adam', lastName: 'Lis' },
                        {
                            id: 'off',
                            firstName: 'Ewa',
                            lastName: 'Kot',
                            absence: 'day_off',
                        },
                    ],
                    failedInstructorIds: [],
                },
            },
        });
    });
    await page.route(
        '**/api/driving-schools/*/availability/slots?*',
        (request) => {
            slotReads++;
            const query = new URL(request.request().url()).searchParams;
            const slots =
                !occupied &&
                query.get('dateFrom') === date &&
                query.get('dateTo') === date
                    ? [
                          {
                              instructorId: jan.id,
                              instructorFirstName: jan.firstName,
                              instructorLastName: jan.lastName,
                              startTime: '15:00',
                              endTime: '16:00',
                              ...(query.get('includeVehicleConflicts') ===
                              'true'
                                  ? { availability: 'available' }
                                  : {}),
                              date,
                          },
                      ]
                    : [];

            return request.fulfill({
                json: { success: true, data: { slots, total: slots.length } },
            });
        },
    );
    await page.route('**/api/lessons/booking-options?*', (request) => {
        const query = new URL(request.request().url()).searchParams;

        expect(query.get('schoolId')).toBe(schoolId);
        expect(query.get('instructorIds')).toBe(jan.id);

        bookingFilters.push({
            studentUserId: query.get('studentUserId'),
            courseId: query.get('courseId'),
        });

        return request.fulfill({
            json: {
                success: true,
                data: {
                    items: [
                        {
                            ...student,
                            email: 'student@example.test',
                            courses: [
                                {
                                    id: courseId,
                                    name: 'Kurs praktyczny B',
                                    category: 'B',
                                    courseTypeId: courseType.id,
                                    status: 'ACTIVE',
                                    kind: 'PRACTICAL',
                                },
                            ],
                        },
                    ],
                    totalPages: 1,
                    page: 1,
                    limit: 20,
                    total: 1,
                },
            },
        });
    });
    await page.route('**/api/vehicles?*', (request) =>
        request.fulfill({
            json: {
                success: true,
                data: {
                    vehicles: [
                        {
                            id: vehicleId,
                            name: 'Toyota Yaris',
                            registrationNumber: 'WAT123',
                            supportedCourseTypes: [courseType],
                            status: 'ACTIVE',
                            schoolId,
                        },
                    ],
                },
            },
        }),
    );
    await page.route('**/api/schedule/availability-check', (request) =>
        request.fulfill({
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
    await page.route('**/api/lessons', (request) => {
        expect(request.request().method()).toBe('POST');
        submitted = request.request().postDataJSON();
        occupied = true;

        return request.fulfill(
            conflict
                ? {
                      status: 409,
                      json: { success: false, message: 'Termin zajęty' },
                  }
                : {
                      status: 201,
                      json: {
                          success: true,
                          data: {
                              lesson: {
                                  ...submitted,
                                  id: 'lesson-new',
                                  status: 'SCHEDULED',
                              },
                          },
                      },
                  },
        );
    });

    return {
        submission: () => submitted,
        reads: () => ({ scheduleReads, slotReads }),
        bookingFilters,
    };
}

async function submitBooking(page: Page) {
    const dialog = page.getByRole('dialog', { name: 'Rezerwuj lekcję' });

    await expect(dialog).toContainText('Jan Kowalski');
    await expect(dialog).toContainText(
        'poniedziałek, 13 lipca 2026, 15:00–16:00',
    );
    await dialog.locator('#lesson-booking-student-search').fill('Kamil');
    await dialog.getByRole('option', { name: /Kamil Kursant/ }).click();
    await dialog.locator('#lesson-booking-course').click();
    await page.getByRole('option', { name: /Kurs praktyczny B/ }).click();
    await dialog.locator('#lesson-booking-vehicle').click();
    await page.getByRole('option', { name: /Toyota Yaris/ }).click();
    await expect(
        dialog.getByRole('status').filter({ hasText: 'Termin jest dostępny.' }),
    ).toBeVisible();
    await dialog.getByRole('button', { name: 'Zarezerwuj lekcję' }).click();
}

test.use({ timezoneId: 'Europe/London' });

const historicalCourseId = '90000000-0000-4000-8000-000000000009';
const studentCardPath = `/menedzer/kursanci/${student.userId}`;

async function mockStudentCard(
    page: Page,
    hasBooking: () => boolean,
    failPayments = false,
    finishedMinutes?: number,
) {
    await page.route(`**/api/students/${student.userId}`, (route) =>
        route.fulfill({
            json: {
                success: true,
                data: {
                    ...student,
                    id: 'student-profile',
                    schoolId,
                    email: 'student@example.test',
                    notes: null,
                    pkkNumber: null,
                    courses: [
                        {
                            id: historicalCourseId,
                            name: 'Poprzedni kurs',
                            status:
                                finishedMinutes === undefined
                                    ? 'COMPLETED'
                                    : 'FINISHED',
                            category: 'B',
                        },
                        {
                            id: courseId,
                            name: 'Kurs praktyczny B',
                            status: 'ACTIVE',
                            category: 'B',
                        },
                    ],
                },
            },
        }),
    );
    await page.route(
        `**/api/students/${student.userId}/courses/*/practice-summary`,
        (route) => {
            const historical = route
                .request()
                .url()
                .includes(historicalCourseId);
            const scheduledMinutes = historical ? 0 : hasBooking() ? 420 : 360;
            const completedMinutes = historical
                ? (finishedMinutes ?? 1800)
                : 720;
            const totalMinutes =
                historical && finishedMinutes !== undefined ? 960 : 1800;

            return route.fulfill({
                json: {
                    success: true,
                    data: {
                        courseId: historical ? historicalCourseId : courseId,
                        totalMinutes,
                        planningDuration: {
                            defaultMinutes: 60,
                            minMinutes: 60,
                            maxMinutes: 120,
                        },
                        completedMinutes,
                        scheduledMinutes,
                        pendingSettlementMinutes: 0,
                        remainingMinutes:
                            totalMinutes - scheduledMinutes - completedMinutes,
                        canBook: !historical,
                    },
                },
            });
        },
    );
    await page.route(
        `**/api/students/${student.userId}/payments?view=summary`,
        (route) =>
            route.fulfill(
                failPayments
                    ? {
                          status: 500,
                          json: {
                              success: false,
                              message: 'Płatności niedostępne',
                          },
                      }
                    : {
                          json: {
                              success: true,
                              data: {
                                  summary: {
                                      currency: 'PLN',
                                      paidAmount: '0',
                                      unpaidAmount: '0',
                                      overdueAmount: '0',
                                      overdueCount: 0,
                                      nextDueDate: null,
                                      schoolOverdue: [
                                          { amount: '0.00', currency: 'PLN' },
                                      ],
                                  },
                              },
                          },
                      },
            ),
    );
}

test('OSK-6: po udanym zapisie można pozostać w grafiku i wrócić do drugiego kursu', async ({
    page,
}) => {
    const state = await mockDay(page);

    await mockStudentCard(page, () => Boolean(state.submission()));
    await page.goto(studentCardPath);
    await page.locator('html[data-app-ready="true"]').waitFor();
    const header = page.getByRole('region', { name: 'Bilans kursanta' });
    const plan = header.getByRole('button', { name: 'Zaplanuj jazdy' });
    const value = (label: string) =>
        header
            .getByText(label, { exact: true })
            .locator('xpath=following-sibling::dd[1]');

    await expect(value('Zrealizowane')).toHaveText('30 h');
    await expect(plan).toBeDisabled();
    await header.getByRole('combobox').click();
    await page.getByRole('option', { name: 'Kurs praktyczny B' }).click();
    await expect(value('Zrealizowane')).toHaveText('12 h');
    await expect(value('Zaplanowane')).toHaveText('6 h');
    await expect(
        header.locator('strong').filter({ hasText: /^12 h$/ }),
    ).toBeVisible();
    await expect(value('Zaległość kursanta w tej szkole')).toHaveText(/0\s*zł/);
    await plan.click();
    await expect(page).toHaveURL(/\/menedzer\/harmonogram$/);
    const slot = page.getByRole('button', { name: slotName });

    await slot.click();
    const dialog = page.getByRole('dialog', { name: 'Rezerwuj lekcję' });

    await expect(dialog).toContainText('Kurs praktyczny B');
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await slot.click();
    await expect(dialog).toContainText('Kamil Kursant');
    await dialog.locator('#lesson-booking-vehicle').click();
    await page.getByRole('option', { name: /Toyota Yaris/ }).click();
    await dialog.getByRole('button', { name: 'Zarezerwuj lekcję' }).click();
    const planning = page.getByRole('region', { name: 'Planowanie jazd' });

    await expect(planning).toContainText('Zapisano jazdę');
    await expect(planning).toContainText('11 h');
    await expect(
        page.getByRole('button', { name: /Przenieś jazdę/ }),
    ).toHaveCount(0);
    await planning.getByRole('button', { name: 'Wróć do kartoteki' }).click();
    await expect(page).toHaveURL(new RegExp(`${studentCardPath}$`));
    expect(state.submission()).toMatchObject({
        courseId,
        studentId: student.userId,
    });
    expect(state.bookingFilters).toEqual([
        { studentUserId: student.userId, courseId },
        { studentUserId: student.userId, courseId },
    ]);
    await expect(header.getByRole('combobox')).toHaveText('Kurs praktyczny B');
    await expect(value('Zrealizowane')).toHaveText('12 h');
    await expect(value('Zaplanowane')).toHaveText('7 h');
    await expect(
        header.locator('strong').filter({ hasText: /^11 h$/ }),
    ).toBeVisible();
    await expect(value('Zaległość kursanta w tej szkole')).toHaveText(/0\s*zł/);
});

test('OSK-12: po błędzie pobierania płatności bilans jazd nadal działa', async ({
    page,
}) => {
    await mockStudentCard(page, () => false, true);
    await page.goto(studentCardPath);
    await page.locator('html[data-app-ready="true"]').waitFor();
    const header = page.getByRole('region', { name: 'Bilans kursanta' });

    await expect(header).toContainText('Nie udało się wczytać płatności.');
    await expect(header).not.toContainText(/0\s*zł/);
    await expect(header).toContainText('30 h');
});

test('OSK-6: powrót przed zapisem zachowuje kurs, a zwykły grafik ma pełny formularz', async ({
    page,
}) => {
    const state = await mockDay(page);

    await mockStudentCard(page, () => false);
    await page.goto(studentCardPath);
    await page.locator('html[data-app-ready="true"]').waitFor();
    const header = page.getByRole('region', { name: 'Bilans kursanta' });

    await header.getByRole('combobox').click();
    await page.getByRole('option', { name: 'Kurs praktyczny B' }).click();
    await header.getByRole('button', { name: 'Zaplanuj jazdy' }).click();
    await page.getByRole('button', { name: 'Wróć do kartoteki' }).click();
    await expect(header.getByRole('combobox')).toHaveText('Kurs praktyczny B');
    expect(state.submission()).toBeUndefined();
    await page.goto(route);
    await page.getByRole('button', { name: slotName }).click();
    const dialog = page.getByRole('dialog', { name: 'Rezerwuj lekcję' });

    await expect(
        dialog.locator('#lesson-booking-student-search'),
    ).toBeEnabled();
    await expect(dialog.locator('#lesson-booking-student-search')).toHaveValue(
        '',
    );
    await expect(dialog.locator('#lesson-booking-course')).toHaveCount(0);
    await expect
        .poll(() => state.bookingFilters)
        .toEqual([{ studentUserId: null, courseId: null }]);
});

const planningSlots = [
    { date, startTime: '15:00', endTime: '16:30' },
    { date: '2026-07-15', startTime: '09:00', endTime: '10:00' },
    { date: '2026-07-20', startTime: '11:30', endTime: '12:30' },
] as const;

type PlanningSlot = (typeof planningSlots)[number];

function planningSlotMinutes(slot: PlanningSlot) {
    const start = Date.parse(`${slot.date}T${slot.startTime}:00Z`);
    const end = Date.parse(`${slot.date}T${slot.endTime}:00Z`);

    return (end - start) / 60_000;
}

async function mockPlanning(page: Page, defaultMinutes = 60, minMinutes = 60) {
    const day = await mockDay(page);

    await mockStudentCard(page, () => false);
    const saved: { startTime: string; endTime: string }[] = [];
    const attempts: unknown[] = [];
    let conflict = false;
    let failSummary = false;
    const target = { studentUserId: student.userId, courseId };

    await page.route(
        '**/api/driving-schools/*/availability/slots?*',
        (route) => {
            const query = new URL(route.request().url()).searchParams;

            expect(query.get('studentUserId')).toBe(target.studentUserId);
            expect(query.get('courseId')).toBe(courseId);
            const slots = planningSlots
                .filter(
                    (slot) =>
                        slot.date === query.get('dateFrom') &&
                        planningSlotMinutes(slot) ===
                            Number(query.get('slotDurationMinutes')) &&
                        !saved.some((lesson) =>
                            lesson.startTime.startsWith(slot.date),
                        ),
                )
                .map((slot) => ({
                    ...slot,
                    availability: 'available',
                    instructorId: jan.id,
                    instructorFirstName: jan.firstName,
                    instructorLastName: jan.lastName,
                }));

            return route.fulfill({
                json: { success: true, data: { slots, total: slots.length } },
            });
        },
    );
    await page.route(
        `**/api/students/${student.userId}/courses/${courseId}/practice-summary`,
        (route) => {
            if (failSummary)
                return route.fulfill({
                    status: 503,
                    json: { success: false, message: 'Bilans niedostępny' },
                });

            const scheduledMinutes = saved.reduce(
                (sum, row) =>
                    sum +
                    (Date.parse(row.endTime) - Date.parse(row.startTime)) /
                        60_000,
                0,
            );

            return route.fulfill({
                json: {
                    success: true,
                    data: {
                        courseId,
                        totalMinutes: 600,
                        planningDuration: {
                            defaultMinutes,
                            minMinutes,
                            maxMinutes: 120,
                        },
                        completedMinutes: 0,
                        scheduledMinutes,
                        pendingSettlementMinutes: 0,
                        remainingMinutes: 600 - scheduledMinutes,
                        canBook: true,
                    },
                },
            });
        },
    );
    await page.route('**/api/lessons', (route) => {
        const body = route.request().postDataJSON();

        expect(body).toMatchObject({
            courseId,
            studentId: student.userId,
            vehicleId,
            instructorId: jan.id,
        });
        attempts.push(body);

        if (conflict)
            return route.fulfill({
                status: 409,
                json: { success: false, message: 'Termin został zajęty' },
            });

        saved.push({ startTime: body.startTime, endTime: body.endTime });

        return route.fulfill({
            status: 201,
            json: {
                success: true,
                data: {
                    lesson: {
                        ...body,
                        id: `planned-${saved.length}`,
                        status: 'SCHEDULED',
                    },
                },
            },
        });
    });

    return {
        saved,
        attempts,
        bookingFilters: day.bookingFilters,
        target,
        conflictNext: () => {
            conflict = true;
        },
        failSummary: (shouldFail: boolean) => {
            failSummary = shouldFail;
        },
    };
}

async function openPlanning(page: Page) {
    await page.goto(studentCardPath);
    await page.locator('html[data-app-ready="true"]').waitFor();
    const card = page.getByRole('region', { name: 'Bilans kursanta' });

    await card.getByRole('combobox').click();
    await page.getByRole('option', { name: 'Kurs praktyczny B' }).click();
    await card.getByRole('button', { name: 'Zaplanuj jazdy' }).click();
    await expect(page).toHaveURL(/\/menedzer\/harmonogram$/);
    const planning = page.getByRole('region', { name: 'Planowanie jazd' });

    await expect(planning).toContainText('Kamil Kursant');
    await expect(planning).toContainText('Kurs praktyczny B');
    await expect(planning).toContainText('10 h');

    return planning;
}

async function reserveTargetSlot(page: Page, slot: PlanningSlot) {
    await page
        .getByRole('combobox', { name: 'Czas jazdy' })
        .selectOption(String(planningSlotMinutes(slot)));

    if (slot.date !== date) {
        await page
            .getByRole('button', { name: 'Wybierz dzień w kalendarzu' })
            .click();
        await page.locator(`[data-value="${slot.date}"]`).click();
    }

    await page
        .getByRole('button', {
            name: `${slot.startTime}–${slot.endTime} · Jan Kowalski`,
        })
        .click();
    const dialog = page.getByRole('dialog', { name: 'Rezerwuj lekcję' });

    await expect(dialog).toContainText('Kamil Kursant');
    await expect(dialog).toContainText('Kurs praktyczny B');
    await dialog.locator('#lesson-booking-vehicle').click();
    await page.getByRole('option', { name: /Toyota Yaris/ }).click();
    await dialog.getByRole('button', { name: 'Zarezerwuj lekcję' }).click();
}

for (const viewport of ['desktop', 'mobile'] as const) {
    test(`OSK-6: trzy nieregularne jazdy i zaktualizowane saldo drugiego kursu (${viewport})`, async ({
        page,
    }) => {
        if (viewport === 'mobile')
            await page.setViewportSize({ width: 390, height: 844 });

        const state = await mockPlanning(page);
        const planning = await openPlanning(page);
        const balances = ['8 h 30 min', '7 h 30 min', '6 h 30 min'] as const;

        for (const [index, slot] of planningSlots.entries()) {
            await reserveTargetSlot(page, slot);
            await expect(page.getByRole('dialog')).toHaveCount(0);
            await expect(planning.getByText(/Zapisano jazdę/)).toBeInViewport();
            await expect(planning).toContainText(slot.startTime);
            await expect(planning).toContainText(slot.endTime);
            await expect(planning).toContainText(balances[index]!);
            await expect(
                page.getByRole('button', {
                    name: `${slot.startTime}–${slot.endTime} · Jan Kowalski`,
                }),
            ).toHaveCount(0);
        }

        expect(state.attempts).toHaveLength(3);
        expect(state.bookingFilters).toEqual(
            planningSlots.map(() => state.target),
        );
        await planning
            .getByRole('button', { name: 'Wróć do kartoteki' })
            .click();
        await expect(page).toHaveURL(new RegExp(`${studentCardPath}$`));
        const card = page.getByRole('region', { name: 'Bilans kursanta' });

        await expect(card.getByRole('combobox')).toHaveText(
            'Kurs praktyczny B',
        );
        await expect(card).toContainText('6 h 30 min');
    });
}

test('OSK-6: konflikt drugiego terminu zachowuje pierwszą rezerwację', async ({
    page,
}) => {
    const state = await mockPlanning(page);
    const planning = await openPlanning(page);

    await reserveTargetSlot(page, planningSlots[0]);
    await expect(planning).toContainText('8 h 30 min');
    state.conflictNext();
    await reserveTargetSlot(page, planningSlots[1]);
    await expect(page.getByText('Termin został zajęty').first()).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(planning).toContainText('16:30');
    await planning.getByRole('button', { name: 'Wróć do kartoteki' }).click();
    await expect(
        page.getByRole('region', { name: 'Bilans kursanta' }),
    ).toContainText('8 h 30 min');
    expect(state.saved).toHaveLength(1);
    expect(state.attempts).toHaveLength(2);
});

test('OSK-6: po udanym zapisie ponowienie bilansu wysyła tylko odczyt', async ({
    page,
}) => {
    const state = await mockPlanning(page);
    const planning = await openPlanning(page);

    state.failSummary(true);
    await reserveTargetSlot(page, planningSlots[0]);
    await expect(planning).toContainText('Zapisano jazdę');
    const retry = planning.getByRole('button', { name: 'Odśwież bilans' });

    await expect(retry).toBeVisible();
    state.failSummary(false);
    await retry.click();
    await expect(planning).toContainText('8 h 30 min');
    expect(state.attempts).toHaveLength(1);
});

test('OSK-6: utrata odpowiedzi na zapis pozwala ponowić wyłącznie odczyt', async ({
    page,
}) => {
    const state = await mockPlanning(page);
    const planning = await openPlanning(page);
    let attempts = 0;

    await page.route('**/api/lessons', async (route) => {
        attempts++;
        const body = route.request().postDataJSON();

        // Serwer zapisał jazdę, a odpowiedź zaginęła w drodze do przeglądarki.
        state.saved.push({ startTime: body.startTime, endTime: body.endTime });
        await route.abort('connectionreset');
    });
    await reserveTargetSlot(page, planningSlots[0]);
    await expect(planning.getByRole('alert')).toBeInViewport();
    await expect(planning).toContainText('Nie udało się potwierdzić zapisu');
    await expect(planning).not.toContainText('Zapisano jazdę');
    await planning.getByRole('button', { name: 'Odśwież grafik' }).click();
    await expect(planning).toContainText('8 h 30 min');
    await expect(planning).not.toContainText('Zapisano jazdę');
    await expect(
        page.getByRole('button', { name: '15:00–16:30 · Jan Kowalski' }),
    ).toHaveCount(0);
    expect(attempts).toBe(1);
});

for (const { width, conflict } of [
    { width: 390, conflict: false },
    { width: 1440, conflict: false },
    { width: 1440, conflict: true },
]) {
    test.describe(`OSK-7: ${conflict ? 'konflikt auta' : 'zapis jazdy'} (${width}px)`, () => {
        const mobile = width === 390;

        test.use({ hasTouch: mobile, viewport: { width, height: 900 } });
        test('zmiana z 90 na 60 minut', async ({ page }) => {
            const state = await mockPlanning(page, 90);

            await page.route(
                '**/api/driving-schools/*/availability/slots?*',
                (route) => {
                    const query = new URL(route.request().url()).searchParams;

                    expect(query.get('studentUserId')).toBe(student.userId);
                    expect(query.get('courseId')).toBe(courseId);
                    expect(query.get('includeVehicleConflicts')).toBe('true');
                    const minutes = query.get('slotDurationMinutes');

                    expect(['60', '90']).toContain(minutes);
                    const blocked =
                        minutes === '90' ||
                        (conflict && state.attempts.length > 0);
                    const slot = {
                        instructorId: jan.id,
                        instructorFirstName: jan.firstName,
                        instructorLastName: jan.lastName,
                        date,
                        startTime: '10:00',
                        endTime: minutes === '90' ? '11:30' : '11:00',
                        ...(blocked
                            ? {
                                  availability: 'blocked',
                                  reasonCode: 'NO_VEHICLE_FOR_FULL_SLOT',
                              }
                            : { availability: 'available' }),
                    };
                    const slots = state.saved.length ? [] : [slot];

                    return route.fulfill({
                        json: {
                            success: true,
                            data: { slots, total: slots.length },
                        },
                    });
                },
            );

            const planning = await openPlanning(page);
            const duration = planning.getByRole('combobox', {
                name: 'Czas jazdy',
            });
            const reason = page
                .getByText('Brak auta kat. B na pełne 90 min', { exact: false })
                .filter({ visible: true });

            await expect(duration).toHaveValue('90');
            await expect(reason).toBeVisible();

            if (mobile) await reason.tap();
            else await reason.click();

            const blockedGroup = page.getByRole('group', {
                name: /10:00–11:30.*Jan Kowalski.*Brak auta kat\. B/,
            });

            await blockedGroup.focus();
            await expect(blockedGroup).toBeFocused();
            await page.keyboard.press('Enter');
            await expect(page.getByRole('dialog')).toHaveCount(0);
            await expect(
                page.getByRole('button', { name: /10:00–11:30/ }),
            ).toHaveCount(0);
            await duration.selectOption('60');
            const available = page.getByRole('button', {
                name: '10:00–11:00 · Jan Kowalski',
            });

            await expect(available).toBeVisible();
            await expect(reason).toHaveCount(0);

            if (mobile) await available.tap();
            else {
                await available.focus();
                await page.keyboard.press('Enter');
            }

            const dialog = page.getByRole('dialog', {
                name: 'Rezerwuj lekcję',
            });

            await expect(dialog).toContainText('10:00–11:00');
            await dialog.locator('#lesson-booking-vehicle').click();
            await page.getByRole('option', { name: /Toyota Yaris/ }).click();

            if (conflict) state.conflictNext();

            await dialog
                .getByRole('button', { name: 'Zarezerwuj lekcję' })
                .click();

            if (conflict) {
                await expect(dialog).toContainText('Termin został zajęty');
                await page.keyboard.press('Escape');
                await expect(
                    page
                        .getByText('Brak auta kat. B na pełne 60 min', {
                            exact: false,
                        })
                        .filter({ visible: true }),
                ).toBeVisible();
                await expect(available).toHaveCount(0);
                expect(state.saved).toHaveLength(0);
                expect(state.attempts).toHaveLength(1);

                return;
            }

            await expect(planning).toContainText('Zapisano jazdę');
            expect(state.saved).toHaveLength(1);
            expect(Date.parse(state.saved[0]!.startTime)).toBe(
                Date.parse(`${date}T08:00:00Z`),
            );
            expect(Date.parse(state.saved[0]!.endTime)).toBe(
                Date.parse(`${date}T09:00:00Z`),
            );
        });
    });
}

test.beforeEach(async ({ context, baseURL }) => {
    await authenticateMockUser(context, baseURL!, 'MANAGER');
});

test('OSK-8: szkielet grafiku czeka na dane szkoły i instruktorów', async ({
    page,
}) => {
    await mockDay(page);
    let releaseSchools!: () => void;
    let releaseSchedule!: () => void;
    const schoolsGate = new Promise<void>((resolve) => {
        releaseSchools = resolve;
    });
    const scheduleGate = new Promise<void>((resolve) => {
        releaseSchedule = resolve;
    });

    await page.route('**/api/driving-schools', async (route) => {
        await schoolsGate;
        await route.fallback();
    });
    await page.route('**/api/driving-schools/*/schedule?*', async (route) => {
        await scheduleGate;
        await route.fallback();
    });
    await page.goto(route, { waitUntil: 'domcontentloaded' });
    const loading = page.getByRole('status', {
        name: 'Ładowanie dziennego grafiku',
    });

    try {
        await expect(
            loading.locator('[data-slot="skeleton"]:visible').first(),
        ).toBeVisible();
        releaseSchools();
        await expect(
            page
                .getByRole('region', { name: 'Dzienny grafik instruktorów' })
                .getByRole('status'),
        ).toBeVisible();
        await page.setViewportSize({ width: 390, height: 844 });
        await expect(
            loading.locator('[data-slot="skeleton"]:visible'),
        ).toHaveCount(8);
    } finally {
        releaseSchools();
        releaseSchedule();
    }

    await expect(page.getByRole('button', { name: slotName })).toBeVisible();
    await expect(loading).toHaveCount(0);
});

test('a failed column leaves other bookings available and a short vehicle conflict fully readable', async ({
    page,
}) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await mockPlanning(page, 15, 15);
    await page.route('**/api/driving-schools/*/schedule?*', (request) =>
        request.fulfill({
            json: {
                success: true,
                data: {
                    items: [],
                    instructors: [anna, jan],
                    failedInstructorIds: [anna.id],
                },
            },
        }),
    );
    await page.route(
        '**/api/driving-schools/*/availability/slots?*',
        (request) => {
            const common = {
                instructorId: jan.id,
                instructorFirstName: jan.firstName,
                instructorLastName: jan.lastName,
                date,
            };
            const slots = [
                {
                    ...common,
                    availability: 'blocked',
                    reasonCode: 'NO_VEHICLE_FOR_FULL_SLOT',
                    startTime: '10:00',
                    endTime: '10:15',
                },
                {
                    ...common,
                    availability: 'available',
                    startTime: '11:00',
                    endTime: '11:15',
                },
            ];

            return request.fulfill({
                json: { success: true, data: { slots, total: slots.length } },
            });
        },
    );
    await openPlanning(page);
    await expect(
        page.getByRole('region', { name: 'Grafik: Anna Nowak' }),
    ).toContainText('Nie udało się pobrać grafiku.');
    const healthy = page.getByRole('region', { name: 'Grafik: Jan Kowalski' });
    const block = healthy.getByRole('group', {
        name: /10:00–10:15.*Brak auta kat\. B/,
    });
    const reason = block.getByText('Brak auta kat. B na pełne 15 min');

    await expect(reason).toBeVisible();
    const reasonBox = (await reason.boundingBox())!;
    const blockBox = (await block.boundingBox())!;

    expect(reasonBox.y + reasonBox.height).toBeLessThanOrEqual(
        blockBox.y + blockBox.height + 1,
    );
    expect(reasonBox.x + reasonBox.width).toBeLessThanOrEqual(
        blockBox.x + blockBox.width + 1,
    );
    await healthy
        .getByRole('button', { name: '11:00–11:15 · Jan Kowalski' })
        .click();
    const booking = page.getByRole('dialog', { name: 'Rezerwuj lekcję' });

    await expect(booking).toContainText('Jan Kowalski');
    await expect(booking).toContainText('11:00–11:15');
});

test('OSK-8: osobne kolumny i odświeżenie grafiku po zapisie jazdy', async ({
    page,
}) => {
    const state = await mockDay(page);

    await page.goto(route);
    await page.locator('html[data-app-ready="true"]').waitFor();
    const annaColumn = page.getByRole('region', { name: 'Grafik: Anna Nowak' });
    const janColumn = page.getByRole('region', {
        name: 'Grafik: Jan Kowalski',
    });

    const emptyColumn = page.getByRole('region', { name: 'Grafik: Adam Lis' });
    const offColumn = page.getByRole('region', { name: 'Grafik: Ewa Kot' });

    await expect(emptyColumn).toContainText(
        'Brak zaplanowanych zajęć w tym dniu.',
    );
    await expect(offColumn).toContainText('Dzień wolny');
    await expect(offColumn).toHaveClass(/bg-muted/);
    await expect(emptyColumn).not.toHaveClass(/bg-muted/);
    await expect(annaColumn).toContainText('Ewa Kursant');
    const slot = janColumn.getByRole('button', { name: slotName });

    const busyTime = annaColumn.getByText('15:00–16:00', { exact: true });

    await expect(busyTime).toBeVisible();
    const [busyBox, freeBox] = await Promise.all([
        busyTime.boundingBox(),
        slot.getByText('15:00–16:00', { exact: true }).boundingBox(),
    ]);

    expect(Math.abs(busyBox!.y - freeBox!.y)).toBeLessThan(3);
    expect(busyBox!.x).not.toBe(freeBox!.x);
    await slot.click();
    const before = state.reads();

    await submitBooking(page);
    await expect(janColumn).toContainText('Kamil Kursant');
    await expect(slot).toHaveCount(0);
    expect(state.submission()).toMatchObject({
        courseId,
        vehicleId,
        instructorId: jan.id,
        studentId: student.userId,
        startTime: `${date}T13:00:00.000Z`,
        endTime: `${date}T14:00:00.000Z`,
    });
    expect(state.reads().scheduleReads).toBeGreaterThan(before.scheduleReads);
    expect(state.reads().slotReads).toBeGreaterThan(before.slotReads);
});

test('OSK-8: mobilny wybór i odświeżenie po konflikcie', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    const state = await mockDay(page, true);

    await page.goto(route);
    await page.locator('html[data-app-ready="true"]').waitFor();
    const slot = page.getByRole('button', { name: slotName });

    await expect(slot).toBeVisible();
    expect(
        await page.evaluate(
            () => document.documentElement.scrollWidth <= window.innerWidth,
        ),
    ).toBe(true);
    await slot.focus();
    await page.keyboard.press('Enter');
    const before = state.reads();

    await submitBooking(page);
    await expect.poll(state.submission).toBeTruthy();
    await expect(page.getByText(/zajęty/i).first()).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(slot).not.toBeVisible();
    await expect
        .poll(() => state.reads().slotReads)
        .toBeGreaterThan(before.slotReads);
});

test('OSK-8: polska data, dzień/tydzień, odświeżenie i czysty adres', async ({
    page,
}) => {
    await mockDay(page);
    await page.goto(route);
    await page.locator('html[data-app-ready="true"]').waitFor();
    const toolbar = page.getByRole('toolbar', {
        name: 'Nawigacja dnia kalendarza',
    });

    await expect(page).toHaveURL(/\/menedzer\/harmonogram$/);
    const historyLength = await page.evaluate(() => history.length);

    await expect(toolbar).toContainText('13 lipca 2026');
    await toolbar
        .getByRole('button', { name: 'Wybierz dzień w kalendarzu' })
        .click();
    await page.locator('[data-value="2026-07-14"]').click();
    await expect(toolbar).toContainText('14 lipca 2026');
    await expect(page.locator('[data-value="2026-07-14"]')).not.toBeVisible();
    await toolbar.getByRole('button', { name: 'Poprzedni dzień' }).click();
    await expect(toolbar).toContainText('13 lipca 2026');
    await toolbar.getByRole('button', { name: 'Następny dzień' }).click();
    await expect(toolbar).toContainText('14 lipca 2026');
    await expect(page).toHaveURL(/\/menedzer\/harmonogram$/);
    await page.reload();
    await page.locator('html[data-app-ready="true"]').waitFor();
    await expect(toolbar).toContainText('14 lipca 2026');
    await expect(page).toHaveURL(/\/menedzer\/harmonogram$/);
    const selector = page.getByRole('radiogroup', {
        name: 'Widok harmonogramu',
    });
    const day = selector.getByRole('radio', { name: 'Dzień', exact: true });
    const week = selector.getByRole('radio', { name: 'Tydzień' });

    await expect(day).toBeChecked();
    await week.click();
    await expect(week).toBeChecked();
    await expect(
        page.getByRole('grid', { name: /Harmonogram lekcji/ }),
    ).toBeVisible();
    const weekToolbar = page.getByRole('toolbar', {
        name: 'Nawigacja tygodnia harmonogramu lekcji',
    });

    const card = page
        .locator('[data-slot="card"]')
        .filter({ has: weekToolbar });
    const cardBounds = await card.boundingBox();
    const toolbarBounds = await weekToolbar.boundingBox();

    expect(cardBounds).toBeTruthy();
    expect(toolbarBounds).toBeTruthy();
    expect(toolbarBounds!.y - cardBounds!.y).toBeCloseTo(17, 0);
    expect(toolbarBounds!.x - cardBounds!.x).toBeCloseTo(21, 0);
    const bottomInset = await card.evaluate((element) => {
        const gridFrame = element.querySelector(
            '[data-slot="card-content"]',
        )!.lastElementChild!;

        return (
            element.getBoundingClientRect().bottom -
            element.clientTop -
            gridFrame.getBoundingClientRect().bottom
        );
    });

    expect(bottomInset).toBeCloseTo(16, 0);

    await weekToolbar
        .getByRole('button', {
            name: 'Wybierz tydzień w kalendarzu',
            exact: false,
        })
        .click();
    await page.locator('[data-value="2026-07-22"]').click();
    await expect(weekToolbar).toContainText(/20\s*–\s*26/);
    await weekToolbar
        .getByRole('button', { name: 'Poprzedni tydzień' })
        .click();
    await expect(weekToolbar).toContainText(/13\s*–\s*19/);
    await week.press('ArrowLeft');
    await expect(day).toBeChecked();
    await expect(toolbar).toContainText('14 lipca 2026');
    await expect(page).toHaveURL(/\/menedzer\/harmonogram$/);
    await page.getByRole('button', { name: 'Dzisiaj', exact: true }).click();
    await expect(toolbar).toContainText('13 lipca 2026');

    await expect(page).not.toHaveURL(/schoolId=/);
    await expect(page.locator('#schedule-school')).toContainText(
        'Szkoła jazdy',
    );
    await page.locator('#schedule-school').click();
    await page.getByRole('option', { name: /Szkoła domyślna/ }).click();
    await expect(page).not.toHaveURL(/schoolId=/);
    await page.reload();
    await expect(page.locator('#schedule-school')).toContainText(
        'Szkoła domyślna',
    );
    expect(await page.evaluate(() => history.length)).toBe(historyLength);
});

for (const scenario of [
    {
        name: 'pusty pakiet',
        total: 0,
        completed: 0,
        planned: 0,
        pending: 0,
        remaining: 0,
        arcs: [],
    },
    {
        name: 'przekroczony pakiet',
        total: 60,
        completed: 90,
        planned: 0,
        pending: 0,
        remaining: 0,
        arcs: [100],
    },
    {
        name: 'jazda 90 min i czas do rozliczenia',
        total: 1800,
        completed: 75,
        planned: 90,
        pending: 45,
        remaining: 1590,
        arcs: [75 / 18, 5, 2.5],
    },
]) {
    test(`OSK-12: półpierścień – ${scenario.name}`, async ({ page }) => {
        await mockStudentCard(page, () => false);
        await page.route('**/practice-summary', (route) =>
            route.fulfill({
                json: {
                    success: true,
                    data: {
                        courseId: historicalCourseId,
                        totalMinutes: scenario.total,
                        completedMinutes: scenario.completed,
                        scheduledMinutes: scenario.planned,
                        pendingSettlementMinutes: scenario.pending,
                        remainingMinutes: scenario.remaining,
                        canBook: false,
                    },
                },
            }),
        );
        await page.setViewportSize({ width: 390, height: 844 });
        await page.emulateMedia({ colorScheme: 'dark' });
        await page.goto(studentCardPath);
        const header = page.getByRole('region', { name: 'Bilans kursanta' });
        const paths = header.locator('svg path[stroke-dasharray]');

        await expect(
            header.getByText('do zaplanowania', { exact: true }),
        ).toBeVisible();
        await expect(paths).toHaveCount(scenario.arcs.length);

        for (const [index, length] of scenario.arcs.entries()) {
            expect(
                parseFloat(
                    (await paths.nth(index).getAttribute('stroke-dasharray'))!,
                ),
            ).toBeCloseTo(length);
        }

        await expect(
            header.getByText('Do rozliczenia', { exact: true }),
        ).toHaveCount(scenario.pending ? 1 : 0);

        if (scenario.pending) {
            await expect(
                header.locator('strong').filter({ hasText: '26 h 30 min' }),
            ).toBeVisible();
            await expect(
                header.getByText('45 min', { exact: true }),
            ).toBeVisible();
        }

        expect(
            await header.evaluate((el) => el.scrollWidth <= el.clientWidth),
        ).toBe(true);
    });
}

test('OSK-15: nieobecność zajmuje 90 minut pakietu bez zwiększania godzin wyjeżdżonych', async ({
    page,
}) => {
    await mockStudentCard(page, () => false);
    await page.route('**/practice-summary', (route) =>
        route.fulfill({
            json: {
                success: true,
                data: {
                    courseId: historicalCourseId,
                    canBook: false,
                    totalMinutes: 300,
                    completedMinutes: 0,
                    scheduledMinutes: 0,
                    pendingSettlementMinutes: 0,
                    noShowMinutes: 90,
                    remainingMinutes: 210,
                },
            },
        }),
    );
    await page.goto(studentCardPath);
    const card = page.getByRole('region', { name: 'Bilans kursanta' });

    await expect(card.getByText('3 h 30 min', { exact: true })).toBeVisible();
    await expect(
        card
            .locator('dl > div')
            .filter({ hasText: 'Nieobecności' })
            .locator('dd'),
    ).toHaveText('1 h 30 min');
    await expect(
        card
            .locator('dl > div')
            .filter({ hasText: 'Zrealizowane' })
            .locator('dd'),
    ).toHaveText('0 h');
    await expect(card.getByText('Do rozliczenia', { exact: true })).toHaveCount(
        0,
    );
});

for (const width of [390, 1440]) {
    test(`pierwsza strzałka w górę wybiera ostatniego kursanta przy ${width}px`, async ({
        page,
    }) => {
        await page.setViewportSize({ width, height: 900 });
        await mockDay(page);
        const students = ['Anna', 'Beata', 'Celina'].map(
            (firstName, index) => ({
                ...student,
                userId: `90000000-0000-4000-8000-00000000001${index}`,
                firstName,
                email: `kursant${index}@example.test`,
                courses: [
                    {
                        id: courseId,
                        name: 'Kurs praktyczny B',
                        category: 'B',
                        courseTypeId: courseType.id,
                        status: 'ACTIVE',
                        kind: 'PRACTICAL',
                    },
                ],
            }),
        );

        await page.route('**/api/lessons/booking-options?*', (request) =>
            request.fulfill({
                json: {
                    success: true,
                    data: {
                        items: students,
                        totalPages: 1,
                        page: 1,
                        limit: 20,
                        total: students.length,
                    },
                },
            }),
        );
        await page.goto(route, { waitUntil: 'domcontentloaded' });
        await page.locator('html[data-app-ready=true]').waitFor();
        await page.getByRole('button', { name: slotName }).press('Enter');
        const dialog = page.getByRole('dialog', { name: 'Rezerwuj lekcję' });
        const picker = dialog.getByRole('combobox', {
            name: 'Kursant',
            exact: true,
        });

        await picker.focus();
        const options = dialog.getByRole('option');

        await expect(options).toHaveCount(3);
        await expect(picker).not.toHaveAttribute('aria-activedescendant', /.+/);
        await picker.press('ArrowUp');
        const lastId = await options.last().getAttribute('id');

        expect(lastId).toBeTruthy();
        await expect(picker).toHaveAttribute('aria-activedescendant', lastId!);
        await picker.press('Enter');
        await expect(dialog.getByText(/Wybrano: Celina Kursant/)).toBeVisible();
    });
}

for (const width of [390, 1366]) {
    test(`OSK-102 finished course and active course at ${width}`, async ({
        page,
    }) => {
        await page.setViewportSize({ width, height: 900 });
        await mockStudentCard(page, () => false, false, 0);
        await page.goto(studentCardPath);
        const header = page.getByRole('region', {
            name: 'Bilans kursanta',
        });
        const plan = header.getByRole('button', { name: 'Zaplanuj jazdy' });
        const select = async (name: string) => {
            await header.getByRole('combobox').click();
            await page.getByRole('option', { name }).click();
        };

        const checkFinished = async () => {
            await expect(
                header
                    .getByText('Niewykorzystane')
                    .locator('..')
                    .locator('strong'),
            ).toHaveText('16 h');
            await expect(
                header.getByText('Kurs zakończony. Rezerwacje są niedostępne.'),
            ).toBeVisible();
            await expect(header.getByText('do zaplanowania')).toHaveCount(0);
            await expect(plan).toBeDisabled();
        };

        await checkFinished();
        await select('Kurs praktyczny B');
        await expect(plan).toBeEnabled();
        await expect(header.getByText('do zaplanowania')).toBeVisible();
        await page.reload();
        await expect(plan).toBeEnabled();
        await select('Poprzedni kurs');
        await checkFinished();
        await page.reload();
        await checkFinished();
        await mockStudentCard(page, () => false, false, 960);
        await page.reload();
        await expect(
            header.getByText('Niewykorzystane').locator('..').locator('strong'),
        ).toHaveText('0 h');
        await expect(
            header.getByText('Zrealizowane').locator('..'),
        ).toContainText('16 h');
        await expect(
            header.getByText('Zaplanowane', { exact: true }).locator('..'),
        ).toContainText('0 h');
        await expect(plan).toBeDisabled();
    });
}
