import { expect, test } from '@playwright/test';
import { authenticateMockUser } from '../../support/mockAuth';

for (const width of [390, 1440]) {
    test(`school fields stay separated and the cancellation notice persists at ${width}px`, async ({
        page,
        context,
        baseURL,
    }) => {
        await authenticateMockUser(context, baseURL!, 'MANAGER');
        const schoolName = `OSK E2E ${width}`;
        const created = await context.request.post('/api/driving-schools', {
            data: { name: schoolName },
        });

        await expect(created).toBeOK();
        const { data: school } = await created.json();
        const editPath = `/menedzer/osrodki/${school.id}/edytuj`;

        await page.setViewportSize({ width, height: 900 });
        await page.goto(editPath);
        await expect(page.getByLabel('Nazwa', { exact: true })).toHaveValue(
            schoolName,
        );
        const fields = page.getByRole('group', { name: 'Dane szkoły jazdy' });

        for (const [previous, next] of [
            ['Nazwa', 'Miasto'],
            ['Miasto', 'Adres'],
        ]) {
            const input = await fields.getByLabel(previous).boundingBox();
            const label = await fields
                .locator('label')
                .filter({ hasText: next })
                .boundingBox();

            expect(input).toBeTruthy();
            expect(label).toBeTruthy();
            expect(label!.y - (input!.y + input!.height)).toBeCloseTo(16, 0);
        }

        const notice = page.getByLabel(
            'Minimalne wyprzedzenie odwołania jazdy',
        );
        const save = page.getByRole('button', { name: 'Zapisz zmiany' });

        await notice.fill('-1');
        await expect(save).toBeDisabled();
        await notice.fill('17');
        await save.click();
        await expect(page).toHaveURL(/\/menedzer\/osrodki\/?$/);
        await page.goto(editPath);
        await expect(notice).toHaveValue('17');
    });
}
