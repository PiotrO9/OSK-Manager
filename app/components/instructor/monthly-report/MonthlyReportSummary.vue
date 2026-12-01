<script setup lang="ts">
import { CalendarX2 } from '@lucide/vue';
import type { InstructorMonthlyReport } from '~~/shared/contracts/instructorMonthlyReport';
import { reportDurationLabel } from '~/utils/instructors/monthlyReportDisplay';
const props = defineProps<{ summary: InstructorMonthlyReport['summary'] }>();
const completedShare = computed(() =>
    props.summary.creditedMinutes
        ? Math.round(
              (100 * props.summary.completedMinutes) /
                  props.summary.creditedMinutes,
          )
        : 0,
);
</script>
<template>
    <section
        class="bg-card border-border grid gap-5 rounded-xl border p-5 shadow-xs sm:grid-cols-[minmax(0,3fr)_minmax(10rem,1fr)]"
        aria-label="Podsumowanie rozliczenia"
    >
        <div class="min-w-0">
            <div class="text-3xl font-semibold tracking-tight tabular-nums">
                {{ reportDurationLabel(summary.creditedMinutes) }}
            </div>
            <h2 class="text-muted-foreground mt-1 text-sm">
                Czas zaliczony instruktorowi
            </h2>
            <div
                v-if="summary.creditedMinutes"
                class="mt-4 flex h-5 overflow-hidden rounded-md text-xs font-semibold tabular-nums"
                aria-hidden="true"
            >
                <div
                    v-if="summary.completedMinutes"
                    class="bg-primary text-primary-foreground flex items-center justify-center"
                    :style="{ width: completedShare + '%' }"
                >
                    <span v-if="completedShare >= 12"
                        >{{ completedShare }}%</span
                    >
                </div>
                <div
                    v-if="summary.noShowMinutes"
                    class="bg-warning-300 text-warning-900 flex flex-1 items-center justify-center"
                >
                    <span v-if="100 - completedShare >= 12"
                        >{{ 100 - completedShare }}%</span
                    >
                </div>
            </div>
            <dl class="mt-3 flex flex-wrap gap-x-6 gap-y-2 text-sm">
                <div class="flex items-center gap-2">
                    <span
                        class="bg-primary size-2.5 rounded-xs"
                        aria-hidden="true"
                    />
                    <dt>Zrealizowane</dt>
                    <dd class="font-semibold">
                        {{ reportDurationLabel(summary.completedMinutes) }}
                    </dd>
                </div>
                <div class="flex items-center gap-2">
                    <span
                        class="bg-warning-300 size-2.5 rounded-xs"
                        aria-hidden="true"
                    />
                    <dt>Nieobecności</dt>
                    <dd class="font-semibold">
                        {{ reportDurationLabel(summary.noShowMinutes) }}
                    </dd>
                </div>
            </dl>
        </div>
        <div
            class="border-border flex items-center gap-3 border-t pt-3 sm:border-t-0 sm:border-l sm:pt-0 sm:pl-5"
        >
            <CalendarX2
                class="text-muted-foreground size-5"
                aria-hidden="true"
            />
            <dl class="flex items-baseline gap-2 sm:block">
                <dt class="text-muted-foreground text-sm">Odwołane</dt>
                <dd class="text-lg font-semibold">
                    {{ reportDurationLabel(summary.cancelledMinutes) }}
                </dd>
            </dl>
        </div>
    </section>
</template>
