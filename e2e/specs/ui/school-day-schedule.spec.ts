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
    };
}

async function submitBooking(page: Page) {
    const dialog = page.getByRole('dialog', { name: 'Rezerwuj lekcję' });

    await expect(dialog).toContainText('Jan Kowalski');
    await expect(dialog).toContainText('15:00–16:00');
    await dialog.locator('#lesson-booking-student-search').fill('Kamil');
    await dialog.getByRole('option', { name: /Kamil Kursant/ }).click();
    await dialog.locator('#lesson-booking-course').click();
    await page.getByRole('option', { name: /Kurs praktyczny B/ }).click();
    await dialog.locator('#lesson-booking-vehicle').click();
    await page.getByRole('option', { name: /Toyota Yaris/ }).click();
    await dialog.getByRole('button', { name: 'Zarezerwuj lekcję' }).click();
}

test.use({ timezoneId: 'Europe/London' });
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
