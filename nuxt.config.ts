import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import { localizePages } from './build/localizePages';

const routeVariant = process.env.OSK_ROUTE_VARIANT || 'pl';

if (routeVariant !== 'en' && routeVariant !== 'pl') {
    throw new Error('OSK_ROUTE_VARIANT must be en or pl');
}

export default defineNuxtConfig({
    hooks: {
        'pages:extend': (pages) => localizePages(pages, routeVariant),
        'nitro:init': (nitro) => {
            if (nitro.options.preset !== 'cloudflare-module') return;

            nitro.hooks.hook('compiled', async () => {
                const path = join(nitro.options.output.publicDir, '_headers');
                const contents = await readFile(path, 'utf8');
                const sections = contents.split(/(?=^\/)/m);
                const isBuildMetadata = (section: string) =>
                    section.startsWith('/_nuxt/builds/');

                // Cloudflare combines matching headers. Apply metadata rules
                // after the asset wildcard and replace its cache duration.
                const metadata = sections
                    .filter(isBuildMetadata)
                    .sort((a, b) => a.indexOf('\n') - b.indexOf('\n'))
                    .map((section) =>
                        section.replace(
                            /^ {2}cache-control:/im,
                            '  ! cache-control\n  cache-control:',
                        ),
                    );
                const other = sections.filter(
                    (section) => !isBuildMetadata(section),
                );

                await writeFile(
                    path,
                    `${[...other, ...metadata]
                        .map((section) => section.trimEnd())
                        .join('\n')}\n`,
                );
            });
        },
    },
    nitro: {
        replace: { __OSK_ROUTE_VARIANT__: JSON.stringify(routeVariant) },
        cloudflare: { deployConfig: true, nodeCompat: true },
    },
    compatibilityDate: '2025-07-17',
    devtools: { enabled: true },
    aiReady: false,
    skewProtection: false,
    modules: [
        '@nuxt/eslint',
        '@nuxt/icon',
        '@nuxtjs/seo',
        'shadcn-nuxt',
        '@nuxtjs/color-mode',
    ],
    site: {
        url: process.env.NUXT_PUBLIC_SITE_URL,
        name: 'OSK Manager',
    },
    /** Komponenty z CLI: `npx shadcn-vue@latest add button` → app/components/shadcn, w szablonie np. <UiButton>. */
    shadcn: {
        prefix: 'Ui',
        componentDir: '@/components/shadcn',
    },
    colorMode: {
        preference: 'system',
        fallback: 'light',
        classSuffix: '',
        storageKey: 'osk-manager-color-mode',
    },
    runtimeConfig: {
        /** URL Expressa (bez końcowego /). Env: NUXT_API_UPSTREAM. Jeśli pusty — używane jest public.apiBase. */
        apiUpstream: process.env.NUXT_API_UPSTREAM || '',
        /** Adapter BFF: upstream | mock. Jeśli pusty, działa kompatybilny fallback. */
        bffAdapter: process.env.NUXT_BFF_ADAPTER || '',
        public: {
            apiBase: process.env.NUXT_PUBLIC_API_BASE || '',
            siteUrl: process.env.NUXT_PUBLIC_SITE_URL || '',
            /** MVP/demo: panel logowania — przyciski auto-fill. Włącz na stagingu: NUXT_PUBLIC_DEMO_MOCK_LOGIN=true */
            demoMockLogin: process.env.NUXT_PUBLIC_DEMO_MOCK_LOGIN === 'true',
        },
    },
    components: [
        {
            path: '~/components/app',
            pathPrefix: false,
        },
        {
            path: '~/components/app/design-system',
            pathPrefix: false,
        },
        {
            path: '~/components/shadcn',
            pathPrefix: false,
        },
        {
            path: '~/components/manager',
            pathPrefix: false,
        },
        {
            path: '~/components/vehicles',
            pathPrefix: false,
        },
        {
            path: '~/components/student',
            pathPrefix: false,
        },
    ],
    css: ['~/assets/css/tailwind.css'],
    imports: {
        dirs: ['composables', 'composables/**', 'utils', 'utils/**'],
    },
    vite: {
        define: { __OSK_ROUTE_VARIANT__: JSON.stringify(routeVariant) },
        plugins: [tailwindcss()],
    },
    postcss: {
        plugins: {
            autoprefixer: {},
        },
    },
});
