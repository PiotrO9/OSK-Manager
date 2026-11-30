import { expect, type Page } from '@playwright/test';

export async function checkMyLessonsWeek(
    page: Page,
    readUrls: URL[],
    role: string,
    onCurrentWeek?: () => Promise<void>,
) {
    // Let Vite finish dependency discovery before measuring a cold page navigation.
    await page.goto('/moje-lekcje');
    await page.locator('html[data-app-ready=true]').waitFor();
    await page.waitForLoadState('networkidle');
    await page.goto('about:blank');

    for (const reload of [false, true]) {
        readUrls.length = 0;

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
        const weeks = readUrls.filter((url) =>
            url.pathname.endsWith('/schedule/me'),
        );

        expect(
            weeks,
            role + (reload ? ' reload' : ' direct navigation'),
        ).toHaveLength(1);
    }

    const current = readUrls.find((url) =>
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

    await onCurrentWeek?.();
    await expect(rows).toHaveCount(currentItems.length);
    readUrls.length = 0;
    const nextResponse = page.waitForResponse(
        (response) => new URL(response.url()).pathname === '/api/schedule/me',
    );

    await page.getByRole('button', { name: 'Następny tydzień' }).click();
    const next = await nextResponse;

    expect(next.ok()).toBe(true);
    await expect(rows).toHaveCount((await next.json()).data.items.length);
    await page.waitForLoadState('networkidle');
    await expect(page.locator('#my-schedule-list-panel')).toBeVisible();
    const following = readUrls.filter((url) =>
        url.pathname.endsWith('/schedule/me'),
    );

    expect(following).toHaveLength(1);

    for (const key of ['dateFrom', 'dateTo'])
        expect(following[0]!.searchParams.get(key)).toBe(followingDate(key));
}
