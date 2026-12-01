import { computed, onBeforeUnmount, onMounted, shallowRef, watch } from 'vue';
import type { SchoolAvailabilitySlot } from '~/types/schools/schoolAvailabilitySlots';
import type {
    LessonBookingSlotContext,
    StudentCourseBookingTarget,
} from '~/types/lessons/lessonBooking';
import {
    buildSchoolDay,
    type SchoolDaySchedule,
} from '~/utils/schedule/managerSchoolScheduleDay';
import { polishSlotToIso } from '~/utils/date/polishScheduleTime';
import { useSchoolAvailabilitySlotsApi } from '~/composables/schools/useSchoolAvailabilitySlotsApi';

interface SlotPage {
    slots: SchoolAvailabilitySlot[];
    total: number;
}

export async function loadDaySlotPages(
    fetchPage: (offset: number) => Promise<SlotPage>,
    signal: AbortSignal,
) {
    const slots: SchoolAvailabilitySlot[] = [];
    let offset = 0;

    do {
        signal.throwIfAborted();
        const page = await fetchPage(offset);

        slots.push(...page.slots);
        offset += page.slots.length;

        if (offset >= page.total) return slots;

        if (!page.slots.length) throw new Error('Niepełna lista terminów.');
    } while (!signal.aborted);

    signal.throwIfAborted();

    return slots;
}

const emptySchedule: SchoolDaySchedule = {
    items: [],
    instructors: [],
    failedInstructorIds: [],
};

export function useManagerSchoolScheduleDay(
    schoolId: () => string,
    date: () => string,
    target: () => StudentCourseBookingTarget | undefined = () => undefined,
    remainingMinutes: () => number | undefined = () => undefined,
    slotDurationMinutes: () => number | undefined = () => undefined,
) {
    const { fetchSlots } = useSchoolAvailabilitySlotsApi();
    const schedule = shallowRef<SchoolDaySchedule>(emptySchedule);
    const slots = shallowRef<SchoolAvailabilitySlot[]>([]);
    const loading = shallowRef(true);
    const scheduleError = shallowRef(false);
    const slotsError = shallowRef(false);
    const now = shallowRef(Date.now());
    const booking = shallowRef<LessonBookingSlotContext | null>(null);
    const bookingOpen = shallowRef(false);
    const day = computed(() =>
        buildSchoolDay(
            date(),
            schedule.value,
            slots.value,
            now.value,
            target() ? (remainingMinutes() ?? 0) : undefined,
        ),
    );
    let pending: AbortController | undefined;
    let timer: ReturnType<typeof setInterval> | undefined;

    async function reload() {
        pending?.abort();
        const controller = new AbortController();

        pending = controller;
        const signal = controller.signal;
        const selectedSchool = schoolId();
        const selectedDate = date();
        const bookingTarget = target();
        const duration = slotDurationMinutes();
        const params = new URLSearchParams({
            dateFrom: selectedDate,
            dateTo: selectedDate,
        });

        loading.value = true;
        scheduleError.value = false;
        slotsError.value = false;
        const [scheduleResult, slotsResult] = await Promise.allSettled([
            requestBffData<SchoolDaySchedule>(
                'GET',
                `/api/driving-schools/${encodeURIComponent(selectedSchool)}/schedule?${params}`,
                { signal, fallbackMessage: 'Nie udało się pobrać grafiku.' },
            ),
            bookingTarget && duration === undefined
                ? []
                : loadDaySlotPages(
                      (offset) =>
                          fetchSlots(
                              selectedSchool,
                              selectedDate,
                              selectedDate,
                              {
                                  limit: 500,
                                  offset,
                                  sort: 'startTime',
                                  courseId: bookingTarget?.courseId,
                                  studentUserId: bookingTarget?.studentUserId,
                                  ...(bookingTarget && {
                                      includeVehicleConflicts: true,
                                      slotDurationMinutes: duration,
                                      lessonType: 'PRACTICE' as const,
                                  }),
                              },
                              { signal },
                          ),
                      signal,
                  ),
        ]);

        if (signal.aborted) return;

        scheduleError.value = scheduleResult.status === 'rejected';
        slotsError.value = slotsResult.status === 'rejected';
        schedule.value =
            scheduleResult.status === 'fulfilled'
                ? scheduleResult.value
                : emptySchedule;
        slots.value =
            slotsResult.status === 'fulfilled' ? slotsResult.value : [];
        now.value = Date.now();
        loading.value = false;
    }

    function selectSlot(slot: SchoolAvailabilitySlot) {
        const start = Date.parse(
            polishSlotToIso(slot.date, slot.startTime) ?? '',
        );

        now.value = Date.now();

        if (
            loading.value ||
            slot.date !== date() ||
            !(start > now.value) ||
            !day.value.selectableSlots.includes(slot)
        )
            return;

        const instructor = {
            id: slot.instructorId,
            firstName: slot.instructorFirstName,
            lastName: slot.instructorLastName,
        };

        booking.value = {
            schoolId: schoolId(),
            date: slot.date,
            startTime: slot.startTime,
            endTime: slot.endTime,
            fixedInstructor: instructor,
            availableInstructors: [instructor],
        };
        bookingOpen.value = true;
    }

    onMounted(() => {
        void reload();
        timer = setInterval(() => {
            now.value = Date.now();
        }, 60_000);
    });
    watch(
        [
            schoolId,
            date,
            () => target()?.studentUserId,
            () => target()?.courseId,
            slotDurationMinutes,
        ],
        (
            [school, day, student, course, minutes],
            [oldSchool, oldDay, oldStudent, oldCourse],
        ) => {
            // A balance refresh temporarily clears the duration. Keep the dialog's
            // server error visible if it still refers to the same booking.
            const current = booking.value;
            const start =
                current && polishSlotToIso(current.date, current.startTime);
            const end =
                current && polishSlotToIso(current.date, current.endTime);

            if (
                school !== oldSchool ||
                day !== oldDay ||
                student !== oldStudent ||
                course !== oldCourse ||
                (minutes !== undefined &&
                    start &&
                    end &&
                    Date.parse(end) - Date.parse(start) !== minutes * 60_000)
            ) {
                bookingOpen.value = false;
                booking.value = null;
            }

            schedule.value = emptySchedule;
            slots.value = [];
            void reload();
        },
    );
    onBeforeUnmount(() => {
        pending?.abort();
        clearInterval(timer);
    });

    return {
        day,
        loading,
        scheduleError,
        slotsError,
        booking,
        bookingOpen,
        selectSlot,
        reload,
    };
}
