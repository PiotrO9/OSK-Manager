import { executeBffAdapter } from '~~/server/utils/bff/bffAdapterExecutor';
import { upstreamRequest } from '~~/server/utils/upstream/upstreamRequest';
import { parseRequiredUuidRouterParam } from '~~/server/utils/validation/requestValidation';

export default defineEventHandler(async (event) => {
    const lessonId = parseRequiredUuidRouterParam(event, 'lessonId', {
        required: 'Podaj identyfikator jazdy.',
        invalid: 'Nieprawidłowy identyfikator jazdy.',
    });
    const raw = await readBody(event);
    const expectedStartTime = raw?.expectedStartTime;
    const expectedEndTime = raw?.expectedEndTime;

    if (
        typeof expectedStartTime !== 'string' ||
        typeof expectedEndTime !== 'string' ||
        !(Date.parse(expectedStartTime) < Date.parse(expectedEndTime))
    ) {
        throw createError({
            statusCode: 400,
            message: 'Podaj termin rozliczanej jazdy.',
        });
    }

    return executeBffAdapter(event, {
        upstream: async ({ upstreamBase }) => {
            const { data } = await upstreamRequest<{
                id: string;
                status: string;
                noShowConfirmedAt: string;
            }>(event, upstreamBase, {
                path: `/lessons/${encodeURIComponent(lessonId)}/no-show`,
                method: 'PATCH',
                body: { expectedStartTime, expectedEndTime },
                fallbackError: 'Nie udało się potwierdzić nieobecności.',
            });

            if (
                data?.id !== lessonId ||
                data.status !== 'NO_SHOW' ||
                typeof data.noShowConfirmedAt !== 'string' ||
                !Number.isFinite(Date.parse(data.noShowConfirmedAt))
            ) {
                throw createError({
                    statusCode: 502,
                    message:
                        'Nieprawidłowa odpowiedź serwera przy rozliczeniu jazdy.',
                });
            }

            return {
                success: true,
                data: {
                    id: data.id,
                    status: data.status,
                    noShowConfirmedAt: data.noShowConfirmedAt,
                },
            };
        },
        mock: async () => {
            await requireManagerFromCookie(event);
            // The mock schedule contains no persisted practice lessons.
            throw createError({
                statusCode: 404,
                message: 'Nie znaleziono jazdy.',
            });
        },
    });
});
