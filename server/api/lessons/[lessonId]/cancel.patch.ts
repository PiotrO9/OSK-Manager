import { randomUUID } from 'node:crypto';
import { executeBffAdapter } from '~~/server/utils/bff/bffAdapterExecutor';
import {
    bffOwnLessonCancel,
    type LessonCreateResponse,
} from '~~/server/utils/lessons/lessonsBff';
import { parseRequiredUuidRouterParam } from '~~/server/utils/validation/requestValidation';
import { requireStudentFromCookie } from '~~/server/utils/auth/requireStudentFromCookie';

interface LessonCancelResponse {
    success: true;
    data: { lesson: LessonCreateResponse };
}

export default defineEventHandler(async (event) => {
    const lessonId = parseRequiredUuidRouterParam(event, 'lessonId', {
        required: 'Nieprawidlowy identyfikator lekcji.',
        invalid: 'Nieprawidlowy identyfikator lekcji.',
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
            message: 'Podaj termin odwoływanej jazdy.',
        });
    }

    const period = { expectedStartTime, expectedEndTime };

    return executeBffAdapter<LessonCancelResponse>(event, {
        upstream: ({ upstreamBase }) =>
            bffOwnLessonCancel(event, upstreamBase, lessonId, period),
        mock: async () => {
            await requireStudentFromCookie(event);

            return {
                success: true,
                data: {
                    lesson: {
                        id: lessonId,
                        courseId: randomUUID(),
                        studentId: randomUUID(),
                        instructorId: randomUUID(),
                        vehicleId: randomUUID(),
                        lessonType: 'PRACTICE',
                        startTime: expectedStartTime,
                        endTime: expectedEndTime,
                        status: 'CANCELLED',
                        createdAt: new Date().toISOString(),
                    },
                },
            };
        },
    });
});
