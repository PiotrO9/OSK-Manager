<script setup lang="ts">
import { CalendarPlus } from '@lucide/vue';
import { useManagerSchoolScheduleDay } from '~/composables/schedule/useManagerSchoolScheduleDay';
import type { SchoolAvailabilitySlot } from '~/types/schools/schoolAvailabilitySlots';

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

function isConfirmed(
    instructorId: string,
    entry: { start: number; end: number; studentProfileId?: string },
) {
    return (
        !!props.target &&
        entry.studentProfileId === props.target.studentProfileId &&
        confirmedSlot.value?.instructorId === instructorId &&
        confirmedSlot.value.start === entry.start &&
        confirmedSlot.value.end === entry.end
    );
}

function slotLabel(slot: SchoolAvailabilitySlot) {
    return `${slot.startTime}–${slot.endTime} · ${slot.instructorFirstName} ${slot.instructorLastName}`;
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

// Keep the full reason readable even for a short final lesson in the package.
const hourHeightRem = computed(() =>
    props.slotDurationMinutes &&
    day.value.visibleSlots.some((slot) => slot.availability === 'blocked')
        ? Math.max(5, (3.5 * 60) / props.slotDurationMinutes)
        : 5,
);

const gridColumns = computed(() => {
    const widths = day.value.columns.map(({ entries }) => {
        const lanes = entries.reduce(
            (max, entry) =>
                entry.slot?.availability === 'blocked'
                    ? Math.max(max, entry.lanes)
                    : max,
            1,
        );

        return `minmax(${Math.max(10, lanes * 8)}rem, 1fr)`;
    });

    return ['4rem', ...widths].join(' ');
});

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
                                <span>{{ slotLabel(slot) }}</span
                                ><CalendarPlus
                                    aria-hidden="true"
                                    class="text-primary size-4 shrink-0"
                                />
                            </button>
                        </template>
                    </div>
                    <div
                        class="border-border bg-card hidden max-w-full overflow-x-auto rounded-xl border md:block"
                    >
                        <div
                            class="grid"
                            :style="{
                                gridTemplateColumns: gridColumns,
                            }"
                        >
                            <div>
                                <div class="h-12 border-b" aria-hidden="true" />
                                <div
                                    v-for="(hour, index) in day.hours"
                                    :key="index"
                                    class="text-muted-foreground border-b px-2 pt-1 text-xs tabular-nums"
                                    :style="{ height: `${hourHeightRem}rem` }"
                                >
                                    {{ hour }}
                                </div>
                            </div>
                            <section
                                v-for="{
                                    instructor,
                                    entries,
                                    absenceLabel,
                                    failed,
                                } in day.columns"
                                :key="instructor.id"
                                :aria-label="`Grafik: ${instructor.firstName} ${instructor.lastName}`"
                                class="min-w-0 border-l"
                                :class="{ 'bg-muted/60': absenceLabel }"
                            >
                                <h3
                                    class="flex h-12 items-center justify-center border-b px-2 text-center text-sm font-semibold"
                                >
                                    <span
                                        >{{ instructor.firstName }}
                                        {{ instructor.lastName }}
                                        <small
                                            v-if="
                                                absenceLabel && entries.length
                                            "
                                            class="text-muted-foreground block"
                                        >
                                            {{ absenceLabel }}
                                        </small>
                                    </span>
                                </h3>
                                <div
                                    class="relative"
                                    :style="{
                                        height: `${day.hours.length * hourHeightRem}rem`,
                                    }"
                                >
                                    <div
                                        v-for="(_, index) in day.hours"
                                        :key="index"
                                        class="border-border/60 border-b border-dashed"
                                        :style="{
                                            height: `${hourHeightRem}rem`,
                                        }"
                                        aria-hidden="true"
                                    />
                                    <p
                                        v-if="failed"
                                        class="bg-card text-destructive absolute inset-x-1 top-2 rounded p-2 text-sm"
                                    >
                                        Nie udało się pobrać grafiku.
                                    </p>
                                    <p
                                        v-else-if="
                                            !entries.length &&
                                            !slotsError &&
                                            !loading
                                        "
                                        class="text-muted-foreground pointer-events-none absolute inset-0 grid place-items-center px-3 text-center text-sm"
                                    >
                                        <span>{{
                                            absenceLabel ??
                                            'Brak zaplanowanych zajęć w tym dniu.'
                                        }}</span>
                                    </p>
                                    <template v-else>
                                        <div
                                            v-for="entry in entries"
                                            :key="entry.key"
                                            class="absolute p-px"
                                            :style="{
                                                top: `${((entry.start - day.first) / (day.last - day.first)) * 100}%`,
                                                height: `${((entry.end - entry.start) / (day.last - day.first)) * 100}%`,
                                                left: `${(entry.lane / entry.lanes) * 100}%`,
                                                width: `${100 / entry.lanes}%`,
                                            }"
                                        >
                                            <ManagerScheduleVehicleConflict
                                                v-if="
                                                    entry.slot?.availability ===
                                                    'blocked'
                                                "
                                                :blocked-slot="entry.slot"
                                                :category="target?.category"
                                            />
                                            <button
                                                v-else-if="entry.slot"
                                                type="button"
                                                :disabled="loading"
                                                :aria-label="
                                                    slotLabel(entry.slot)
                                                "
                                                :title="slotLabel(entry.slot)"
                                                class="border-primary/40 bg-primary/5 text-primary hover:bg-primary/10 focus-visible:ring-ring flex h-full w-full cursor-pointer flex-col items-start justify-start overflow-hidden rounded border border-dashed px-2 text-left text-xs focus-visible:ring-2"
                                                @click="selectSlot(entry.slot)"
                                            >
                                                <strong>{{ entry.time }}</strong
                                                ><span>{{
                                                    target
                                                        ? 'Wybierz termin'
                                                        : entry.label
                                                }}</span>
                                            </button>
                                            <div
                                                v-else
                                                class="flex h-full flex-col overflow-hidden rounded border px-2 text-xs"
                                                :class="
                                                    isConfirmed(
                                                        instructor.id,
                                                        entry,
                                                    )
                                                        ? 'border-primary/40 bg-primary/10 text-foreground'
                                                        : 'border-secondary-300 bg-secondary-50 text-secondary-950 dark:bg-secondary-950 dark:text-secondary-50'
                                                "
                                                :title="`${entry.time} · ${entry.label}`"
                                            >
                                                <ManagerScheduleLessonActionButton
                                                    v-if="
                                                        allowLessonActions &&
                                                        entry.actionLesson
                                                    "
                                                    compact
                                                    class="absolute top-1 right-1"
                                                    :lesson="entry.actionLesson"
                                                    @select="
                                                        requestLessonAction
                                                    "
                                                />
                                                <strong
                                                    :class="{
                                                        'pr-7':
                                                            allowLessonActions &&
                                                            entry.actionLesson,
                                                    }"
                                                    >{{ entry.time }}</strong
                                                ><span>{{ entry.label }}</span>
                                                <span
                                                    v-if="entry.noShow"
                                                    class="font-medium"
                                                    >Nieobecność kursanta</span
                                                >
                                                <span
                                                    v-if="
                                                        isConfirmed(
                                                            instructor.id,
                                                            entry,
                                                        )
                                                    "
                                                    class="text-success-700 dark:text-success-300 font-medium"
                                                    >Zapisano</span
                                                >
                                            </div>
                                        </div>
                                    </template>
                                </div>
                            </section>
                        </div>
                    </div>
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
