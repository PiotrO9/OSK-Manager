import type { DateRange } from 'reka-ui';

export function formatCalendarRange(
    { start, end }: DateRange,
    locale: string,
): string {
    if (!start && !end) return '';

    if (start && end && start.year === end.year && start.month === end.month) {
        return new Intl.DateTimeFormat(locale, {
            day: 'numeric',
            month: 'long',
            year: 'numeric',
            timeZone: 'UTC',
        }).formatRange(start.toDate('UTC'), end.toDate('UTC'));
    }

    const formatter = new Intl.DateTimeFormat(locale, {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        timeZone: 'UTC',
    });
    const from = start ? formatter.format(start.toDate('UTC')) : '';
    const to = end ? formatter.format(end.toDate('UTC')) : '';

    if (!start) return `Do ${to}`;

    if (!end) return `Od ${from}`;

    return `${from} - ${to}`;
}
