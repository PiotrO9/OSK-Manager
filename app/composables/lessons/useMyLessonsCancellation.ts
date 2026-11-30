import { readChangedLessonPeriod } from '~~/shared/contracts/studentCancellationPeriod';
import { formatScheduleLessonDateTime } from '~/utils/schedule/managerScheduleLessonTable';
import type { ComputedRef, Ref } from 'vue';
import type { ScheduleLessonItem } from '~/types/schedule/schedule';
import {
    isStudentScheduleCancellableLesson,
    studentCancellationMessage,
    cancellationContactMessage,
} from '~/utils/schedule/studentScheduleGroupedList';
import { getApiFetchErrorMessage } from '~/utils/api/apiFetchErrorMessage';

interface CancellationErrorData {
    code?: string;
    details?: unknown;
}

interface UseMyLessonsCancellationInput {
    isStudent: ComputedRef<boolean>;
    loadWeek: () => Promise<void>;
    now: Readonly<Ref<Date>>;
}

export function useMyLessonsCancellation(input: UseMyLessonsCancellationInput) {
    const { cancelOwnLesson, isCancelling } = useStudentLessonCancellationApi();
    const { addToast } = useAppToast();

    const pendingCancelLesson = ref<ScheduleLessonItem | null>(null);

    const cancellingLessonId = computed(() =>
        isCancelling.value ? (pendingCancelLesson.value?.id ?? null) : null,
    );

    const isCancelDialogOpen = computed({
        get: () => pendingCancelLesson.value !== null,
        set: (open: boolean) => {
            if (!open && !isCancelling.value) {
                pendingCancelLesson.value = null;
            }
        },
    });

    const pendingCancelLessonLabel = computed(() =>
        pendingCancelLesson.value
            ? formatLessonTimeRange(pendingCancelLesson.value)
            : '',
    );

    const canConfirmCancellation = computed(
        () =>
            !!pendingCancelLesson.value &&
            isStudentScheduleCancellableLesson({
                item: pendingCancelLesson.value,
                studentLessonCancelEnabled: input.isStudent.value,
                now: input.now.value,
            }),
    );
    const pendingCancellationMessage = computed(() =>
        pendingCancelLesson.value
            ? studentCancellationMessage(
                  pendingCancelLesson.value,
                  input.now.value,
              ) || cancellationContactMessage
            : '',
    );

    function handleCancelLessonRequested(lesson: ScheduleLessonItem): void {
        if (
            isCancelling.value ||
            !isStudentScheduleCancellableLesson({
                item: lesson,
                studentLessonCancelEnabled: input.isStudent.value,
            })
        ) {
            return;
        }

        pendingCancelLesson.value = { ...lesson };
    }

    function handleCancelDialogOpenChange(open: boolean): void {
        isCancelDialogOpen.value = open;
    }

    async function handleConfirmCancelLesson(): Promise<void> {
        const lesson = pendingCancelLesson.value;

        if (!lesson || isCancelling.value) {
            return;
        }

        if (
            !isStudentScheduleCancellableLesson({
                item: lesson,
                studentLessonCancelEnabled: input.isStudent.value,
            })
        )
            return;

        try {
            await cancelOwnLesson(lesson.id, {
                expectedStartTime: lesson.startTime,
                expectedEndTime: lesson.endTime,
            });
            pendingCancelLesson.value = null;

            addToast({
                title: 'Jazda została odwołana',
                variant: 'success',
            });

            await input.loadWeek();
        } catch (err: unknown) {
            const data = (
                err as {
                    data?: CancellationErrorData & {
                        data?: CancellationErrorData;
                    };
                } | null
            )?.data;
            const error = data?.data ?? data;
            let message = getApiFetchErrorMessage(
                err,
                'Nie udało się anulować rezerwacji.',
            );

            if (error?.code === 'LESSON_CHANGED') {
                const period = readChangedLessonPeriod(error.details);

                message = period
                    ? `Termin jazdy uległ zmianie. Aktualny termin: ${formatScheduleLessonDateTime(period.currentStartTime)} – ${formatScheduleLessonDateTime(period.currentEndTime)}. Sprawdź jazdę przed ponownym odwołaniem.`
                    : 'Termin lub status jazdy uległ zmianie. Sprawdź aktualne dane przed ponownym odwołaniem.';
            } else if (error?.code === 'CANCELLATION_DEADLINE_PASSED') {
                message = cancellationContactMessage;
            } else if (error?.code === 'LESSON_ALREADY_CANCELLED') {
                message = 'Ta jazda została już odwołana.';
            }

            if (
                [
                    'LESSON_CHANGED',
                    'CANCELLATION_DEADLINE_PASSED',
                    'LESSON_ALREADY_CANCELLED',
                ].includes(error?.code ?? '')
            ) {
                pendingCancelLesson.value = null;
                await input.loadWeek();
            }

            addToast({
                title: 'Nie udało się anulować rezerwacji',
                description: message,
                variant: 'error',
            });
        }
    }

    function clearPendingCancelLesson(): void {
        pendingCancelLesson.value = null;
    }

    return {
        canConfirmCancellation,
        pendingCancellationMessage,
        cancellingLessonId,
        clearPendingCancelLesson,
        handleCancelDialogOpenChange,
        handleCancelLessonRequested,
        handleConfirmCancelLesson,
        isCancelDialogOpen,
        isCancelling,
        pendingCancelLessonLabel,
    };
}

function formatLessonTimeRange(lesson: ScheduleLessonItem): string {
    return `${formatScheduleLessonDateTime(lesson.startTime)} - ${formatScheduleLessonDateTime(lesson.endTime)}`;
}
