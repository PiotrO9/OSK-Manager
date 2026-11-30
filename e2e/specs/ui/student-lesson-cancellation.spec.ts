import { test, expect, type Page } from '@playwright/test';
import { authenticateMockUser } from '../../support/mockAuth';

async function openLessonList(
    page: Page,
    baseURL: string,
    expiresInMs?: number,
    conflict = false,
) {
    await authenticateMockUser(page.context(), baseURL, 'STUDENT');
    await page.clock.install();
    const deadline = new Date(
        (await page.evaluate(() => Date.now())) + (expiresInMs ?? 86400000),
    ).toISOString();
    const startTime = new Date(Date.parse(deadline) + 86400000).toISOString();
    const endTime = new Date(Date.parse(startTime) + 5400000).toISOString();
    const item = {
        id: '686ee89a-f0bc-4a71-92b0-367bd1ad85a9',
        kind: 'lesson',
        type: 'PRACTICE',
        status: 'SCHEDULED',
        startTime,
        endTime,
        studentCancellation: { deadline, noticeHours: 24, allowed: true },
    };
    const writes: unknown[] = [];
    let moved = false;

    await page.route('**/api/schedule/me?**', (route) =>
        route.fulfill({
            json: {
                success: true,
                data: {
                    items:
                        writes.length && !conflict
                            ? []
                            : [
                                  {
                                      ...item,
                                      startTime: moved ? endTime : startTime,
                                      endTime: moved
                                          ? new Date(
                                                Date.parse(endTime) + 3600000,
                                            ).toISOString()
                                          : endTime,
                                  },
                              ],
                },
            },
        }),
    );
    await page.route('**/api/lessons/*/cancel', (route) => {
        writes.push(route.request().postDataJSON());

        if (conflict) {
            moved = true;

            return route.fulfill({
                status: 409,
                json: {
                    statusCode: 409,
                    data: {
                        code: 'LESSON_CHANGED',
                        details: {
                            currentStartTime: endTime,
                            currentEndTime: new Date(
                                Date.parse(endTime) + 3600000,
                            ).toISOString(),
                        },
                    },
                },
            });
        }

        return route.fulfill({
            json: {
                success: true,
                data: { lesson: { ...item, status: 'CANCELLED' } },
            },
        });
    });
    await page.goto('/moje-lekcje');
    await page.locator('html[data-app-ready=true]').waitFor();
    await page.getByRole('tab', { name: 'Lista' }).click();
    await page.getByRole('button', { name: 'Następny tydzień' }).click();
    const trigger = page.getByRole('button', { name: /Odwołaj jazdę/ });

    await expect(trigger).toBeVisible();

    return { trigger, writes, startTime, endTime };
}

test('student confirms a snapshot once after a fresh five-second delay', async ({
    page,
    baseURL,
}) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const { trigger, writes, startTime, endTime } = await openLessonList(
        page,
        baseURL!,
    );

    await trigger.click();
    const dialog = page.getByRole('dialog');
    const confirm = dialog.getByRole('button', { name: /Odwołaj jazdę/ });
    const keep = dialog.getByRole('button', { name: 'Zachowaj jazdę' });

    await expect(keep).toBeFocused();
    await expect(confirm).toBeDisabled();
    await page.clock.fastForward(5000);
    await expect(confirm).toBeEnabled();
    await keep.click();
    await trigger.click();
    await expect(confirm).toBeDisabled();
    await page.keyboard.press('Enter');
    await expect(dialog).toHaveCount(0);
    expect(writes).toHaveLength(0);
    await trigger.click();
    await page.clock.fastForward(5100);
    await confirm.click();
    await expect(dialog).toHaveCount(0);
    expect(writes).toEqual([
        { expectedStartTime: startTime, expectedEndTime: endTime },
    ]);
    await expect(trigger).toHaveCount(0);
});

test('deadline expiring inside the confirmation prevents cancellation', async ({
    page,
    baseURL,
}) => {
    const { trigger, writes } = await openLessonList(page, baseURL!, 60000);

    await trigger.click();
    const dialog = page.getByRole('dialog');

    await page.clock.fastForward(61000);
    await expect(dialog.getByText(/skontaktuj się z biurem/)).toBeVisible();
    await expect(
        dialog.getByRole('button', { name: /Odwołaj jazdę/ }),
    ).toBeDisabled();
    expect(writes).toHaveLength(0);
});

test('a changed lesson in the details flow requires fresh confirmation', async ({
    page,
    baseURL,
}) => {
    const { writes, startTime, endTime } = await openLessonList(
        page,
        baseURL!,
        undefined,
        true,
    );

    await page.getByRole('button', { name: /Otwórz szczegóły jazdy/ }).click();
    await page
        .getByRole('dialog')
        .getByRole('button', { name: 'Odwołaj jazdę' })
        .click();
    const dialog = page.getByRole('dialog', { name: 'Odwołać jazdę?' });

    await expect(dialog).toBeVisible();
    await page.clock.fastForward(5100);
    await dialog.getByRole('button', { name: 'Odwołaj jazdę' }).click();
    await expect(dialog).toHaveCount(0);
    await expect(
        page.getByText(/Termin jazdy uległ zmianie. Aktualny termin:/).first(),
    ).toBeVisible();
    expect(writes).toEqual([
        { expectedStartTime: startTime, expectedEndTime: endTime },
    ]);
});
