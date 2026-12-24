import { computed, ref, watch, type DeepReadonly, type Ref } from 'vue';
import type { DateValue } from '@internationalized/date';
import type { ManagerLessonDetail } from '~/types/lessons/managerLesson';
import type {
    LessonEditAvailabilityOptionsRequest,
    ScheduleAvailabilityOption,
} from '~/types/schedule/scheduleAvailability';
import {
    getPolishScheduleDay,
    isoInstantToPolishDatetimeLocal,
    polishLocalDateTimeToIso,
    polishSlotToIso,
} from '~/utils/date/polishScheduleTime';
import {
    exactRescheduleTimes,
    suggestRescheduleTimes,
} from '~/utils/lessons/lessonRescheduleTimes';
import { isManagerLessonDateDisabled } from '~/utils/lessons/managerLessonDatePolicy';
import { managerLessonNoHoursMessage } from '~/utils/lessons/managerLessonAvailabilityMessage';
import { useScheduleAvailabilityOptions } from '~/composables/schedule/useScheduleAvailabilityOptions';
import { useNextLessonEditDay } from './useNextLessonEditDay';

export interface LessonEditTimePickerProps {
    lesson: ManagerLessonDetail;
    startLocal: string;
    endLocal: string;
    instructorId: string;
    vehicleId: string;
    workingWeekdays?: readonly number[];
    dayOffDates?: readonly string[];
    workingExceptionDates?: readonly string[];
}

export function useLessonEditTimePicker(
    props: LessonEditTimePickerProps,
    open: Ref<boolean>,
) {
    const day = ref('');
    const expanded = ref(false);
    const changeDuration = ref(false);
    const start = ref('');
    const end = ref('');
    const draftPeriod = computed(() => {
        const from = polishLocalDateTimeToIso(props.startLocal);
        const to = polishLocalDateTimeToIso(props.endLocal);

        return from && to && Date.parse(to) > Date.parse(from)
            ? { from, to }
            : { from: props.lesson.startTime, to: props.lesson.endTime };
    });
    const duration = computed(
        () =>
            (Date.parse(draftPeriod.value.to) -
                Date.parse(draftPeriod.value.from)) /
            60000,
    );
    const storedDuration = computed(
        () =>
            (Date.parse(props.lesson.endTime) -
                Date.parse(props.lesson.startTime)) /
            60000,
    );
    const today = computed(() => getPolishScheduleDay(new Date()));
    const maxDate = computed(() =>
        today.value
            .add({ days: props.lesson.bookingMaxDaysAhead ?? 30 })
            .toString(),
    );

    function isDateDisabled(date: DateValue) {
        return isManagerLessonDateDisabled(date, {
            schoolWorkingDaysMask: props.lesson.schoolWorkingDaysMask,
            workingWeekdays: props.workingWeekdays,
            dayOffDates: props.dayOffDates,
            workingExceptionDates: props.workingExceptionDates,
        });
    }

    watch(
        [open, () => props.lesson.id],
        () => {
            if (!open.value) return;

            day.value =
                props.startLocal.split('T')[0] ||
                isoInstantToPolishDatetimeLocal(props.lesson.startTime).slice(
                    0,
                    10,
                );
            changeDuration.value = false;
            expanded.value = false;
            start.value = '';
            end.value = '';
        },
        { immediate: true },
    );

    const candidate = computed<LessonEditAvailabilityOptionsRequest | null>(
        () =>
            open.value && props.instructorId && props.vehicleId && day.value
                ? {
                      intent: 'lesson_edit',
                      lessonId: props.lesson.id,
                      instructorId: props.instructorId,
                      vehicleId: props.vehicleId,
                      date: day.value,
                      ...(!changeDuration.value &&
                      duration.value === storedDuration.value
                          ? { keepDuration: true as const }
                          : {}),
                  }
                : null,
    );
    const availability = useScheduleAvailabilityOptions({ candidate });

    function optionsForDay(
        date: string,
        options: DeepReadonly<ScheduleAvailabilityOption[]>,
    ) {
        if (!changeDuration.value) {
            return exactRescheduleTimes(
                date,
                options,
                draftPeriod.value.from,
                draftPeriod.value.to,
            ).map((slot) => ({ start: slot.start, ends: [slot.end] }));
        }

        return options
            .flatMap((option) => {
                const from = polishSlotToIso(date, option.startTime);

                if (!from) return [];

                const ends = option.endTimes.filter((time) => {
                    const to = polishSlotToIso(date, time);

                    return (
                        to &&
                        Date.parse(to) > Date.parse(from) &&
                        (Date.parse(from) !==
                            Date.parse(draftPeriod.value.from) ||
                            Date.parse(to) !== Date.parse(draftPeriod.value.to))
                    );
                });

                return ends.length ? [{ start: option.startTime, ends }] : [];
            })
            .sort((first, second) => first.start.localeCompare(second.start));
    }

    const { nextDay, searchStatus, findNextDay } = useNextLessonEditDay(
        candidate,
        maxDate,
        (date, result) => optionsForDay(date, result.options).length > 0,
        () => `${changeDuration.value}:${duration.value}`,
    );
    const times = computed(() =>
        optionsForDay(day.value, availability.result.value?.options ?? []),
    );
    const displayed = computed(() =>
        expanded.value
            ? times.value
            : suggestRescheduleTimes(
                  times.value,
                  isoInstantToPolishDatetimeLocal(draftPeriod.value.from).slice(
                      11,
                  ),
              ),
    );
    const slot = computed(() =>
        times.value.find((option) => option.start === start.value),
    );
    const selectedEnd = computed(() =>
        slot.value?.ends.includes(end.value)
            ? end.value
            : (slot.value?.ends.find((time) => {
                  const from = polishSlotToIso(day.value, start.value);
                  const to = polishSlotToIso(day.value, time);

                  return (
                      from &&
                      to &&
                      Date.parse(to) - Date.parse(from) ===
                          duration.value * 60000
                  );
              }) ??
              slot.value?.ends[0] ??
              ''),
    );
    const displayedDuration = computed(() => {
        const from = polishSlotToIso(day.value, start.value);
        const to = polishSlotToIso(day.value, selectedEnd.value);

        return from && to
            ? (Date.parse(to) - Date.parse(from)) / 60000
            : duration.value;
    });
    const emptyMessage = computed(() =>
        availability.result.value?.emptyReason === 'DURATION_NOT_ALLOWED'
            ? 'Zmień czas trwania, aby wybrać termin zgodny z limitami szkoły.'
            : managerLessonNoHoursMessage(
                  availability.result.value?.emptyReason,
              ),
    );

    watch([day, () => props.instructorId, () => props.vehicleId], () => {
        start.value = '';
        end.value = '';
        expanded.value = false;
    });

    function chooseStart(time: string) {
        start.value = time;
        end.value = '';
    }

    return {
        day,
        today,
        maxDate,
        isDateDisabled,
        duration: displayedDuration,
        changeDuration,
        expanded,
        times,
        displayed,
        start,
        end,
        slot,
        selectedEnd,
        chooseStart,
        status: availability.status,
        reload: availability.reload,
        vehicleUnavailable: availability.vehicleUnavailable,
        emptyMessage,
        nextDay,
        searchStatus,
        findNextDay,
    };
}
