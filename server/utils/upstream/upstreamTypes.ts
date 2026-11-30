export interface BackendEnvelope<T = unknown> {
    success: boolean;
    data?: T;
    error?: string;
    code?: string;
    details?: unknown;
}

export type UpstreamMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export interface UpstreamRequestOptions {
    method?: UpstreamMethod;
    path: string;
    query?:
        | URLSearchParams
        | Record<string, string | number | boolean | null | undefined>;
    headers?: Record<string, string>;
    body?: unknown;
    auth?: boolean;
    accessToken?: string;
    refreshCookie?: boolean;
    fallbackError: string;
    selectErrorDetails?: (
        code: string,
        details: unknown,
    ) => Record<string, unknown> | undefined;
    invalidJsonError?: string;
    htmlError?: string;
    notFoundHtmlError?: string;
    allowEmptySuccess?: boolean;
    clearCookiesOnUnauthorized?: 'none' | 'access' | 'session';
    fetchImpl?: typeof fetch;
}

export interface UpstreamRequestResult<T = unknown> {
    response: Response;
    envelope: BackendEnvelope<T>;
    data: T | undefined;
}
