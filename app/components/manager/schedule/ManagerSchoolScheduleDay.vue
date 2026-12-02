<script setup lang="ts">
import { CalendarPlus } from '@lucide/vue';
import { useManagerSchoolScheduleDay } from '~/composables/schedule/useManagerSchoolScheduleDay';
import { formatSchoolDaySlotLabel } from '~/utils/schedule/managerSchoolScheduleDay';

import type { LessonBookingPeriod } from '~/types/lessons/lessonBooking';
import type { PlanningIntent } from '~/composables/schedule/useStudentPlanningIntent';

import type { ScheduleLessonItem } from '~/types/schedule/schedule';
import { getManagerScheduleLessonAction } from '~/utils/lessons/managerLessonEditability';

const props = defineProps<{
    schoolId: string;
    date: string;
    target?: PlanningIntent;
    lessonActionsEnabled?: boolean;
    remainingMinutes?: number;
    slotDurationMinutes?: number;
}>();

const emit = defineEmits<{
    booked: [booking: LessonBookingPeriod];
    unavailable: [];
    uncertain: [];
    'lesson-action-requested': [
        lesson: ScheduleLessonItem,
        trigger: HTMLElement,
    ];
}>();

const {
    day,
    loading,
    scheduleError,
    slotsError,
    booking,
    bookingOpen,
    selectSlot,
    reload,
} = useManagerSchoolScheduleDay(
    () => props.schoolId,
    () => props.date,
    () => props.target,
    () => props.remainingMinutes,
    () => props.slotDurationMinutes,
);

defineExpose({ reload });

const bookingContext = computed(() =>
    booking.value && props.target
        ? { ...booking.value, target: props.target }
        : booking.value,
);

const confirmedSlot = shallowRef<{
    instructorId: string;
    start: number;
    end: number;
} | null>(null);

function handleBooked(confirmed: LessonBookingPeriod) {
    if (props.target) {
        const instructor = booking.value?.fixedInstructor;

        if (instructor)
            confirmedSlot.value = {
                instructorId: instructor.id,
                start: Date.parse(confirmed.startTime),
                end: Date.parse(confirmed.endTime),
            };

        emit('booked', confirmed);
    }

    void reload();
}

function handleUnavailable() {
    if (props.target) emit('unavailable');

    void reload();
}

const allowLessonActions = computed(
    () => props.lessonActionsEnabled && !props.target && !loading.value,
);

function requestLessonAction(lesson: ScheduleLessonItem, trigger: HTMLElement) {
    if (allowLessonActions.value && getManagerScheduleLessonAction(lesson))
        emit('lesson-action-requested', lesson, trigger);
}

const mobileLessons = computed(() =>
    day.value.columns
        .flatMap(({ entries, instructor }) =>
            entries
                .filter((entry) => entry.actionLesson || entry.noShow)
                .map((entry) => ({ ...entry, instructor })),
        )
        .sort((left, right) => left.start - right.start),
);

const hasPartialError = computed(() =>
    day.value.columns.some((column) => column.failed),
);
</script>

<template>
    <section
        aria-label="Dzienny grafik instruktorów"
        :aria-busy="loading"
        class="min-w-0 space-y-3"
    >
        <ManagerSchoolScheduleDaySkeleton
            v-if="loading && !day.columns.length"
        />
        <template v-else>
            <div
                v-if="scheduleError || slotsError || hasPartialError"
                class="border-destructive/30 bg-destructive/5 flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3"
                role="alert"
            >
                <span v-if="scheduleError"
                    >Nie udało się pobrać grafiku szkoły.</span
                >
                <span v-if="slotsError"
                    >Nie udało się pobrać dostępnych terminów.</span
                >
                <span v-if="hasPartialError"
                    >Nie udało się pobrać grafiku:
                    {{
                        day.columns
                            .filter((column) => column.failed)
                            .map(
                                ({ instructor }) =>
                                    instructor.firstName +
                                    ' ' +
                                    instructor.lastName,
                            )
                            .join(', ')
                    }}.</span
                >
                <UiButton
                    type="button"
                    variant="outline"
                    size="sm"
                    @click="reload"
                    >Spróbuj ponownie</UiButton
                >
            </div>
            <template v-if="!scheduleError">
                <p
                    v-if="
                        target &&
                        remainingMinutes &&
                        slotDurationMinutes &&
                        !loading &&
                        !slotsError &&
                        !hasPartialError &&
                        day.columns.length &&
                        !day.visibleSlots.length
                    "
                    class="text-muted-foreground text-sm"
                >
                    W tym dniu nie ma wolnych terminów pasujących do kursu i
                    pozostałego czasu. Wybierz inny dzień.
                </p>
                <p
                    v-if="!day.columns.length"
                    class="text-muted-foreground rounded-lg border p-4"
                >
                    Brak instruktorów w tym ośrodku.
                </p>
                <template v-else>
                    <div class="space-y-2 md:hidden">
                        <template v-if="allowLessonActions">
                            <div
                                v-for="entry in mobileLessons"
                                :key="entry.key"
                                class="bg-card flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-sm"
                            >
                                <div>
                                    <strong>{{ entry.time }}</strong> ·
                                    {{ entry.label }}
                                    <p class="text-muted-foreground">
                                        {{ entry.instructor.firstName }}
                                        {{ entry.instructor.lastName }}
                                    </p>
                                </div>
                                <span
                                    v-if="entry.noShow"
                                    class="text-xs font-medium"
                                    >Nieobecność kursanta</span
                                >
                                <ManagerScheduleLessonActionButton
                                    v-else-if="entry.actionLesson"
                                    :lesson="entry.actionLesson"
                                    @select="requestLessonAction"
                                />
                            </div>
                        </template>
                        <template
                            v-for="slot in day.visibleSlots"
                            :key="`${slot.instructorId}-${slot.startTime}-${slot.endTime}`"
                        >
                            <ManagerScheduleVehicleConflict
                                v-if="slot.availability === 'blocked'"
                                :blocked-slot="slot"
                                :category="target?.category"
                                show-instructor
                            />
                            <button
                                v-else
                                type="button"
                                :disabled="loading"
                                class="border-border bg-card hover:border-primary focus-visible:ring-ring flex min-h-12 w-full cursor-pointer items-center justify-between gap-3 rounded-lg border px-3 py-2 text-left focus-visible:ring-2"
                                @click="selectSlot(slot)"
                            >
                                <span>{{ formatSchoolDaySlotLabel(slot) }}</span
                                ><CalendarPlus
                                    aria-hidden="true"
                                    class="text-primary size-4 shrink-0"
                                />
                            </button>
                        </template>
                    </div>
                    <ManagerSchoolScheduleDayGrid
                        :day="day"
                        :loading="loading"
                        :slots-error="slotsError"
                        :target="target"
                        :allow-lesson-actions="allowLessonActions"
                        :slot-duration-minutes="slotDurationMinutes"
                        :confirmed-slot="confirmedSlot"
                        @select-slot="selectSlot"
                        @lesson-action-requested="requestLessonAction"
                    />
                </template>
            </template>
        </template>
        <ManagerLessonBookingDialog
            v-model:open="bookingOpen"
            :slot-ctx="bookingContext"
            :school-courses="[]"
            @booked="handleBooked"
            @unavailable="handleUnavailable"
            @uncertain="emit('uncertain')"
        />
    </section>
</template>
