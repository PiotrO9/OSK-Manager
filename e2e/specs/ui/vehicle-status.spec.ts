import { expect, test, type Page } from '@playwright/test';
import { authenticateMockUser } from '../../support/mockAuth';

const school = {
    id: '11111111-1111-4111-8111-111111111111',
    name: 'OSK Warszawa',
};

async function mockFleet(page: Page, singleVehicle = false) {
    const vehicle = {
        id: '33333333-3333-4333-8333-333333333333',
        schoolId: school.id,
        name: 'Toyota Corolla',
        registrationNumber: 'DW00001',
        status: 'ACTIVE',
        unavailableUntil: null,
        isDefault: false,
        supportedCourseTypes: [],
    };
    const vehicles = [
        vehicle,
        {
            ...vehicle,
            id: '44444444-4444-4444-8444-444444444444',
            name: 'Honda CB500F',
            registrationNumber: 'WA12345',
        },
        {
            ...vehicle,
            id: '55555555-5555-4555-8555-555555555555',
            name: 'MAN TGL',
            registrationNumber: 'DW00003',
            status: 'UNAVAILABLE',
        },
    ];
    const envelope = (data: unknown) => ({ json: { success: true, data } });

    await page.route('**/api/driving-schools', (route) =>
        route.fulfill(envelope({ schools: [school], defaultOskId: school.id })),
    );
    await page.route('**/api/vehicles?*', (route) =>
        route.fulfill(
            envelope({ vehicles: singleVehicle ? [vehicle] : vehicles }),
        ),
    );
    await page.route(`**/api/vehicles/${vehicle.id}/status`, (route) => {
        Object.assign(vehicle, route.request().postDataJSON());

        return route.fulfill(envelope(vehicle));
    });

    return vehicle;
}

async function openStatus(page: Page) {
    await page.goto('/pojazdy');
    await page.locator('html[data-app-ready=true]').waitFor();
    await page.getByRole('tab', { name: 'Status' }).click();
}

test.beforeEach(async ({ context, baseURL }) => {
    await authenticateMockUser(context, baseURL!, 'MANAGER');
});

test.describe('vehicle availability after midnight in Warsaw', () => {
    test.use({ timezoneId: 'America/Los_Angeles' });

    test('persists calendar dates across the year boundary', async ({
        page,
    }) => {
        const vehicle = await mockFleet(page, true);

        await page.clock.setFixedTime(new Date('2026-12-17T23:26:00Z'));
        await openStatus(page);
        await page.getByRole('switch', { name: /Toyota/ }).click();

        for (const [preset, value, label] of [
            ['7 dni', '2026-12-25', '25 grudnia 2026'],
            ['14 dni', '2027-01-01', '1 stycznia 2027'],
        ] as const) {
            await page
                .getByRole('button', { name: preset, exact: true })
                .click();
            await expect.poll(() => vehicle.unavailableUntil).toBe(value);
            await openStatus(page);
            await expect(page.getByText(label, { exact: true })).toBeVisible();
        }
    });
});

test('keeps fleet filters usable with expanded navigation', async ({
    page,
}) => {
    await mockFleet(page);
    await openStatus(page);
    const search = page.getByRole('searchbox');
    const filter = page.getByRole('combobox', {
        name: 'Filtr dostępności pojazdu',
    });
    const clear = page.getByRole('button', { name: 'Wyczyść filtry' });
    const switches = page.getByRole('switch', { name: /Zmień status pojazdu/ });

    await search.fill('DW0');
    await expect(switches).toHaveCount(2);

    for (const width of [820, 834, 850, 860, 1280, 390]) {
        await page.setViewportSize({ width, height: 900 });

        if (width >= 820) {
            await expect(
                page.locator('[data-slot="sidebar"][data-state="expanded"]'),
            ).toBeVisible();
        }

        await expect
            .poll(
                () =>
                    search.evaluate((input) => {
                        const style = getComputedStyle(input);

                        return (
                            input.clientWidth -
                            parseFloat(style.paddingLeft) -
                            parseFloat(style.paddingRight)
                        );
                    }),
                { message: `Space for DW0 at ${width}` },
            )
            .toBeGreaterThan(45);
        const box = (await search.boundingBox())!;
        const status = (await filter.boundingBox())!;

        expect(
            status.y >= box.y + box.height || status.x >= box.x + box.width,
        ).toBe(true);
        await clear.click({ trial: true });
    }

    await page.setViewportSize({ width: 820, height: 900 });
    await filter.click();
    await page.getByRole('option', { name: 'Dostępne', exact: true }).click();
    await expect(search).toHaveValue('DW0');
    await expect(switches).toHaveCount(1);
    await clear.click();
    await expect(search).toHaveValue('');
    await expect(switches).toHaveCount(3);
});

function controlsFitCards(cards: Element[]) {
    return (
        cards.length === 3 &&
        cards.every((card) => {
            const bounds = card.getBoundingClientRect();
            const row = card.querySelector('[role="switch"]')?.parentElement;

            if (!row || card.scrollWidth > card.clientWidth) return false;

            const controls = Array.from(row.children);

            return (
                controls.length === 3 &&
                controls.every((control) => {
                    const rect = control.getBoundingClientRect();

                    return (
                        rect.width > 0 &&
                        rect.left >= bounds.left &&
                        rect.right <= bounds.right &&
                        control.scrollWidth <= control.clientWidth
                    );
                })
            );
        })
    );
}

test('keeps switches inside their own vehicle cards', async ({ page }) => {
    await mockFleet(page);
    await openStatus(page);
    const cards = page.locator('#vehicles-status-panel > .grid > div');
    const toyota = page.getByRole('switch', { name: /Toyota/ });

    await expect(cards).toHaveCount(3);
    await toyota.click();
    await expect(toyota).not.toBeChecked();
    await expect(page.getByRole('switch', { name: /Honda/ })).toBeChecked();
    await expect(
        page.getByRole('switch', { name: /MAN TGL/ }),
    ).not.toBeChecked();
    await cards
        .first()
        .getByRole('button', { name: '7 dni', exact: true })
        .click();
    await expect(
        cards.first().getByRole('button', { name: 'Zapisz' }),
    ).toBeEnabled();

    for (const width of [1280, 820, 900, 1366, 1440, 390]) {
        await page.setViewportSize({ width, height: 1000 });

        if (width >= 820) {
            await expect(
                page.locator('[data-slot="sidebar"][data-state="expanded"]'),
            ).toBeVisible();
        }

        await expect
            .poll(() => cards.evaluateAll(controlsFitCards), {
                message: `Controls fit at ${width}`,
            })
            .toBe(true);
        const first = (await cards.first().boundingBox())!;
        const second = (await cards.nth(1).boundingBox())!;

        if (width === 390) expect(second.x).toBe(first.x);

        if (width >= 1280) expect(second.x).toBeGreaterThan(first.x);
    }

    await toyota.click();
    await expect(toyota).toBeChecked();
    await expect(
        page.getByRole('switch', { name: /MAN TGL/ }),
    ).not.toBeChecked();
});
