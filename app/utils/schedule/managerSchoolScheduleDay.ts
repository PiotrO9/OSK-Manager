import { parseDate } from '@internationalized/date';
import type {
    ScheduleLessonItem,
    SchedulePersonRef,
} from '~/types/schedule/schedule';
import type { SchoolAvailabilitySlot } from '~/types/schools/schoolAvailabilitySlots';
import {
    POLISH_TIME_ZONE,
    formatPolishScheduleTime,
    polishSlotToIso,
} from '~/utils/date/polishScheduleTime';
import { displayPrimaryLine } from '~/utils/schedule/managerScheduleCalendarUtils';

import { getManagerScheduleLessonAction } from '~/utils/lessons/managerLessonEditability';

export interface SchoolDaySchedule {
    items: ScheduleLessonItem[];
    instructors: (SchedulePersonRef & {
        userId?: string;
        absence?: 'day_off' | 'leave';
    })[];
    failedInstructorIds: string[];
}

export function formatSchoolDaySlotLabel(slot: SchoolAvailabilitySlot) {
    return `${slot.startTime}–${slot.endTime} · ${slot.instructorFirstName} ${slot.instructorLastName}`;
}

interface DayEntry {
    noShow?: boolean;
    actionLesson?: ScheduleLessonItem;
    key: string;
    start: number;
    end: number;
    label: string;
    time: string;
    slot?: SchoolAvailabilitySlot;
    studentProfileId?: string;
}

const hourMs = 3_600_000;
const collator = new Intl.Collator('pl');

function compareNames(a: SchedulePersonRef, b: SchedulePersonRef) {
    return (
        collator.compare(a.lastName, b.lastName) ||
        collator.compare(a.firstName, b.firstName) ||
        a.id.localeCompare(b.id)
    );
}

/** Overlapping alternatives share column width; touching intervals can reuse a lane. */
function positionEntries(entries: DayEntry[]) {
    entries.sort((a, b) => a.start - b.start || a.end - b.end);
    const positioned: (DayEntry & { lane: number; lanes: number })[] = [];
    let cluster: (DayEntry & { lane: number })[] = [];
    let laneEnds: number[] = [];

    function finishCluster() {
        for (const entry of cluster)
            positioned.push({ ...entry, lanes: laneEnds.length });

        cluster = [];
        laneEnds = [];
    }

    for (const entry of entries) {
        if (laneEnds.every((end) => end <= entry.start)) finishCluster();

        const freeLane = laneEnds.findIndex((end) => end <= entry.start);
        const lane = freeLane < 0 ? laneEnds.length : freeLane;

        laneEnds[lane] = entry.end;
        cluster.push({ ...entry, lane });
    }

    finishCluster();

    return positioned;
}

export function buildSchoolDay(
    date: string,
    schedule: SchoolDaySchedule,
    slots: SchoolAvailabilitySlot[],
    now: number,
    remainingMinutes = Infinity,
) {
    const day = parseDate(date);
    const midnight = day.toDate(POLISH_TIME_ZONE).getTime();
    const nextMidnight = day
        .add({ days: 1 })
        .toDate(POLISH_TIME_ZONE)
        .getTime();
    const instructors = [...schedule.instructors].sort(compareNames);
    const entriesById = new Map(
        instructors.map((instructor) => [instructor.id, [] as DayEntry[]]),
    );
    const failed = new Set(schedule.failedInstructorIds);
    const visibleSlots: SchoolAvailabilitySlot[] = [];
    let first = Date.parse(polishSlotToIso(date, '07:00')!);
    let last = Date.parse(polishSlotToIso(date, '19:00')!);

    for (const item of schedule.items) {
        const entries = entriesById.get(item.instructor?.id ?? '');
        const start = Math.max(Date.parse(item.startTime), midnight);
        const end = Math.min(Date.parse(item.endTime), nextMidnight);

        if (!entries || !(start < end)) continue;

        const from = formatPolishScheduleTime(new Date(start));
        const to =
            end === nextMidnight
                ? '24:00'
                : formatPolishScheduleTime(new Date(end));
        const primary = displayPrimaryLine(item, 'student');
        const label =
            primary === '-'
                ? item.type === 'PRACTICE'
                    ? 'Jazda praktyczna'
                    : 'Zajęcia'
                : primary;

        entries.push({
            key: `item-${item.id}`,
            noShow:
                item.kind !== 'instructor_event' && item.status === 'NO_SHOW',
            actionLesson: getManagerScheduleLessonAction(item, now)
                ? item
                : undefined,
            studentProfileId:
                item.kind === 'lesson' && item.status !== 'CANCELLED'
                    ? item.student?.id
                    : undefined,
            start,
            end,
            label,
            time: `${from}–${to}`,
        });
    }

    const seenSlots = new Set<string>();

    for (const slot of slots) {
        const entries = entriesById.get(slot.instructorId);

        if (!entries || failed.has(slot.instructorId) || slot.date !== date)
            continue;

        const key = `${slot.instructorId}-${slot.startTime}-${slot.endTime}`;

        if (seenSlots.has(key)) continue;

        seenSlots.add(key);
        const start = Date.parse(polishSlotToIso(date, slot.startTime) ?? '');
        const end = Date.parse(polishSlotToIso(date, slot.endTime) ?? '');

        if (
            !(start > now && end > start) ||
            end - start > remainingMinutes * 60_000
        )
            continue;

        visibleSlots.push(slot);
        entries.push({
            key,
            start,
            end,
            label: 'Wolny termin instruktora',
            time: `${slot.startTime}–${slot.endTime}`,
            slot,
        });
    }

    const columns = instructors.map((instructor) => {
        const entries = positionEntries(entriesById.get(instructor.id)!);

        for (const entry of entries) {
            first = Math.min(first, entry.start);
            last = Math.max(last, entry.end);
        }

        const absenceLabel =
            instructor.absence === 'leave'
                ? 'Urlop'
                : instructor.absence === 'day_off'
                  ? 'Dzień wolny'
                  : undefined;

        return {
            instructor,
            entries,
            absenceLabel,
            failed: failed.has(instructor.id),
        };
    });

    first = Math.floor(first / hourMs) * hourMs;
    last = Math.ceil(last / hourMs) * hourMs;
    const hours = Array.from({ length: (last - first) / hourMs }, (_, i) =>
        formatPolishScheduleTime(new Date(first + i * hourMs)),
    );

    visibleSlots.sort(
        (a, b) =>
            a.startTime.localeCompare(b.startTime) ||
            collator.compare(a.instructorLastName, b.instructorLastName) ||
            collator.compare(a.instructorFirstName, b.instructorFirstName) ||
            a.instructorId.localeCompare(b.instructorId),
    );

    const selectableSlots = visibleSlots.filter(
        (slot) => slot.availability !== 'blocked',
    );

    return { columns, hours, first, last, visibleSlots, selectableSlots };
}
