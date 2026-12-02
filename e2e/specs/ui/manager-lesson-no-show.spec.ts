import { expect, test } from '@playwright/test';
import { authenticateMockUser } from '../../support/mockAuth';

const school = {
    id: '00000000-1000-4000-8000-000000000009',
    name: 'OSK Test',
    isDefault: true,
};
const instructor = {
    id: '00000000-1000-4000-8000-000000000011',
    firstName: 'Jan',
    lastName: 'Kowalski',
};
const lesson = {
    id: '00000000-1000-4000-8000-000000000010',
    kind: 'lesson',
    type: 'PRACTICE',
    status: 'SCHEDULED',
    startTime: '2026-12-07T09:00:00.000Z',
    endTime: '2026-12-07T10:30:00.000Z',
    student: {
        id: '00000000-1000-4000-8000-000000000012',
        firstName: 'Janina',
        lastName: 'Testowa',
    },
    instructor,
};

for (const scenario of [
    { view: 'day', width: 390, conflict: false },
    { view: 'week', width: 1440, conflict: false },
    { view: 'day', width: 1440, conflict: true },
]) {
    test(`manager confirms a no-show in ${scenario.view} at ${scenario.width}px, conflict=${scenario.conflict}`, async ({
        page,
        context,
        baseURL,
    }) => {
        await authenticateMockUser(context, baseURL!, 'MANAGER');
        await page.setViewportSize({ width: scenario.width, height: 900 });
        await page.clock.setFixedTime(new Date('2026-12-07T12:00:00Z'));
        let status = 'SCHEDULED';
        let requests = 0;

        await page.route('**/api/driving-schools', (r) =>
            r.fulfill({ json: { success: true, data: [school] } }),
        );
        await page.route('**/api/driving-schools/*/availability/slots?*', (r) =>
            r.fulfill({
                json: { success: true, data: { slots: [], total: 0 } },
            }),
        );
        await page.route('**/api/driving-schools/*/schedule?*', (r) =>
            r.fulfill({
                json: {
                    success: true,
                    data: {
                        items: [{ ...lesson, status }],
                        instructors: [instructor],
                        failedInstructorIds: [],
                    },
                },
            }),
        );
        await page.route(`**/api/lessons/${lesson.id}/no-show`, (r) => {
            requests++;
            expect(r.request().method()).toBe('PATCH');
            expect(r.request().postDataJSON()).toEqual({
                expectedStartTime: lesson.startTime,
                expectedEndTime: lesson.endTime,
            });
            status = scenario.conflict ? 'COMPLETED' : 'NO_SHOW';

            return scenario.conflict
                ? r.fulfill({
                      status: 409,
                      json: { success: false, code: 'LESSON_NO_SHOW_CONFLICT' },
                  })
                : r.fulfill({
                      json: {
                          success: true,
                          data: {
                              id: lesson.id,
                              status,
                              noShowConfirmedAt: '2026-12-07T12:00:00Z',
                          },
                      },
                  });
        });
        await page.goto(
            `/menedzer/harmonogram?view=${scenario.view}&date=2026-12-07`,
        );
        const action = page
            .getByRole('button', {
                name: /Potwierdź nieobecność.*Janina Testowa/,
            })
            .first();

        await action.click();
        const dialog = page.getByRole('dialog', {
            name: 'Potwierdzić nieobecność kursanta?',
        });

        await expect(dialog).toContainText('Janina Testowa');
        await expect(dialog.getByText('90 min', { exact: true })).toHaveCount(
            2,
        );
        await dialog.getByRole('button', { name: 'Wróć' }).click();
        await expect(dialog).toBeHidden();
        await expect(action).toBeFocused();
        expect(requests).toBe(0);
        await action.click();
        await dialog
            .getByRole('button', { name: 'Potwierdź nieobecność', exact: true })
            .click();
        await expect(dialog).toBeHidden();
        await expect(
            page.getByText(
                scenario.conflict
                    ? /Dane jazdy uległy zmianie/
                    : 'Potwierdzono nieobecność kursanta.',
            ),
        ).toBeFocused();
        await expect(action).toBeHidden();
        expect(requests).toBe(1);

        if (!scenario.conflict)
            await expect(
                page.getByText('Nieobecność kursanta', { exact: true }).first(),
            ).toBeVisible();
    });
}
