<script setup lang="ts">
import { ArrowLeft, Check } from '@lucide/vue';
import type { PlanningIntent } from '~/composables/schedule/useStudentPlanningIntent';
import type { StudentPracticeSummary } from '~/composables/students/useStudentPracticeSummary';
import type { LessonBookingPeriod } from '~/types/lessons/lessonBooking';
import { getAccountUserInitials } from '~/utils/account/accountProfilePresentation';
import {
    formatPolishScheduleTime,
    POLISH_TIME_ZONE,
} from '~/utils/date/polishScheduleTime';
import { formatDuration } from '~/utils/students/practiceDuration';

const props = defineProps<{
    intent: PlanningIntent;
    summary: StudentPracticeSummary | null;
    durationOptions: number[];
    durationMinutes?: number;
    loading: boolean;
    error: boolean;
    lastBooked: LessonBookingPeriod | null;
    uncertain: boolean;
}>();

const emit = defineEmits<{
    finish: [];
    retry: [];
    refreshSchedule: [];
    'update:durationMinutes': [minutes: number];
}>();

function changeDuration(event: Event) {
    const minutes = Number((event.target as HTMLSelectElement).value);

    if (props.durationOptions.includes(minutes))
        emit('update:durationMinutes', minutes);
}

const feedback = useTemplateRef('feedback');
const uncertainFeedback = useTemplateRef('uncertainFeedback');

watch(
    [() => props.lastBooked, () => props.uncertain],
    ([booked, uncertain], [previousBooking]) => {
        if (uncertain) uncertainFeedback.value?.focus();
        else if (booked && booked !== previousBooking) feedback.value?.focus();
    },
    { flush: 'post' },
);

const dateFormatter = new Intl.DateTimeFormat('pl-PL', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: POLISH_TIME_ZONE,
});
const confirmation = computed(() => {
    if (!props.lastBooked) return '';

    const start = new Date(props.lastBooked.startTime);
    const end = new Date(props.lastBooked.endTime);

    return `${dateFormatter.format(start)}, ${formatPolishScheduleTime(start)}–${formatPolishScheduleTime(end)}`;
});
</script>

<template>
    <section
        aria-label="Planowanie jazd"
        class="bg-card rounded-lg border px-4 shadow-xs sm:px-5"
    >
        <div class="flex flex-wrap items-center gap-x-4 gap-y-3 py-3">
            <div class="flex min-w-0 items-center gap-3">
                <span
                    class="bg-primary text-primary-foreground grid size-9 shrink-0 place-items-center rounded-full text-sm font-semibold"
                    aria-hidden="true"
                    >{{ getAccountUserInitials(intent.studentName) }}</span
                >
                <h2 class="text-base font-semibold break-words">
                    {{ intent.studentName }}
                </h2>
            </div>
            <div
                class="flex min-w-0 flex-wrap items-center gap-2 sm:border-l sm:pl-4"
            >
                <span class="text-sm break-words">{{ intent.courseName }}</span>
                <UiBadge v-if="intent.category" variant="outline"
                    >Kat. {{ intent.category }}</UiBadge
                >
            </div>
            <label
                v-if="durationOptions.length"
                class="flex items-center gap-2 text-sm"
            >
                Czas jazdy
                <select
                    class="border-input bg-background text-foreground focus-visible:ring-ring h-9 cursor-pointer rounded-md border px-2 text-sm focus-visible:ring-2"
                    :value="durationMinutes"
                    @change="changeDuration"
                >
                    <option
                        v-for="minutes in durationOptions"
                        :key="minutes"
                        :value="minutes"
                    >
                        {{ minutes }} min
                    </option>
                </select>
            </label>
            <UiButton
                variant="outline"
                size="sm"
                class="sm:ml-auto"
                @click="$emit('finish')"
            >
                <ArrowLeft aria-hidden="true" class="size-4" /> Wróć do
                kartoteki
            </UiButton>
        </div>
        <div
            ref="feedback"
            tabindex="-1"
            aria-live="polite"
            class="focus-visible:ring-ring flex scroll-mt-24 flex-wrap items-center gap-x-4 gap-y-2 rounded-sm border-t py-2.5 text-sm focus-visible:ring-2"
        >
            <span
                v-if="confirmation"
                class="bg-success-50 text-success-700 dark:bg-success-500/10 dark:text-success-300 inline-flex items-center gap-1.5 rounded-md px-2 py-1 font-medium"
            >
                <Check aria-hidden="true" class="size-4" /> Zapisano jazdę ·
                {{ confirmation }}
            </span>
            <UiSkeleton
                v-if="loading"
                aria-label="Wczytywanie bilansu jazd"
                class="h-5 w-32"
            />
            <template v-else-if="error">
                <span>Nie udało się wczytać bilansu jazd.</span>
                <UiButton size="sm" variant="outline" @click="$emit('retry')"
                    >Odśwież bilans</UiButton
                >
            </template>
            <template v-else-if="summary">
                <strong
                    v-if="summary.remainingMinutes != null"
                    class="tabular-nums"
                    >Pozostało
                    {{ formatDuration(summary.remainingMinutes) }}</strong
                >
                <span
                    v-if="summary.remainingMinutes === 0"
                    class="text-muted-foreground"
                    >Pakiet jazd został wykorzystany.</span
                >
                <span v-else-if="!summary.canBook" class="text-muted-foreground"
                    >Planowanie jazd dla tego kursu jest niedostępne.</span
                >
                <span
                    v-else-if="!durationOptions.length && !uncertain"
                    class="text-muted-foreground"
                >
                    Brak dostępnej długości jazdy dla tego pakietu.
                </span>
            </template>
        </div>
        <div
            v-if="uncertain"
            ref="uncertainFeedback"
            tabindex="-1"
            role="alert"
            class="focus-visible:ring-ring flex scroll-mt-24 flex-wrap items-center gap-3 rounded-sm border-t py-3 text-sm focus-visible:ring-2"
        >
            Nie udało się potwierdzić zapisu. Sprawdź grafik przed ponowną
            rezerwacją.
            <UiButton
                variant="outline"
                size="sm"
                @click="$emit('refreshSchedule')"
                >Odśwież grafik</UiButton
            >
        </div>
    </section>
</template>
