import { expect, test } from '@playwright/test';
import { countUpstreamReads } from '../../support/countUpstreamReads';

test('OSK-23: role schedules reuse server reads and fetch the selected week', async ({
    browser,
}) => {
    const backend = process.env.E2E_READ_AUDIT_UPSTREAM;

    test.skip(
        !backend,
        'Requires the isolated schedule audit fixture and counting proxy.',
    );
    test.setTimeout(100_000);
    const proxy = await countUpstreamReads(
        process.env.E2E_API_UPSTREAM!,
        backend!,
    );

    try {
        for (const role of ['student', 'instructor']) {
            const context = await browser.newContext();

            try {
                const page = await context.newPage();
                const login = await page.request.post('/api/auth/login', {
                    data: {
                        email: process.env[`E2E_${role.toUpperCase()}_EMAIL`],
                        password:
                            process.env[`E2E_${role.toUpperCase()}_PASSWORD`],
                    },
                });

                expect(login.ok()).toBe(true);

                for (const reload of [false, true]) {
                    proxy.readUrls.length = 0;

                    if (reload) await page.reload();
                    else await page.goto('/moje-lekcje');

                    await page.locator('html[data-app-ready=true]').waitFor();
                    await page.waitForLoadState('networkidle');
                    await expect(
                        page.getByRole('heading', { name: 'Moje lekcje' }),
                    ).toBeVisible();
                    await expect(
                        page.getByRole('button', { name: 'Pokaż oceny' }),
                    ).toHaveCount(role === 'student' ? 1 : 0);
                    const weeks = proxy.readUrls.filter((url) =>
                        url.pathname.endsWith('/schedule/me'),
                    );

                    expect(weeks).toHaveLength(1);
                }

                const current = proxy.readUrls.find((url) =>
                    url.pathname.endsWith('/schedule/me'),
                )!;
                const followingDate = (key: string) => {
                    const d = new Date(current.searchParams.get(key)!);

                    d.setUTCDate(d.getUTCDate() + 7);

                    return d.toISOString().slice(0, 10);
                };

                await page.getByRole('tab', { name: 'Lista' }).click();
                const reference = await page.request.get(
                    `/api/schedule/me${current.search}`,
                );

                expect(reference.ok()).toBe(true);
                const currentItems = (await reference.json()).data.items;

                expect(currentItems.length).toBeGreaterThan(0);
                const rows = page.locator('#my-schedule-list-panel li');

                await expect(rows).toHaveCount(currentItems.length);
                proxy.readUrls.length = 0;
                const nextResponse = page.waitForResponse(
                    (response) =>
                        new URL(response.url()).pathname === '/api/schedule/me',
                );

                await page
                    .getByRole('button', { name: 'Następny tydzień' })
                    .click();
                const next = await nextResponse;

                expect(next.ok()).toBe(true);
                await expect(rows).toHaveCount(
                    (await next.json()).data.items.length,
                );
                await page.waitForLoadState('networkidle');
                await expect(
                    page.locator('#my-schedule-list-panel'),
                ).toBeVisible();
                const following = proxy.readUrls.filter((url) =>
                    url.pathname.endsWith('/schedule/me'),
                );

                expect(following).toHaveLength(1);

                for (const key of ['dateFrom', 'dateTo'])
                    expect(following[0]!.searchParams.get(key)).toBe(
                        followingDate(key),
                    );
            } finally {
                await context.close();
            }
        }
    } finally {
        await proxy.close();
    }
});
