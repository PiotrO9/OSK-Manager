import { createError, type H3Event } from 'h3';
import { reportBffMissingSession } from '../security-logs/bffDenialTelemetry';
import { buildBodyAndHeaders } from './upstreamBody';
import {
    clearAccessCookie,
    clearSessionCookies,
    readAccessToken,
    readRefreshToken,
} from './upstreamCookies';
import { parseBackendEnvelopeFromResponseText } from './upstreamEnvelope';
import type {
    UpstreamRequestOptions,
    UpstreamRequestResult,
} from './upstreamTypes';
import { buildUpstreamUrl } from './upstreamUrl';

function clearUnauthorizedCookies(
    event: H3Event,
    strategy: UpstreamRequestOptions['clearCookiesOnUnauthorized'],
): void {
    if (strategy === 'session') {
        clearSessionCookies(event);
    } else if (strategy === 'access') {
        clearAccessCookie(event);
    }
}

async function fetchUpstreamResponse(
    event: H3Event,
    upstreamBase: string,
    options: UpstreamRequestOptions,
): Promise<Response> {
    const headers: Record<string, string> = { ...options.headers };

    if (options.auth !== false) {
        let accessToken = options.accessToken;

        if (!accessToken) {
            try {
                accessToken = readAccessToken(event);
            } catch (error) {
                await reportBffMissingSession(event, upstreamBase, options);
                throw error;
            }
        }

        headers.Authorization = `Bearer ${accessToken}`;
    }

    if (options.refreshCookie) {
        headers.Cookie = `refresh_token=${readRefreshToken(event)}`;
    }

    const body = buildBodyAndHeaders(options.body, headers);
    const upstreamUrl = buildUpstreamUrl(
        upstreamBase,
        options.path,
        options.query,
    );
    let res: Response;

    try {
        res = await (options.fetchImpl ?? fetch)(upstreamUrl, {
            method: options.method ?? 'GET',
            headers,
            ...(body !== undefined ? { body } : {}),
        });
    } catch {
        throw createError({
            statusCode: 502,
            statusMessage:
                'Cannot connect to backend API. Check NUXT_API_UPSTREAM in deployment environment variables.',
            message:
                'Cannot connect to backend API. Check NUXT_API_UPSTREAM in deployment environment variables.',
        });
    }

    return res;
}

async function readUpstreamEnvelope<T>(
    event: H3Event,
    res: Response,
    options: UpstreamRequestOptions,
): Promise<UpstreamRequestResult<T>> {
    const text = await res.text();
    const envelope = parseBackendEnvelopeFromResponseText<T>(res, text, {
        fallbackError: options.fallbackError,
        invalidJsonError: options.invalidJsonError,
        htmlError: options.htmlError,
        notFoundHtmlError: options.notFoundHtmlError,
        allowEmptySuccess: options.allowEmptySuccess,
    });

    if (!res.ok || !envelope.success) {
        if (
            res.status === 403 &&
            (envelope.error === 'Account is disabled' ||
                envelope.error === 'Account is no longer available')
        ) {
            clearSessionCookies(event);
        } else if (res.status === 401) {
            clearUnauthorizedCookies(
                event,
                options.clearCookiesOnUnauthorized ?? 'access',
            );
        }

        throw createError({
            statusCode: res.status || 502,
            statusMessage:
                typeof envelope.error === 'string'
                    ? envelope.error
                    : options.fallbackError,
            ...(typeof envelope.code === 'string'
                ? {
                      data: {
                          code: envelope.code,
                          details: options.selectErrorDetails?.(
                              envelope.code,
                              envelope.details,
                          ),
                      },
                  }
                : {}),
        });
    }

    return {
        response: res,
        envelope,
        data: envelope.data,
    };
}

export async function upstreamRequest<T = unknown>(
    event: H3Event,
    upstreamBase: string,
    options: UpstreamRequestOptions,
): Promise<UpstreamRequestResult<T>> {
    const response = await fetchUpstreamResponse(event, upstreamBase, options);

    return readUpstreamEnvelope<T>(event, response, options);
}

export async function upstreamCsvResponse(
    event: H3Event,
    upstreamBase: string,
    options: UpstreamRequestOptions,
): Promise<Response> {
    const response = await fetchUpstreamResponse(event, upstreamBase, options);

    if (!response.ok) await readUpstreamEnvelope(event, response, options);

    if (
        response.headers.get('content-type')?.split(';')[0]?.trim() !==
        'text/csv'
    ) {
        throw createError({
            statusCode: 502,
            message: 'Serwer zwrócił nieprawidłowy format pliku.',
        });
    }

    return response;
}
