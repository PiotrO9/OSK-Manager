<script setup lang="ts">
import type { VehicleStatusUpdateBody } from '~/composables/vehicles/useVehiclesApi';
import type { Vehicle } from '~/types/vehicles/vehicle';

defineProps<{
    statusUpdatingVehicleId: string | null;
    vehicles: Vehicle[];
}>();

defineEmits<{
    statusChange: [vehicle: Vehicle, payload: VehicleStatusUpdateBody];
}>();

function displayText(value: string): string {
    const t = value.trim();

    return t.length > 0 ? t : '-';
}
</script>

<template>
    <div class="@container p-4 sm:p-5">
        <div class="flex flex-wrap items-center justify-between gap-3">
            <div class="min-w-0">
                <p class="text-foreground text-sm font-semibold">
                    Szybka kontrola statusów
                </p>
                <p class="text-muted-foreground mt-1 text-xs">
                    Przełącz dostępność pojazdów bez wchodzenia w edycję.
                </p>
            </div>
        </div>
        <div
            class="mt-3 grid grid-cols-1 gap-2 @min-[37rem]:grid-cols-2 @min-[55rem]:grid-cols-3"
        >
            <div
                v-for="vehicle in vehicles"
                :key="`status-control-${vehicle.id}`"
                class="border-border bg-background flex min-w-0 flex-col gap-3 rounded-xl border p-3"
            >
                <span class="min-w-0">
                    <span
                        class="text-foreground block text-sm font-semibold wrap-anywhere"
                    >
                        {{ displayText(vehicle.name) }}
                    </span>
                    <span
                        class="text-muted-foreground block text-xs wrap-anywhere"
                    >
                        {{ displayText(vehicle.registrationNumber) }}
                    </span>
                </span>
                <VehicleAvailabilityControl
                    id-prefix="vehicle-status"
                    :vehicle="vehicle"
                    :disabled="statusUpdatingVehicleId === vehicle.id"
                    :busy="statusUpdatingVehicleId === vehicle.id"
                    :control-label="`Zmień status pojazdu ${displayText(vehicle.name)}, ${displayText(vehicle.registrationNumber)}`"
                    @status-change="$emit('statusChange', vehicle, $event)"
                />
            </div>
        </div>
    </div>
</template>
