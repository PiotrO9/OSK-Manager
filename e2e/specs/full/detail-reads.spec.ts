import { expect, test } from '@playwright/test';
import { countUpstreamReads } from '../../support/countUpstreamReads';

test('OSK-22: direct detail views and reload issue one upstream read per resource', async ({
    page,
}) => {
    const backendUrl = process.env.E2E_READ_AUDIT_UPSTREAM;

    test.skip(
        !backendUrl,
        'Requires a seeded audit backend and E2E_API_UPSTREAM pointing to an unused loopback proxy port.',
    );
    test.setTimeout(180_000);
    const proxy = await countUpstreamReads(
        process.env.E2E_API_UPSTREAM!,
        backendUrl!,
    );

    try {
        const login = await page.request.post('/api/auth/login', {
            data: {
                email: process.env.E2E_MANAGER_EMAIL,
                password: process.env.E2E_MANAGER_PASSWORD,
            },
        });

        expect(login.ok()).toBe(true);
        const data = async (path: string) => {
            const response = await page.request.get(path);

            expect(response.ok()).toBe(true);

            return (await response.json()).data;
        };

        const school = await data('/api/driving-schools/default');
        const query = `?schoolId=${school.id}`;
        const [instructor] = (await data(`/api/instructors${query}`))
            .instructors;
        const [course] = (await data(`/api/courses${query}`)).courses;
        const [vehicle] = (await data(`/api/vehicles${query}`)).vehicles;
        const i = `/menedzer/instruktorzy/${instructor.id}`;
        const profile = `/instructors/${instructor.id}`;
        const c = `/courses/${course.id}`;
        const v = `/vehicles/${vehicle.id}`;
        const cases: [string, string[]][] = [
            [i, [profile, '/course-types']],
            [
                `${i}/dostepnosc`,
                [
                    `${profile}/availability/weekly`,
                    `${profile}/availability/slots`,
                ],
            ],
            [`${i}/terminarz`, [profile, '/schedule']],
            [`${i}/wolne-terminy`, [profile, `${profile}/availability/slots`]],
            [`/menedzer/kursy/${course.id}`, [c]],
            [`/menedzer/kursy/${course.id}/edytuj`, [c]],
            [`/pojazdy/${vehicle.id}`, [v]],
            [`/pojazdy/${vehicle.id}/edytuj`, [v]],
        ];

        for (const [url, resources] of cases) {
            await test.step(url, async () => {
                for (const action of [
                    () => page.goto(url),
                    () => page.reload(),
                ]) {
                    proxy.readUrls.length = 0;
                    await action();
                    await page.locator('html[data-app-ready="true"]').waitFor();
                    await page.waitForLoadState('networkidle');

                    for (const resource of resources) {
                        expect(
                            proxy.readUrls.filter(
                                (url) => url.pathname === resource,
                            ),
                            resource,
                        ).toHaveLength(1);
                    }
                }
            });
        }

        const create = await page.request.post('/api/vehicles', {
            data: {
                schoolId: school.id,
                name: 'Audyt odczytów',
                registrationNumber: `T${Date.now().toString(36).slice(-6).toUpperCase()}`,
                supportedCourseTypeIds: [school.offeredCourseTypes[0].id],
            },
        });

        expect(create.ok()).toBe(true);
        const created = (await create.json()).data;
        const record = `/pojazdy/${created.id}`;

        try {
            await page.goto(`${record}/edytuj`);
            await expect(page.locator('#vehicle-name')).toHaveValue(
                'Audyt odczytów',
            );
            await page.locator('#vehicle-name').fill('Audyt po edycji');
            await page
                .getByRole('button', { name: 'Zapisz zmiany' })
                .first()
                .click();
            await expect(page).toHaveURL(/\/pojazdy$/);
            await page.goto(record);
            await expect(
                page
                    .getByRole('heading', {
                        name: 'Audyt po edycji',
                        exact: true,
                    })
                    .first(),
            ).toBeVisible();
        } finally {
            await page.request.delete(`/api/vehicles/${created.id}`);
        }
    } finally {
        await proxy.close();
    }
});
