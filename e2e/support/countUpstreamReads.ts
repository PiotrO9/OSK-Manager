import { createServer, request } from 'node:http';
import { once } from 'node:events';

/** Place a counting proxy between the audit Nuxt instance and its isolated backend. */
export async function countUpstreamReads(proxyUrl: string, backendUrl: string) {
    const proxy = new URL(proxyUrl);
    const backend = new URL(backendUrl);

    if (proxy.hostname !== '127.0.0.1' || backend.protocol !== 'http:') {
        throw new Error(
            'Read audit requires a loopback proxy and an HTTP test backend.',
        );
    }

    const readUrls: URL[] = [];
    const perSession = new Map<string, URL[]>();
    const server = createServer((incoming, outgoing) => {
        const url = new URL(incoming.url ?? '/', backend);

        if (incoming.method === 'GET') {
            readUrls.push(url);
            perSession.get(incoming.headers.authorization ?? '')?.push(url);
        }

        const upstream = request(
            {
                hostname: backend.hostname,
                port: backend.port,
                path: url.pathname + url.search,
                method: incoming.method,
                headers: { ...incoming.headers, host: backend.host },
            },
            (response) => {
                outgoing.writeHead(
                    response.statusCode ?? 502,
                    response.headers,
                );
                response.pipe(outgoing);
            },
        );

        upstream.on('error', () => {
            outgoing.statusCode = 502;
            outgoing.end();
        });
        incoming.pipe(upstream);
    });

    server.listen(Number(proxy.port), proxy.hostname);
    await once(server, 'listening');

    return {
        readUrls,
        readsForSession(accessToken: string) {
            const reads: URL[] = [];

            perSession.set(`Bearer ${accessToken}`, reads);

            return reads;
        },
        close: async () => {
            const closed = once(server, 'close');

            server.close();
            server.closeAllConnections();
            await closed;
        },
    };
}
