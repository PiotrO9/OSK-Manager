import { requireInstructorFromCookie } from '~~/server/utils/auth/requireInstructorFromCookie';
import { executeBffAdapter } from '~~/server/utils/bff/bffAdapterExecutor';
import { upstreamRequest } from '~~/server/utils/upstream/upstreamRequest';
import { parseRequiredUuidRouterParam } from '~~/server/utils/validation/requestValidation';

export default defineEventHandler(async (event) => {
    setResponseHeader(event, 'Cache-Control', 'private, no-store');
    const lessonId = parseRequiredUuidRouterParam(event, 'lessonId', {
        required: 'Brak identyfikatora jazdy.',
        invalid: 'Nieprawidłowy identyfikator jazdy.',
    });

    return executeBffAdapter(event, {
        upstream: async ({ upstreamBase }) => {
            const { data } = await upstreamRequest<{ phone: string | null }>(
                event,
                upstreamBase,
                {
                    path: `/lessons/${encodeURIComponent(lessonId)}/student-contact`,
                    fallbackError: 'Nie udało się pobrać kontaktu do kursanta.',
                },
            );

            const phone = typeof data?.phone === 'string' ? data.phone : null;

            return { success: true, data: { phone } };
        },
        mock: async () => {
            await requireInstructorFromCookie(event);

            return { success: true, data: { phone: null } };
        },
    });
});
