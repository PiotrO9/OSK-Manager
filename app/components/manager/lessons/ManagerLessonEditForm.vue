<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { isoInstantToDatetimeLocalString } from '~/utils/date/weeklyCalendarDates';
import {
    POLISH_TIME_ZONE,
    polishLocalDateTimeToIso,
} from '~/utils/date/polishScheduleTime';
import {
    formatInstructorDisplayName,
    type InstructorListItem,
} from '~/types/instructors/instructor';
import type {
    AssignedCourseInstructor,
    ManagerLessonDetail,
} from '~/types/lessons/managerLesson';
import type { StatusTone } from '~/components/app/ui/types';
import type { Vehicle } from '~/types/vehicles/vehicle';
import type { ScheduleAvailabilityStatus } from '~/types/schedule/scheduleAvailability';

const props = defineProps<{
    formId: string;
    loadedLesson: ManagerLessonDetail;
    studentDisplayName: string | null;
    lessonStatusLabel: string;
    lessonStatusTone: StatusTone;
    instructorsForSelect: InstructorListItem[];
    instructorSelectLabel: string;
    assignedCourseInstructor: AssignedCourseInstructor | null;
    isInstructorsLoading: boolean;
    instructorsError: string | null;
    instructorOptionsError: string | null;
    hasAvailableInstructors: boolean;
    canChangeInstructor: boolean;
    vehiclesForSelect: Vehicle[];
    isVehiclesLoading: boolean;
    vehiclesError: string | null;
    formError: string | null;
    availabilityStatus: ScheduleAvailabilityStatus;
    availabilityMessage: string;
    availableVehicleIds?: readonly string[];
    workingWeekdays?: readonly number[];
    dayOffDates?: readonly string[];
    workingExceptionDates?: readonly string[];
}>();

defineEmits<{
    submit: [];
}>();

const formStartLocal = defineModel<string>('startLocal', { required: true });
const formEndLocal = defineModel<string>('endLocal', { required: true });
const formVehicleId = defineModel<string>('vehicleId', { required: true });
const formInstructorId = defineModel<string>('instructorId', {
    required: true,
});
const isOriginalSchedule = computed(
    () =>
        formStartLocal.value ===
            isoInstantToDatetimeLocalString(props.loadedLesson.startTime) &&
        formEndLocal.value ===
            isoInstantToDatetimeLocalString(props.loadedLesson.endTime),
);

const isTimeSheetOpen = ref(false);
let timeSheetTrigger: HTMLElement | null = null;

function openTimeSheet(event: MouseEvent) {
    timeSheetTrigger = event.currentTarget as HTMLElement;
    isTimeSheetOpen.value = true;
}

function restoreFocus() {
    timeSheetTrigger?.focus();
}

watch(
    () => props.canChangeInstructor,
    (hasFutureStart) => {
        if (!hasFutureStart) isTimeSheetOpen.value = false;
    },
);
const dateFormatter = new Intl.DateTimeFormat('pl-PL', {
    timeZone: POLISH_TIME_ZONE,
    day: 'numeric',
    month: 'long',
    year: 'numeric',
});
const periodLabel = computed(() => {
    const start = polishLocalDateTimeToIso(formStartLocal.value);
    const end = polishLocalDateTimeToIso(formEndLocal.value);

    if (!start || !end) return 'Wybierz termin jazdy';

    const minutes = (Date.parse(end) - Date.parse(start)) / 60000;

    return `${dateFormatter.format(new Date(start))} · ${formStartLocal.value.slice(11)}–${formEndLocal.value.slice(11)} · ${minutes} min`;
});

function selectPeriod(startLocal: string, endLocal: string) {
    formStartLocal.value = startLocal;
    formEndLocal.value = endLocal;
}

function formatVehicleOptionLabel(vehicle: Vehicle): string {
    const model = vehicle.name
        .trim()
        .replace(/^pojazd\s+\d+\s*-\s*/i, '')
        .trim();
    const base = `${model || '-'} (${vehicle.registrationNumber.trim()})`;

    return isVehicleDisabled(vehicle)
        ? `${base} - niedostępny w tym dniu`
        : base;
}

function isVehicleDisabled(vehicle: Vehicle): boolean {
    return (
        vehicle.status === 'UNAVAILABLE' ||
        (!isOriginalSchedule.value &&
            props.availableVehicleIds !== undefined &&
            !props.availableVehicleIds.includes(vehicle.id))
    );
}
</script>

<template>
    <form
        :id="formId"
        class="grid gap-4 lg:grid-cols-2"
        @submit.prevent="$emit('submit')"
    >
        <p
            v-if="formError"
            class="border-destructive/20 bg-destructive/5 text-destructive rounded-xl border px-3 py-2 text-sm lg:col-span-2"
            role="alert"
        >
            {{ formError }}
        </p>

        <div class="space-y-2">
            <UiLabel for="lesson-student">Kursant</UiLabel>
            <UiInput
                id="lesson-student"
                class="bg-background rounded-xl"
                :model-value="
                    studentDisplayName ??
                    `${loadedLesson.studentId.slice(0, 8)}...`
                "
                disabled
            />
        </div>

        <div class="space-y-2">
            <UiLabel for="lesson-status">Status</UiLabel>
            <div class="flex min-h-9 items-center">
                <StatusBadge
                    :label="lessonStatusLabel"
                    :tone="lessonStatusTone"
                />
            </div>
        </div>

        <div class="space-y-2">
            <UiLabel for="lesson-instructor">Instruktor</UiLabel>
            <p
                v-if="instructorsError"
                class="text-destructive text-xs"
                role="alert"
            >
                {{ instructorsError }}
            </p>
            <p
                v-else-if="instructorOptionsError"
                class="text-destructive text-xs"
                role="alert"
            >
                {{ instructorOptionsError }}
            </p>
            <p
                v-else-if="hasAvailableInstructors && canChangeInstructor"
                class="text-muted-foreground text-xs"
            >
                Brak dostępnych zastępców w tym terminie.
            </p>
            <UiSelect
                v-model="formInstructorId"
                :disabled="
                    !canChangeInstructor ||
                    isInstructorsLoading ||
                    Boolean(instructorOptionsError) ||
                    instructorsForSelect.length <= 1
                "
            >
                <UiSelectTrigger
                    id="lesson-instructor"
                    class="bg-background w-full rounded-xl"
                    :aria-label="`Instruktor: ${instructorSelectLabel}`"
                >
                    <UiSelectValue placeholder="- Wybierz instruktora -" />
                </UiSelectTrigger>
                <UiSelectContent>
                    <UiSelectGroup>
                        <UiSelectItem
                            v-for="ins in instructorsForSelect"
                            :key="ins.id"
                            :value="ins.id"
                        >
                            {{ formatInstructorDisplayName(ins) }}
                        </UiSelectItem>
                    </UiSelectGroup>
                </UiSelectContent>
            </UiSelect>
            <p
                v-if="!canChangeInstructor"
                class="text-muted-foreground text-xs"
            >
                Jazda już się rozpoczęła. Nie można zmienić instruktora.
            </p>
        </div>

        <div class="space-y-2">
            <UiLabel for="lesson-vehicle">Pojazd</UiLabel>
            <p
                v-if="vehiclesError"
                class="text-destructive text-xs"
                role="alert"
            >
                {{ vehiclesError }}
            </p>
            <UiSelect
                v-model="formVehicleId"
                :disabled="isVehiclesLoading || vehiclesForSelect.length === 0"
            >
                <UiSelectTrigger
                    id="lesson-vehicle"
                    class="bg-background w-full rounded-xl"
                    aria-label="Pojazd dla jazdy praktycznej"
                >
                    <UiSelectValue placeholder="- Wybierz pojazd -" />
                </UiSelectTrigger>
                <UiSelectContent>
                    <UiSelectGroup>
                        <UiSelectItem
                            v-for="v in vehiclesForSelect"
                            :key="v.id"
                            :value="v.id"
                            :disabled="isVehicleDisabled(v)"
                        >
                            {{ formatVehicleOptionLabel(v) }}
                        </UiSelectItem>
                    </UiSelectGroup>
                </UiSelectContent>
            </UiSelect>
        </div>

        <fieldset class="space-y-2 lg:col-span-2">
            <legend class="text-foreground text-sm font-semibold">
                Termin
            </legend>
            <div
                class="flex flex-wrap items-center justify-between gap-3 rounded-xl border px-3 py-2"
            >
                <span class="text-sm font-medium" aria-live="polite">{{
                    periodLabel
                }}</span>
                <UiButton
                    type="button"
                    variant="outline"
                    size="sm"
                    aria-haspopup="dialog"
                    :disabled="
                        !canChangeInstructor ||
                        !formVehicleId ||
                        !formInstructorId
                    "
                    @click="openTimeSheet"
                    >Zmień termin</UiButton
                >
            </div>
            <ManagerLessonEditTimeSheet
                v-model:open="isTimeSheetOpen"
                :lesson="loadedLesson"
                :start-local="formStartLocal"
                :end-local="formEndLocal"
                :vehicle-id="formVehicleId"
                :instructor-id="formInstructorId"
                :working-weekdays="workingWeekdays"
                :day-off-dates="dayOffDates"
                :working-exception-dates="workingExceptionDates"
                @select="selectPeriod"
                @closed="restoreFocus"
            />
            <p
                v-if="availabilityStatus === 'unavailable'"
                class="text-destructive text-sm"
                role="alert"
            >
                {{ availabilityMessage }}
            </p>
        </fieldset>
    </form>
</template>
