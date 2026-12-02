<script setup lang="ts">
import type { CalendarDate, DateValue } from '@internationalized/date';

defineProps<{
    isLoading: boolean;
    weekRangeLabel: string;
    calendarSelected: CalendarDate[];
    calendarMin: DateValue;
    calendarMax: DateValue;
}>();

const emit = defineEmits<{
    prevWeek: [];
    nextWeek: [];
    calendarUpdate: [value: DateValue | DateValue[] | undefined];
}>();

const open = defineModel<boolean>('open', { required: true });
</script>

<template>
    <div class="border-border border-b px-4 py-4 md:px-5">
        <CalendarPeriodToolbar
            v-model:calendar-open="open"
            :is-loading="isLoading"
            :period-label="weekRangeLabel"
            :calendar-selected-model="calendarSelected"
            :min-value="calendarMin"
            :max-value="calendarMax"
            compact
            aria-label="Nawigacja tygodnia kalendarza slotów szkoły"
            @previous="emit('prevWeek')"
            @next="emit('nextWeek')"
            @calendar-update="emit('calendarUpdate', $event)"
        />
    </div>
</template>
