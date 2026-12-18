import { expect, test, type Locator } from '@playwright/test';
import { authenticateMockUser } from '../../support/mockAuth';

async function waitForNuxtHydration(page: import('@playwright/test').Page) {
    await page.locator('html[data-app-ready="true"]').waitFor();
}

async function measureDashboardSpacing(root: Locator) {
    return root.evaluate((element) => {
        const visible = (node: Element) =>
            node.getBoundingClientRect().width > 0;
        const cards = Array.from(
            element.querySelectorAll(
                'section[aria-labelledby], a.rounded-2xl, [aria-label^="Szkoła jazdy:"], [aria-label^="Karta domyślnego OSK:"]',
            ),
        ).filter(visible);
        const padding = cards.flatMap((card) => {
            const areas =
                getComputedStyle(card).paddingLeft !== '0px'
                    ? [card]
                    : Array.from(card.children).filter(
                          (child) =>
                              getComputedStyle(child).paddingLeft !== '0px',
                      );

            return areas.map((area) => {
                const style = getComputedStyle(area);

                return [
                    style.paddingTop,
                    style.paddingRight,
                    style.paddingBottom,
                    style.paddingLeft,
                ].map(Number.parseFloat);
            });
        });
        const distance = (children: Element[]) =>
            children.slice(1).map((child, index) => {
                const previous = children[index]!.getBoundingClientRect();
                const current = child.getBoundingClientRect();

                return Math.abs(current.top - previous.top) < 1
                    ? current.left - previous.right
                    : current.top - previous.bottom;
            });
        const gaps = Array.from(element.querySelectorAll('div, nav')).flatMap(
            (group) => {
                const children = Array.from(group.children).filter(visible);

                return children.length > 1 &&
                    children.every((child) => cards.includes(child))
                    ? distance(children)
                    : [];
            },
        );
        const dashboard = element.children[1]!;

        gaps.push(...distance(Array.from(dashboard.children).filter(visible)));

        return {
            cards: cards.length,
            padding,
            gaps,
            overflow: document.documentElement.scrollWidth > innerWidth,
        };
    });
}

function formatDateKey(date: Date): string {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(
        2,
        '0',
    )}-${String(date.getDate()).padStart(2, '0')}`;
}

async function mockManagerDashboard(page: import('@playwright/test').Page) {
    const tomorrow = new Date();

    tomorrow.setDate(tomorrow.getDate() + 1);

    await page.route('**/api/driving-schools/default', (route) =>
        route.fulfill({
            json: {
                success: true,
                data: {
                    id: 'school-1',
                    name: 'OSK Testowa',
                    city: 'Warszawa',
                    address: 'ul. Testowa 1',
                    isDefault: true,
                },
            },
        }),
    );
    await page.route('**/api/manager/attention-items?*', (route) =>
        route.fulfill({
            json: {
                success: true,
                data: {
                    total: 1,
                    hiddenCount: 0,
                    items: [
                        {
                            id: 'attention-1',
                            type: 'payment_overdue',
                            priority: 'todo',
                            title: 'Zaległa płatność',
                            description: 'Sprawdź rozliczenie kursanta.',
                            entityId: 'student-1',
                            entityLabel: 'Jan Kursant',
                            dueDate: null,
                            actionTo: '/manager/students/student-1',
                        },
                    ],
                },
            },
        }),
    );
    await page.route(
        '**/api/driving-schools/school-1/availability/slots?*',
        (route) =>
            route.fulfill({
                json: {
                    success: true,
                    data: {
                        total: 1,
                        slots: [
                            {
                                date: formatDateKey(tomorrow),
                                startTime: '10:00',
                                endTime: '11:00',
                                instructorId: 'instructor-1',
                                instructorFirstName: 'Anna',
                                instructorLastName: 'Nowak',
                            },
                        ],
                    },
                },
            }),
    );
    await page.route('**/api/courses?*', (route) =>
        route.fulfill({ json: { success: true, data: [] } }),
    );
}

test.describe('UI: pulpit zależny od roli', () => {
    test('pokazuje pełny szkielet pulpitu od początku ładowania po F5', async ({
        baseURL,
        context,
        page,
    }) => {
        await authenticateMockUser(context, baseURL!, 'MANAGER');
        await mockManagerDashboard(page);

        let releaseDefaultSchool!: () => void;
        const defaultSchoolReady = new Promise<void>((resolve) => {
            releaseDefaultSchool = resolve;
        });

        await page.route('**/api/driving-schools/default', async (route) => {
            await defaultSchoolReady;
            await route.fulfill({
                json: {
                    success: true,
                    data: {
                        id: 'school-1',
                        name: 'OSK Testowa',
                        city: 'Warszawa',
                        address: 'ul. Testowa 1',
                        isDefault: true,
                    },
                },
            });
        });

        const initialResponse = await page.request.get('/');

        expect(initialResponse.ok()).toBe(true);
        expect(await initialResponse.text()).toContain(
            'Wczytywanie pulpitu szkoły',
        );
        expect(await initialResponse.text()).not.toContain(
            'Ładowanie danych pulpitu',
        );

        await page.goto('/');

        const loadingStatus = page.getByRole('status', {
            name: 'Wczytywanie pulpitu szkoły',
        });

        await expect(loadingStatus).toBeVisible();
        await expect(loadingStatus).not.toContainText(
            'Ładowanie danych pulpitu',
        );
        await expect(loadingStatus.locator('section')).toHaveCount(2);

        for (const width of [390, 1440]) {
            await page.setViewportSize({ width, height: 1000 });
            const expected = width < 768 ? '16px' : '20px';
            const actionGrid = loadingStatus.locator(':scope > div').nth(1);

            await expect(actionGrid).toHaveCSS('gap', expected);

            for (const action of await actionGrid
                .locator(':scope > div')
                .all()) {
                await expect(action).toHaveCSS('padding', expected);
            }
        }

        releaseDefaultSchool();

        await expect(loadingStatus).toBeHidden();
        await expect(
            page.getByRole('heading', { name: 'Wolne terminy instruktorów' }),
        ).toBeVisible();
    });

    test.describe('północ w ośrodku', () => {
        test.use({ timezoneId: 'Pacific/Auckland' });

        for (const scenario of [
            'zmiana tygodnia na telefonie',
            'zmiana dnia w tygodniu',
            'powrót na desktopie',
            'wybór ręczny',
        ] as const) {
            test(scenario, async ({ page, context, baseURL }) => {
                const desktop = scenario === 'powrót na desktopie';
                const manual = scenario === 'wybór ręczny';
                const sameWeek = scenario === 'zmiana dnia w tygodniu';
                const evening = sameWeek ? '2026-12-30' : '2027-01-03';
                const tomorrow = sameWeek ? '2026-12-31' : '2027-01-04';

                await page.setViewportSize({
                    width: desktop ? 1366 : 360,
                    height: 844,
                });
                await authenticateMockUser(context, baseURL!, 'MANAGER');
                await mockManagerDashboard(page);
                await page.clock.install({
                    time: new Date(`${evening}T22:59:00Z`),
                });
                await page.clock.pauseAt(new Date(`${evening}T22:59:55Z`));
                const ranges: string[] = [];

                await page.route('**/availability/slots?*', (route) => {
                    const query = new URL(route.request().url()).searchParams;
                    const from = query.get('dateFrom');

                    ranges.push(`${from}/${query.get('dateTo')}`);
                    const slots =
                        ranges.length === 2 && !manual
                            ? [
                                  {
                                      date: tomorrow,
                                      startTime: '10:00',
                                      endTime: '11:00',
                                      instructorId: 'instructor-1',
                                      instructorFirstName: 'Anna',
                                      instructorLastName: 'Nowak',
                                  },
                              ]
                            : [];

                    return route.fulfill({
                        json: {
                            success: true,
                            data: { slots, total: slots.length },
                        },
                    });
                });
                await page.goto('/');
                const tabs = page.getByRole('tablist', {
                    name: 'Wybierz dzień tygodnia',
                });
                const selected = tabs.getByRole('tab', { selected: true });
                const firstWeek = '2026-12-28/2027-01-03';
                const nextWeek = '2027-01-04/2027-01-10';

                await expect.poll(() => ranges.at(-1)).toBe(firstWeek);

                if (manual) {
                    await tabs.getByRole('tab').nth(4).click();
                    await expect(selected).toContainText('1');
                } else if (!desktop) {
                    await expect(selected).toContainText(sameWeek ? '30' : '3');
                }

                if (desktop) {
                    // Simulate a suspended tab, without firing its midnight timer.
                    await page.clock.setSystemTime(
                        new Date('2027-01-03T23:10:00Z'),
                    );
                    await page.evaluate(() =>
                        document.dispatchEvent(new Event('visibilitychange')),
                    );
                } else {
                    await page.clock.fastForward(6000);
                }

                await expect
                    .poll(() => ranges)
                    .toEqual([
                        firstWeek,
                        manual || sameWeek ? firstWeek : nextWeek,
                    ]);

                if (manual) {
                    await expect(selected).toContainText('1');
                    await expect(
                        tabs.locator('[aria-label="Dzisiaj"]'),
                    ).toHaveCount(0);
                    await expect(
                        page.getByRole('heading', { name: /1 stycznia/i }),
                    ).toBeVisible();
                } else {
                    if (!desktop) {
                        await expect(selected).toContainText(
                            sameWeek ? '31' : '4',
                        );
                        await expect(
                            selected.locator('[aria-label="Dzisiaj"]'),
                        ).toBeVisible();
                    }

                    await expect(
                        page.getByRole('button', { name: /10:00–11:00/ }),
                    ).toBeVisible();
                }
            });
        }
    });

    for (const width of [360, 1366]) {
        test(`historia kartoteki z pulpitu przy ${width}px`, async ({
            page,
            context,
            baseURL,
        }) => {
            await authenticateMockUser(context, baseURL!, 'MANAGER');
            await mockManagerDashboard(page);
            await page.setViewportSize({ width, height: 844 });

            for (const fromVehicles of [false, true]) {
                if (fromVehicles) await page.goto('/pojazdy');

                await page.goto('/');
                await waitForNuxtHydration(page);
                await page
                    .getByRole('link', { name: /Zaległa płatność/ })
                    .click();
                await expect(page).toHaveURL('/menedzer/kursanci/student-1');
                await page.goBack();
                await expect(page).toHaveURL('/');

                if (fromVehicles) {
                    await page.goBack();
                    await expect(page).toHaveURL('/pojazdy');
                }
            }

            await page.goto('/');
            await waitForNuxtHydration(page);
            await page.getByRole('link', { name: /Kursanci Profile/ }).click();
            await expect(page).toHaveURL('/menedzer/kursanci');
            await page.goBack();
            await expect(page).toHaveURL('/');
        });
    }

    test('pokazuje managerowi skróty, sprawy i responsywną dostępność', async ({
        baseURL,
        context,
        page,
    }) => {
        await authenticateMockUser(context, baseURL!, 'MANAGER');
        await mockManagerDashboard(page);
        await page.setViewportSize({ width: 390, height: 844 });

        await page.goto('/');
        await waitForNuxtHydration(page);

        await expect(
            page.getByRole('heading', { name: /Witaj, Jan Kierownik/ }),
        ).toBeVisible();
        await expect(
            page.getByRole('link', { name: /Harmonogram/ }),
        ).toBeVisible();
        await expect(
            page.getByRole('heading', { name: 'Wymaga uwagi' }),
        ).toBeVisible();
        await expect(
            page.getByRole('heading', { name: 'Wolne terminy instruktorów' }),
        ).toBeVisible();
        await expect(
            page.getByRole('tablist', { name: 'Wybierz dzień tygodnia' }),
        ).toBeVisible();

        const hasHorizontalOverflow = await page.evaluate(
            () => document.documentElement.scrollWidth > window.innerWidth,
        );

        expect(hasHorizontalOverflow).toBe(false);

        await page.setViewportSize({ width: 1440, height: 1000 });
        await expect(
            page.getByRole('grid', {
                name: /Wolne terminy instruktorów/,
            }),
        ).toBeVisible();
        expect(
            await page.evaluate(
                () => document.documentElement.scrollWidth > window.innerWidth,
            ),
        ).toBe(false);
    });

    test('pokazuje kursantowi plan, postęp i rozliczenia', async ({
        baseURL,
        context,
        page,
    }) => {
        await authenticateMockUser(context, baseURL!, 'STUDENT');
        await page.goto('/');
        await waitForNuxtHydration(page);

        await expect(
            page.getByRole('heading', { name: /Witaj, Kamil Kursant/ }),
        ).toBeVisible();
        await expect(
            page.getByRole('heading', { name: 'Najbliższe zajęcia' }),
        ).toBeVisible();
        await expect(
            page.getByRole('link', { name: 'Rezerwuj jazdę' }),
        ).toBeVisible();
        await expect(page.getByText('Postęp kursu')).toBeVisible();
        await expect(page.getByText('Do opłacenia')).toBeVisible();
    });

    test('pokazuje instruktorowi plan dnia i opinie', async ({
        baseURL,
        context,
        page,
    }) => {
        await authenticateMockUser(context, baseURL!, 'INSTRUCTOR');
        await page.goto('/');
        await waitForNuxtHydration(page);

        await expect(
            page.getByRole('heading', { name: /Witaj, Jan Instruktor/ }),
        ).toBeVisible();
        await expect(
            page.getByRole('heading', { name: 'Najbliższe zajęcia' }),
        ).toBeVisible();
        await expect(
            page.getByRole('heading', { name: 'Szybki dostęp' }),
        ).toBeVisible();
        await expect(page.getByText('Średnia ocen')).toBeVisible();
        await expect(
            page.getByRole('link', { name: /Mój terminarz/ }),
        ).toBeVisible();
    });

    for (const role of ['STUDENT', 'INSTRUCTOR', 'MANAGER'] as const) {
        for (const theme of ['light', 'dark']) {
            test(`utrzymuje wspólne odstępy pulpitu ${role} w motywie ${theme}`, async ({
                baseURL,
                context,
                page,
            }, testInfo) => {
                await authenticateMockUser(context, baseURL!, role);
                await page.addInitScript((mode) => {
                    localStorage.setItem('osk-manager-color-mode', mode);
                }, theme);

                if (role === 'MANAGER') await mockManagerDashboard(page);

                await page.goto('/');
                await waitForNuxtHydration(page);

                if (role === 'MANAGER') {
                    await expect(
                        page.getByRole('heading', {
                            name: 'Wolne terminy instruktorów',
                        }),
                    ).toBeVisible();
                }

                const root = page
                    .getByRole('heading', { level: 1 })
                    .locator('..')
                    .locator('..');
                const measurements = [];

                for (const width of [
                    320, 390, 639, 640, 767, 768, 1023, 1024, 1440,
                ]) {
                    await page.setViewportSize({ width, height: 1000 });
                    const expected = width < 768 ? 16 : 20;

                    await expect
                        .poll(async () => {
                            const result = await measureDashboardSpacing(root);

                            return (
                                result.cards === (role === 'MANAGER' ? 6 : 5) &&
                                result.padding.length >= result.cards &&
                                result.gaps.length >= 4 &&
                                [
                                    ...result.padding.flat(),
                                    ...result.gaps,
                                ].every(
                                    (value) => Math.abs(value - expected) < 1,
                                ) &&
                                !result.overflow
                            );
                        })
                        .toBe(true);
                    measurements.push({
                        width,
                        ...(await measureDashboardSpacing(root)),
                    });
                }

                await testInfo.attach('dashboard-spacing.json', {
                    body: JSON.stringify(measurements, null, 2),
                    contentType: 'application/json',
                });
            });
        }
    }

    test('stosuje wspólny padding także bez domyślnej szkoły', async ({
        baseURL,
        context,
        page,
    }) => {
        await authenticateMockUser(context, baseURL!, 'MANAGER');
        await page.route('**/api/driving-schools/default', (route) =>
            route.fulfill({ json: { success: true, data: null } }),
        );
        await page.goto('/');
        const card = page.getByRole('region', {
            name: 'Ustaw domyślną szkołę',
        });

        await expect(card).toBeVisible();

        for (const width of [390, 767, 768, 1440]) {
            await page.setViewportSize({ width, height: 1000 });
            await expect(card).toHaveCSS(
                'padding',
                width < 768 ? '16px' : '20px',
            );
        }
    });

    for (const viewport of [
        { width: 1440, height: 1000 },
        { width: 390, height: 844 },
    ]) {
        test(`BUG-03 pokazuje podsumowanie wszystkich opinii przy ${viewport.width}px`, async ({
            baseURL,
            context,
            page,
        }) => {
            await authenticateMockUser(context, baseURL!, 'INSTRUCTOR');
            await page.setViewportSize(viewport);

            const requestedPages: string[] = [];
            const ratings = Array.from({ length: 20 }, (_, index) => ({
                id: `rating-${index}`,
                lessonId: `lesson-${index}`,
                rating: 5,
                comment: null,
                createdAt: '2026-09-28T12:00:00.000Z',
                lesson: {
                    id: `lesson-${index}`,
                    startTime: '2026-09-28T08:00:00.000Z',
                    endTime: '2026-09-28T09:00:00.000Z',
                },
                instructor: {
                    id: 'instructor-1',
                    userId: 'user-1',
                    firstName: 'Anna',
                    lastName: 'Nowak',
                    avatarUrl: null,
                },
            }));

            await page.route('**/api/ratings/me?*', (route) => {
                requestedPages.push(route.request().url());

                return route.fulfill({
                    json: {
                        success: true,
                        data: {
                            ratings,
                            summary: { averageRating: 3.2, totalCount: 60 },
                            pagination: {
                                page: 1,
                                limit: 20,
                                totalPages: 3,
                            },
                        },
                    },
                });
            });

            await page.goto('/');
            await waitForNuxtHydration(page);

            const ratingsCard = page.getByRole('link', {
                name: /Średnia ocen/,
            });

            await expect(
                ratingsCard.getByText('3,2 na 5', { exact: true }),
            ).toBeVisible();
            await expect(ratingsCard.getByText('60 opinii')).toBeVisible();
            expect(requestedPages.length).toBeGreaterThan(0);
            expect(
                requestedPages.every((url) => {
                    const query = new URL(url).searchParams;

                    return (
                        query.get('page') === '1' && query.get('limit') === '20'
                    );
                }),
            ).toBe(true);
        });
    }
});

test('updates the theory availability alert and submit action for a different slot', async ({
    page,
    context,
    baseURL,
}) => {
    await authenticateMockUser(context, baseURL!, 'MANAGER');
    await page.clock.setFixedTime(new Date('2026-12-07T06:00:00Z'));
    await mockManagerDashboard(page);
    await page.route(
        '**/api/driving-schools/school-1/availability/slots?*',
        (route) => {
            const date = new URL(route.request().url()).searchParams.get(
                'dateFrom',
            );
            const slots = [
                ['10:00', '11:00'],
                ['12:00', '13:00'],
            ].map(([startTime, endTime]) => ({
                date,
                startTime,
                endTime,
                instructorId: 'instructor-1',
                instructorFirstName: 'Anna',
                instructorLastName: 'Nowak',
            }));

            return route.fulfill({
                json: { success: true, data: { total: slots.length, slots } },
            });
        },
    );
    await page.route('**/api/schedule/availability-check', (route) => {
        const available = route.request().postDataJSON().startTime === '12:00';

        return route.fulfill({
            json: {
                success: true,
                data: {
                    available,
                    issues: available
                        ? []
                        : [{ code: 'INSTRUCTOR_BUSY', field: 'instructorId' }],
                    policy: { minDurationMinutes: 60, maxDurationMinutes: 180 },
                },
            },
        });
    });
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.goto('/');
    const openTheory = async (start: string, end: string) => {
        const when = `poniedziałek, 7 grudnia 2026, ${start}–${end}`;

        await page
            .getByRole('button', {
                name: new RegExp(`Wybierz termin ${start}`),
            })
            .click();
        const choice = page.getByRole('dialog', {
            name: 'Co chcesz zaplanować?',
        });

        await expect(choice).toContainText(when);
        await choice
            .getByRole('button', { name: 'Utwórz zajęcia teoretyczne' })
            .click();
        await expect(
            page.getByRole('dialog', { name: 'Nowe zajęcia teoretyczne' }),
        ).toContainText(when);
    };

    const dialog = page.getByRole('dialog', {
        name: 'Nowe zajęcia teoretyczne',
    });
    const submit = dialog.getByRole('button', { name: 'Utwórz blok' });

    await openTheory('10:00', '11:00');
    await expect(
        dialog.getByRole('alert').filter({
            hasText: 'Instruktor nie jest dostępny w tym terminie.',
        }),
    ).toBeVisible();
    await expect(submit).toBeDisabled();
    await dialog.getByRole('button', { name: 'Wstecz' }).click();
    await page.getByRole('button', { name: 'Anuluj', exact: true }).click();
    await openTheory('12:00', '13:00');
    await expect(
        dialog.getByRole('status').filter({ hasText: 'Termin jest dostępny.' }),
    ).toBeVisible();
    await expect(
        dialog.getByText('Instruktor nie jest dostępny w tym terminie.'),
    ).toHaveCount(0);
    await expect(submit).toBeEnabled();
    const eventId = '123e4567-e89b-12d3-a456-426614174099';
    let event: Record<string, unknown> = {};

    await page.route('**/api/events', (route) => {
        expect(route.request().method()).toBe('POST');
        event = { ...route.request().postDataJSON(), id: eventId };

        return route.fulfill({ json: { success: true, data: { event } } });
    });
    await page.route(`**/api/events/${eventId}`, (route) =>
        route.fulfill({ json: { success: true, data: { event } } }),
    );
    await page.route(`**/api/events/${eventId}/students`, (route) =>
        route.fulfill({ json: { success: true, data: [] } }),
    );
    await dialog.getByLabel('Limit miejsc (opcjonalnie)').fill('0');
    await submit.click();
    await expect.poll(() => event.capacity).toBe(0);
    await page.goto(`/menedzer/wydarzenia/${eventId}/edytuj`);
    await expect(
        page.getByRole('status').filter({
            hasText:
                'Limit miejsc wynosi 0 — żaden kursant nie może zostać przypisany',
        }),
    ).toBeVisible();
});

test('pulpit kursanta odmienia liczbę zaległych płatności', async ({
    page,
    context,
    baseURL,
}) => {
    await authenticateMockUser(context, baseURL!, 'STUDENT');

    for (const [count, label] of [
        [1, '1 zaległa płatność'],
        [2, '2 zaległe płatności'],
        [5, '5 zaległych płatności'],
    ] as const) {
        await page.route(
            '**/api/me/payments',
            (route) =>
                route.fulfill({
                    json: {
                        success: true,
                        data: {
                            payments: [],
                            summary: {
                                currency: 'PLN',
                                unpaidAmount: '150.50',
                                overdueCount: count,
                            },
                        },
                    },
                }),
            { times: 1 },
        );
        await page.goto('/', { waitUntil: 'domcontentloaded' });
        await waitForNuxtHydration(page);
        await expect(
            page
                .getByRole('link', { name: /Do opłacenia/ })
                .getByText(label, { exact: true }),
        ).toBeVisible();
    }
});

test('pulpit instruktora odmienia liczbę opinii', async ({
    page,
    context,
    baseURL,
}) => {
    await authenticateMockUser(context, baseURL!, 'INSTRUCTOR');

    for (const [count, label] of [
        [1, '1 opinia'],
        [2, '2 opinie'],
        [5, '5 opinii'],
    ] as const) {
        await page.route(
            '**/api/ratings/me?*',
            (route) =>
                route.fulfill({
                    json: {
                        success: true,
                        data: {
                            ratings: [],
                            summary: { averageRating: 4, totalCount: count },
                            pagination: { page: 1, limit: 20, totalPages: 1 },
                        },
                    },
                }),
            { times: 1 },
        );
        await page.goto('/', { waitUntil: 'domcontentloaded' });
        await waitForNuxtHydration(page);
        await expect(
            page
                .getByRole('link', { name: /Średnia ocen/ })
                .getByText(label, { exact: true }),
        ).toBeVisible();
    }
});
