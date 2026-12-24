import { expect, test, type Page, type Route } from '@playwright/test';
import { authenticateMockUser } from '../../support/mockAuth';

const schoolId = '00000000-1000-4000-8000-000000000009';
const lessonId = '00000000-1000-4000-8000-000000000010';
const instructor = {
    id: '00000000-1000-4000-8000-000000000011',
    firstName: 'Jan',
    lastName: 'Kowalski',
};
const vehicle = {
    id: '00000000-1000-4000-8000-000000000012',
    name: 'Honda CB500F',
    registrationNumber: 'WA12345',
    status: 'ACTIVE',
};
const originalDate = '2026-12-07';
const nextWeek = '2026-12-16';
const original = {
    startTime: `${originalDate}T09:00:00.000Z`,
    endTime: `${originalDate}T10:30:00.000Z`,
};
const student = {
    id: '00000000-1000-4000-8000-000000000013',
    firstName: 'Mateusz',
    lastName: 'Adamczyk',
};

type Outcome = 'saved' | 'busy' | 'lostResponse' | 'changedByColleague';

function success(route: Route, data: unknown) {
    return route.fulfill({ json: { success: true, data } });
}

async function mockSchedule(page: Page, outcome: Outcome = 'saved') {
    let times = { ...original };
    let reads = 0;
    let lastPatch: Record<string, unknown> | undefined;
    let writes = 0;
    const optionsDates: string[] = [];
    const existing = {
        id: lessonId,
        schoolId,
        courseId: 'test-course',
        student,
        instructor,
        vehicle,
        lessonType: 'PRACTICE',
        kind: 'lesson',
        type: 'PRACTICE',
        status: 'SCHEDULED',
        bookingMaxDaysAhead: 30,
    };

    await page.clock.setFixedTime(new Date(`${originalDate}T07:00:00Z`));
    await page.route('**/api/driving-schools', (route) =>
        success(route, [
            { id: schoolId, name: 'Szkoła jazdy', isDefault: true },
        ]),
    );
    await page.route('**/api/driving-schools/*/availability/slots?*', (route) =>
        success(route, { slots: [], total: 0 }),
    );
    await page.route('**/api/driving-schools/*/schedule?*', (route) => {
        const query = new URL(route.request().url()).searchParams;
        const from = query.get('dateFrom')!;
        const to = query.get('dateTo')!;
        const rows = [
            { ...existing, ...times },
            {
                ...existing,
                ...original,
                id: 'second-lesson',
                student: {
                    ...student,
                    id: 'second-student',
                    firstName: 'Julia',
                    lastName: 'Nowak',
                },
                instructor: { ...instructor, id: 'second-instructor' },
            },
            {
                ...existing,
                id: 'ongoing',
                student: { ...student, firstName: 'Adam', lastName: 'Lis' },
                startTime: `${originalDate}T06:30:00Z`,
                endTime: `${originalDate}T08:00:00Z`,
            },
        ];

        return success(route, {
            items: rows.filter(
                (row) =>
                    row.startTime.slice(0, 10) >= from &&
                    row.startTime.slice(0, 10) <= to,
            ),
            instructors: [instructor, rows[1]!.instructor],
            failedInstructorIds: [],
        });
    });
    await page.route('**/api/schedule/availability-options', (route) => {
        const body = route.request().postDataJSON();

        expect(body).toMatchObject({
            intent: 'lesson_edit',
            lessonId,
            instructorId: instructor.id,
            vehicleId: vehicle.id,
        });
        optionsDates.push(body.date);
        const hours = [
            '08:00',
            '09:00',
            '10:00',
            '11:30',
            '13:00',
            '14:00',
            '15:00',
            '16:00',
        ];
        const options = hours
            .filter(
                (time) => !(outcome === 'busy' && writes && time === '14:00'),
            )
            .map((startTime) => {
                const [hours, minutes] = startTime.split(':').map(Number);
                const endMinute = hours! * 60 + minutes! + 90;

                return {
                    startTime,
                    endTimes: [
                        `${String(Math.floor(endMinute / 60)).padStart(
                            2,
                            '0',
                        )}:${String(endMinute % 60).padStart(2, '0')}`,
                    ],
                };
            });

        // This start offers a 60-minute window only.
        options.push({ startTime: '17:00', endTimes: ['18:00'] });

        return success(route, {
            options,
            stepMinutes: 15,
            availableVehicleIds: [vehicle.id],
            policy: { minDurationMinutes: 60, maxDurationMinutes: 180 },
        });
    });
    await page.route('**/api/schedule/availability-check', (route) =>
        success(route, {
            available: true,
            issues: [],
            policy: { minDurationMinutes: 60, maxDurationMinutes: 180 },
        }),
    );
    await page.route(`**/api/lessons/${lessonId}`, (route) => {
        if (route.request().method() === 'PATCH') {
            writes++;
            const body = route.request().postDataJSON();

            lastPatch = body;

            if (outcome === 'busy' || outcome === 'changedByColleague') {
                if (outcome === 'changedByColleague')
                    times = {
                        startTime: `${originalDate}T11:00:00.000Z`,
                        endTime: `${originalDate}T12:30:00.000Z`,
                    };

                return route.fulfill({
                    status: 409,
                    json: {
                        success: false,
                        message:
                            outcome === 'busy'
                                ? 'Termin jest już zajęty.'
                                : 'Lesson changed while editing. Refresh and try again',
                    },
                });
            }

            times = { startTime: body.startTime, endTime: body.endTime };

            if (outcome === 'lostResponse') return route.abort('failed');
        } else {
            reads++;
        }

        return success(route, { lesson: { ...existing, ...times } });
    });

    return {
        get times() {
            return times;
        },
        get reads() {
            return reads;
        },
        get lastPatch() {
            return lastPatch;
        },
        get writes() {
            return writes;
        },
        optionsDates,
    };
}

function moveButton(page: Page) {
    return page.getByRole('button', {
        name: /Przenieś jazdę.*Mateusz Adamczyk/i,
    });
}

async function enter(page: Page, view: 'day' | 'week') {
    await page.goto(`/menedzer/harmonogram?view=${view}&date=${originalDate}`);
    await page.locator('html[data-app-ready="true"]').waitFor();

    if (view === 'week') {
        await page.getByRole('button', { name: /2 jazdy/ }).click();
        await expect(page.getByRole('dialog')).toContainText('Julia Nowak');
    }

    await moveButton(page).click();
    const sheet = page.getByRole('dialog', { name: 'Przenieś jazdę' });

    await expect(sheet).toContainText('Mateusz Adamczyk');
    await expect(sheet).toContainText('90 min');

    return sheet;
}

async function selectTime(page: Page, date: string, time = '14:00') {
    const sheet = page.getByRole('dialog', { name: 'Przenieś jazdę' });

    await sheet.getByRole('button', { name: 'Nowy dzień' }).click();
    await page.locator(`[data-value="${date}"]`).click();
    await sheet
        .getByRole('button', { name: 'Pokaż wszystkie godziny (8)' })
        .click();
    await expect(
        sheet.getByRole('button', { name: '17:00', exact: true }),
    ).toHaveCount(0);
    await sheet.getByRole('button', { name: time, exact: true }).click();
    await expect(
        sheet.getByRole('button', { name: time, exact: true }),
    ).toHaveAttribute('aria-pressed', 'true');
}

test.beforeEach(async ({ context, baseURL }) => {
    await authenticateMockUser(context, baseURL!, 'MANAGER');
});

test('OSK-9: the selected grouped weekly lesson moves to the following week', async ({
    page,
}) => {
    const state = await mockSchedule(page);
    const sheet = await enter(page, 'week');

    await selectTime(page, nextWeek);
    await sheet
        .getByRole('button', { name: 'Potwierdź przeniesienie' })
        .click();
    await expect(sheet).toHaveCount(0);
    await expect(
        page.getByRole('status').filter({ hasText: 'Przeniesiono jazdę na' }),
    ).toBeFocused();
    expect(state.lastPatch).toEqual({
        startTime: `${nextWeek}T13:00:00.000Z`,
        endTime: `${nextWeek}T14:30:00.000Z`,
        expectedLessonState: {
            ...original,
            instructorId: instructor.id,
            vehicleId: vehicle.id,
        },
    });
    expect(state.writes).toBe(1);
    await expect(moveButton(page)).toBeVisible();
    await expect(page.getByRole('button', { name: /2 jazdy/ })).toHaveCount(0);
    await page.getByRole('button', { name: /Poprzedni tydzień/i }).click();
    await expect(page.getByText('Julia Nowak', { exact: true })).toBeVisible();
    await expect(moveButton(page)).toHaveCount(0);
});

test('OSK-9: mobile full list keeps the selection after collapsing and commits once', async ({
    page,
}) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const state = await mockSchedule(page);
    const sheet = await enter(page, 'day');

    await selectTime(page, nextWeek);
    await sheet.getByRole('button', { name: 'Pokaż propozycje' }).click();
    await expect(sheet).toContainText('15:30');
    const confirm = sheet.getByRole('button', {
        name: 'Potwierdź przeniesienie',
    });

    await expect(confirm).toBeInViewport();
    await confirm.click();
    await expect(sheet).toHaveCount(0);
    await expect(moveButton(page)).toBeVisible();
    expect(state.writes).toBe(1);
});

test('OSK-9: cancel, Escape and started lessons never issue a write', async ({
    page,
}) => {
    const state = await mockSchedule(page);
    const sheet = await enter(page, 'day');

    await expect(
        sheet.getByRole('button', { name: 'Potwierdź przeniesienie' }),
    ).toBeDisabled();
    await page.keyboard.press('Escape');
    await expect(sheet).toHaveCount(0);
    await expect(moveButton(page)).toBeFocused();
    await page.keyboard.press('Enter');
    await selectTime(page, nextWeek);
    await sheet.getByRole('button', { name: 'Anuluj' }).click();
    await expect(sheet).toHaveCount(0);
    await expect(
        page.getByRole('button', { name: /Przenieś jazdę.*Adam Lis/ }),
    ).toHaveCount(0);
    expect(state.writes).toBe(0);
});

test('OSK-9: occupied destination keeps the original time and updates available options', async ({
    page,
}) => {
    const state = await mockSchedule(page, 'busy');
    const sheet = await enter(page, 'day');

    await selectTime(page, nextWeek);
    await sheet
        .getByRole('button', { name: 'Potwierdź przeniesienie' })
        .click();
    await expect(
        sheet.getByRole('button', { name: 'Potwierdź przeniesienie' }),
    ).toBeDisabled();
    await expect
        .poll(
            () =>
                state.optionsDates.filter((value) => value === nextWeek).length,
        )
        .toBeGreaterThan(1);
    expect(state.times).toEqual(original);
    expect(state.writes).toBe(1);
});

test('OSK-9: a lost PATCH response is reconciled by reading the same lesson', async ({
    page,
}) => {
    const state = await mockSchedule(page, 'lostResponse');
    const sheet = await enter(page, 'day');

    await selectTime(page, nextWeek);
    await sheet
        .getByRole('button', { name: 'Potwierdź przeniesienie' })
        .click();
    await expect(sheet).toHaveCount(0);
    expect(state.writes).toBe(1);
    expect(state.reads).toBeGreaterThan(1);
    expect(state.times.startTime).toBe(`${nextWeek}T13:00:00.000Z`);
});

test('OSK-9: a concurrent move reloads the current day and requires a new selection', async ({
    page,
}) => {
    const state = await mockSchedule(page, 'changedByColleague');
    const sheet = await enter(page, 'day');

    await selectTime(page, nextWeek);
    await sheet
        .getByRole('button', { name: 'Potwierdź przeniesienie' })
        .click();
    await expect(sheet).toContainText('Dane jazdy zmieniły się');
    await expect(sheet).toContainText('12:00');
    await expect(
        sheet.getByRole('button', { name: 'Potwierdź przeniesienie' }),
    ).toBeDisabled();
    expect(state.times.startTime).toBe(`${originalDate}T11:00:00.000Z`);
    expect(state.writes).toBe(1);
});
test('the schedule explains an unavailable vehicle without moving the lesson', async ({
    page,
}) => {
    const state = await mockSchedule(page);

    await page.route('**/api/schedule/availability-options', (route) =>
        route.fulfill({
            status: 400,
            json: {
                statusCode: 400,
                statusMessage: 'Bad request',
                data: { code: 'VEHICLE_UNAVAILABLE' },
            },
        }),
    );
    const sheet = await enter(page, 'day');

    await expect(sheet).toContainText('Przypisany pojazd jest niedostępny');
    await page.keyboard.press('Escape');
    await expect(sheet).toHaveCount(0);
    expect(state.writes).toBe(0);
    expect(state.times).toEqual(original);
});
