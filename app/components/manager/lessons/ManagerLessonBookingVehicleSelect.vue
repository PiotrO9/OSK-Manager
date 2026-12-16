<script setup lang="ts">
import { formatVehicleChoice } from '~/utils/vehicles/display';
import type { Vehicle } from '~/types/vehicles/vehicle';

const props = defineProps<{
    vehicles: readonly Vehicle[];
    availableVehicleIds?: readonly string[];
    disabled: boolean;
    courseSelected?: boolean;
}>();

function isVehicleDisabled(vehicle: Vehicle): boolean {
    return (
        vehicle.status === 'UNAVAILABLE' ||
        (props.availableVehicleIds !== undefined &&
            !props.availableVehicleIds.includes(vehicle.id))
    );
}

function formatVehicleLabel(vehicle: Vehicle): string {
    const label = formatVehicleChoice(vehicle);

    return isVehicleDisabled(vehicle)
        ? `${label} - niedostępny w tym terminie`
        : label;
}

const selectedVehicleId = defineModel<string>('selectedVehicleId', {
    required: true,
});
</script>

<template>
    <div class="space-y-2">
        <label
            class="text-sm leading-none font-medium"
            for="lesson-booking-vehicle"
        >
            Pojazd (wolny w tym terminie)
        </label>
        <UiSelect
            v-model="selectedVehicleId"
            :disabled="disabled || vehicles.length === 0"
        >
            <UiSelectTrigger
                id="lesson-booking-vehicle"
                class="w-full"
                aria-required="true"
            >
                <UiSelectValue placeholder="— Wybierz pojazd —" />
            </UiSelectTrigger>
            <UiSelectContent>
                <UiSelectGroup>
                    <UiSelectItem
                        v-for="vehicle in vehicles"
                        :key="vehicle.id"
                        :value="vehicle.id"
                        :disabled="isVehicleDisabled(vehicle)"
                    >
                        {{ formatVehicleLabel(vehicle) }}
                    </UiSelectItem>
                </UiSelectGroup>
            </UiSelectContent>
        </UiSelect>
        <p
            v-if="vehicles.length === 0"
            class="text-muted-foreground text-xs"
            role="status"
        >
            {{
                courseSelected
                    ? 'Brak dostępnych pojazdów dla tej kategorii w wybranym terminie. Sprawdź flotę lub wybierz inny termin.'
                    : 'Najpierw wybierz kurs.'
            }}
        </p>
    </div>
</template>
