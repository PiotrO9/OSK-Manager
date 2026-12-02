import { getSchoolCalendarAnchor } from '~/utils/date/polishScheduleTime';
import type { DateValue } from '@internationalized/date';
import { toDate } from 'reka-ui/date';
import type {
    ManagerSchoolScheduleWeekDay,
    ManagerSchoolScheduleWeekDirection,
} from '~/types/schedule/managerSchoolScheduleCalendarWeek';
import {
    formatDateOnly,
    formatCalendarWeekRange,
    getMonday,
} from '~/utils/date/weeklyCalendarDates';

export type {
    ManagerSchoolScheduleWeekDay,
    ManagerSchoolScheduleWeekDirection,
} from '~/types/schedule/managerSchoolScheduleCalendarWeek';

export function buildManagerSchoolScheduleWeekDays(
    weekStart: Date,
    today = getSchoolCalendarAnchor(),
): ManagerSchoolScheduleWeekDay[] {
    const start = getMonday(weekStart);
    const todayStr = formatDateOnly(today);
    const out: ManagerSchoolScheduleWeekDay[] = [];

    for (let i = 0; i < 7; i += 1) {
        const d = new Date(
            start.getFullYear(),
            start.getMonth(),
            start.getDate() + i,
        );
        const dateStr = formatDateOnly(d);

        out.push({
            date: d,
            dateStr,
            header: d.toLocaleDateString('pl-PL', {
                weekday: 'short',
                day: 'numeric',
                month: 'numeric',
            }),
            isToday: dateStr === todayStr,
        });
    }

    return out;
}

export function formatManagerSchoolScheduleWeekRangeLabel(
    weekStart: Date,
): string {
    return formatCalendarWeekRange(weekStart, true);
}

export function formatManagerSchoolScheduleCompactWeekRangeLabel(
    weekStart: Date,
): string {
    return formatCalendarWeekRange(weekStart);
}

export function shiftManagerSchoolScheduleWeek(
    weekStart: Date,
    direction: ManagerSchoolScheduleWeekDirection,
): Date {
    const d = getMonday(weekStart);

    d.setDate(d.getDate() + (direction === 'next' ? 7 : -7));

    return getMonday(d);
}

export function resolveManagerSchoolScheduleCalendarWeekStart(
    value: DateValue | DateValue[] | undefined,
): Date | null {
    if (value === undefined) {
        return null;
    }

    const arr = Array.isArray(value) ? value : [value];

    if (arr.length === 0) {
        return null;
    }

    let anchor = arr[0]!;

    for (const v of arr) {
        if (toDate(v).getTime() > toDate(anchor).getTime()) {
            anchor = v;
        }
    }

    return getMonday(toDate(anchor));
}
