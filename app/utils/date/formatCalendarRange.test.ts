import { it, expect } from 'vitest';
import { formatCalendarRange } from './formatCalendarRange';
import {
    isoDateStringToCalendarDate,
    dateValueToIsoDateString,
} from './weeklyCalendarDates';

it.each([
    ['2026-12-02', '2026-12-04', '2–4 grudnia 2026'],
    ['2026-11-30', '2026-12-02', '30 lis 2026 - 2 gru 2026'],
    ['2026-12-02', '', 'Od 2 gru 2026'],
    ['', '2026-12-04', 'Do 4 gru 2026'],
    ['', '', ''],
])('calendar range %s to %s keeps ISO days', (from, to, label) => {
    const start = isoDateStringToCalendarDate(from);
    const end = isoDateStringToCalendarDate(to);

    expect(formatCalendarRange({ start, end }, 'pl-PL')).toBe(label);
    expect(start && dateValueToIsoDateString(start)).toBe(from || undefined);
    expect(end && dateValueToIsoDateString(end)).toBe(to || undefined);
});
