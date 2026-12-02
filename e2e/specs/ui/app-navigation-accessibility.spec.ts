import { expect, test } from '@playwright/test';
import { authenticateMockUser } from '../../support/mockAuth';

for (const width of [390, 1440]) {
    test(`klawiatura pomija menu i odczytuje stan nawigacji przy ${width}px`, async ({
        page,
        context,
        baseURL,
    }) => {
        await authenticateMockUser(context, baseURL!, 'MANAGER');
        await page.setViewportSize({ width, height: 900 });
        await page.goto('/menedzer/osrodki', { waitUntil: 'domcontentloaded' });
        await page.locator('html[data-app-ready=true]').waitFor();
        await page.keyboard.press('Tab');
        await expect(
            page.getByRole('link', { name: 'Przejdź do treści' }),
        ).toBeFocused();
        await page.keyboard.press('Enter');
        await expect(page.locator('#app-content')).toBeFocused();
        await page.keyboard.press('Tab');
        await expect(
            page
                .getByRole('button', { name: 'Dodaj OSK', exact: true })
                .first(),
        ).toBeFocused();

        const trigger = page.locator('[data-sidebar="trigger"]');

        await expect(trigger).toHaveAccessibleName(
            'Otwórz lub zamknij panel boczny',
        );
        await expect(trigger).toHaveAttribute(
            'aria-expanded',
            width === 390 ? 'false' : 'true',
        );
        await trigger.click();

        if (width === 390) {
            const menu = page.getByRole('dialog', { name: 'Menu nawigacyjne' });

            await expect(menu).toBeVisible();
            await expect(trigger).toHaveAttribute('aria-expanded', 'true');
            await page.keyboard.press('Escape');
            await expect(menu).toBeHidden();
            await expect(trigger).toHaveAttribute('aria-expanded', 'false');
        } else {
            const rail = page.locator('[data-sidebar="rail"]');

            await expect(rail).toHaveAccessibleName(
                'Otwórz lub zamknij panel boczny',
            );
            await expect(trigger).toHaveAttribute('aria-expanded', 'false');
            await rail.click();
            await expect(trigger).toHaveAttribute('aria-expanded', 'true');
        }
    });
}

test('instruktor zmienia miesiąc polskimi przyciskami w kalendarzu wydarzeń', async ({
    page,
    context,
    baseURL,
}) => {
    await authenticateMockUser(context, baseURL!, 'INSTRUCTOR');
    await page.clock.setFixedTime(new Date('2026-12-03T08:00:00Z'));
    await page.goto('/wydarzenia', { waitUntil: 'domcontentloaded' });
    await page.locator('html[data-app-ready=true]').waitFor();
    await page
        .getByRole('button', { name: 'Wybierz dzień w kalendarzu' })
        .click();
    await expect(page.locator('[data-slot=calendar]')).toHaveAccessibleName(
        'Wybór daty, grudzień 2026',
    );
    const previous = page.getByRole('button', {
        name: 'Poprzedni miesiąc',
        exact: true,
    });
    const next = page.getByRole('button', {
        name: 'Następny miesiąc',
        exact: true,
    });

    await previous.click();
    await expect(
        page.getByText('listopad 2026', { exact: true }),
    ).toBeVisible();
    await next.click();
    await expect(
        page.getByText('grudzień 2026', { exact: true }),
    ).toBeVisible();
});
