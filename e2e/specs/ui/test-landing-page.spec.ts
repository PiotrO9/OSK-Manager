import { expect, test } from '@playwright/test';

for (const width of [375, 1280]) {
    test(`Publiczna prezentacja rezerwacji przy szerokości ${width}`, async ({
        page,
    }) => {
        await page.setViewportSize({ width, height: 850 });
        await page.goto('/test-landing-page');
        await page.locator('html[data-app-ready="true"]').waitFor();
        await expect(page.getByRole('heading', { level: 1 })).toContainText(
            'Mniej telefonów',
        );
        await expect(
            page.getByText('Program dla szkół jazdy', { exact: true }),
        ).toBeVisible();
        expect(
            await page.evaluate(() => document.documentElement.scrollWidth),
        ).toBe(width);
        await page
            .getByRole('link', { name: 'Zobacz, jak działa OSK Manager' })
            .click();
        const demo = page.locator('#prezentacja');

        await expect(
            demo.getByText('Wolny termin', { exact: true }),
        ).toBeVisible();
        await demo.getByRole('button', { name: 'Kursant' }).click();
        await demo.getByRole('button', { name: 'Wybierz termin' }).click();
        await expect(demo.getByRole('status')).toHaveText('Zarezerwowano');
        await demo.getByRole('button', { name: 'Instruktor' }).click();
        await expect(demo.getByText('Jazda · Jan Nowak')).toBeVisible();
        await expect(demo.locator('.highlight:visible')).toContainText(
            '10:00–11:00',
        );
    });
}

test('Gość nadal potrzebuje logowania do pulpitu i grafiku', async ({
    page,
}) => {
    for (const path of ['/', '/menedzer/harmonogram']) {
        await page.goto(path);
        await expect(page).toHaveURL(/\/logowanie$/);
    }
});
test('Po logowaniu z prezentacji kursant trafia na pulpit', async ({
    page,

    baseURL,
}) => {
    await page.goto('/test-landing-page');
    await page.locator('html[data-app-ready="true"]').waitFor();
    await page.getByRole('link', { name: 'Zaloguj się' }).first().click();
    await expect(page).toHaveURL(/\/logowanie$/);

    await page.route('**/api/auth/{login,me}', (route) =>
        route.fulfill({
            json: {
                success: true,
                data: {
                    user: {
                        id: '1',
                        email: 'student001@post.pl',
                        name: 'Kamil Kursant',
                        role: 'STUDENT',
                        drivingSchools: [],
                        defaultOskId: null,
                    },
                },
            },
        }),
    );
    await page.getByLabel('Adres e-mail').fill('student001@post.pl');
    await page.getByLabel('Hasło', { exact: true }).fill('student001');
    await page.getByRole('button', { name: 'Zaloguj się' }).click();
    await expect(page).toHaveURL(`${baseURL!}/`);
    await expect(page).toHaveTitle(/Pulpit/);
});
