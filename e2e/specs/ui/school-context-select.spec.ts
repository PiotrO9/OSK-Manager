import { test, expect } from '@playwright/test';
import { authenticateMockUser } from '../../support/mockAuth';

const school = {
    id: '11111111-1111-4111-8111-111111111111',
    name: 'OSK Warszawa Demo 1',
    city: 'Warszawa',
    isDefault: true,
};
const schools = [
    school,
    {
        id: '22222222-2222-4222-8222-222222222222',
        name: 'OSK Krakow Demo 2',
        city: 'Krakow',
        isDefault: false,
    },
];

for (const [path, id] of [
    ['/menedzer/opinie', 'ratings-school-filter'],
    ['/menedzer/kursanci', 'students-page-school'],
    ['/menedzer/instruktorzy', 'instructors-page-school'],
    ['/menedzer/kursy', 'courses-school'],
    ['/menedzer/kursy/dodaj', 'course-create-school'],
    ['/menedzer/logi-bezpieczenstwa', 'security-logs-school'],
    ['/menedzer/harmonogram', 'schedule-school'],
    ['/pojazdy', 'vehicles-school'],
] as const) {
    test(`long school name fits ${path}`, async ({
        page,
        context,
        baseURL,
    }) => {
        await authenticateMockUser(context, baseURL!, 'MANAGER');
        await page.route('**/api/driving-schools', (route) =>
            route.fulfill({ json: { success: true, data: schools } }),
        );
        await page.route('**/api/driving-schools/default', (route) =>
            route.fulfill({ json: { success: true, data: school } }),
        );
        await page.goto(path);
        const trigger = page.locator(`#${id}`);

        await expect(trigger).toContainText(school.name);

        for (const width of [
            320, 360, 375, 390, 414, 768, 820, 1024, 1280, 1366,
        ]) {
            await page.setViewportSize({ width, height: 900 });
            await page.evaluate(async () => {
                await document.fonts.ready;
                await new Promise<void>((resolve) =>
                    requestAnimationFrame(() =>
                        requestAnimationFrame(() => resolve()),
                    ),
                );
                await Promise.all(
                    document
                        .getAnimations()
                        .filter(
                            (animation) => animation instanceof CSSTransition,
                        )
                        .map((animation) => animation.finished.catch(() => {})),
                );
            });
            expect(
                await trigger.evaluate((el) => {
                    const value = el.querySelector('[data-slot=select-value]')!;

                    return (
                        getComputedStyle(value).textOverflow === 'ellipsis' &&
                        value.previousElementSibling!.getBoundingClientRect()
                            .right <=
                            el.lastElementChild!.getBoundingClientRect().left &&
                        value.getBoundingClientRect().right <=
                            el.lastElementChild!.getBoundingClientRect().left &&
                        el.scrollWidth <= el.clientWidth + 1
                    );
                }),
                String(width),
            ).toBeTruthy();

            if (id === 'ratings-school-filter')
                expect(
                    await page.evaluate(
                        () => document.documentElement.scrollWidth,
                    ),
                ).toBeLessThanOrEqual(width);
        }

        await page.setViewportSize({ width: 320, height: 900 });
        await trigger.click({ timeout: 5000 });
        const option = page.getByRole('option', {
            name: 'OSK Warszawa Demo 1 (Warszawa)',
        });

        await expect(option).toBeVisible();
        expect(
            await option.evaluate(
                (el) =>
                    el.scrollWidth <= el.clientWidth &&
                    el.getBoundingClientRect().right <= innerWidth,
            ),
        ).toBeTruthy();
    });
}
