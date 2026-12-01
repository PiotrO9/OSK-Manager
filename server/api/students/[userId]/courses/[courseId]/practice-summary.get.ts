import { executeBffAdapter } from '~~/server/utils/bff/bffAdapterExecutor';
import { upstreamRequest } from '~~/server/utils/upstream/upstreamRequest';
import { parseRequiredUuidRouterParam } from '~~/server/utils/validation/requestValidation';
import { mockStudentDetailPayload } from '~~/server/utils/students/mockStudentsList';
import { mockCoursesListPayload } from '~~/server/utils/courses/mockCoursesList';

export default defineEventHandler(async (event) => {
    const userId = parseRequiredUuidRouterParam(event, 'userId', {
        required: 'Brak identyfikatora kursanta.',
        invalid: 'Nieprawidłowy identyfikator kursanta.',
    });
    const courseId = parseRequiredUuidRouterParam(event, 'courseId', {
        required: 'Brak identyfikatora kursu.',
        invalid: 'Nieprawidłowy identyfikator kursu.',
    });

    return executeBffAdapter(event, {
        upstream: async ({ upstreamBase }) => {
            const { data } = await upstreamRequest(event, upstreamBase, {
                path: `/students/${userId}/courses/${courseId}/practice-summary`,
                fallbackError: 'Nie udało się wczytać bilansu jazd.',
            });

            return { success: true, data };
        },
        mock: async () => {
            await requireManagerFromCookie(event);
            const student = mockStudentDetailPayload(userId);

            if (!student?.courses.some((course) => course.id === courseId))
                throw createError({
                    statusCode: 404,
                    message: 'Nie znaleziono kursu kursanta.',
                });

            const course = mockCoursesListPayload(
                student.schoolId,
            ).courses.find((item) => item.id === courseId);

            if (!course)
                throw createError({
                    statusCode: 404,
                    message: 'Nie znaleziono kursu.',
                });

            const isPractice = course.type !== 'THEORY_GROUP';
            const totalMinutes = isPractice ? course.totalHours * 60 : null;

            return {
                success: true,
                data: {
                    courseId,
                    canBook: false,
                    totalMinutes,
                    completedMinutes: isPractice ? 0 : null,
                    scheduledMinutes: isPractice ? 0 : null,
                    pendingSettlementMinutes: isPractice ? 0 : null,
                    noShowMinutes: isPractice ? 0 : null,
                    planningDuration: isPractice
                        ? {
                              defaultMinutes: 60,
                              minMinutes: 60,
                              maxMinutes: 120,
                          }
                        : null,
                    remainingMinutes: totalMinutes,
                },
            };
        },
    });
});
