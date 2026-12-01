import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import {
    createApp,
    createRouter,
    defineEventHandler,
    getQuery,
    getRouterParam,
    setResponseHeader,
    toNodeListener,
} from 'h3';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';

const instructorId = '123e4567-e89b-12d3-a456-426614174001';
const schoolId = '123e4567-e89b-12d3-a456-426614174000';
const reportVersion = 'c'.repeat(64);
const report = {
    instructorId,
    schoolId,
    month: '2026-11',
    instructorName: 'Jan Instruktor',
    schoolName: 'OSK Warszawa',
    reportVersion,
    rows: [],
    summary: {
        completedMinutes: 0,
        noShowMinutes: 0,
        cancelledMinutes: 0,
        creditedMinutes: 0,
    },
};
const csv = Buffer.from(
    '\uFEFFData;Początek;Koniec;Status;Czas (min);Zaliczono (min)\r\n\r\nPodsumowanie;Minuty\r\nZaliczono;0\r\n',
);
let upstream: Server;
let proxy: Server;
let endpoint: string;

async function listen(server: Server) {
    await new Promise<void>((resolve) =>
        server.listen(0, '127.0.0.1', resolve),
    );

    return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}

beforeAll(async () => {
    upstream = createServer((req, res) => {
        const url = new URL(req.url!, 'http://localhost');

        if (
            req.headers.authorization !== 'Bearer test-session' ||
            url.pathname !== '/instructors/me/monthly-report' ||
            url.searchParams.get('schoolId') !== schoolId
        ) {
            res.writeHead(403, { 'content-type': 'application/json' }).end(
                JSON.stringify({ success: false, error: 'Forbidden' }),
            );

            return;
        }

        if (url.searchParams.get('format') === 'csv') {
            res.writeHead(200, {
                'content-type': 'text/csv; charset=utf-8',
                'content-disposition': 'attachment; filename="raport.csv"',
            }).end(csv);

            return;
        }

        res.writeHead(200, { 'content-type': 'application/json' }).end(
            JSON.stringify({
                success: true,
                data: { ...report, privateNote: 'private' },
            }),
        );
    });
    const base = await listen(upstream);

    vi.stubGlobal('useRuntimeConfig', () => ({
        bffAdapter: 'upstream',
        apiUpstream: base,
    }));
    vi.stubGlobal('defineEventHandler', defineEventHandler);
    vi.stubGlobal('getRouterParam', getRouterParam);
    vi.stubGlobal('getQuery', getQuery);
    vi.stubGlobal('setResponseHeader', setResponseHeader);
    const { default: monthlyReport } =
        await import('../api/instructors/[id]/monthly-report.get');
    const app = createApp().use(
        createRouter().get(
            '/api/instructors/:id/monthly-report',
            monthlyReport,
        ),
    );

    proxy = createServer(toNodeListener(app));
    endpoint = `${await listen(
        proxy,
    )}/api/instructors/me/monthly-report?month=2026-11&schoolId=${schoolId}`;
});
afterAll(async () => {
    vi.unstubAllGlobals();

    for (const server of [proxy, upstream]) {
        if (server?.listening)
            await new Promise<void>((resolve) => server.close(() => resolve()));
    }
});

it('forwards only report fields and returns an identical attachment through the HTTP proxy', async () => {
    const headers = { cookie: 'access_token=test-session' };
    const json = await fetch(endpoint, { headers });

    expect(json.status).toBe(200);
    expect(await json.json()).toEqual({ success: true, data: report });
    const file = await fetch(
        `${endpoint}&format=csv&reportVersion=${reportVersion}`,
        { headers },
    );

    expect(file.status).toBe(200);
    expect(file.headers.get('content-type')).toContain('text/csv');
    expect(file.headers.get('content-disposition')).toContain('raport.csv');
    expect(file.headers.get('cache-control')).toBe('private, no-store');
    expect(Buffer.from(await file.arrayBuffer())).toEqual(csv);
});
