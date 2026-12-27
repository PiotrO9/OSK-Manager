import { expectDetailLandmarks } from '../../support/detailLandmarks';
import { expect, test, type Page } from '@playwright/test';
import { authenticateMockUser } from '../../support/mockAuth';

const details = '/menedzer/kursy/course-edit';
const edit = `${details}/edytuj`;

async function setupCourse(
    page: Page,
    baseURL: string,
    course: { name: string },
) {
    const context = page.context();

    await authenticateMockUser(context, baseURL, 'MANAGER');
    const data = {
        id: 'course-edit',
        ...course,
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

            if (body.expectedName !== course.name)
                return route.fulfill({
                    status: 409,
                    json: { success: false, error: 'Konflikt' },
                });

            course.name = body.name;
        }

        await route.fulfill({
            json: { success: true, data: { ...data, ...course } },
        });
    });
    await page.route('**/api/driving-schools', (route) =>
        route.fulfill({
            json: {
                success: true,
                data: [
                    {
                        id: data.schoolId,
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

    return patches;
}

test('editing a course skips an unchanged save and sends only the changed field', async ({
    page,
    baseURL,
}) => {
    const patches = await setupCourse(page, baseURL!, { name: 'Kurs B' });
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
    expect(patches).toEqual([
        { name: 'Nowa nazwa kursu', expectedName: 'Kurs B' },
    ]);

    await page.setViewportSize({ width: 1280, height: 900 });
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

for (const keepDraft of [false, true]) {
    test(
        keepDraft
            ? 'saves the draft after a rename conflict'
            : 'accepts the current name after a rename conflict',
        async ({ browser, page, baseURL }) => {
            const course = { name: 'Kurs B' };
            const patches = await setupCourse(page, baseURL!, course);
            const other = await browser.newPage({ baseURL });

            await setupCourse(other, baseURL!, course);
            const save = page
                .locator('#course-edit-form')
                .getByRole('button', { name: 'Zapisz zmiany' });

            await page.setViewportSize({
                width: keepDraft ? 390 : 1280,
                height: 900,
            });
            await page.goto(edit);
            const input = page.getByRole('textbox', { name: 'Nazwa kursu' });

            await input.fill('Mój szkic');
            const latest = keepDraft ? 'Kurs C' : 'Kurs A';

            await other.goto(edit);
            await other.getByLabel('Nazwa kursu').fill(latest);
            await other
                .locator('#course-edit-form')
                .getByRole('button', { name: 'Zapisz zmiany' })
                .click();
            await expect(other).toHaveURL(new URL(details, baseURL).href);
            await save.click();
            const panel = page.getByRole('region', {
                name: 'Nazwa kursu zmieniła się podczas edycji',
            });

            await expect(panel).toBeFocused();
            await expect(panel).toContainText(latest);
            await expect(input).toHaveValue('Mój szkic');
            await expect(
                page.getByText('Zmiany kursu zostały zapisane'),
            ).toHaveCount(0);
            const count = patches.length;

            await panel
                .getByRole('button', {
                    name: keepDraft
                        ? 'Zapisz moją nazwę'
                        : 'Zachowaj aktualną nazwę',
                })
                .click();
            await expect(page).toHaveURL(new URL(details, baseURL).href);
            expect(patches).toHaveLength(count + Number(keepDraft));

            for (const session of [page, other]) {
                await session.reload();
                await expect(session.locator('h1')).toHaveText(
                    keepDraft ? 'Mój szkic' : latest,
                );
            }

            await other.close();
        },
    );
}

test('course title fits mobile and desktop without losing characters', async ({
    page,
    baseURL,
}) => {
    const shortName = 'Kurs B';
    const longName = `Szkółka „Żółw” ${'A'.repeat(68)}`;

    await setupCourse(page, baseURL!, { name: shortName });
    const title = page.locator('h1');
    const header = page.locator('header').filter({ has: title });
    const subtitle = header.getByText(/aktywny kurs/);
    const input = page.getByRole('textbox', { name: 'Nazwa kursu' });

    await page.goto(details);

    for (const name of [shortName, longName]) {
        if (name === longName) {
            await page.goto(edit);
            await input.fill(name);
            await page
                .locator('#course-edit-form')
                .getByRole('button', { name: 'Zapisz zmiany' })
                .click();
        }

        await expect(title).toHaveText(name);
        await expect(subtitle).toBeVisible();
        const cardTitle = page.locator('h2').filter({ hasText: name });

        await expect(cardTitle).toHaveCSS('text-overflow', 'ellipsis');

        for (const width of [377, 413, 537, 1280]) {
            await page.setViewportSize({ width, height: 900 });
            await expect
                .poll(() =>
                    title.evaluate(
                        (el) =>
                            el.scrollWidth <= el.clientWidth &&
                            document.documentElement.scrollWidth <=
                                window.innerWidth,
                    ),
                )
                .toBe(true);

            if (name === longName && width === 377) {
                expect(
                    await cardTitle.evaluate(
                        (el) => el.scrollWidth > el.clientWidth,
                    ),
                ).toBe(true);
            }

            const box = (await title.boundingBox())!;

            expect(box.y + box.height).toBeLessThanOrEqual(
                (await subtitle.boundingBox())!.y,
            );

            for (const link of ['Wróć do listy kursów', 'Dodaj nowy kurs']) {
                const action = header.getByRole('link', { name: link });

                await expect(action).toBeVisible();
                const rect = (await action.boundingBox())!;

                expect(
                    rect.x >= box.x + box.width || rect.y >= box.y + box.height,
                ).toBe(true);
            }
        }
    }

    await page.goto(edit);
    await expect(input).toHaveValue(longName);
});
