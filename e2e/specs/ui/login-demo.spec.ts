import { expect, test } from '@playwright/test';

test('fills each demo account, masks its password and focuses the first invalid field', async ({
    page,
}) => {
    await page.goto('/logowanie');
    const email = page.getByLabel('Adres e-mail');
    const password = page.getByLabel('Hasło', { exact: true });
    const submit = page.getByRole('button', { name: 'Zaloguj się' });

    await submit.click();
    await expect(email).toBeFocused();
    await email.fill('user@example.test');
    await submit.click();
    await expect(password).toBeFocused();
    const demo = page.getByRole('region', {
        name: 'Demo: szybkie uzupełnianie formularza logowania',
    });

    for (const [label, account] of [
        ['managera', 'manager001'],
        ['kursanta', 'student001'],
        ['instruktora', 'instructor001'],
    ] as const) {
        await page.getByRole('button', { name: 'Pokaż hasło' }).click();
        await expect(password).toHaveAttribute('type', 'text');
        const role = demo.getByRole('button', {
            name: `Demo: wstaw dane konta ${label} w formularz`,
        });

        await role.click();
        await expect(email).toHaveValue(`${account}@post.pl`);
        await expect(password).toHaveValue(account);
        await expect(password).toHaveAttribute('type', 'password');
        await expect(role).toHaveAttribute('aria-pressed', 'true');
        await expect(demo.getByRole('button', { pressed: true })).toHaveCount(
            1,
        );
    }

    await password.fill('different');
    await expect(demo.getByRole('button', { pressed: true })).toHaveCount(0);
});
