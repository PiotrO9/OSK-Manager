<script setup lang="ts">
import { CarFront } from '@lucide/vue';
import type { SchoolAvailabilitySlot } from '~/types/schools/schoolAvailabilitySlots';
import { polishSlotToIso } from '~/utils/date/polishScheduleTime';

const props = defineProps<{
    blockedSlot: SchoolAvailabilitySlot;
    category?: string;
    showInstructor?: boolean;
}>();

const reason = computed(() => {
    const { date, startTime, endTime } = props.blockedSlot;
    const start = Date.parse(polishSlotToIso(date, startTime)!);
    const end = Date.parse(polishSlotToIso(date, endTime)!);
    const minutes = (end - start) / 60_000;
    const category = props.category ? ` kat. ${props.category}` : '';

    return `Brak auta${category} na pełne ${minutes} min`;
});
</script>

<template>
    <div
        tabindex="0"
        role="group"
        :aria-label="`${blockedSlot.startTime}–${blockedSlot.endTime} · ${blockedSlot.instructorFirstName} ${blockedSlot.instructorLastName} · ${reason}`"
        class="border-border bg-muted text-muted-foreground focus-visible:ring-ring rounded border px-2 text-xs focus-visible:ring-2 focus-visible:outline-none"
        :class="showInstructor ? 'py-2 text-sm' : 'h-full'"
    >
        <div class="flex items-center gap-1">
            <CarFront class="size-3.5 shrink-0" aria-hidden="true" />
            <strong
                >{{ blockedSlot.startTime }}–{{ blockedSlot.endTime }}</strong
            >
            <span v-if="showInstructor">
                · {{ blockedSlot.instructorFirstName }}
                {{ blockedSlot.instructorLastName }}
            </span>
        </div>
        <span>{{ reason }}</span>
    </div>
</template>
