import { executeBffAdapter } from '~~/server/utils/bff/bffAdapterExecutor';
import { parseVehicleWriteFields } from '~~/server/utils/vehicles/parseVehicleRequestBody';
import { parseRequiredRouterParam } from '~~/server/utils/validation/requestValidation';

export default defineEventHandler(async (event) => {
    const id = parseRequiredRouterParam(
        event,
        'id',
        'Brak identyfikatora pojazdu.',
    );

    const body = await readBody(event);
    const fields = parseVehicleWriteFields(body);

    if (!fields) {
        throw createError({
            statusCode: 400,
            message: 'Nieprawidłowe dane żądania.',
        });
    }

    if (!fields.name) {
        throw createError({
            statusCode: 400,
            message: 'Pole name jest wymagane.',
        });
    }

    if (!fields.registrationNumber) {
        throw createError({
            statusCode: 400,
            message: 'Pole registrationNumber jest wymagane.',
        });
    }

    return executeBffAdapter(event, {
        upstream: ({ upstreamBase }) =>
            bffUpstreamVehiclesUpdate(event, upstreamBase, id, fields),
        mock: async () => {
            await requireManagerFromCookie(event);

            return bffMockVehiclesUpdate(id, fields);
        },
    });
});
