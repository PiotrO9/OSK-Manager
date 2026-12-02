import { computed, type Ref } from 'vue';
import {
    buildDatetimeLocal,
    dateValueToIsoDateString,
    isoDateStringToCalendarDate,
    parseDatetimeLocalParts,
} from '~/utils/date/weeklyCalendarDates';
import {
    formatTimePickerValue,
    normalizeTimePickerValue,
    timePickerValueToMinutes,
} from '~/utils/date/timePickerValue';

function readTime(datetimeLocal: string): string {
    const parts = parseDatetimeLocalParts(datetimeLocal);

    return parts ? formatTimePickerValue(parts.hour, parts.minute) : '';
}

function formatMinutes(minutes: number): string {
    const clamped = Math.max(0, Math.min(minutes, 23 * 60 + 59));

    return formatTimePickerValue(Math.floor(clamped / 60), clamped % 60);
}

export function useManagerInstructorEventTimeFields({
    eventDateLocal,
    eventStartLocal,
    eventEndLocal,
    minDurationMinutes,
}: {
    eventDateLocal: Ref<string>;
    eventStartLocal: Ref<string>;
    eventEndLocal: Ref<string>;
    minDurationMinutes: Readonly<Ref<number>>;
}) {
    const eventDate = computed({
        get: () => eventDateLocal.value,
        set(value: string) {
            const date = isoDateStringToCalendarDate(value);

            eventDateLocal.value = date ? dateValueToIsoDateString(date) : '';
            eventStartLocal.value = '';
            eventEndLocal.value = '';
        },
    });

    function writeTime(model: Ref<string>, value: string): void {
        const date = isoDateStringToCalendarDate(eventDateLocal.value);

        if (!date) return;

        const { hour, minute } = normalizeTimePickerValue(value, {
            hour: 9,
            minute: 0,
        });

        model.value = buildDatetimeLocal(date, hour, minute);
    }

    const endTime = computed({
        get: () => readTime(eventEndLocal.value),
        set: (value: string) => writeTime(eventEndLocal, value),
    });
    const startTime = computed({
        get: () => readTime(eventStartLocal.value),
        set(value: string) {
            const startMinutes = timePickerValueToMinutes(value);
            const endMinutes = timePickerValueToMinutes(endTime.value);
            const nextEnd =
                startMinutes !== null &&
                endMinutes !== null &&
                endMinutes - startMinutes < minDurationMinutes.value
                    ? formatMinutes(startMinutes + minDurationMinutes.value)
                    : endTime.value;

            writeTime(eventStartLocal, value);
            writeTime(eventEndLocal, nextEnd);
        },
    });
    const endMinExclusive = computed(() => {
        const startMinutes = timePickerValueToMinutes(startTime.value);

        return startMinutes === null
            ? undefined
            : formatMinutes(startMinutes + minDurationMinutes.value - 1);
    });

    return { eventDate, startTime, endTime, endMinExclusive };
}
