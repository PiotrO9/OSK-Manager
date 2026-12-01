import { computed, shallowRef, watch } from 'vue';
import type { StudentDetail } from '~/types/students/student';
import type { PlanningDurationPolicy } from '~/utils/schedule/planningDuration';

export interface StudentPracticeSummary {
    courseId: string;
    canBook: boolean;
    totalMinutes: number | null;
    completedMinutes: number | null;
    scheduledMinutes: number | null;
    pendingSettlementMinutes: number | null;
    noShowMinutes: number | null;
    planningDuration?: PlanningDurationPolicy | null;
    remainingMinutes: number | null;
}

export function useStudentPracticeSummary(
    getStudent: () => StudentDetail,
    returningCourseId: string | null,
) {
    const selection = shallowRef(returningCourseId);
    const courseId = computed({
        get() {
            const courses = getStudent().courses;

            return (
                courses.find((course) => course.id === selection.value)?.id ??
                courses[0]?.id ??
                ''
            );
        },
        set(value: string) {
            selection.value = value;
        },
    });

    return {
        courseId,
        ...useCoursePracticeBalance(
            () => getStudent().userId,
            () => courseId.value,
        ),
    };
}

export function useCoursePracticeBalance(
    studentUserId: () => string | undefined,
    courseId: () => string | undefined,
) {
    const revision = shallowRef(0);
    const summary = shallowRef<StudentPracticeSummary | null>(null);
    const isLoading = shallowRef(false);
    const hasError = shallowRef(false);

    watch(
        [studentUserId, courseId, revision],
        async ([userId, selectedCourseId], _, onCleanup) => {
            summary.value = null;
            hasError.value = false;
            isLoading.value = Boolean(userId && selectedCourseId);

            if (!userId || !selectedCourseId) return;

            const controller = new AbortController();

            onCleanup(() => controller.abort());

            try {
                const data = await requestBffData<StudentPracticeSummary>(
                    'GET',
                    `/api/students/${encodeURIComponent(userId)}/courses/${encodeURIComponent(selectedCourseId)}/practice-summary`,
                    {
                        fallbackMessage: 'Nie udało się wczytać bilansu jazd.',
                        signal: controller.signal,
                    },
                );

                if (controller.signal.aborted) return;

                if (data?.courseId !== selectedCourseId)
                    throw new Error('Nieprawidłowy kurs w bilansie jazd.');

                summary.value = data;
            } catch {
                if (!controller.signal.aborted) hasError.value = true;
            } finally {
                if (!controller.signal.aborted) isLoading.value = false;
            }
        },
        { immediate: true },
    );

    function refresh() {
        revision.value++;
    }

    return { summary, isLoading, hasError, refresh };
}
