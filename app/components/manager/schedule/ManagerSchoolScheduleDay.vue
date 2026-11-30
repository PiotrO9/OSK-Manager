<script setup lang="ts">
import { CalendarPlus } from '@lucide/vue';
import { useManagerSchoolScheduleDay } from '~/composables/schedule/useManagerSchoolScheduleDay';
import type { SchoolAvailabilitySlot } from '~/types/schools/schoolAvailabilitySlots';

import type { StudentCourseBookingTarget } from '~/types/lessons/lessonBooking';

const props = defineProps<{
    schoolId: string;
    date: string;
    target?: StudentCourseBookingTarget;
}>();
const emit = defineEmits<{ booked: [] }>();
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
);

const bookingContext = computed(() =>
    booking.value && props.target
        ? { ...booking.value, target: props.target }
        : booking.value,
);

function handleBooked() {
    if (props.target) emit('booked');
    else void reload();
}

function slotLabel(slot: SchoolAvailabilitySlot) {
    return `${slot.startTime}–${slot.endTime} · ${slot.instructorFirstName} ${slot.instructorLastName}`;
}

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
                    v-if="!day.columns.length"
                    class="text-muted-foreground rounded-lg border p-4"
                >
                    Brak instruktorów w tym ośrodku.
                </p>
                <template v-else>
                    <div class="space-y-2 md:hidden">
                        <button
                            v-for="slot in day.selectableSlots"
                            :key="`${slot.instructorId}-${slot.startTime}-${slot.endTime}`"
                            type="button"
                            class="border-border bg-card hover:border-primary focus-visible:ring-ring flex min-h-12 w-full cursor-pointer items-center justify-between gap-3 rounded-lg border px-3 py-2 text-left focus-visible:ring-2"
                            @click="selectSlot(slot)"
                        >
                            <span>{{ slotLabel(slot) }}</span
                            ><CalendarPlus
                                aria-hidden="true"
                                class="text-primary size-4 shrink-0"
                            />
                        </button>
                    </div>
                    <div
                        class="border-border bg-card hidden max-w-full overflow-x-auto rounded-xl border md:block"
                    >
                        <div
                            class="grid"
                            :style="{
                                gridTemplateColumns: `4rem repeat(${day.columns.length},minmax(10rem,1fr))`,
                            }"
                        >
                            <div>
                                <div class="h-12 border-b" aria-hidden="true" />
                                <div
                                    v-for="(hour, index) in day.hours"
                                    :key="index"
                                    class="text-muted-foreground h-20 border-b px-2 pt-1 text-xs tabular-nums"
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
                                        height: `${day.hours.length * 5}rem`,
                                    }"
                                >
                                    <div
                                        v-for="(_, index) in day.hours"
                                        :key="index"
                                        class="border-border/60 h-20 border-b border-dashed"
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
                                            <button
                                                v-if="entry.slot"
                                                type="button"
                                                :aria-label="
                                                    slotLabel(entry.slot)
                                                "
                                                :title="slotLabel(entry.slot)"
                                                class="border-primary/40 bg-primary/5 text-primary hover:bg-primary/10 focus-visible:ring-ring flex h-full w-full cursor-pointer flex-col items-start justify-start overflow-hidden rounded border border-dashed px-2 text-left text-xs focus-visible:ring-2"
                                                @click="selectSlot(entry.slot)"
                                            >
                                                <strong>{{ entry.time }}</strong
                                                ><span>{{ entry.label }}</span>
                                            </button>
                                            <div
                                                v-else
                                                class="border-secondary-300 bg-secondary-50 text-secondary-950 dark:bg-secondary-950 dark:text-secondary-50 flex h-full flex-col overflow-hidden rounded border px-2 text-xs"
                                                :title="`${entry.time} · ${entry.label}`"
                                            >
                                                <strong>{{ entry.time }}</strong
                                                ><span>{{ entry.label }}</span>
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
            @unavailable="reload"
        />
    </section>
</template>
