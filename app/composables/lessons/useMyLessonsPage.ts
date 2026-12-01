import { useIntervalFn, useEventListener } from '@vueuse/core';
import { getSchoolCalendarAnchor } from '~/utils/date/polishScheduleTime';
import { getApiFetchErrorMessage } from '~/utils/api/apiFetchErrorMessage';
import {
    getMonday,
    weekRangeFromMonday,
} from '~/utils/date/weeklyCalendarDates';
import type { ScheduleLessonItem } from '~/types/schedule/schedule';
import { useMyLessonsCancellation } from './useMyLessonsCancellation';
import { useMyLessonsRatings } from './useMyLessonsRatings';
import { useMyLessonsEventStatus } from './useMyLessonsEventStatus';

export type MyLessonsScheduleView = 'calendar' | 'list';

export function useMyLessonsPage() {
    const { session } = useAuthSession();
    const now = shallowRef(new Date());
    const updateTime = () => {
        now.value = new Date();
    };

    useIntervalFn(updateTime, 1000);
    useEventListener('focus', updateTime);
    useEventListener(
        import.meta.client ? document : undefined,
        'visibilitychange',
        updateTime,
    );
    const { fetchMySchedule } = useScheduleApi();

    const weekStart = ref<Date>(getMonday(getSchoolCalendarAnchor()));
    const scheduleView = ref<MyLessonsScheduleView>('list');

    // The viewport selects the initial layout after hydration. Avoid rendering
    // the full list into HTML when the browser will immediately show the calendar.
    const viewReady = ref(false);

    onMounted(() => {
        if (window.matchMedia('(min-width: 768px)').matches) {
            scheduleView.value = 'calendar';
        }

        viewReady.value = true;
    });

    const selectedLessonDetails = shallowRef<ScheduleLessonItem | null>(null);
    const isRatingsDialogOpen = shallowRef(false);

    const range = computed(() => weekRangeFromMonday(weekStart.value));

    const isStudent = computed(
        () => session.value?.role?.trim().toUpperCase() === 'STUDENT',
    );

    const isInstructor = computed(
        () => session.value?.role?.trim().toUpperCase() === 'INSTRUCTOR',
    );

    watch(
        () => session.value?.userId,
        () => {
            selectedLessonDetails.value = null;
        },
    );
    const pageDescription = computed(() =>
        isStudent.value
            ? 'Najbliższe jazdy, teoria i historia spotkań.'
            : 'Zaplanowane lekcje w wybranym tygodniu.',
    );

    const dateRangeLabel = computed(
        () =>
            `${formatCompactDate(range.value.dateFrom)} - ${formatCompactDate(range.value.dateTo)}`,
    );

    const weekKey = computed(() => {
        const { dateFrom, dateTo } = range.value;

        return [
            'my-lessons',
            session.value?.role,
            session.value?.userId,
            dateFrom,
            dateTo,
        ].join(':');
    });
    const {
        data: items,
        status,
        error,
        refresh: loadWeek,
    } = useAsyncData(
        weekKey,
        () =>
            session.value?.userId
                ? fetchMySchedule(range.value.dateFrom, range.value.dateTo)
                : Promise.resolve([]),
        {
            deep: true,
            default: (): ScheduleLessonItem[] => [],
            getCachedData: (key, app) =>
                app.isHydrating ? app.payload.data[key] : undefined,
        },
    );
    const isLoading = computed(
        () => !viewReady.value || status.value === 'pending',
    );
    const errorMessage = computed(() =>
        error.value
            ? getApiFetchErrorMessage(
                  error.value,
                  isStudent.value
                      ? 'Nie udało się wczytać terminarza.'
                      : 'Nie udało się wczytać lekcji.',
              )
            : null,
    );
    const { savingEventId, updateEventStatus } = useMyLessonsEventStatus(items);

    const {
        handleRatingLessonSelected,
        handleRatingSubmit,
        isRatingRefreshing,
        isRatingSubmitting,
        ratingErrorMessage,
        selectedRatingLessonId,
    } = useMyLessonsRatings({
        isStudent,
        items,
    });

    const {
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
    } = useMyLessonsCancellation({
        now,
        isStudent,
        loadWeek,
    });

    function handleLessonDetailsRequested(lesson: ScheduleLessonItem): void {
        if (
            isStudent.value ||
            (isInstructor.value &&
                canOpenInstructorPracticeNote(lesson, now.value))
        ) {
            selectedLessonDetails.value = lesson;
        }
    }

    function closeLessonDetails(): void {
        selectedLessonDetails.value = null;
    }

    function handleLessonDetailsCancelRequested(
        lesson: ScheduleLessonItem,
    ): void {
        closeLessonDetails();
        handleCancelLessonRequested(lesson);
    }

    function handleLessonDetailsRateRequested(
        lesson: ScheduleLessonItem,
    ): void {
        closeLessonDetails();
        openRatingsDialog(lesson);
    }

    function openRatingsDialog(lesson?: ScheduleLessonItem): void {
        if (!isStudent.value) {
            return;
        }

        isRatingsDialogOpen.value = true;

        if (lesson) {
            void handleRatingLessonSelected(lesson);
        }
    }

    function handlePrevWeek(): void {
        const d = new Date(weekStart.value);

        d.setDate(d.getDate() - 7);
        weekStart.value = getMonday(d);
    }

    function handleNextWeek(): void {
        const d = new Date(weekStart.value);

        d.setDate(d.getDate() + 7);
        weekStart.value = getMonday(d);
    }

    function handleToday(): void {
        weekStart.value = getMonday(getSchoolCalendarAnchor());
    }

    function handleEventStatusChange(payload: {
        id: string;
        status: string;
    }): void {
        if (!isStudent.value) {
            void updateEventStatus(payload.id, payload.status);
        }
    }

    return {
        canConfirmCancellation,
        pendingCancellationMessage,
        cancellingLessonId,
        clearPendingCancelLesson,
        closeLessonDetails,
        dateRangeLabel,
        errorMessage,
        handleCancelDialogOpenChange,
        handleCancelLessonRequested,
        handleLessonDetailsCancelRequested,
        handleLessonDetailsRateRequested,
        handleLessonDetailsRequested,
        handleConfirmCancelLesson,
        handleNextWeek,
        handlePrevWeek,
        handleToday,
        handleRatingLessonSelected,
        handleRatingSubmit,
        isCancelDialogOpen,
        isCancelling,
        isLoading,
        isRatingRefreshing,
        isRatingSubmitting,
        isRatingsDialogOpen,
        isStudent,
        isInstructor,
        items,
        pageDescription,
        openRatingsDialog,
        pendingCancelLessonLabel,
        ratingErrorMessage,
        scheduleView,
        savingEventId,
        handleEventStatusChange,
        selectedRatingLessonId,
        selectedLessonDetails,
        weekStart,
        now,
    };
}

function formatCompactDate(iso: string): string {
    const d = new Date(`${iso}T00:00:00`);

    if (Number.isNaN(d.getTime())) {
        return iso;
    }

    return new Intl.DateTimeFormat('pl-PL', {
        day: 'numeric',
        month: 'long',
    }).format(d);
}
