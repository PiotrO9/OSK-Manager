import type { DeepReadonly } from 'vue';
import type { ScheduleAvailabilityOption } from '~/types/schedule/scheduleAvailability';
import {
    formatPolishScheduleTime,
    polishSlotToIso,
    getPolishScheduleDay,
} from '~/utils/date/polishScheduleTime';

export interface RescheduleTime {
    start: string;
    end: string;
    startTime: string;
    endTime: string;
}

export function exactRescheduleTimes(
    day: string,
    options: DeepReadonly<ScheduleAvailabilityOption[]>,
    originalStart: string,
    originalEnd: string,
) {
    const original = Date.parse(originalStart);
    const duration = Date.parse(originalEnd) - original;
    const times = new Map<string, RescheduleTime>();

    for (const { startTime: start, endTimes } of options) {
        const startTime = polishSlotToIso(day, start);

        if (!startTime || Date.parse(startTime) === original || !(duration > 0))
            continue;

        const endDate = new Date(Date.parse(startTime) + duration);
        const end = formatPolishScheduleTime(endDate);

        if (
            !endTimes.includes(end) ||
            getPolishScheduleDay(endDate).toString() !== day ||
            Date.parse(polishSlotToIso(day, end) ?? '') !== endDate.getTime()
        )
            continue;

        times.set(start, {
            start,
            end,
            startTime,
            endTime: endDate.toISOString(),
        });
    }

    return [...times.values()].sort((a, b) => a.start.localeCompare(b.start));
}

function minutes(time: string) {
    return Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
}

export function suggestRescheduleTimes<T extends { start: string }>(
    times: T[],
    original: string,
) {
    if (times.length <= 3) return times;

    const distance = (a: string, b: string) =>
        Math.abs(minutes(a) - minutes(b));
    const selected = [
        times.reduce((best, time) =>
            distance(time.start, original) < distance(best.start, original)
                ? time
                : best,
        ),
    ];

    while (selected.length < 3) {
        const separation = (time: T) =>
            Math.min(...selected.map((s) => distance(time.start, s.start)));
        const alternatives = times.filter((t) => !selected.includes(t));

        selected.push(
            alternatives.reduce((best, t) =>
                separation(t) > separation(best) ? t : best,
            ),
        );
    }

    return selected.sort((a, b) => a.start.localeCompare(b.start));
}
