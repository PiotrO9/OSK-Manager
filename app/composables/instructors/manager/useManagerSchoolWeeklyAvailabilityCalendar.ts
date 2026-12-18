import { useEventListener } from '@vueuse/core';
import {
    getPolishScheduleDay,
    getSchoolCalendarAnchor,
    POLISH_TIME_ZONE,
} from '~/utils/date/polishScheduleTime';
import { useCoursesApi } from '~/composables/courses/useCoursesApi';
import { useSchoolAvailabilitySlotsApi } from '~/composables/schools/useSchoolAvailabilitySlotsApi';
import type { CourseListItem } from '~/types/courses/course';
import type {
    LessonBookingAggregatedSlot,
    LessonBookingSlotContext,
} from '~/types/lessons/lessonBooking';
import type { SchoolAvailabilitySlot } from '~/types/schools/schoolAvailabilitySlots';
import { getApiFetchErrorMessage } from '~/utils/api/apiFetchErrorMessage';
import {
    WEEK_PICKER_CALENDAR_MAX,
    WEEK_PICKER_CALENDAR_MIN,
    getMonday,
    weekRangeFromMonday,
} from '~/utils/date/weeklyCalendarDates';
import {
    buildSchoolAvailabilityAggregatedSlots,
    buildSchoolAvailabilityCalendarFiltersPayload,
    buildSchoolAvailabilitySlotLayouts,
    buildSchoolAvailabilityWeekDays,
    getSchoolAvailabilitySlotTopPx,
    getSchoolAvailabilitySlotHeightPx,
    isSchoolAvailabilitySlotInPast,
    isSchoolAvailabilitySlotInsideTimeline,
    MANAGER_SCHOOL_AVAILABILITY_BASE_HOUR,
    MANAGER_SCHOOL_AVAILABILITY_END_HOUR,
    MANAGER_SCHOOL_AVAILABILITY_GRID_HEIGHT_PX,
} from '~/utils/schools/managerSchoolWeeklyAvailabilityCalendar';

export function useManagerSchoolWeeklyAvailabilityCalendar(
    schoolId: () => string,
) {
    const { addToast } = useAppToast();
    const isSlotChoiceOpen = ref(false);
    const isBookingOpen = ref(false);
    const isTheoryCreateOpen = ref(false);
    const isStudentPickerOpen = ref(false);
    const eventForPicker = ref<{ id: string; capacity: number | null } | null>(
        null,
    );
    const activeSlotCtx = ref<LessonBookingSlotContext | null>(null);
    const courses = ref<CourseListItem[]>([]);
    const { fetchList: fetchCoursesList } = useCoursesApi();
    let coursesLoadSequence = 0;

    async function loadSchoolCourses(): Promise<void> {
        const trimmedSchoolId = schoolId().trim();
        const requestSequence = ++coursesLoadSequence;

        if (!trimmedSchoolId) {
            courses.value = [];

            return;
        }

        const items = await fetchCoursesList(trimmedSchoolId).catch(() => []);

        if (requestSequence !== coursesLoadSequence) {
            return;
        }

        courses.value = items;
    }

    const slots = ref<SchoolAvailabilitySlot[]>([]);
    const errorMessage = shallowRef<string | null>(null);
    const selectedMobileDate = shallowRef('');
    let followsToday = true;
    const referenceNow = shallowRef(new Date());
    const { fetchSlots, isLoading } = useSchoolAvailabilitySlotsApi();
    const {
        weekStart,
        weekRangeLabel,
        isCalendarOpen,
        calendarSelected,
        handlePrevWeek,
        handleNextWeek,
        handleCalendarUpdate,
    } = useManagerSchoolAvailabilityWeekPicker();

    let fetchSequence = 0;

    const hourLabels = computed(() =>
        Array.from(
            {
                length:
                    MANAGER_SCHOOL_AVAILABILITY_END_HOUR -
                    MANAGER_SCHOOL_AVAILABILITY_BASE_HOUR,
            },
            (_, i) => MANAGER_SCHOOL_AVAILABILITY_BASE_HOUR + i,
        ),
    );

    const weekDays = computed(() =>
        buildSchoolAvailabilityWeekDays(
            weekStart.value,
            getSchoolCalendarAnchor(referenceNow.value),
        ),
    );

    const aggregatedSlotsFlat = computed((): LessonBookingAggregatedSlot[] =>
        buildSchoolAvailabilityAggregatedSlots(slots.value).filter(
            (slot) =>
                isSchoolAvailabilitySlotInsideTimeline(slot) &&
                !isSchoolAvailabilitySlotInPast(slot, referenceNow.value),
        ),
    );

    const aggregatedSlotsByDate = computed(() => {
        const map = new Map<string, LessonBookingAggregatedSlot[]>();

        for (const a of aggregatedSlotsFlat.value) {
            if (!map.has(a.date)) {
                map.set(a.date, []);
            }

            map.get(a.date)!.push(a);
        }

        for (const arr of map.values()) {
            arr.sort((x, y) => x.startTime.localeCompare(y.startTime));
        }

        return map;
    });

    function aggregatedSlotsForDate(
        dateStr: string,
    ): LessonBookingAggregatedSlot[] {
        return aggregatedSlotsByDate.value.get(dateStr) ?? [];
    }

    function slotLayoutsForDate(dateStr: string) {
        return buildSchoolAvailabilitySlotLayouts(
            aggregatedSlotsForDate(dateStr),
        );
    }

    const mobileSlots = computed(() =>
        aggregatedSlotsForDate(selectedMobileDate.value),
    );

    function selectMobileDate(dateStr: string): void {
        followsToday = false;
        selectedMobileDate.value = dateStr;
    }

    function handleSlotClick(slot: LessonBookingAggregatedSlot): void {
        const trimmedSchoolId = schoolId().trim();

        if (!trimmedSchoolId) {
            return;
        }

        activeSlotCtx.value = {
            date: slot.date,
            startTime: slot.startTime,
            endTime: slot.endTime,
            schoolId: trimmedSchoolId,
            availableInstructors: slot.availableInstructors,
        };
        isSlotChoiceOpen.value = true;
    }

    function handlePickLessonFromChoice(): void {
        isBookingOpen.value = true;
    }

    function handlePickTheoryFromChoice(): void {
        isTheoryCreateOpen.value = true;
    }

    function handleTheoryEventCreated(payload: {
        eventId: string;
        capacity: number | null;
    }): void {
        eventForPicker.value = {
            id: payload.eventId,
            capacity: payload.capacity,
        };
        isStudentPickerOpen.value = true;
    }

    watch(isStudentPickerOpen, (open) => {
        if (!open) {
            eventForPicker.value = null;
            void loadWeek();
        }
    });

    function handleBookingBooked(): void {
        void loadWeek();
        addToast({
            title: 'Kalendarz odświeżony',
            description: 'Sloty zostały ponownie wczytane.',
            variant: 'success',
        });
    }

    let midnightTimer: ReturnType<typeof setTimeout> | undefined;

    function scheduleMidnightRefresh(now: Date): void {
        const midnight = getPolishScheduleDay(now)
            .add({ days: 1 })
            .toDate(POLISH_TIME_ZONE);

        midnightTimer = setTimeout(
            refreshAvailability,
            midnight.getTime() - now.getTime(),
        );
    }

    function refreshAvailability(): void {
        clearTimeout(midnightTimer);

        if (document.hidden) return;

        const now = new Date();

        const monday = getMonday(getSchoolCalendarAnchor(now));

        scheduleMidnightRefresh(now);
        slots.value = [];

        if (followsToday && monday.getTime() !== weekStart.value.getTime()) {
            // The week watcher will fetch the new range.
            weekStart.value = monday;

            return;
        }

        void loadWeek();
    }

    onMounted(() => scheduleMidnightRefresh(new Date()));
    useEventListener(
        import.meta.client ? document : undefined,
        'visibilitychange',
        refreshAvailability,
    );
    useEventListener('pageshow', (event) => {
        if (event.persisted) refreshAvailability();
    });
    onUnmounted(() => {
        clearTimeout(midnightTimer);
        fetchSequence++;
        coursesLoadSequence++;
    });

    async function loadWeek(): Promise<void> {
        const requestSequence = ++fetchSequence;
        const trimmedSchoolId = schoolId().trim();

        if (!trimmedSchoolId) {
            slots.value = [];
            errorMessage.value = null;

            return;
        }

        errorMessage.value = null;
        referenceNow.value = new Date();

        const { dateFrom, dateTo } = weekRangeFromMonday(weekStart.value);

        try {
            const { slots: data } = await fetchSlots(
                trimmedSchoolId,
                dateFrom,
                dateTo,
                buildSchoolAvailabilityCalendarFiltersPayload(),
            );

            if (requestSequence !== fetchSequence) {
                return;
            }

            slots.value = data;
        } catch (err: unknown) {
            if (requestSequence !== fetchSequence) {
                return;
            }

            slots.value = [];
            errorMessage.value = getApiFetchErrorMessage(
                err,
                'Nie udało się pobrać slotów.',
            );
        }
    }

    watch(
        schoolId,
        () => {
            void loadSchoolCourses();
        },
        { immediate: true },
    );

    watch(weekStart, (monday) => {
        followsToday =
            monday.getTime() === getMonday(getSchoolCalendarAnchor()).getTime();
    });

    watch(
        [weekStart, schoolId],
        () => {
            void loadWeek();
        },
        { immediate: true },
    );

    watch(
        weekDays,
        (days) => {
            if (followsToday) {
                selectedMobileDate.value =
                    days.find((day) => day.isToday)?.dateStr ?? '';
            } else if (
                !days.some((day) => day.dateStr === selectedMobileDate.value)
            ) {
                selectedMobileDate.value = days[0]?.dateStr ?? '';
            }
        },
        { immediate: true },
    );

    return {
        BASE_HOUR: MANAGER_SCHOOL_AVAILABILITY_BASE_HOUR,
        END_HOUR: MANAGER_SCHOOL_AVAILABILITY_END_HOUR,
        GRID_HEIGHT_PX: MANAGER_SCHOOL_AVAILABILITY_GRID_HEIGHT_PX,
        WEEK_PICKER_CALENDAR_MIN,
        WEEK_PICKER_CALENDAR_MAX,
        isSlotChoiceOpen,
        isBookingOpen,
        isTheoryCreateOpen,
        isStudentPickerOpen,
        eventForPicker,
        activeSlotCtx,
        courses,
        errorMessage,
        isCalendarOpen,
        calendarSelected,
        isLoading,
        hourLabels,
        weekDays,
        weekRangeLabel,
        aggregatedSlotsFlat,
        aggregatedSlotsForDate,
        mobileSlots,
        selectedMobileDate,
        selectMobileDate,
        slotLayoutsForDate,
        slotHeightPx: getSchoolAvailabilitySlotHeightPx,
        slotTopPx: getSchoolAvailabilitySlotTopPx,
        reload: loadWeek,
        handleSlotClick,
        handlePickLessonFromChoice,
        handlePickTheoryFromChoice,
        handleTheoryEventCreated,
        handleBookingBooked,
        handlePrevWeek,
        handleNextWeek,
        handleCalendarUpdate,
    };
}
