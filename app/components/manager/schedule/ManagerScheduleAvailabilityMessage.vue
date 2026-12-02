<script setup lang="ts">
import type { ScheduleAvailabilityStatus } from '~/types/schedule/scheduleAvailability';

const props = defineProps<{
    status: ScheduleAvailabilityStatus;
    message: string;
}>();
const isUnavailable = computed(() => props.status === 'unavailable');
</script>

<template>
    <p
        v-if="status !== 'idle'"
        class="text-sm"
        :class="isUnavailable ? 'text-destructive' : 'text-muted-foreground'"
        :role="isUnavailable ? 'alert' : 'status'"
    >
        {{ message }}
    </p>
</template>
