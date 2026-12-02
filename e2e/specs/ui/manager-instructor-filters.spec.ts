import { expect, test } from '@playwright/test';
import { authenticateMockUser } from '../../support/mockAuth';

test('manager can edit and remove an instructor email filter', async ({
    context,
    page,
    baseURL,
}) => {
    await authenticateMockUser(context, baseURL!, 'MANAGER');
    const school = {
        id: '123e4567-e89b-12d3-a456-426614174000',
        name: 'OSK Testowa',
        isDefault: true,
    };

    await page.route('**/api/driving-schools', (route) =>
        route.fulfill({ json: { success: true, data: [school] } }),
    );
    await page.route('**/api/driving-schools/default', (route) =>
        route.fulfill({ json: { success: true, data: school } }),
    );
    await page.goto('/menedzer/instruktorzy');
    await page.locator('html[data-app-ready=true]').waitFor();
    await page.getByRole('button', { name: /^Dodaj filtr/ }).click();
    await page.locator('#instructor-advanced-filter-field').click();
    await page.getByRole('option', { name: 'E-mail', exact: true }).click();
    const text = page.locator('#instructor-advanced-filter-text');
    const apply = page.getByRole('button', { name: 'Zastosuj filtr' });

    await text.fill('pierwszy');
    await apply.click();
    await page.getByRole('button', { name: /Edytuj filtr.*pierwszy/i }).click();
    await expect(text).toHaveValue('pierwszy');
    await text.fill('drugi');
    await apply.click();
    const remove = page.getByRole('button', { name: /Usuń filtr.*drugi/i });

    await remove.click();
    await expect(remove).toHaveCount(0);
    await expect(
        page.getByRole('button', { name: /^Edytuj filtr/ }),
    ).toHaveCount(0);
});
