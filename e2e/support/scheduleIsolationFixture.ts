import { test as base } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export interface ScheduleFixtureActor {
    studentEmail: string;
    instructorEmail: string;
}

export interface ScheduleFixtureLesson {
    id: string;
    studentId: string;
    instructorId: string;
    from: string;
    to: string;
    day: string;
    time: string;
}

const insertLessonSql = readFileSync(
    fileURLToPath(new URL('./scheduleIsolationFixture.sql', import.meta.url)),
    'utf8',
);

export function scheduleTestDatabase(rawUrl: string) {
    const url = new URL(rawUrl);
    const database = decodeURIComponent(url.pathname.slice(1));

    if (
        process.env.E2E_CONFIRM_ISOLATED_ENVIRONMENT !== 'true' ||
        !['postgres:', 'postgresql:'].includes(url.protocol) ||
        !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname) ||
        !database ||
        url.search ||
        url.hash
    ) {
        throw new Error(
            'Schedule fixtures require a confirmed, explicitly named local test database.',
        );
    }

    return {
        PGHOST: url.hostname.replace(/^\[|\]$/g, ''),
        PGPORT: url.port || '5432',
        PGDATABASE: database,
        PGUSER: decodeURIComponent(url.username),
        PGPASSWORD: decodeURIComponent(url.password),
        PGCONNECT_TIMEOUT: '5',
    };
}

export function useScheduleTestFixtures(rawUrl: string) {
    const database = scheduleTestDatabase(rawUrl);

    function sql(statement: string, values: Record<string, string> = {}) {
        const args = ['-X', '-qAt', '-v', 'ON_ERROR_STOP=1'];

        for (const [key, value] of Object.entries(values))
            args.push('-v', `${key}=${value}`);

        const run = spawnSync(process.env.E2E_PSQL_BIN || 'psql', args, {
            input: statement,
            encoding: 'utf8',
            windowsHide: true,
            timeout: 20_000,
            env: { ...process.env, ...database },
        });

        if (run.error) throw run.error;

        if (run.status !== 0)
            throw new Error(
                `Schedule fixture SQL failed: ${run.stderr.trim()}`,
            );

        return run.stdout.trim();
    }

    const pending = new Set<string>();
    let disposed = false;

    function remove(ids: string[]) {
        if (!ids.length) return;

        sql(
            "DELETE FROM lessons WHERE id = ANY (string_to_array(:'ids', ',')::uuid[])",
            { ids: ids.join(',') },
        );

        for (const id of ids) pending.delete(id);
    }

    return {
        dispose() {
            disposed = true;
            remove([...pending]);
        },
        lessonStatus(id: string) {
            return sql("SELECT status FROM lessons WHERE id=:'id'::uuid", {
                id,
            });
        },
        containsLesson(id: string) {
            return (
                sql(
                    "SELECT EXISTS (SELECT 1 FROM lessons WHERE id=:'id'::uuid)",
                    { id },
                ) === 't'
            );
        },
        async withLessons<T>(
            actor: ScheduleFixtureActor,
            weekOffsets: number[],
            use: (lessons: ScheduleFixtureLesson[]) => Promise<T>,
        ) {
            if (disposed) throw new Error('Schedule fixture already disposed');

            const ownedIds = weekOffsets.map(() => randomUUID());

            for (const id of ownedIds) pending.add(id);

            try {
                const lessons = ownedIds.map((lessonId, index) => {
                    const row = sql(insertLessonSql, {
                        ...actor,
                        lessonId,
                        weekOffset: String(weekOffsets[index]),
                    });

                    if (!row)
                        throw new Error(
                            'No suitable practice lesson and free slot for the test accounts.',
                        );

                    return JSON.parse(row) as ScheduleFixtureLesson;
                });

                return await use(lessons);
            } finally {
                remove(ownedIds);
            }
        },
    };
}

export function assertLocalScheduleUrl(value: string) {
    const url = new URL(value);

    if (
        !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname) ||
        !['http:', 'https:'].includes(url.protocol)
    ) {
        throw new Error(
            'The parallel schedule audit requires local frontend, proxy and backend URLs.',
        );
    }
}

export const scheduleIsolationTest = base.extend<{
    db: ReturnType<typeof useScheduleTestFixtures>;
}>({
    db: [
        async ({ baseURL }, use) => {
            assertLocalScheduleUrl(baseURL ?? '');
            const database = process.env.E2E_SCHEDULE_TEST_DATABASE_URL ?? '';
            const fixtures = useScheduleTestFixtures(database);

            try {
                await use(fixtures);
            } finally {
                fixtures.dispose();
            }
        },
        { timeout: 30_000 },
    ],
});
