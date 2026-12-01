import type { H3Event } from 'h3';
import { z } from 'zod';
import {
    vehicleHistoryPageSchema,
    vehicleHistoryPreviewInputSchema,
    vehicleHistoryPreviewSchema,
    vehicleHistorySaveInputSchema,
    vehicleHistorySaveSchema,
} from '~~/shared/contracts/vehicleHistory';
import { executeBffAdapter } from '~~/server/utils/bff/bffAdapterExecutor';
import { upstreamRequest } from '~~/server/utils/upstream/upstreamRequest';
import { parseRequiredUuidRouterParam } from '~~/server/utils/validation/requestValidation';

const querySchema = z.strictObject({ cursor: z.uuid().optional() });
const responses = {
    list: vehicleHistoryPageSchema,
    preview: vehicleHistoryPreviewSchema,
    save: vehicleHistorySaveSchema,
};

export async function handleVehicleHistory(
    event: H3Event,
    operation: keyof typeof responses,
) {
    setResponseHeader(event, 'Cache-Control', 'private, no-store');
    const vehicleId = parseRequiredUuidRouterParam(event, 'id', {
        required: 'Brak identyfikatora pojazdu.',
        invalid: 'Nieprawidłowy identyfikator pojazdu.',
    });
    const query = querySchema.safeParse(getQuery(event));

    if (!query.success)
        throw createError({
            statusCode: 400,
            message: 'Nieprawidłowy kursor historii.',
        });

    let body: unknown;

    if (operation !== 'list') {
        const schema =
            operation === 'preview'
                ? vehicleHistoryPreviewInputSchema
                : vehicleHistorySaveInputSchema;
        const input = schema.safeParse(await readBody(event));

        if (!input.success)
            throw createError({
                statusCode: 400,
                message: 'Nieprawidłowe dane wpisu historii.',
            });

        body = input.data;
    }

    return executeBffAdapter(event, {
        upstream: async ({ upstreamBase }) => {
            const { data } = await upstreamRequest(event, upstreamBase, {
                path: `/vehicles/${vehicleId}/history${operation === 'preview' ? '/preview' : ''}`,
                method: operation === 'list' ? 'GET' : 'POST',
                query: operation === 'list' ? query.data : undefined,
                body,
                fallbackError:
                    'Nie udało się wykonać operacji na historii pojazdu.',
            });
            const result = responses[operation].safeParse(data);

            if (!result.success)
                throw createError({
                    statusCode: 502,
                    message: 'Nieprawidłowa odpowiedź historii pojazdu.',
                });

            return { success: true, data: result.data };
        },
        mock: async () => {
            await requireManagerFromCookie(event);
            throw createError({
                statusCode: 503,
                message: 'Historia pojazdu wymaga połączenia z backendem.',
            });
        },
    });
}
