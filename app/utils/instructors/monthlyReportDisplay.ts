import type { MonthlyReportStatus } from '~~/shared/contracts/instructorMonthlyReport';
import {
    getPolishScheduleDay,
    POLISH_TIME_ZONE,
} from '~/utils/date/polishScheduleTime';
import { formatDuration } from '~/utils/students/practiceDuration';
import { parseDate } from '@internationalized/date';

export const monthlyReportStatusLabels: Record<MonthlyReportStatus, string> = {
    COMPLETED: 'Zrealizowana',
    NO_SHOW: 'Nieobecność',
    CANCELLED: 'Odwołana',
    SCHEDULED: 'Zaplanowana',
};

export function currentReportMonth(now = new Date()): string {
    return getPolishScheduleDay(now).toString().slice(0, 7);
}

export function shiftReportMonth(month: string, offset: number): string {
    return parseDate(`${month}-01`)
        .add({ months: offset })
        .toString()
        .slice(0, 7);
}

const monthFormat = new Intl.DateTimeFormat('pl-PL', {
    month: 'long',
    year: 'numeric',
    timeZone: POLISH_TIME_ZONE,
});
const dateFormat = new Intl.DateTimeFormat('pl-PL', {
    day: '2-digit',
    month: '2-digit',
    timeZone: POLISH_TIME_ZONE,
});

export function reportMonthLabel(month: string): string {
    const value = monthFormat.format(new Date(`${month}-01T12:00:00Z`));

    return value.charAt(0).toUpperCase() + value.slice(1);
}

export function reportDateLabel(iso: string): string {
    return dateFormat.format(new Date(iso));
}

export function reportDurationLabel(minutes: number): string {
    return minutes === 0 ? '0 min' : formatDuration(minutes);
}
