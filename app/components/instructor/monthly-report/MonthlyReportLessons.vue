<script setup lang="ts">
import type {
    InstructorMonthlyReport,
    MonthlyReportStatus,
} from '~~/shared/contracts/instructorMonthlyReport';
import {
    monthlyReportStatusLabels,
    reportDateLabel,
} from '~/utils/instructors/monthlyReportDisplay';
import { formatPolishScheduleTime } from '~/utils/date/polishScheduleTime';
import { getStudentScheduleStatusTone } from '~/utils/schedule/studentScheduleGroupedList';
const props = defineProps<{ rows: InstructorMonthlyReport['rows'] }>();
const status = defineModel<MonthlyReportStatus | 'all'>('status', {
    required: true,
});
const entries = computed(() =>
    props.rows.map((row) => ({
        ...row,
        date: reportDateLabel(row.startTime),
        range: `${formatPolishScheduleTime(new Date(row.startTime))}–${formatPolishScheduleTime(new Date(row.endTime))}`,
        label: monthlyReportStatusLabels[row.status],
        tone:
            row.status === 'CANCELLED'
                ? ('neutral' as const)
                : getStudentScheduleStatusTone(row.status),
    })),
);
</script>
<template>
    <section
        class="bg-card border-border overflow-hidden rounded-xl border shadow-xs"
        aria-label="Jazdy"
    >
        <div class="flex items-center justify-between gap-3 p-4">
            <h2 class="text-lg font-semibold">Jazdy</h2>
            <UiSelect v-model="status"
                ><UiSelectTrigger
                    class="w-auto min-w-40"
                    aria-label="Status jazdy"
                    ><UiSelectValue /></UiSelectTrigger
                ><UiSelectContent
                    ><UiSelectItem value="all">Wszystkie statusy</UiSelectItem
                    ><UiSelectItem
                        v-for="(label, value) in monthlyReportStatusLabels"
                        :key="value"
                        :value="value"
                        >{{ label }}</UiSelectItem
                    ></UiSelectContent
                ></UiSelect
            >
        </div>
        <p
            v-if="!entries.length"
            class="border-border text-muted-foreground border-t p-5 text-sm"
            role="status"
        >
            {{
                status === 'all'
                    ? 'Brak jazd w tym miesiącu.'
                    : 'Brak jazd o wybranym statusie.'
            }}
        </p>
        <template v-else>
            <table class="hidden w-full text-left text-sm sm:table">
                <thead class="bg-muted text-muted-foreground">
                    <tr>
                        <th
                            v-for="title in [
                                'Data',
                                'Godziny',
                                'Czas',
                                'Status',
                                'Zaliczono',
                            ]"
                            :key="title"
                            scope="col"
                            class="px-4 py-2 font-medium"
                        >
                            {{ title }}
                        </th>
                    </tr>
                </thead>
                <tbody class="divide-border divide-y">
                    <tr
                        v-for="row in entries"
                        :key="row.lessonId"
                        class="tabular-nums"
                    >
                        <td class="px-4 py-3">{{ row.date }}</td>
                        <td class="px-4 py-3">{{ row.range }}</td>
                        <td class="px-4 py-3">{{ row.durationMinutes }} min</td>
                        <td class="px-4 py-3">
                            <StatusBadge
                                :label="row.label"
                                :tone="row.tone"
                                subtle
                            />
                        </td>
                        <td class="px-4 py-3 font-medium">
                            {{ row.creditedMinutes }} min
                        </td>
                    </tr>
                </tbody>
            </table>
            <ul class="divide-border border-border divide-y border-t sm:hidden">
                <li
                    v-for="row in entries"
                    :key="row.lessonId"
                    class="space-y-2 px-4 py-3 text-sm tabular-nums"
                >
                    <div class="flex flex-wrap gap-x-3">
                        <strong>{{ row.date }}</strong
                        ><span>{{ row.range }}</span
                        ><span class="text-muted-foreground"
                            >{{ row.durationMinutes }} min</span
                        >
                    </div>
                    <div
                        class="flex flex-wrap items-center justify-between gap-2"
                    >
                        <StatusBadge
                            :label="row.label"
                            :tone="row.tone"
                            subtle
                        /><span
                            >Zaliczono
                            <strong>{{ row.creditedMinutes }} min</strong></span
                        >
                    </div>
                </li>
            </ul>
        </template>
    </section>
</template>
