import { checkMyLessonsWeek } from '../../support/checkMyLessonsWeek';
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

                await checkMyLessonsWeek(page, proxy.readUrls, role);
            } finally {
                await context.close();
            }
        }
    } finally {
        await proxy.close();
    }
});
