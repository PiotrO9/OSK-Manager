import { expect, test, type Page } from '@playwright/test';
import { authenticateMockUser } from '../../support/mockAuth';

const summer = {
    season: 'lato',
    now: '2026-07-12T22:10:00Z',
    start: '2026-07-12T22:30:00Z',
    end: '2026-07-12T23:30:00Z',
    schoolDate: '2026-07-13',
    day: 'poniedziałek, 13 lipca',
    hours: ['00:30', '01:30'],
};
const winter = {
    season: 'zima',
    now: '2026-01-15T10:00:00Z',
    start: '2026-01-15T15:00:00Z',
    end: '2026-01-15T16:00:00Z',
    schoolDate: '2026-01-15',
    day: 'czwartek, 15 stycznia',
    hours: ['16:00', '17:00'],
};

async function mockLesson(
    page: Page,
    endpoint: string,
    scenario: typeof summer,
) {
    await page.route(endpoint, async (route) => {
        const query = new URL(route.request().url()).searchParams;
        const from = query.get('dateFrom');
        const to = query.get('dateTo');
        const inRange =
            from &&
            to &&
            from <= scenario.schoolDate &&
            scenario.schoolDate <= to;

        const lesson = {
            id: 'osk-14-practice',
            type: 'PRACTICE',
            kind: 'lesson',
            status: 'SCHEDULED',
            categoryCode: 'B',
            startTime: scenario.start,
            endTime: scenario.end,
            instructor: { id: '4', firstName: 'Jan', lastName: 'Instruktor' },
            student: { id: '1', firstName: 'Kamil', lastName: 'Kursant' },
        };

        await route.fulfill({
            json: { success: true, data: { items: inRange ? [lesson] : [] } },
        });
    });
}

for (const timezoneId of ['Europe/Warsaw', 'Europe/London']) {
    test.describe(`OSK-14 czas szkoły przy strefie ${timezoneId}`, () => {
        test.use({ timezoneId });

        for (const role of ['STUDENT', 'INSTRUCTOR'] as const) {
            for (const scenario of [summer, winter]) {
                test(`${role}: pulpit, lista i wybór tygodnia (${scenario.season})`, async ({
                    baseURL,
                    context,
                    page,
                }) => {
                    await authenticateMockUser(context, baseURL!, role);
                    await page.clock.setFixedTime(new Date(scenario.now));
                    await mockLesson(page, '**/api/schedule/me?*', scenario);

                    const initialSchedule = page.waitForRequest(
                        '**/api/schedule/me?*',
                    );

                    await page.goto('/');
                    const initialQuery = new URL((await initialSchedule).url())
                        .searchParams;

                    expect(initialQuery.get('dateFrom')).toBe(
                        scenario.schoolDate,
                    );
                    const card = page.getByRole('region', {
                        name: 'Najbliższe zajęcia',
                    });

                    await expect(card).toContainText(scenario.day);
                    await expect(card).toContainText(scenario.hours.join('–'));
                    await card.getByRole('link', { name: 'Wszystkie' }).click();
                    await page.getByRole('tab', { name: 'Lista' }).click();

                    const group = page.getByRole('region', {
                        name: `Harmonogram na ${scenario.day}`,
                    });

                    await expect(group).toContainText(
                        scenario.hours.join(' - '),
                    );

                    if (scenario === summer) {
                        await page
                            .getByRole('button', { name: 'Poprzedni tydzień' })
                            .click();
                        await expect(
                            page.getByText(/6\s*–\s*12\s/),
                        ).toBeVisible();
                        await expect(group).toBeHidden();
                        await page
                            .getByRole('button', { name: 'Dzisiaj' })
                            .click();
                        await expect(group).toContainText('00:30 - 01:30');
                    }
                });
            }
        }

        test('menedżer widzi jazdę w czwartek na wysokości 16:00', async ({
            baseURL,
            context,
            page,
        }) => {
            await authenticateMockUser(context, baseURL!, 'MANAGER');
            await page.route('**/api/driving-schools', (request) =>
                request.fulfill({
                    json: {
                        success: true,
                        data: [{ id: 'school-1', name: 'Szkoła testowa' }],
                    },
                }),
            );
            await page.clock.setFixedTime(new Date(winter.now));
            await mockLesson(
                page,
                '**/api/driving-schools/*/schedule?*',
                winter,
            );
            await page.goto(
                '/menedzer/harmonogram?schoolId=school-1&week=2026-01-12',
            );

            const grid = page.getByRole('grid', { name: /Harmonogram lekcji/ });
            const block = grid.getByRole('button', { name: /16:00-17:00/ });

            await expect(block).toContainText('16:00-17:00');

            const header = grid.getByText(/czw.*15\.01/i);
            const axisHour = grid.getByText('16:00', { exact: true });
            const [tile, day, hour] = await Promise.all([
                block.boundingBox(),
                header.boundingBox(),
                axisHour.boundingBox(),
            ]);

            expect(tile).toBeTruthy();
            expect(day).toBeTruthy();
            expect(hour).toBeTruthy();
            const headerCenter = day!.x + day!.width / 2;

            expect(headerCenter).toBeGreaterThan(tile!.x);
            expect(headerCenter).toBeLessThan(tile!.x + tile!.width);
            expect(Math.abs(tile!.y - hour!.y)).toBeLessThan(3);
        });
    });
}

for (const [timezoneId, now, width] of [
    ['America/Los_Angeles', '2026-12-16T23:30:00Z', 360],
    ['Europe/Warsaw', '2026-12-17T13:00:00Z', 1366],
    ['Pacific/Auckland', '2026-12-17T13:00:00Z', 1366],
] as const) {
    test.describe(`Dzień instruktora w ${timezoneId}`, () => {
        test.use({ timezoneId, viewport: { width, height: 840 } });
        test('pulpit i wydarzenia pokazują ten sam dzień szkoły', async ({
            page,
            context,
            baseURL,
        }) => {
            await authenticateMockUser(context, baseURL!, 'INSTRUCTOR');
            await page.clock.setFixedTime(new Date(now));
            const ranges: string[] = [];

            await page.route('**/api/schedule/me?*', (route) => {
                const q = new URL(route.request().url()).searchParams;
                const from = q.get('dateFrom')!,
                    to = q.get('dateTo')!;

                ranges.push(`${from}/${to}`);
                const items = ['2026-12-17', '2026-12-18']
                    .filter((day) => day >= from && day <= to)
                    .map((day) => ({
                        id: day,
                        kind: 'lesson',
                        type: 'PRACTICE',
                        status: 'SCHEDULED',
                        categoryCode: 'B',
                        startTime:
                            day +
                            (day.endsWith('17') ? 'T15:00:00Z' : 'T16:00:00Z'),
                        endTime:
                            day +
                            (day.endsWith('17') ? 'T16:00:00Z' : 'T17:00:00Z'),
                        instructor: {
                            id: '4',
                            firstName: 'Jan',
                            lastName: 'Instruktor',
                        },
                        student: {
                            id: day,
                            firstName: 'Jan',
                            lastName: day.endsWith('17') ? 'Lis' : 'Kot',
                        },
                    }));

                return route.fulfill({
                    json: { success: true, data: { items } },
                });
            });
            await page.goto('/');
            await expect.poll(() => ranges.at(-1)).toMatch(/^2026-12-17\//);
            await page.goto('/wydarzenia');
            const calendar = page.getByRole('button', {
                name: 'Wybierz dzień w kalendarzu',
            });
            const check = async (day: string, label: string, hour: string) => {
                await expect(calendar).toHaveText(day);
                await expect(page.getByRole('toolbar')).toContainText(label);
                await expect.poll(() => ranges.at(-1)).toBe(`${day}/${day}`);
                await expect(
                    page.getByText(hour, { exact: false }).first(),
                ).toBeVisible();
            };

            await check('2026-12-17', 'Dzisiaj', '16:00');
            await calendar.click();
            await expect(
                page.locator('[data-value="2026-12-17"][data-selected]'),
            ).toBeVisible();
            await page.locator('[data-value="2026-12-18"]').click();
            await check('2026-12-18', 'Jutro', '17:00');
            await page.getByRole('button', { name: 'Dzisiaj' }).click();
            await check('2026-12-17', 'Dzisiaj', '16:00');
        });
    });
}
