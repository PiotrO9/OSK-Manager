import { expect, test, type Browser } from '@playwright/test';
import { authenticateMockUser } from '../../support/mockAuth';

function createNoteSession(browser: Browser, baseURL: string) {
    const userId = '11111111-1111-4111-8111-111111111111';
    let notes: string | null = null;

    async function session(width: number) {
        const context = await browser.newContext({
            baseURL,
            viewport: { width, height: 900 },
        });

        await authenticateMockUser(context, baseURL!, 'MANAGER');
        const page = await context.newPage();

        await page.route(`**/api/students/${userId}`, (route) => {
            if (route.request().method() === 'PATCH') {
                const body = route.request().postDataJSON();

                if (body.expectedNotes !== notes)
                    return route.fulfill({
                        status: 409,
                        json: { message: 'Konflikt' },
                    });

                notes = body.notes;
            }

            return route.fulfill({
                json: {
                    success: true,
                    data: {
                        id: '22222222-2222-4222-8222-222222222222',
                        schoolId: '33333333-3333-4333-8333-333333333333',
                        userId,
                        firstName: 'Adam',
                        lastName: 'Testowy',
                        email: 'student@example.test',
                        courses: [],
                        notes,
                    },
                },
            });
        });
        await page.goto(`/menedzer/kursanci/${userId}`);
        await page.getByLabel('Edytuj notatkę o kursancie').click();

        return page;
    }

    return session;
}

test('two sessions compare and reconcile a student note', async ({
    browser,
    baseURL,
}) => {
    const session = createNoteSession(browser, baseURL!);
    const a = await session(1440),
        b = await session(390);
    const first = 'Pierwsza linia\nDruga linia';

    await a.getByLabel('Treść notatki o kursancie').fill(first);
    await b.getByLabel('Treść notatki o kursancie').fill('Inny wpis');
    await a.getByLabel('Zapisz notatkę').click();
    await expect(a.getByText('Zapisano notatkę')).toBeVisible();
    await b.getByLabel('Zapisz notatkę').click();
    await expect(b.getByText(first)).toBeVisible();
    await expect(b.getByText('Zapisano notatkę')).toHaveCount(0);
    await expect(b.getByLabel('Treść notatki o kursancie')).toHaveValue(
        'Inny wpis',
    );
    const merged = `${first}\nInny wpis`;

    await b.getByLabel('Treść notatki o kursancie').fill(merged);
    await b.getByLabel('Zapisz uzgodnioną treść').click();
    await expect(b.getByText('Zapisano notatkę')).toBeVisible();

    for (const page of [a, b]) {
        await page.reload();
        await expect(page.getByText(merged)).toBeVisible();
        await page.context().close();
    }
});

for (const width of [390, 1440]) {
    test(`wraps and preserves long notes at ${width}`, async ({
        browser,
        baseURL,
    }) => {
        const page = await createNoteSession(browser, baseURL!)(width);
        const editor = page.getByLabel('Treść notatki o kursancie');

        for (const content of [
            `Zażółć ${'x'.repeat(4900)}`,
            `Długi opis ${'a'.repeat(4989)}`,
            'Pierwszy akapit\n\nDrugi akapit',
        ]) {
            await editor.fill(content);
            await page.getByLabel('Zapisz notatkę').click();
            await expect(page.getByText('Zapisano notatkę')).toBeVisible();
            await page.reload();
            const paragraph = page
                .getByRole('region', { name: 'Notatka o kursancie' })
                .locator('p.whitespace-pre-wrap');

            await expect(paragraph).toBeVisible();
            expect(await paragraph.textContent()).toBe(content);
            expect(
                await paragraph.evaluate(
                    (el) =>
                        el.scrollWidth <= el.clientWidth &&
                        el.getBoundingClientRect().right <= innerWidth &&
                        document.documentElement.scrollWidth <= innerWidth,
                ),
            ).toBe(true);
            await page.getByLabel('Edytuj notatkę o kursancie').click();
            await expect(editor).toHaveValue(content);
        }

        await page.context().close();
    });
}
