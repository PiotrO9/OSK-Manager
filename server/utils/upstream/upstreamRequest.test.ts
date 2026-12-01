import { describe, expect, it, vi } from 'vitest';
import type { H3Event } from 'h3';
import {
    cookieBaseOptions,
    parseRefreshFromSetCookieLines,
} from '~~/server/utils/upstream/upstreamCookies';
import { parseBackendEnvelopeFromResponseText } from '~~/server/utils/upstream/upstreamEnvelope';
import {
    upstreamCsvResponse,
    upstreamRequest,
} from '~~/server/utils/upstream/upstreamRequest';
import {
    bffUpstreamRefresh,
    bffUpstreamResolveSession,
} from '~~/server/utils/auth/authUpstreamSession';

function jsonResponse(body: unknown, init: ResponseInit = {}): Response {
    return new Response(JSON.stringify(body), {
        status: 200,
        ...init,
        headers: {
            'Content-Type': 'application/json',
            ...(init.headers as Record<string, string> | undefined),
        },
    });
}

function mockEvent(cookie = 'access_token=access; refresh_token=refresh') {
    const headers: Record<string, string> = {};

    return {
        event: {
            node: {
                req: {
                    headers: cookie ? { cookie } : {},
                },
                res: {
                    getHeader(name: string) {
                        return headers[name.toLowerCase()];
                    },
                    setHeader(name: string, value: string | string[]) {
                        headers[name.toLowerCase()] = Array.isArray(value)
                            ? value.join('\n')
                            : value;
                    },
                    appendHeader(name: string, value: string | string[]) {
                        const key = name.toLowerCase();
                        const next = Array.isArray(value)
                            ? value.join('\n')
                            : value;

                        headers[key] = headers[key]
                            ? `${headers[key]}\n${next}`
                            : next;
                    },
                    removeHeader(name: string) {
                        Reflect.deleteProperty(headers, name.toLowerCase());
                    },
                },
            },
        } as unknown as H3Event,
        headers,
    };
}

describe('parseBackendEnvelopeFromResponseText', () => {
    it('parses successful JSON envelopes', () => {
        const envelope = parseBackendEnvelopeFromResponseText<{ ok: boolean }>(
            jsonResponse({ success: true }),
            JSON.stringify({ success: true, data: { ok: true } }),
            { fallbackError: 'fallback' },
        );

        expect(envelope).toEqual({ success: true, data: { ok: true } });
    });

    it('treats empty 204 as success when allowed', () => {
        const envelope = parseBackendEnvelopeFromResponseText(
            new Response(null, { status: 204 }),
            '',
            { fallbackError: 'fallback', allowEmptySuccess: true },
        );

        expect(envelope).toEqual({ success: true });
    });

    it('throws a mapped error for HTML responses', () => {
        expect(() =>
            parseBackendEnvelopeFromResponseText(
                new Response('<html></html>', { status: 404 }),
                '<html></html>',
                {
                    fallbackError: 'fallback',
                    notFoundHtmlError: 'missing endpoint',
                },
            ),
        ).toThrow('missing endpoint');
    });

    it('throws for invalid JSON', () => {
        expect(() =>
            parseBackendEnvelopeFromResponseText(
                new Response('nope', { status: 200 }),
                'nope',
                {
                    fallbackError: 'fallback',
                    invalidJsonError: 'invalid json',
                },
            ),
        ).toThrow('invalid json');
    });
});

describe('upstreamRequest', () => {
    it('passes through CSV bytes including the BOM and the upstream filename', async () => {
        const { event } = mockEvent();
        const bytes = new TextEncoder().encode('\uFEFFData;Początek\r\n');
        const response = await upstreamCsvResponse(
            event,
            'https://api.example.test',
            {
                path: '/instructors/me/monthly-report',
                fallbackError: 'CSV',
                fetchImpl: async (_url, init) => {
                    expect(
                        new Headers(init?.headers).get('authorization'),
                    ).toBe('Bearer access');

                    return new Response(bytes, {
                        headers: {
                            'Content-Type': 'text/csv; charset=utf-8',
                            'Content-Disposition':
                                'attachment; filename="raport.csv"',
                        },
                    });
                },
            },
        );

        expect(new Uint8Array(await response.arrayBuffer())).toEqual(bytes);
        expect(response.headers.get('content-disposition')).toContain(
            'raport.csv',
        );
    });

    it('propagates stale report conflicts instead of downloading an error envelope', async () => {
        const { event } = mockEvent();

        await expect(
            upstreamCsvResponse(event, 'https://api.example.test', {
                path: '/instructors/me/monthly-report',
                fallbackError: 'CSV',
                fetchImpl: async () =>
                    jsonResponse(
                        {
                            success: false,
                            error: 'Odśwież raport',
                            code: 'MONTHLY_REPORT_CHANGED',
                        },
                        { status: 409 },
                    ),
            }),
        ).rejects.toMatchObject({
            statusCode: 409,
            data: { code: 'MONTHLY_REPORT_CHANGED' },
        });
    });
    it('allows disabling secure cookies for HTTP homelab deployments', () => {
        vi.stubEnv('NODE_ENV', 'production');
        vi.stubEnv('NUXT_COOKIE_SECURE', 'false');

        expect(cookieBaseOptions().secure).toBe(false);

        vi.unstubAllEnvs();
    });

    it('adds bearer auth and unwraps success data', async () => {
        const { event } = mockEvent();
        const fetchImpl: typeof fetch = vi.fn(
            async (_url: Parameters<typeof fetch>[0], init?: RequestInit) => {
                expect(
                    (init?.headers as Record<string, string>).Authorization,
                ).toBe('Bearer access');

                return jsonResponse({ success: true, data: { ok: true } });
            },
        );

        const result = await upstreamRequest<{ ok: boolean }>(
            event,
            'https://api.example.test',
            {
                path: '/events',
                fallbackError: 'failed',
                fetchImpl,
            },
        );

        expect(result.data).toEqual({ ok: true });
        expect(fetchImpl).toHaveBeenCalledWith(
            'https://api.example.test/events',
            expect.objectContaining({ method: 'GET' }),
        );
    });

    it('prefers an explicitly supplied access token over the request cookie', async () => {
        const { event } = mockEvent();
        const fetchImpl: typeof fetch = vi.fn(async (_url, init) => {
            expect(
                (init?.headers as Record<string, string>).Authorization,
            ).toBe('Bearer refreshed-access');

            return jsonResponse({ success: true, data: { ok: true } });
        });

        await upstreamRequest(event, 'https://api.example.test', {
            path: '/auth/me',
            accessToken: 'refreshed-access',
            fallbackError: 'failed',
            fetchImpl,
        });
    });

    it('maps success:false envelopes to errors', async () => {
        const { event } = mockEvent();

        await expect(
            upstreamRequest(event, 'https://api.example.test', {
                path: '/events',
                fallbackError: 'failed',
                fetchImpl: async () =>
                    jsonResponse(
                        { success: false, error: 'domain failed' },
                        { status: 422 },
                    ),
            }),
        ).rejects.toThrow('domain failed');
    });

    it('preserves a backend conflict code for the UI', async () => {
        const { event } = mockEvent();

        await expect(
            upstreamRequest(event, 'https://api.example.test', {
                path: '/manager/accounts/user/archive',
                fallbackError: 'failed',
                fetchImpl: async () =>
                    jsonResponse(
                        {
                            success: false,
                            error: 'Student has active school obligations',
                            code: 'ACCOUNT_ARCHIVE_OBLIGATIONS',
                        },
                        { status: 409 },
                    ),
            }),
        ).rejects.toMatchObject({
            statusCode: 409,
            data: { code: 'ACCOUNT_ARCHIVE_OBLIGATIONS' },
        });
    });

    it('forwards only the new period on a cancellation conflict', async () => {
        const { readChangedLessonPeriod } =
            await import('~~/shared/contracts/studentCancellationPeriod');
        const { event } = mockEvent();
        const period = {
            currentStartTime: '2027-01-13T15:00:00Z',
            currentEndTime: '2027-01-13T16:30:00Z',
        };

        await expect(
            upstreamRequest(event, 'https://api.example.test', {
                path: '/lessons/123/cancel',
                method: 'PATCH',
                fallbackError: 'failed',
                selectErrorDetails: (code, value) =>
                    code === 'LESSON_CHANGED'
                        ? readChangedLessonPeriod(value)
                        : undefined,
                fetchImpl: async () =>
                    jsonResponse(
                        {
                            success: false,
                            error: 'Changed',
                            code: 'LESSON_CHANGED',
                            details: { ...period, extra: 'private' },
                        },
                        { status: 409 },
                    ),
            }),
        ).rejects.toHaveProperty('data', {
            code: 'LESSON_CHANGED',
            details: period,
        });
    });

    it('requires access token for authenticated requests', async () => {
        const { event } = mockEvent('');
        const fetchImpl = vi.fn();

        await expect(
            upstreamRequest(event, 'https://api.example.test', {
                path: '/events',
                fallbackError: 'failed',
                fetchImpl,
            }),
        ).rejects.toThrow('Brak tokena dostępu');
        expect(fetchImpl).not.toHaveBeenCalled();
    });

    it('does not set Content-Type for FormData bodies', async () => {
        const { event } = mockEvent();
        const form = new FormData();

        form.append('file', new Blob(['x']), 'x.txt');

        await upstreamRequest(event, 'https://api.example.test', {
            path: '/upload',
            method: 'POST',
            body: form,
            fallbackError: 'failed',
            fetchImpl: async (_url, init) => {
                expect(init?.headers).not.toHaveProperty('Content-Type');

                return jsonResponse({ success: true });
            },
        });
    });

    it('maps backend connection failures to a deployment configuration error', async () => {
        const { event } = mockEvent();

        await expect(
            upstreamRequest(event, 'https://api.example.test', {
                path: '/auth/login',
                method: 'POST',
                auth: false,
                body: { email: 'manager001@post.pl', password: 'secret' },
                fallbackError: 'failed',
                fetchImpl: async () => {
                    throw new TypeError('fetch failed');
                },
            }),
        ).rejects.toThrow('Cannot connect to backend API');
    });
});

describe('refresh cookie propagation', () => {
    it('reads refresh cookies from upstream Set-Cookie lines', () => {
        expect(
            parseRefreshFromSetCookieLines([
                'refresh_token=next; Max-Age=123; Path=/auth; HttpOnly',
            ]),
        ).toEqual({ value: 'next', maxAge: 123 });
    });

    it('updates access and rotated refresh cookies after upstream refresh', async () => {
        const { event, headers } = mockEvent();

        vi.stubGlobal(
            'fetch',
            vi.fn(async () =>
                jsonResponse(
                    {
                        success: true,
                        data: { access_token: 'new.access.token' },
                    },
                    {
                        headers: {
                            'Set-Cookie':
                                'refresh_token=next-refresh; Max-Age=456; Path=/auth; HttpOnly',
                        },
                    },
                ),
            ),
        );

        await bffUpstreamRefresh(event, 'https://api.example.test');

        expect(headers['set-cookie']).toContain('access_token=');
        expect(headers['set-cookie']).toContain('refresh_token=next-refresh');

        vi.unstubAllGlobals();
    });

    it('uses the refreshed access token for the session retry', async () => {
        const { event, headers } = mockEvent();
        const user = {
            id: 'user-1',
            email: 'manager@example.com',
            role: 'MANAGER',
        };
        const fetchMock = vi
            .fn<typeof fetch>()
            .mockResolvedValueOnce(
                jsonResponse(
                    { success: false, error: 'expired' },
                    { status: 401 },
                ),
            )
            .mockResolvedValueOnce(
                jsonResponse({
                    success: true,
                    data: { access_token: 'refreshed-access' },
                }),
            )
            .mockResolvedValueOnce(
                jsonResponse({ success: true, data: { user } }),
            );

        vi.stubGlobal('fetch', fetchMock);

        await expect(
            bffUpstreamResolveSession(event, 'https://api.example.test'),
        ).resolves.toEqual({ success: true, data: { user } });

        expect(fetchMock).toHaveBeenCalledTimes(3);
        expect(fetchMock.mock.calls[2]?.[1]?.headers).toMatchObject({
            Authorization: 'Bearer refreshed-access',
        });
        expect(headers['set-cookie']).toContain('access_token=');

        vi.unstubAllGlobals();
    });

    it('does not retry refresh when the retried session is still unauthorized', async () => {
        const { event, headers } = mockEvent();
        const fetchMock = vi
            .fn<typeof fetch>()
            .mockResolvedValueOnce(
                jsonResponse(
                    { success: false, error: 'expired' },
                    { status: 401 },
                ),
            )
            .mockResolvedValueOnce(
                jsonResponse({
                    success: true,
                    data: { access_token: 'refreshed-access' },
                }),
            )
            .mockResolvedValueOnce(
                jsonResponse(
                    { success: false, error: 'still unauthorized' },
                    { status: 401 },
                ),
            );

        vi.stubGlobal('fetch', fetchMock);

        await expect(
            bffUpstreamResolveSession(event, 'https://api.example.test'),
        ).rejects.toThrow('still unauthorized');

        expect(fetchMock).toHaveBeenCalledTimes(3);
        expect(headers['set-cookie']).toContain('refresh_token=');

        vi.unstubAllGlobals();
    });
});
