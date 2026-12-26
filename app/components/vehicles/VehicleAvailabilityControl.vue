<script setup lang="ts">
import UiDatePicker from '~/components/shadcn/date-picker/DatePicker.vue';
import type { Vehicle } from '~/types/vehicles/vehicle';
import type { VehicleStatusUpdateBody } from '~/composables/vehicles/useVehiclesApi';
import {
    getVehiclePresetDate,
    getSchoolTodayYmd,
    isUnavailableUntilSelectable,
} from '~/utils/vehicles/availability';

const props = withDefaults(
    defineProps<{
        vehicle: Vehicle;
        disabled?: boolean;
        busy?: boolean;
        idPrefix: string;
        controlLabel: string;
    }>(),
    {
        disabled: false,
        busy: false,
    },
);

const emit = defineEmits<{
    statusChange: [payload: VehicleStatusUpdateBody];
}>();

type AvailabilityMode = 'indefinite' | 'date';

const selectedMode = shallowRef<AvailabilityMode>('indefinite');
const customDate = shallowRef('');
const showDateTouched = shallowRef(false);

const isInactive = computed(() => props.vehicle.status === 'UNAVAILABLE');
const isDisabled = computed(() => props.disabled || props.busy);
const minDate = computed(() => getSchoolTodayYmd());
const dateErrorId = computed(
    () => `${props.idPrefix}-${props.vehicle.id}-date-error`,
);
const customDateInvalid = computed(
    () =>
        selectedMode.value === 'date' &&
        !isUnavailableUntilSelectable(customDate.value),
);
const showDateError = computed(
    () =>
        selectedMode.value === 'date' &&
        showDateTouched.value &&
        customDateInvalid.value,
);

watch(
    () =>
        [
            props.vehicle.id,
            props.vehicle.status,
            props.vehicle.unavailableUntil,
        ] as const,
    () => {
        selectedMode.value = props.vehicle.unavailableUntil
            ? 'date'
            : 'indefinite';
        customDate.value = props.vehicle.unavailableUntil ?? '';
        showDateTouched.value = false;
    },
    { immediate: true },
);

function handleBaseStatusChange(status: VehicleStatusUpdateBody['status']) {
    if (isDisabled.value) return;

    if (status === 'ACTIVE') {
        emit('statusChange', { status: 'ACTIVE' });

        return;
    }

    selectedMode.value = 'indefinite';
    customDate.value = '';
    showDateTouched.value = false;
    emit('statusChange', { status: 'UNAVAILABLE', unavailableUntil: null });
}

function setIndefinite() {
    if (isDisabled.value) return;

    selectedMode.value = 'indefinite';
    customDate.value = '';
    showDateTouched.value = false;
    emit('statusChange', { status: 'UNAVAILABLE', unavailableUntil: null });
}

function setPreset(days: number) {
    if (isDisabled.value) return;

    const unavailableUntil = getVehiclePresetDate(days);

    selectedMode.value = 'date';
    customDate.value = unavailableUntil;
    showDateTouched.value = false;
    emit('statusChange', {
        status: 'UNAVAILABLE',
        unavailableUntil,
    });
}

function setDateMode() {
    if (isDisabled.value) return;

    selectedMode.value = 'date';
    customDate.value = props.vehicle.unavailableUntil ?? minDate.value;
    showDateTouched.value = false;
}

function saveCustomDate() {
    if (isDisabled.value) return;

    showDateTouched.value = true;

    if (customDateInvalid.value) return;

    emit('statusChange', {
        status: 'UNAVAILABLE',
        unavailableUntil: customDate.value,
    });
}

function handleCustomDateUpdate(value: string) {
    customDate.value = value;
    showDateTouched.value = true;
}
</script>

<template>
    <div class="@container min-w-0 space-y-2">
        <VehicleStatusControl
            :id="`${idPrefix}-switch-${vehicle.id}`"
            :status="vehicle.status"
            :disabled="isDisabled"
            :busy="busy"
            :control-label="controlLabel"
            @status-change="handleBaseStatusChange"
        />

        <div v-if="isInactive" class="space-y-2">
            <div
                class="flex min-w-0 flex-wrap items-center gap-1.5"
                :aria-disabled="isDisabled ? true : undefined"
            >
                <UiButton
                    type="button"
                    size="sm"
                    :variant="
                        selectedMode === 'indefinite' ? 'secondary' : 'outline'
                    "
                    class="h-8 rounded-full px-3 text-xs"
                    :disabled="isDisabled"
                    @click="setIndefinite"
                >
                    Bezterminowo
                </UiButton>
                <UiButton
                    type="button"
                    size="sm"
                    variant="outline"
                    class="h-8 rounded-full px-3 text-xs"
                    :disabled="isDisabled"
                    @click="setPreset(7)"
                >
                    7 dni
                </UiButton>
                <UiButton
                    type="button"
                    size="sm"
                    variant="outline"
                    class="h-8 rounded-full px-3 text-xs"
                    :disabled="isDisabled"
                    @click="setPreset(14)"
                >
                    14 dni
                </UiButton>
                <UiButton
                    type="button"
                    size="sm"
                    :variant="selectedMode === 'date' ? 'secondary' : 'outline'"
                    class="h-8 rounded-full px-3 text-xs"
                    :disabled="isDisabled"
                    @click="setDateMode"
                >
                    Do daty
                </UiButton>
            </div>

            <div
                v-if="selectedMode === 'date'"
                class="grid min-w-0 gap-2 @min-[21rem]:grid-cols-[minmax(0,1fr)_auto]"
            >
                <UiDatePicker
                    :id="`${idPrefix}-date-${vehicle.id}`"
                    control-size="compact"
                    :model-value="customDate"
                    :disabled="isDisabled"
                    :min="minDate"
                    placeholder="Data powrotu"
                    :aria-invalid="showDateError"
                    :aria-describedby="showDateError ? dateErrorId : undefined"
                    @update:model-value="handleCustomDateUpdate"
                />
                <UiButton
                    type="button"
                    size="sm"
                    class="h-11 rounded-xl transition-colors sm:h-9"
                    :disabled="isDisabled || customDateInvalid"
                    @click="saveCustomDate"
                >
                    Zapisz
                </UiButton>
                <p
                    v-if="showDateError"
                    :id="dateErrorId"
                    class="text-destructive text-xs @min-[21rem]:col-span-2"
                    role="alert"
                >
                    Wybierz dzisiejszą albo przyszłą datę.
                </p>
            </div>
        </div>
    </div>
</template>
