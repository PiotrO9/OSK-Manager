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
            requested.push(
                new URL(route.request().url()).searchParams.get('schoolId'),
            );

            return route.fulfill({
                json: { success: true, data: { vehicles: [] } },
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
            await expect(page).toHaveURL(/\/menedzer\/osrodki$/);
            expect(requested).toHaveLength(0);
        }

        expect(defaultRequests).toBe(0);
    });
}
