<script setup lang="ts">
import type { StudentPracticeSummary } from '~/composables/students/useStudentPracticeSummary';
import { formatDuration } from '~/utils/students/practiceDuration';

const props = defineProps<{
    summary: StudentPracticeSummary;
    isFinished: boolean;
}>();
const metrics = computed(() => [
    {
        label: 'Zrealizowane',
        minutes: props.summary.completedMinutes,
        color: 'text-primary',
    },
    {
        label: 'Zaplanowane',
        minutes: props.summary.scheduledMinutes,
        color: 'text-primary/45',
    },
    ...(props.summary.noShowMinutes
        ? [
              {
                  label: 'Nieobecności',
                  minutes: props.summary.noShowMinutes,
                  color: 'text-destructive',
              },
          ]
        : []),
    ...(props.summary.pendingSettlementMinutes
        ? [
              {
                  label: 'Do rozliczenia',
                  minutes: props.summary.pendingSettlementMinutes,
                  color: 'text-muted-foreground',
              },
          ]
        : []),
]);
const segments = computed(() => {
    const total = props.summary.totalMinutes ?? 0;
    let offset = 0;

    return metrics.value
        .map((metric) => {
            const length =
                total > 0
                    ? Math.min(
                          100 - offset,
                          (100 * (metric.minutes ?? 0)) / total,
                      )
                    : 0;
            const segment = { ...metric, length, offset };

            offset += length;

            return segment;
        })
        .filter((segment) => segment.length > 0);
});
</script>

<template>
    <div class="grid items-center gap-4 md:grid-cols-2 md:gap-0">
        <div class="relative mx-auto w-56 max-w-full md:w-4/5 md:max-w-60">
            <svg
                viewBox="0 0 224 112"
                class="block w-full"
                fill="none"
                stroke-width="14"
                aria-hidden="true"
            >
                <path d="M8 110 A104 104 0 0 1 216 110" class="stroke-border" />
                <path
                    v-for="segment in segments"
                    :key="segment.label"
                    d="M8 110 A104 104 0 0 1 216 110"
                    pathLength="100"
                    stroke="currentColor"
                    :class="segment.color"
                    :stroke-dasharray="`${segment.length} 100`"
                    :stroke-dashoffset="-segment.offset"
                />
            </svg>
            <div class="absolute inset-x-0 bottom-0 text-center">
                <strong
                    class="block text-2xl font-semibold tracking-tight tabular-nums"
                    >{{
                        summary.remainingMinutes === null
                            ? 'Brak danych'
                            : formatDuration(summary.remainingMinutes)
                    }}</strong
                >
                <span class="text-muted-foreground text-xs">{{
                    isFinished ? 'Niewykorzystane' : 'do zaplanowania'
                }}</span>
            </div>
        </div>
        <dl
            class="flex flex-wrap justify-center gap-x-6 gap-y-2 text-sm md:flex-col md:gap-3 md:border-l md:pl-8"
        >
            <div
                v-for="metric in metrics"
                :key="metric.label"
                class="space-y-0.5"
            >
                <dt class="text-muted-foreground flex items-center gap-2">
                    <span
                        aria-hidden="true"
                        class="size-2.5 rounded-sm bg-current"
                        :class="metric.color"
                    />{{ metric.label }}
                </dt>
                <dd class="text-xl font-semibold tabular-nums">
                    {{
                        metric.minutes === null
                            ? 'Brak danych'
                            : formatDuration(metric.minutes)
                    }}
                </dd>
            </div>
        </dl>
    </div>
</template>
