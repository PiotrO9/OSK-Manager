import { expect, type Browser, type Page } from '@playwright/test';
import { checkMyLessonsWeek } from '../../support/checkMyLessonsWeek';
import { countUpstreamReads } from '../../support/countUpstreamReads';
import {
    scheduleIsolationTest as test,
    assertLocalScheduleUrl,
    type ScheduleFixtureLesson,
} from '../../support/scheduleIsolationFixture';

test.skip(
    !process.env.E2E_SCHEDULE_TEST_DATABASE_URL,
    'Opt-in paired schedule fixture.',
);

function required(name: string) {
    const value = process.env[name]?.trim();

    if (!value)
        throw new Error(`${name} is required for the parallel schedule audit.`);

    return value;
}

async function login(
    browser: Browser,
    baseURL: string,
    email: string,
    password: string,
) {
    const context = await browser.newContext({
        baseURL,
        locale: 'pl-PL',
        timezoneId: 'Europe/Warsaw',
    });

    try {
        const page = await context.newPage();

        expect(
            (
                await page.request.post('/api/auth/login', {
                    data: { email, password },
                })
            ).ok(),
        ).toBe(true);
        const token = (await context.cookies(baseURL)).find(
            (cookie) => cookie.name === 'access_token',
        )?.value;

        if (!token) throw new Error('No access cookie after test sign-in.');

        return { page, context, token };
    } catch (error) {
        await context.close();
        throw error;
    }
}

async function weekItems(page: Page, week: ScheduleFixtureLesson) {
    const response = await page.request.get('/api/schedule/me', {
        params: { dateFrom: week.from, dateTo: week.to },
    });

    expect(response.ok()).toBe(true);
    const { data } = await response.json();

    return (data.items as { id: string; status: string }[])
        .map(({ id, status }) => ({ id, status }))
        .sort((a, b) => a.id.localeCompare(b.id));
}

async function cancelLesson(
    page: Page,
    reads: URL[],
    lesson: ScheduleFixtureLesson,
    readersReady: Promise<unknown>,
) {
    await page.goto('/moje-lekcje');
    await page.locator('html[data-app-ready=true]').waitFor();
    await page.getByRole('tab', { name: 'Lista' }).click();
    const next = page.getByRole('button', { name: 'Następny tydzień' });

    await next.click();
    const label = new Intl.DateTimeFormat('pl-PL', {
        timeZone: 'Europe/Warsaw',
        weekday: 'long',
        day: 'numeric',
        month: 'long',
    }).format(new Date(`${lesson.day}T12:00:00Z`));
    const button = page
        .getByRole('region', { name: `Harmonogram na ${label}` })
        .getByRole('button', {
            name: `Anuluj rezerwację ${lesson.time}`,
            exact: true,
        });

    await expect(button).toHaveCount(1);
    const cancelPath = `/api/lessons/${lesson.id}/cancel`;

    await page.route('**/api/lessons/*/cancel', (route) =>
        new URL(route.request().url()).pathname === cancelPath
            ? route.continue()
            : route.abort(),
    );
    await button.click();
    await readersReady;
    reads.length = 0;
    const refreshed = page.waitForResponse(
        (response) => new URL(response.url()).pathname === '/api/schedule/me',
    );
    const result = page.waitForResponse(
        (response) =>
            response.request().method() === 'PATCH' &&
            new URL(response.url()).pathname === cancelPath,
    );

    await page
        .getByRole('dialog')
        .getByRole('button', { name: 'Anuluj rezerwację' })
        .click();
    expect((await result).ok()).toBe(true);
    expect((await refreshed).ok()).toBe(true);
    await expect(button).toHaveCount(0);
    await page.waitForLoadState('networkidle');
    expect(
        reads.filter((url) => url.pathname.endsWith('/schedule/me')),
    ).toHaveLength(1);
    await page.getByRole('link', { name: 'Dodaj jazde' }).click();
    await expect(page).toHaveURL(/rezerwuj-jazde/);
    reads.length = 0;
    await page.goBack();
    await page.getByRole('tab', { name: 'Lista' }).click();
    await expect
        .poll(
            () =>
                reads.filter((url) => url.pathname.endsWith('/schedule/me'))
                    .length,
        )
        .toBe(1);
    await page.waitForLoadState('networkidle');
    expect(
        reads.filter((url) => url.pathname.endsWith('/schedule/me')),
    ).toHaveLength(1);
    const currentWeek = reads.find((url) =>
        url.pathname.endsWith('/schedule/me'),
    )!;

    if (currentWeek.searchParams.get('dateFrom') !== lesson.from) {
        const response = page.waitForResponse(
            (r) =>
                new URL(r.url()).pathname === '/api/schedule/me' &&
                new URL(r.url()).searchParams.get('dateFrom') === lesson.from,
        );

        await next.click();
        expect((await response).ok()).toBe(true);
    }

    await expect(button).toHaveCount(0);
    expect((await weekItems(page, lesson)).map((row) => row.id)).not.toContain(
        lesson.id,
    );
}

test('parallel week reads keep their lessons while another student cancels a private fixture', async ({
    browser,
    baseURL,
    db,
}) => {
    test.setTimeout(120_000);
    const backend = required('E2E_READ_AUDIT_UPSTREAM');
    const proxyUrl = required('E2E_API_UPSTREAM');

    for (const url of [backend, proxyUrl]) assertLocalScheduleUrl(url);

    const read = {
        studentEmail: required('E2E_STUDENT_EMAIL'),
        instructorEmail: required('E2E_INSTRUCTOR_EMAIL'),
    };
    const cancel = {
        studentEmail: required('E2E_CANCEL_STUDENT_EMAIL'),
        instructorEmail: required('E2E_CANCEL_INSTRUCTOR_EMAIL'),
    };

    expect(
        new Set(
            [...Object.values(read), ...Object.values(cancel)].map((v) =>
                v.toLowerCase(),
            ),
        ).size,
    ).toBe(4);
    const proxy = await countUpstreamReads(proxyUrl, backend);
    const sessions: Awaited<ReturnType<typeof login>>[] = [];
    const ownedIds: string[] = [];

    try {
        for (const [email, password] of [
            [read.studentEmail, required('E2E_STUDENT_PASSWORD')],
            [read.instructorEmail, required('E2E_INSTRUCTOR_PASSWORD')],
            [cancel.studentEmail, required('E2E_CANCEL_STUDENT_PASSWORD')],
        ] as const) {
            sessions.push(await login(browser, baseURL!, email, password));
        }

        const readers = sessions.slice(0, 2);
        const mutator = sessions[2]!;
        const counters = sessions.map((s) => proxy.readsForSession(s.token));

        await db.withLessons(read, [0, 1], async ([thisWeek, nextWeek]) => {
            const weeks = [thisWeek!, nextWeek!];

            ownedIds.push(...weeks.map((w) => w.id));
            await db.withLessons(cancel, [1], async ([target]) => {
                const lesson = target!;

                ownedIds.push(lesson.id);
                expect(lesson.studentId).not.toBe(nextWeek!.studentId);
                expect(lesson.instructorId).not.toBe(nextWeek!.instructorId);
                const snapshots = async () =>
                    Promise.all(
                        readers.map((reader) =>
                            Promise.all(
                                weeks.map((w) => weekItems(reader.page, w)),
                            ),
                        ),
                    );
                const before = await snapshots();

                for (const byRole of before)
                    for (const [i, rows] of byRole.entries())
                        expect(rows).toContainEqual({
                            id: weeks[i]!.id,
                            status: 'SCHEDULED',
                        });

                expect(await weekItems(mutator.page, lesson)).toContainEqual({
                    id: lesson.id,
                    status: 'SCHEDULED',
                });
                const ready = readers.map(() =>
                    Promise.withResolvers<boolean>(),
                );
                const cancelled = Promise.withResolvers<boolean>();
                const results = await Promise.allSettled([
                    ...readers.map((reader, i) =>
                        checkMyLessonsWeek(
                            reader.page,
                            counters[i]!,
                            i === 0 ? 'student' : 'instructor',
                            async () => {
                                ready[i]!.resolve(true);
                                await cancelled.promise;
                            },
                        ).finally(() => ready[i]!.resolve(true)),
                    ),
                    cancelLesson(
                        mutator.page,
                        counters[2]!,
                        lesson,
                        Promise.all(ready.map((r) => r.promise)),
                    ).finally(() => cancelled.resolve(true)),
                ]);

                for (const result of results)
                    if (result.status === 'rejected') throw result.reason;

                expect(db.lessonStatus(lesson.id)).toBe('CANCELLED');
                expect(await snapshots()).toEqual(before);
                let failedLessonId = '';

                await expect(
                    db.withLessons(cancel, [1], async ([failed]) => {
                        failedLessonId = failed!.id;
                        throw new Error('injected fixture failure');
                    }),
                ).rejects.toThrow('injected fixture failure');
                expect(db.containsLesson(failedLessonId)).toBe(false);

                for (const id of ownedIds)
                    expect(db.containsLesson(id)).toBe(true);
            });
            expect(db.containsLesson(ownedIds[2]!)).toBe(false);

            for (const w of weeks) expect(db.containsLesson(w.id)).toBe(true);
        });
    } finally {
        try {
            await Promise.all(sessions.map((s) => s.context.close()));
        } finally {
            await proxy.close();
        }
    }

    for (const id of ownedIds) expect(db.containsLesson(id)).toBe(false);
});
