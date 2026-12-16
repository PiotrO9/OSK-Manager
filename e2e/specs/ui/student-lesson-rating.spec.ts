import { test, expect } from '@playwright/test';
import { authenticateMockUser } from '../../support/mockAuth';

test.beforeEach(async ({ page, context, baseURL }) => {
    await authenticateMockUser(context, baseURL!, 'STUDENT');
    await page.clock.install({ time: new Date('2026-11-30T12:00:00Z') });
    await page.route('**/api/schedule/me?**', (route) =>
        route.fulfill({
            json: {
                success: true,
                data: {
                    items: [
                        {
                            id: '04bb6a7c-533f-4614-8a87-ea5f36ddb6fd',
                            kind: 'lesson',
                            type: 'PRACTICE',
                            status: 'COMPLETED',
                            startTime: '2026-11-30T08:00:00Z',
                            endTime: '2026-11-30T09:30:00Z',
                        },
                    ],
                },
            },
        }),
    );
    await page.goto('/moje-lekcje');
    await page.locator('html[data-app-ready=true]').waitFor();
    await page.getByRole('button', { name: 'Pokaż oceny' }).click();
    await expect(page.getByRole('radio')).toHaveCount(5);
});

test('one tab stop and native arrows in lesson rating', async ({ page }) => {
    const ratings = page.getByRole('radio');

    await page.getByRole('button', { name: /Do oceny/ }).focus();
    await page.keyboard.press('Tab');
    await expect(ratings.first()).toBeFocused();
    await page.keyboard.press('Space');
    await expect(ratings.first()).toBeChecked();

    for (const [key, index] of [
        ['ArrowRight', 1],
        ['ArrowDown', 2],
        ['ArrowLeft', 1],
        ['ArrowUp', 0],
    ] as const) {
        await page.keyboard.press(key);
        await expect(ratings.nth(index)).toBeFocused();
        await expect(ratings.nth(index)).toBeChecked();
    }

    await expect(page.locator('input:focus-visible + span')).not.toHaveCSS(
        'box-shadow',
        'none',
    );
    await page.keyboard.press('Tab');
    await expect(page.locator('#lesson-rating-comment')).toBeFocused();
    await ratings.last().click();
    await expect(ratings.last()).toBeChecked();
});

test.describe('mobile rating', () => {
    test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });
    test('select rating by touch', async ({ page }) => {
        const radio = page.getByRole('radio').nth(2);

        await radio.tap();
        await expect(radio).toBeChecked();
    });
});

for (const method of ['keyboard', 'mouse', 'touch']) {
    test.describe(method, () => {
        test.use({
            hasTouch: method === 'touch',
            viewport: { width: method === 'touch' ? 390 : 1280, height: 850 },
        });
        test('rating validation clears without submitting', async ({
            page,
        }) => {
            const writes: string[] = [];

            page.on('request', (req) => {
                if (req.method() === 'POST' && req.url().includes('rating'))
                    writes.push(req.url());
            });
            const comment = page.locator('#lesson-rating-comment');

            await comment.fill('Uwagi do jazdy');
            const submit = page.getByRole('button', { name: 'Dodaj opinię' });
            const error = page.getByText('Wybierz ocenę od 1 do 5.');

            await submit.click();
            await expect(error).toBeVisible();
            const ratings = page.getByRole('radio');

            for (let i = 0; i < 5; i++) {
                const radio = ratings.nth(i);

                if (method === 'keyboard') await radio.press('Space');
                else if (method === 'touch') await radio.tap();
                else await radio.click();

                await expect(radio).toBeChecked();
                await expect(error).toHaveCount(0);
                await expect(comment).toHaveValue('Uwagi do jazdy');
            }

            expect(writes).toEqual([]);
        });
    });
}
