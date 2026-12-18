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

test('konflikt teorii zachowuje formularz i pozwala zmienić godzinę', async ({
    page,
    context,
    baseURL,
}) => {
    await authenticateMockUser(context, baseURL!, 'MANAGER');
    const instructorId = '123e4567-e89b-12d3-a456-426614174001';
    const attempts: string[] = [];
    const policy = { minDurationMinutes: 45, maxDurationMinutes: 180 };

    await page.route('**/api/schedule/availability-options', (route) =>
        route.fulfill({
            json: {
                success: true,
                data: {
                    stepMinutes: 15,
                    policy,
                    options: [
                        { startTime: '10:00', endTimes: ['10:45'] },
                        { startTime: '11:00', endTimes: ['11:45'] },
                    ],
                },
            },
        }),
    );
    await page.route('**/api/schedule/availability-check', (route) =>
        route.fulfill({
            json: {
                success: true,
                data: { available: true, policy, issues: [] },
            },
        }),
    );
    const raw = 'Time slot conflicts with a scheduled block';

    await page.route('**/api/events', (route) => {
        const body = route.request().postDataJSON();

        attempts.push(body.startTime);

        if (attempts.length === 1)
            return route.fulfill({
                status: 409,
                json: {
                    statusCode: 409,
                    statusMessage: raw,
                    data: { code: 'INSTRUCTOR_BUSY' },
                },
            });

        return route.fulfill({
            json: {
                success: true,
                data: { event: { ...body, id: 'event', status: 'SCHEDULED' } },
            },
        });
    });
    await page.goto(`/menedzer/instruktorzy/${instructorId}/terminarz`);
    await page.locator('html[data-app-ready=true]').waitFor();
    await page.getByRole('button', { name: 'Dodaj blok' }).click();
    const date = page.locator('#event-date');

    await date.click();
    await page
        .locator(
            '[data-slot=calendar-cell-trigger]:not([data-outside-view]):not([data-disabled])',
        )
        .nth(3)
        .click();
    const chosenDate = await date.innerText();
    const submit = page
        .getByRole('dialog')
        .getByRole('button', { name: 'Dodaj blok' });

    await submit.click();
    await expect(
        page.getByText('Wybrany termin jest już zajęty. Wybierz inny termin.'),
    ).toBeVisible();
    await expect(page.getByText(raw)).toHaveCount(0);
    await expect(date).toHaveText(chosenDate);
    const start = page.locator('#event-start-time');

    await expect(start).toHaveText('10:00');
    await expect(page.locator('#event-end-time')).toHaveText('10:45');
    await start.click();
    await page
        .locator('[data-clock-option]')
        .filter({ hasText: /^11$/ })
        .click();
    await page.getByRole('button', { name: 'Zastosuj' }).click();
    await expect(start).toHaveText('11:00');
    await submit.click();
    await expect(date).toBeHidden();
    expect(attempts).toHaveLength(2);
    expect(Date.parse(attempts[1]!) - Date.parse(attempts[0]!)).toBe(3600000);
});
