import type { ScheduleLessonItem } from '~/types/schedule/schedule';
import { useManagerSchoolScheduleCalendarData } from '~/composables/schedule/useManagerSchoolScheduleCalendarData';
import { useManagerSchoolScheduleWeekPicker } from '~/composables/schedule/useManagerSchoolScheduleWeekPicker';
import { getManagerInstructorVisibleHourRange } from '~/utils/instructors/managerInstructorWeeklyCalendar';
import {
    isoToDateStr,
    isoToHm,
    PX_PER_MINUTE,
} from '~/utils/schedule/managerScheduleCalendarUtils';
import {
    buildScheduleItemsByDate,
    calculateSameStartTileHeightPx,
    calculateScheduleBlockTopPx,
    countScheduleInstructors,
    formatEarliestScheduleStartLabel,
} from '~/utils/schedule/managerSchoolScheduleCalendarLayout';
import {
    buildManagerSchoolScheduleWeekDays,
    formatManagerSchoolScheduleCompactWeekRangeLabel,
    formatManagerSchoolScheduleWeekRangeLabel,
} from '~/utils/schedule/managerSchoolScheduleCalendarWeek';
import { buildScheduleManagerItemEditRoute } from '~/utils/schedule/scheduleManagerEditNavigation';
import {
    getManagerSchoolScheduleBlockAccessibilityLabel,
    getManagerSchoolScheduleBlockInteractiveClasses,
    isManagerSchoolScheduleBlockClickable,
    isStudentRatingSelectableScheduleLesson,
    isStudentLessonDetailsSelectable,
} from '~/utils/schedule/managerSchoolScheduleCalendarInteractions';
import {
    WEEK_PICKER_CALENDAR_MAX,
    WEEK_PICKER_CALENDAR_MIN,
} from '~/utils/date/weeklyCalendarDates';

export interface ManagerSchoolScheduleCalendarProps {
    schoolId: string;
    eventEditEnabled?: boolean;
    parentSchedule?: boolean;
    parentItems?: ScheduleLessonItem[];
    parentLoading?: boolean;
    parentError?: string | null;
    weekStart?: Date;
    scheduleCountBadgeLabel?: string;
    emptyDayMessage?: string;
    practicePrimaryLine?: 'student' | 'instructor';
    studentRatingSelectionEnabled?: boolean;
    canOpenLessonDetails?: (lesson: ScheduleLessonItem) => boolean;
    studentLessonDetailsEnabled?: boolean;
    eventActionMode?: 'navigate' | 'select';
    showInstructorSubtitle?: boolean;
    showInstructorCount?: boolean;
    scopeBadgeLabel?: string;
}

type ManagerSchoolScheduleCalendarResolvedProps = Required<
    Omit<
        ManagerSchoolScheduleCalendarProps,
        'weekStart' | 'canOpenLessonDetails'
    >
> & {
    weekStart?: Date;
    canOpenLessonDetails?: (lesson: ScheduleLessonItem) => boolean;
};

interface ManagerSchoolScheduleCalendarEmit {
    'update:weekStart': [value: Date];
    'lesson-selected': [lesson: ScheduleLessonItem];
    'lesson-details-requested': [lesson: ScheduleLessonItem];
    'block-selected': [lesson: ScheduleLessonItem];
}

export function useManagerSchoolScheduleCalendar(
    props: Readonly<ManagerSchoolScheduleCalendarResolvedProps>,
    emit: <K extends keyof ManagerSchoolScheduleCalendarEmit>(
        event: K,
        ...args: ManagerSchoolScheduleCalendarEmit[K]
    ) => void,
) {
    const {
        activeWeekStart,
        calendarSelectedModel,
        handleCalendarUpdate,
        handleNextWeek,
        handlePrevWeek,
        isCalendarOpen,
        localWeekStart,
    } = useManagerSchoolScheduleWeekPicker({
        isParentSchedule: () => props.parentSchedule,
        parentWeekStart: () => props.weekStart,
        updateParentWeekStart: (value) => emit('update:weekStart', value),
    });
    const { errorMessage, internalItems, isPartial, isLoading, loadWeek } =
        useManagerSchoolScheduleCalendarData({
            schoolId: () => props.schoolId,
            weekStart: localWeekStart,
            disabled: () => props.parentSchedule,
        });

    const displayItems = computed((): ScheduleLessonItem[] =>
        props.parentSchedule ? props.parentItems : internalItems.value,
    );

    const displayLoading = computed(() =>
        props.parentSchedule ? props.parentLoading : isLoading.value,
    );

    const displayError = computed(() =>
        props.parentSchedule ? props.parentError : errorMessage.value,
    );

    const weekDays = computed(() =>
        buildManagerSchoolScheduleWeekDays(activeWeekStart.value),
    );

    const weekRangeLabel = computed(() =>
        formatManagerSchoolScheduleWeekRangeLabel(activeWeekStart.value),
    );

    const compactWeekRangeLabel = computed(() =>
        formatManagerSchoolScheduleCompactWeekRangeLabel(activeWeekStart.value),
    );

    const itemsByDate = computed(() =>
        buildScheduleItemsByDate(displayItems.value),
    );

    const visibleHourRange = computed(() =>
        getManagerInstructorVisibleHourRange(
            weekDays.value.flatMap(({ dateStr }) =>
                lessonsForDate(dateStr).map((lesson) => ({
                    startTime: isoToHm(lesson.startTime),
                    endTime:
                        isoToDateStr(lesson.endTime) > dateStr
                            ? '24:00'
                            : isoToHm(lesson.endTime),
                })),
            ),
        ),
    );
    const hourLabels = computed(() => {
        const { baseHour, endHour } = visibleHourRange.value;

        return Array.from(
            { length: endHour - baseHour },
            (_, index) => baseHour + index,
        );
    });
    const gridHeightPx = computed(
        () => hourLabels.value.length * 60 * PX_PER_MINUTE,
    );

    const scheduleInstructorCount = computed(() =>
        countScheduleInstructors(displayItems.value),
    );

    const earliestStartLabel = computed(() =>
        formatEarliestScheduleStartLabel(displayItems.value),
    );

    function lessonsForDate(dateStr: string): ScheduleLessonItem[] {
        return itemsByDate.value.get(dateStr) ?? [];
    }

    function lessonBlockTopPx(
        lesson: ScheduleLessonItem,
        dateStr: string,
    ): number {
        return calculateScheduleBlockTopPx(
            lesson,
            lessonsForDate(dateStr),
            visibleHourRange.value.baseHour,
        );
    }

    function lessonBlockHeightPx(
        lesson: ScheduleLessonItem,
        dateStr: string,
    ): number {
        return calculateSameStartTileHeightPx(lesson, lessonsForDate(dateStr));
    }

    function isStudentRatingSelectableLesson(
        lesson: ScheduleLessonItem,
    ): boolean {
        return isStudentRatingSelectableScheduleLesson(
            lesson,
            props.studentRatingSelectionEnabled,
        );
    }

    function detailsEnabledFor(lesson: ScheduleLessonItem): boolean {
        return (
            props.studentLessonDetailsEnabled ||
            Boolean(props.canOpenLessonDetails?.(lesson))
        );
    }

    function blockIsClickable(lesson: ScheduleLessonItem): boolean {
        return isManagerSchoolScheduleBlockClickable(lesson, {
            eventActionMode: props.eventActionMode,
            eventEditEnabled: props.eventEditEnabled,
            studentRatingSelectionEnabled: props.studentRatingSelectionEnabled,
            studentLessonDetailsEnabled: detailsEnabledFor(lesson),
        });
    }

    function blockAccessibilityLabel(lesson: ScheduleLessonItem): string {
        return getManagerSchoolScheduleBlockAccessibilityLabel(lesson, {
            eventEditEnabled: props.eventEditEnabled,
            eventActionMode: props.eventActionMode,
            studentRatingSelectionEnabled: props.studentRatingSelectionEnabled,
            studentLessonDetailsEnabled: detailsEnabledFor(lesson),
            practicePrimaryLine: props.practicePrimaryLine,
        });
    }

    function lessonBlockInteractiveClasses(lesson: ScheduleLessonItem): string {
        return getManagerSchoolScheduleBlockInteractiveClasses(lesson, {
            eventActionMode: props.eventActionMode,
            eventEditEnabled: props.eventEditEnabled,
            studentRatingSelectionEnabled: props.studentRatingSelectionEnabled,
            studentLessonDetailsEnabled: detailsEnabledFor(lesson),
        });
    }

    function handleScheduleBlockClick(lesson: ScheduleLessonItem): void {
        if (!blockIsClickable(lesson)) {
            return;
        }

        if (
            isStudentLessonDetailsSelectable(lesson, detailsEnabledFor(lesson))
        ) {
            emit('lesson-details-requested', lesson);

            return;
        }

        if (isStudentRatingSelectableLesson(lesson)) {
            emit('lesson-selected', lesson);

            return;
        }

        if (props.eventActionMode === 'select') {
            emit('block-selected', lesson);

            return;
        }

        const target = buildScheduleManagerItemEditRoute(lesson);

        if (!target) {
            return;
        }

        void navigateTo(target);
    }

    function handleScheduleBlockKeydown(
        e: KeyboardEvent,
        lesson: ScheduleLessonItem,
    ): void {
        if (!blockIsClickable(lesson)) {
            return;
        }

        if (e.key !== 'Enter' && e.key !== ' ') {
            return;
        }

        e.preventDefault();
        handleScheduleBlockClick(lesson);
    }

    return {
        visibleHourRange,
        gridHeightPx,
        WEEK_PICKER_CALENDAR_MAX,
        WEEK_PICKER_CALENDAR_MIN,
        blockAccessibilityLabel,
        blockIsClickable,
        calendarSelectedModel,
        compactWeekRangeLabel,
        displayError,
        isPartial,
        displayItems,
        displayLoading,
        earliestStartLabel,
        handleCalendarUpdate,
        handleNextWeek,
        handlePrevWeek,
        handleScheduleBlockClick,
        handleScheduleBlockKeydown,
        hourLabels,
        isCalendarOpen,
        lessonBlockHeightPx,
        lessonBlockInteractiveClasses,
        lessonBlockTopPx,
        lessonsForDate,
        loadWeek,
        scheduleInstructorCount,
        weekDays,
        weekRangeLabel,
    };
}
