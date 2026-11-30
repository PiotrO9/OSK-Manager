import { executeBffAdapter } from '~~/server/utils/bff/bffAdapterExecutor';
import { isUuid } from '~~/server/utils/validation/requestValidation';
import { bffAggregateSchoolSchedule } from '~~/server/utils/schedule/schoolScheduleBff';
import { mockInstructorsListPayload } from '~~/server/utils/instructors/mockInstructorsList';
import { getValidatedSlotsDateRangeQuery } from '~~/server/utils/instructors/slotsDateRangeValidation';

export default defineEventHandler(async (event) => {
    const idRaw = getRouterParam(event, 'id');
    const id = idRaw?.trim() ?? '';

    if (!id) {
        throw createError({
            statusCode: 400,
            message: 'Brak identyfikatora szkoły.',
        });
    }

    if (!isUuid(id)) {
        throw createError({
            statusCode: 400,
            message: 'Nieprawidłowy identyfikator szkoły.',
        });
    }

    const query = getQuery(event);
    const { dateFromRaw, dateToRaw } = getValidatedSlotsDateRangeQuery(
        query as Record<string, unknown>,
    );

    const includeInstructorDetails = query.includeInstructorDetails === 'true';

    return executeBffAdapter<
        Awaited<ReturnType<typeof bffAggregateSchoolSchedule>>
    >(event, {
        upstream: ({ upstreamBase }) =>
            bffAggregateSchoolSchedule(
                event,
                upstreamBase,
                id,
                dateFromRaw,
                dateToRaw,
                includeInstructorDetails,
            ),
        mock: async () => {
            await requireManagerFromCookie(event);

            return {
                success: true,
                data: {
                    instructors: mockInstructorsListPayload(id).instructors.map(
                        ({ id, firstName, lastName, avatarUrl }) => ({
                            id,
                            ...(includeInstructorDetails
                                ? { userId: id, avatarUrl }
                                : {}),
                            absence: undefined,
                            firstName,
                            lastName,
                        }),
                    ),
                    items: [],
                    failedInstructorIds: [],
                },
            };
        },
    });
});
