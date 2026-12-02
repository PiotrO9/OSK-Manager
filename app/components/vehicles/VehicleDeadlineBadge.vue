<script setup lang="ts">
import { getVehicleDeadlinePresentation } from '~/utils/vehicles/display';

const props = defineProps<{
    date: string | null;
    prefix?: string;
}>();
const presentation = computed(() => getVehicleDeadlinePresentation(props.date));
</script>

<template>
    <StatusBadge
        :label="
            prefix ? `${prefix}: ${presentation.label}` : presentation.label
        "
        :tone="presentation.tone"
        subtle
    />
</template>
