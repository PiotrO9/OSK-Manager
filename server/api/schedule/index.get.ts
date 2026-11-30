import { executeBffAdapter } from '~~/server/utils/bff/bffAdapterExecutor';
import {
    bffScheduleManagerGet,
    type ScheduleItemResponse,
} from '~~/server/utils/schedule/scheduleBff';
import { parseScheduleManagerQuery } from '~~/server/utils/schedule/scheduleQueryValidation';

interface ScheduleResponse {
    success: true;
    data: { items: ScheduleItemResponse[] };
}

export default defineEventHandler(async (event) => {
    const query = getQuery(event);
    const q = parseScheduleManagerQuery(query as Record<string, unknown>);

    const params = new URLSearchParams({
        dateFrom: q.dateFrom,
        dateTo: q.dateTo,
    });

    if (q.instructorId !== undefined) {
        params.set('instructorId', q.instructorId);
    } else {
        params.set('studentId', q.studentId!);
    }

    if (q.schoolId) params.set('schoolId', q.schoolId);

    if (q.includeCancelled) params.set('includeCancelled', q.includeCancelled);

    return executeBffAdapter<ScheduleResponse>(event, {
        upstream: ({ upstreamBase }) =>
            bffScheduleManagerGet(event, upstreamBase, params.toString()),
        mock: async () => {
            await requireManagerFromCookie(event);

            return {
                success: true,
                data: { items: [] },
            };
        },
    });
});
