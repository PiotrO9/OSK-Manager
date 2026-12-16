import { expectDetailLandmarks } from '../../support/detailLandmarks';
import { expect, test } from '@playwright/test';
import { authenticateMockUser } from '../../support/mockAuth';

test('editing a course skips an unchanged save and sends only the changed field', async ({
    context,
    page,
    baseURL,
}) => {
    await authenticateMockUser(context, baseURL!, 'MANAGER');
    const course = {
        id: 'course-edit',
        name: 'Kurs B',
        category: 'B',
        kind: 'PRACTICAL',
        schoolId: 'school-edit',
        totalHours: 30,
        capacity: null,
    };
    const patches: unknown[] = [];

    await page.route('**/api/courses/course-edit', async (route) => {
        if (route.request().method() === 'PATCH') {
            const body = route.request().postDataJSON();

            patches.push(body);
            Object.assign(course, body);
        }

        await route.fulfill({ json: { success: true, data: course } });
    });
    await page.route('**/api/driving-schools', (route) =>
        route.fulfill({
            json: {
                success: true,
                data: [
                    {
                        id: course.schoolId,
                        name: 'OSK',
                        isDefault: true,
                        enabledCourseKinds: ['PRACTICAL', 'THEORY_GROUP'],
                        offeredCourseTypes: [
                            { id: 'type-b', code: 'B', name: 'Kategoria B' },
                        ],
                    },
                ],
            },
        }),
    );
    await page.route('**/api/instructors?*', (route) =>
        route.fulfill({ json: { success: true, data: [] } }),
    );
    const details = '/menedzer/kursy/course-edit';
    const edit = `${details}/edytuj`;
    const save = page
        .locator('#course-edit-form')
        .getByRole('button', { name: 'Zapisz zmiany' });

    await page.goto(edit);
    await save.click();
    await expect(page).toHaveURL(new URL(details, baseURL).href);
    expect(patches).toEqual([]);
    await page.goto(edit);
    await page.getByLabel('Nazwa kursu').fill('Nowa nazwa kursu');
    await save.click();
    await expect(page).toHaveURL(new URL(details, baseURL).href);
    expect(patches).toEqual([{ name: 'Nowa nazwa kursu' }]);
    const parameters = page.locator('#course-details-panel-parameters');
    const tab = page.getByRole('tab', { name: 'Parametry' });

    await expect(tab).toBeVisible();
    await expectDetailLandmarks(page);
    await page.setViewportSize({ width: 390, height: 900 });
    await expectDetailLandmarks(page);
    await page.setViewportSize({ width: 1280, height: 900 });
    await expect(parameters).toHaveCount(0);
    await tab.click();
    await expect(parameters).toBeVisible();
    const mountedPanel = await parameters.elementHandle();

    await page.getByRole('tab', { name: 'Przegląd' }).click();
    await expect(parameters).toBeHidden();
    await tab.click();
    await expect(parameters).toBeVisible();
    expect(
        await parameters.evaluate(
            (current, original) => current === original,
            mountedPanel,
        ),
    ).toBe(true);
});
