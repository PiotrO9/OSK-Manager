import { getSchoolCalendarAnchor } from '~/utils/date/polishScheduleTime';
import type { DateValue } from '@internationalized/date';
import {
    getMonday,
    weekCalendarDatesFromMonday,
} from '~/utils/date/weeklyCalendarDates';
import {
    resolveManagerSchoolScheduleCalendarWeekStart,
    shiftManagerSchoolScheduleWeek,
} from '~/utils/schedule/managerSchoolScheduleCalendarWeek';

interface UseManagerSchoolScheduleWeekPickerOptions {
    isParentSchedule: () => boolean;
    parentWeekStart: () => Date | undefined;
    updateParentWeekStart: (value: Date) => void;
}

export function useManagerSchoolScheduleWeekPicker({
    isParentSchedule,
    parentWeekStart,
    updateParentWeekStart,
}: UseManagerSchoolScheduleWeekPickerOptions) {
    const initialWeekStart = getMonday(
        parentWeekStart() ?? getSchoolCalendarAnchor(),
    );
    const localWeekStart = ref<Date>(initialWeekStart);
    const isCalendarOpen = ref(false);
    const calendarSelected = shallowRef<DateValue[]>(
        weekCalendarDatesFromMonday(initialWeekStart),
    );

    const calendarSelectedModel = computed<DateValue[]>(
        () => calendarSelected.value as unknown as DateValue[],
    );

    const activeWeekStart = computed(() => {
        const externalWeekStart = parentWeekStart();

        if (isParentSchedule() && externalWeekStart) {
            return getMonday(externalWeekStart);
        }

        return localWeekStart.value;
    });

    watch(parentWeekStart, (value) => {
        if (!value || isParentSchedule()) return;

        const monday = getMonday(value);

        if (monday.getTime() !== localWeekStart.value.getTime()) {
            localWeekStart.value = monday;
        }
    });

    watch(
        activeWeekStart,
        (w) => {
            calendarSelected.value = weekCalendarDatesFromMonday(w);
        },
        { immediate: true },
    );

    function commitWeekMonday(monday: Date): void {
        const m = getMonday(monday);

        if (isParentSchedule()) {
            updateParentWeekStart(m);

            return;
        }

        localWeekStart.value = m;
        updateParentWeekStart(m);
    }

    function handlePrevWeek(): void {
        commitWeekMonday(
            shiftManagerSchoolScheduleWeek(activeWeekStart.value, 'prev'),
        );
    }

    function handleNextWeek(): void {
        commitWeekMonday(
            shiftManagerSchoolScheduleWeek(activeWeekStart.value, 'next'),
        );
    }

    function handleCalendarUpdate(
        value: DateValue | DateValue[] | undefined,
    ): void {
        const monday = resolveManagerSchoolScheduleCalendarWeekStart(value);

        if (!monday) {
            return;
        }

        commitWeekMonday(monday);
        isCalendarOpen.value = false;
    }

    function handleKeyDownWeekNav(
        event: KeyboardEvent,
        direction: 'prev' | 'next',
    ): void {
        if (event.key !== 'Enter' && event.key !== ' ') {
            return;
        }

        event.preventDefault();

        if (direction === 'prev') {
            handlePrevWeek();
        } else {
            handleNextWeek();
        }
    }

    return {
        activeWeekStart,
        calendarSelectedModel,
        handleCalendarUpdate,
        handleKeyDownWeekNav,
        handleNextWeek,
        handlePrevWeek,
        isCalendarOpen,
        localWeekStart,
    };
}
