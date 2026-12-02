import { expect, test } from '@playwright/test';
import { authenticateMockUser } from '../../support/mockAuth';

const schools = [
    { id: '11111111-1111-4111-8111-111111111111', name: 'Szkoła pierwsza' },
    { id: '22222222-2222-4222-8222-222222222222', name: 'Szkoła druga' },
];

for (const hasDefault of [true, false]) {
    test(`fleet selects the configured school from the list (default: ${hasDefault})`, async ({
        page,
        context,
        baseURL,
    }) => {
        await authenticateMockUser(context, baseURL!, 'MANAGER');
        const requested: (string | null)[] = [];
        let defaultRequests = 0;

        await page.route('**/api/driving-schools', (route) =>
            route.fulfill({
                json: {
                    success: true,
                    data: {
                        schools,
                        defaultOskId: hasDefault ? schools[1]!.id : null,
                    },
                },
            }),
        );
        await page.route('**/api/driving-schools/default', (route) => {
            defaultRequests++;

            return route.fulfill({ json: { success: true, data: null } });
        });
        await page.route('**/api/vehicles?*', (route) => {
            const schoolId = new URL(route.request().url()).searchParams.get(
                'schoolId',
            );

            requested.push(schoolId);
            const vehicles =
                schoolId === schools[1]!.id
                    ? [
                          {
                              id: '33333333-3333-4333-8333-333333333333',
                              schoolId,
                              name: 'Toyota drugiej szkoły',
                              registrationNumber: 'WA12345',
                              status: 'ACTIVE',
                              isDefault: false,
                              supportedCourseTypes: [],
                          },
                      ]
                    : [];

            return route.fulfill({
                json: { success: true, data: { vehicles } },
            });
        });
        await page.goto('/pojazdy');
        await page.locator('html[data-app-ready=true]').waitFor();

        if (hasDefault) {
            await expect
                .poll(() => requested.slice(), { timeout: 20_000 })
                .toEqual([schools[1]!.id]);
            await page.getByRole('combobox', { name: /Szkoła druga/ }).click();
            await page.getByRole('option', { name: /Szkoła pierwsza/ }).click();
            await expect
                .poll(() => requested.slice(), { timeout: 20_000 })
                .toEqual([schools[1]!.id, schools[0]!.id]);
        } else {
            const picker = page.getByRole('combobox', {
                name: /Wybierz ośrodek/,
            });

            await expect(picker).toBeVisible();
            await expect(page).toHaveURL(/\/pojazdy$/);
            expect(requested).toHaveLength(0);
            await picker.click();
            await page.getByRole('option', { name: /Szkoła druga/ }).click();
            await expect(
                page.getByRole('link', {
                    name: /Szczegóły pojazdu Toyota drugiej szkoły/,
                }),
            ).toBeVisible();
            expect(requested).toEqual([schools[1]!.id]);
        }

        expect(defaultRequests).toBe(0);
    });
}

test('powrót ze szczegółów zachowuje ośrodek i wyszukiwanie na liście floty', async ({
    page,
    context,
    baseURL,
}) => {
    await authenticateMockUser(context, baseURL!, 'MANAGER');
    const north = { ...schools[0]!, name: 'OSK Północ' };
    const south = { ...schools[1]!, name: 'OSK Południe' };
    const toyota = {
        id: '33333333-3333-4333-8333-333333333333',
        schoolId: north.id,
        name: 'Toyota Yaris',
        registrationNumber: 'WA12345',
        status: 'ACTIVE',
        isDefault: false,
        supportedCourseTypes: [],
    };
    const hyundai = {
        ...toyota,
        id: '44444444-4444-4444-8444-444444444444',
        schoolId: south.id,
        name: 'Hyundai i20',
        registrationNumber: 'WA67890',
    };
    const skoda = {
        ...hyundai,
        id: '55555555-5555-4555-8555-555555555555',
        name: 'Skoda Fabia',
        registrationNumber: 'WA55555',
    };

    await page.route('**/api/driving-schools', (route) =>
        route.fulfill({
            json: {
                success: true,
                data: { schools: [north, south], defaultOskId: north.id },
            },
        }),
    );
    const requestedSchools: (string | null)[] = [];

    await page.route('**/api/vehicles?*', (route) => {
        const schoolId = new URL(route.request().url()).searchParams.get(
            'schoolId',
        );

        requestedSchools.push(schoolId);

        return route.fulfill({
            json: {
                success: true,
                data: {
                    vehicles:
                        schoolId === south.id ? [hyundai, skoda] : [toyota],
                },
            },
        });
    });
    await page.route(`**/api/vehicles/${hyundai.id}`, (route) =>
        route.fulfill({
            json: { success: true, data: hyundai },
        }),
    );

    await page.goto('/pojazdy');
    await page.locator('html[data-app-ready=true]').waitFor();
    await expect(
        page.getByRole('link', { name: /Szczegóły pojazdu Toyota/ }),
    ).toBeVisible();
    await page.getByRole('combobox', { name: /OSK Północ/ }).click();
    await page.getByRole('option', { name: /OSK Południe/ }).click();
    const skodaDetails = page.getByRole('link', {
        name: /Szczegóły pojazdu Skoda/,
    });

    await expect(skodaDetails).toBeVisible();
    const search = page.getByPlaceholder(/Szukaj po nazwie lub rejestracji/);

    await search.fill('Hyundai');
    await expect(skodaDetails).toHaveCount(0);
    const hyundaiDetails = page.getByRole('link', {
        name: /Szczegóły pojazdu Hyundai/,
    });

    await hyundaiDetails.click();
    await expect(page).toHaveURL(new RegExp(`/pojazdy/${hyundai.id}`));

    const beforeBack = requestedSchools.length;

    await page.goBack();
    await expect(
        page.getByRole('combobox', { name: /OSK Południe/ }),
    ).toBeVisible();
    await expect(search).toHaveValue('Hyundai');
    await expect(hyundaiDetails).toBeVisible();
    await expect(skodaDetails).toHaveCount(0);
    await expect
        .poll(() => requestedSchools.slice(beforeBack))
        .toEqual([south.id]);
});
