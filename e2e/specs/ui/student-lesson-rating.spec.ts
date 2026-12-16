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
