import type { CalendarDate, DateValue } from '@internationalized/date';
import { parseDate, toCalendarDate } from '@internationalized/date';
import { computed, readonly, ref } from 'vue';
import { getPolishScheduleDay } from '~/utils/date/polishScheduleTime';

export interface EventsDayDateSelectionOptions {
    initialDate?: string;
    now?: () => Date;
}

export function useEventsDayDateSelection(
    options: EventsDayDateSelectionOptions = {},
) {
    const getNow = options.now ?? (() => new Date());
    const schoolToday = () => getPolishScheduleDay(getNow());
    const selectedDate = ref<string>(
        options.initialDate ?? schoolToday().toString(),
    );
    const isCalendarOpen = ref(false);
    const isToday = computed(
        () => selectedDate.value === schoolToday().toString(),
    );

    const calendarSelected = computed<CalendarDate>(() =>
        parseDate(selectedDate.value),
    );

    const selectedDateLabel = computed(() => {
        const d = new Date(`${selectedDate.value}T00:00:00`);

        if (Number.isNaN(d.getTime())) {
            return selectedDate.value;
        }

        const today = schoolToday();
        const yesterday = today.subtract({ days: 1 });
        const tomorrow = today.add({ days: 1 });

        const label = new Intl.DateTimeFormat('pl-PL', {
            weekday: 'long',
            day: 'numeric',
            month: 'long',
            year: 'numeric',
        }).format(d);

        if (selectedDate.value === today.toString()) {
            return `Dzisiaj - ${label}`;
        }

        if (selectedDate.value === yesterday.toString()) {
            return `Wczoraj - ${label}`;
        }

        if (selectedDate.value === tomorrow.toString()) {
            return `Jutro - ${label}`;
        }

        return label;
    });

    function handlePrevDay(): void {
        selectedDate.value = calendarSelected.value
            .subtract({ days: 1 })
            .toString();
    }

    function handleNextDay(): void {
        selectedDate.value = calendarSelected.value.add({ days: 1 }).toString();
    }

    function handleTodayClick(): void {
        selectedDate.value = schoolToday().toString();
    }

    function selectDate(date: string): void {
        selectedDate.value = date;
    }

    function handleCalendarUpdate(
        val: DateValue | DateValue[] | undefined,
    ): void {
        if (val === undefined) {
            return;
        }

        const single = Array.isArray(val) ? val[0] : val;

        if (!single) {
            return;
        }

        selectedDate.value = toCalendarDate(single).toString();
        isCalendarOpen.value = false;
    }

    return {
        calendarSelected,
        handleCalendarUpdate,
        handleNextDay,
        handlePrevDay,
        handleTodayClick,
        isCalendarOpen,
        isToday,
        selectDate,
        selectedDate: readonly(selectedDate),
        selectedDateLabel,
    };
}
