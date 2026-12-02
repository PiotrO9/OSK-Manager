import { expect, test } from '@playwright/test';
import { authenticateMockUser } from '../../support/mockAuth';

test('blok instruktora respektuje minimalny czas trwania i zmianę dnia', async ({
    page,
    context,
    baseURL,
}) => {
    await authenticateMockUser(context, baseURL!, 'MANAGER');
    const instructorId = '123e4567-e89b-12d3-a456-426614174001';
    const dates: string[] = [];

    await page.route('**/api/schedule/availability-options', (route) => {
        const { date } = route.request().postDataJSON();

        dates.push(date);

        return route.fulfill({
            json: {
                success: true,
                data: {
                    stepMinutes: 15,
                    policy: { minDurationMinutes: 45, maxDurationMinutes: 180 },
                    options:
                        date === dates[0]
                            ? [
                                  {
                                      startTime: '10:00',
                                      endTimes: ['10:45', '10:30', '11:00'],
                                  },
                              ]
                            : [],
                },
            },
        });
    });
    await page.goto(`/menedzer/instruktorzy/${instructorId}/terminarz`);
    await page.locator('html[data-app-ready=true]').waitFor();
    await page.getByRole('button', { name: 'Dodaj blok' }).click();
    const date = page.locator('#event-date');
    const start = page.locator('#event-start-time');
    const end = page.locator('#event-end-time');
    const days = page.locator(
        '[data-slot="calendar-cell-trigger"]:not([data-outside-view]):not([data-disabled])',
    );

    await expect(start).toBeDisabled();
    await date.click();
    await days.nth(10).click();
    await expect(start).toHaveText('10:00');
    await expect(end).toHaveText('10:45');
    await end.click();
    const presets = page.locator('.time-picker-preset');

    await expect(presets.filter({ hasText: '30' })).toBeDisabled();
    await expect(presets.filter({ hasText: '45' })).toBeEnabled();
    await page.getByRole('button', { name: 'Zastosuj' }).click();
    await date.click();
    await days.nth(11).click();
    await expect.poll(() => new Set(dates).size).toBe(2);
    await expect(start).toHaveText('Wybierz godzinę');
    await expect(end).toHaveText('Wybierz godzinę');
});
