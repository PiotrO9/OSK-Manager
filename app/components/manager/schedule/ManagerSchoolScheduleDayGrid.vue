<script setup lang="ts">
import type { PlanningIntent } from '~/composables/schedule/useStudentPlanningIntent';
import type { SchoolAvailabilitySlot } from '~/types/schools/schoolAvailabilitySlots';
import type { ScheduleLessonItem } from '~/types/schedule/schedule';
import {
    formatSchoolDaySlotLabel,
    type buildSchoolDay,
} from '~/utils/schedule/managerSchoolScheduleDay';

const props = defineProps<{
    day: ReturnType<typeof buildSchoolDay>;
    loading: boolean;
    slotsError: boolean;
    target?: PlanningIntent;
    allowLessonActions?: boolean;
    slotDurationMinutes?: number;
    confirmedSlot: { instructorId: string; start: number; end: number } | null;
}>();
const emit = defineEmits<{
    selectSlot: [slot: SchoolAvailabilitySlot];
    lessonActionRequested: [lesson: ScheduleLessonItem, trigger: HTMLElement];
}>();

function isConfirmed(
    instructorId: string,
    entry: { start: number; end: number; studentProfileId?: string },
) {
    return (
        !!props.target &&
        entry.studentProfileId === props.target.studentProfileId &&
        props.confirmedSlot?.instructorId === instructorId &&
        props.confirmedSlot.start === entry.start &&
        props.confirmedSlot.end === entry.end
    );
}

// Keep the full reason readable even for a short final lesson in the package.
const hourHeightRem = computed(() =>
    props.slotDurationMinutes &&
    props.day.visibleSlots.some((slot) => slot.availability === 'blocked')
        ? Math.max(5, (3.5 * 60) / props.slotDurationMinutes)
        : 5,
);

const gridColumns = computed(() => {
    const widths = props.day.columns.map(({ entries }) => {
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
</script>

<template>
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
                            v-if="absenceLabel && entries.length"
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
                        v-else-if="!entries.length && !slotsError && !loading"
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
                                v-if="entry.slot?.availability === 'blocked'"
                                :blocked-slot="entry.slot"
                                :category="target?.category"
                            />
                            <button
                                v-else-if="entry.slot"
                                type="button"
                                :disabled="loading"
                                :aria-label="
                                    formatSchoolDaySlotLabel(entry.slot)
                                "
                                :title="formatSchoolDaySlotLabel(entry.slot)"
                                class="border-primary/40 bg-primary/5 text-primary hover:bg-primary/10 focus-visible:ring-ring flex h-full w-full cursor-pointer flex-col items-start justify-start overflow-hidden rounded border border-dashed px-2 text-left text-xs focus-visible:ring-2"
                                @click="emit('selectSlot', entry.slot)"
                            >
                                <strong>{{ entry.time }}</strong
                                ><span>{{
                                    target ? 'Wybierz termin' : entry.label
                                }}</span>
                            </button>
                            <div
                                v-else
                                class="flex h-full flex-col overflow-hidden rounded border px-2 text-xs"
                                :class="
                                    isConfirmed(instructor.id, entry)
                                        ? 'border-primary/40 bg-primary/10 text-foreground'
                                        : 'border-secondary-300 bg-secondary-50 text-secondary-950 dark:bg-secondary-950 dark:text-secondary-50'
                                "
                                :title="`${entry.time} · ${entry.label}`"
                            >
                                <ManagerScheduleLessonActionButton
                                    v-if="
                                        allowLessonActions && entry.actionLesson
                                    "
                                    compact
                                    class="absolute top-1 right-1"
                                    :lesson="entry.actionLesson"
                                    @select="
                                        (lesson, trigger) =>
                                            emit(
                                                'lessonActionRequested',
                                                lesson,
                                                trigger,
                                            )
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
                                <span v-if="entry.noShow" class="font-medium"
                                    >Nieobecność kursanta</span
                                >
                                <span
                                    v-if="isConfirmed(instructor.id, entry)"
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
