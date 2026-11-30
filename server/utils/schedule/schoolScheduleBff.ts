import { createError, type H3Event } from 'h3';
import { upstreamRequest } from '~~/server/utils/upstream/upstreamRequest';
import type { ScheduleItemResponse } from './scheduleBff';

interface SchoolSchedule {
    instructors: {
        id: string;
        firstName: string;
        lastName: string;
        userId?: string;
        avatarUrl?: string | null;
        absence?: 'leave' | 'day_off';
    }[];
    items: ScheduleItemResponse[];
    failedInstructorIds: string[];
}

export async function bffAggregateSchoolSchedule(
    event: H3Event,
    upstreamBase: string,
    schoolId: string,
    dateFrom: string,
    dateTo: string,
    includeInstructorDetails = false,
) {
    const { data } = await upstreamRequest<SchoolSchedule>(
        event,
        upstreamBase,
        {
            path: '/schedule/school',
            query: {
                schoolId,
                dateFrom,
                dateTo,
                ...(includeInstructorDetails
                    ? { includeInstructorDetails: 'true' }
                    : {}),
            },
            fallbackError: 'Nie udało się pobrać grafiku szkoły.',
        },
    );

    if (
        !data ||
        !Array.isArray(data.instructors) ||
        !Array.isArray(data.items) ||
        !Array.isArray(data.failedInstructorIds)
    ) {
        throw createError({
            statusCode: 502,
            message: 'Invalid school schedule',
        });
    }

    return { success: true as const, data };
}
