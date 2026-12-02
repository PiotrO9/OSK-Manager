import { expect, test } from '@playwright/test';
import { authenticateMockUser } from '../../support/mockAuth';

test('kierownik zakłada pierwszy ośrodek i może przypisać go nowemu kursantowi', async ({
    page,
    context,
    baseURL,
}) => {
    await authenticateMockUser(context, baseURL!, 'MANAGER');
    const school = {
        id: '88888888-8888-4888-8888-888888888888',
        name: 'OSK Pierwszy',
        isDefault: true,
    };
    let created = false;

    await page.route('**/api/driving-schools', (route) => {
        if (route.request().method() === 'POST') {
            expect(route.request().postDataJSON().name).toBe(school.name);
            created = true;

            return route.fulfill({
                status: 201,
                json: { success: true, data: school },
            });
        }

        return route.fulfill({
            json: {
                success: true,
                data: {
                    schools: created ? [school] : [],
                    defaultOskId: created ? school.id : null,
                },
            },
        });
    });
    await page.route('**/api/driving-schools/default', (route) =>
        route.fulfill({
            json: { success: true, data: created ? school : null },
        }),
    );
    await page.goto('/menedzer/kursanci', { waitUntil: 'domcontentloaded' });
    await page.locator('html[data-app-ready=true]').waitFor();
    const register = page.getByRole('button', {
        name: 'Otwórz formularz dodawania kursanta',
    });

    await register.click();
    const dialog = page.getByRole('dialog', { name: 'Nowy kursant' });

    await expect(dialog).toContainText(
        'Aby dodać kursanta, najpierw utwórz ośrodek',
    );
    await expect(dialog.getByRole('textbox')).toHaveCount(0);
    const addSchool = dialog.getByRole('link', { name: 'Dodaj ośrodek' });

    await addSchool.click();
    await expect(page).toHaveURL(/\/menedzer\/osrodki\/dodaj$/);
    await page
        .getByRole('textbox', { name: 'Nazwa', exact: true })
        .fill(school.name);
    await page.getByRole('button', { name: 'Dodaj szkołę' }).click();
    await expect(page).toHaveURL(/\/menedzer\/osrodki$/);
    expect(created).toBe(true);
    await page.goto('/menedzer/kursanci', { waitUntil: 'domcontentloaded' });
    await page.locator('html[data-app-ready=true]').waitFor();
    await register.click();
    const picker = dialog.getByRole('combobox', {
        name: 'Wybierz szkołę jazdy dla kursanta',
    });

    await picker.click();
    await page.getByRole('option', { name: school.name }).click();
    await expect(picker).toContainText(school.name);
    await expect(addSchool).toHaveCount(0);
});
