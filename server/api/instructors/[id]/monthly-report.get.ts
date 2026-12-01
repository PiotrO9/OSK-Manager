import { z } from 'zod';
import {
    monthlyReportSchema,
    monthlyReportStatusSchema,
} from '~~/shared/contracts/instructorMonthlyReport';
import { executeBffAdapter } from '~~/server/utils/bff/bffAdapterExecutor';
import {
    upstreamCsvResponse,
    upstreamRequest,
} from '~~/server/utils/upstream/upstreamRequest';

const querySchema = z.strictObject({
    month: z.string().regex(/^(?!0000)\d{4}-(0[1-9]|1[0-2])$/),
    schoolId: z.uuid(),
    status: monthlyReportStatusSchema.optional(),
    format: z.enum(['json', 'csv']).optional(),
    reportVersion: z
        .string()
        .regex(/^[0-9a-f]{64}$/)
        .optional(),
});

export default defineEventHandler(async (event) => {
    setResponseHeader(event, 'Cache-Control', 'private, no-store');
    const id = z
        .union([z.literal('me'), z.uuid()])
        .safeParse(getRouterParam(event, 'id'));
    const query = querySchema.safeParse(getQuery(event));

    if (
        !id.success ||
        !query.success ||
        (query.data.format === 'csv' && !query.data.reportVersion)
    ) {
        throw createError({
            statusCode: 400,
            message: 'Nieprawidłowe parametry rozliczenia.',
        });
    }

    const options = {
        path: `/instructors/${id.data}/monthly-report`,
        query: query.data,
        fallbackError: 'Nie udało się pobrać rozliczenia miesiąca.',
    };

    return executeBffAdapter(event, {
        upstream: async ({ upstreamBase }) => {
            if (query.data.format === 'csv') {
                const response = await upstreamCsvResponse(
                    event,
                    upstreamBase,
                    options,
                );

                setResponseHeader(
                    event,
                    'Content-Type',
                    'text/csv; charset=utf-8',
                );
                const disposition = response.headers.get('content-disposition');

                setResponseHeader(
                    event,
                    'Content-Disposition',
                    disposition ??
                        `attachment; filename="rozliczenie-${id.data}-${query.data.month}.csv"`,
                );

                return new Uint8Array(await response.arrayBuffer());
            }

            const { data } = await upstreamRequest(
                event,
                upstreamBase,
                options,
            );
            const parsed = monthlyReportSchema.safeParse(data);

            if (!parsed.success)
                throw createError({
                    statusCode: 502,
                    message: 'Nieprawidłowa odpowiedź raportu.',
                });

            return { success: true, data: parsed.data };
        },
        mock: async () => {
            if (id.data === 'me') await requireInstructorFromCookie(event);
            else await requireManagerFromCookie(event);

            throw createError({
                statusCode: 503,
                message: 'Rozliczenie miesiąca wymaga połączenia z backendem.',
            });
        },
    });
});
