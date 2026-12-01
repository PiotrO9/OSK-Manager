import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import {
    createApp,
    createError,
    createRouter,
    defineEventHandler,
    getQuery,
    readBody,
    setResponseHeader,
    toNodeListener,
} from 'h3';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';

const id = '33333333-3333-4333-8333-333333333333';
const cursor = '44444444-4444-4444-8444-444444444444';
const documents = { insuranceDate: null, inspectionDate: null };
const sessions: Server[] = [];
let endpoint = '';

async function listen(server: Server) {
    sessions.push(server);
    await new Promise<void>((resolve) =>
        server.listen(0, '127.0.0.1', resolve),
    );

    return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}

beforeAll(async () => {
    const upstream = await listen(
        createServer((req, res) => {
            res.setHeader('content-type', 'application/json');

            if (req.headers.authorization !== 'Bearer test-session')
                return res.writeHead(401).end();

            if (
                req.method === 'GET' &&
                req.url === `/vehicles/${id}/history?cursor=${cursor}`
            )
                return res.end(
                    JSON.stringify({
                        success: true,
                        data: {
                            entries: [],
                            nextCursor: null,
                            documents,
                            privateField: 'hidden',
                        },
                    }),
                );

            if (req.method === 'POST' && req.url === `/vehicles/${id}/history`)
                return res.writeHead(409).end(
                    JSON.stringify({
                        success: false,
                        error: 'Document changed',
                        code: 'DOCUMENT_CHANGED',
                    }),
                );

            res.writeHead(404).end();
        }),
    );

    vi.stubGlobal('useRuntimeConfig', () => ({
        bffAdapter: 'upstream',
        apiUpstream: upstream,
    }));

    for (const [name, value] of Object.entries({
        defineEventHandler,
        getQuery,
        readBody,
        setResponseHeader,
        createError,
    }))
        vi.stubGlobal(name, value);

    const list = await import('../api/vehicles/[id]/history.get');
    const save = await import('../api/vehicles/[id]/history.post');
    const preview = await import('../api/vehicles/[id]/history/preview.post');
    const route = '/api/vehicles/:id/history';
    const app = createApp().use(
        createRouter()
            .get(route, list.default)
            .post(route, save.default)
            .post(`${route}/preview`, preview.default),
    );

    endpoint = `${await listen(
        createServer(toNodeListener(app)),
    )}/api/vehicles/${id}/history`;
});
afterAll(async () => {
    vi.unstubAllGlobals();

    for (const server of sessions)
        await new Promise<void>((resolve) => server.close(() => resolve()));
});
const headers = {
    cookie: 'access_token=test-session',
    'content-type': 'application/json',
};

it('forwards a scoped paginated request and returns only allowed fields', async () => {
    const res = await fetch(`${endpoint}?cursor=${cursor}`, { headers });

    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('private, no-store');
    expect(await res.json()).toEqual({
        success: true,
        data: { entries: [], nextCursor: null, documents },
    });
});
it('propagates a version conflict and rejects malformed preview data', async () => {
    const save = await fetch(endpoint, {
        headers,
        method: 'POST',
        body: JSON.stringify({
            clientRequestId: id,
            type: 'INSPECTION',
            eventDate: '2026-03-01',
            validUntil: '2027-03-01',
            documentVersion: 'a'.repeat(64),
        }),
    });

    expect(save.status).toBe(409);
    const invalid = await fetch(`${endpoint}/preview`, {
        headers,
        method: 'POST',
        body: JSON.stringify({ type: 'REPAIR' }),
    });

    expect(invalid.status).toBe(400);
});
