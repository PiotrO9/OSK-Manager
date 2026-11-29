import { createError, type H3Event } from 'h3';
import { z } from 'zod';
import { bffUpstreamInstructorsList } from '~~/server/utils/instructors/instructorsBff';
import {
    bffScheduleManagerGet,
    type ScheduleItemResponse,
} from '~~/server/utils/schedule/scheduleBff';

const instructorRoster = z.object({
    instructors: z.array(
        z.object({
            id: z.string().min(1),
            firstName: z.string(),
            lastName: z.string(),
        }),
    ),
});

export async function bffAggregateSchoolSchedule(
    event: H3Event,
    upstreamBase: string,
    schoolId: string,
    dateFrom: string,
    dateTo: string,
) {
    const { data } = await bffUpstreamInstructorsList(
        event,
        upstreamBase,
        schoolId,
    );
    const roster = instructorRoster.safeParse(data);

    if (!roster.success) {
        throw createError({
            statusCode: 502,
            statusMessage: 'Invalid school instructor list',
        });
    }

    const { instructors } = roster.data;
    const results = await Promise.allSettled(
        instructors.map(async (instructor) => {
            const params = new URLSearchParams({
                dateFrom,
                dateTo,
                schoolId,
                instructorId: instructor.id,
            });
            const schedule = await bffScheduleManagerGet(
                event,
                upstreamBase,
                params.toString(),
            );

            return schedule.data.items.map((item) => ({
                ...item,
                instructor: item.instructor ?? instructor,
            }));
        }),
    );
    const failedInstructorIds: string[] = [];
    const itemsById = new Map<string, ScheduleItemResponse>();

    for (const [index, result] of results.entries()) {
        if (result.status === 'rejected') {
            failedInstructorIds.push(instructors[index]!.id);
            continue;
        }

        for (const item of result.value) {
            itemsById.set(item.id, item);
        }
    }

    const items = Array.from(itemsById.values()).sort((a, b) =>
        a.startTime.localeCompare(b.startTime),
    );

    return {
        success: true as const,
        data: { instructors, items, failedInstructorIds },
    };
}
