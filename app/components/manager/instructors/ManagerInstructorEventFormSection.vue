<script setup lang="ts">
import { LoaderCircle, Plus } from '@lucide/vue';
import type { CourseListItem } from '~/types/courses/course';
import type { Vehicle } from '~/types/vehicles/vehicle';
import type { ManagerInstructorEventType } from '~/composables/instructors/manager/useManagerInstructorSchedulePage';
import type { ScheduleAvailabilityStatus } from '~/types/schedule/scheduleAvailability';

const props = defineProps<{
    schoolId: string;
    courses: CourseListItem[];
    coursesError: string | null;
    isCoursesLoading: boolean;
    vehicles: Vehicle[];
    vehiclesError: string | null;
    isVehiclesLoading: boolean;
    isEventSaving: boolean;
    eventFormError: string | null;
    eventAvailabilityStatus: ScheduleAvailabilityStatus;
    eventAvailabilityMessage: string;
    isEventSubmitReady: boolean;
    minDurationMinutes: number;
    availableVehicleIds?: readonly string[];
    availableStartTimes?: readonly string[];
    availableEndTimes?: readonly string[];
    isAvailabilityOptionsLoading: boolean;
    availabilityOptionsError: string;
}>();

const emit = defineEmits<{
    submit: [];
}>();
const eventType = defineModel<ManagerInstructorEventType>('eventType', {
    required: true,
});
const eventDateLocal = defineModel<string>('eventDateLocal', {
    required: true,
});
const eventStartLocal = defineModel<string>('eventStartLocal', {
    required: true,
});
const eventEndLocal = defineModel<string>('eventEndLocal', { required: true });
const eventVehicleId = defineModel<string>('eventVehicleId', {
    required: true,
});
const eventCourseId = defineModel<string>('eventCourseId', { required: true });

function formatVehicleOptionLabel(vehicle: Vehicle): string {
    const model = vehicle.name
        .trim()
        .replace(/^pojazd\s+\d+\s*-\s*/i, '')
        .trim();
    const registrationNumber = vehicle.registrationNumber.trim();

    if (model && registrationNumber) {
        return `${model} (${registrationNumber})${vehicleAvailabilitySuffix(
            vehicle,
        )}`;
    }

    const label = model || registrationNumber || '-';

    return `${label}${vehicleAvailabilitySuffix(vehicle)}`;
}

function isVehicleUnavailableForDate(vehicle: Vehicle): boolean {
    if (vehicle.status === 'UNAVAILABLE') return true;

    return (
        Boolean(eventDateLocal.value) &&
        props.availableVehicleIds !== undefined &&
        !props.availableVehicleIds.includes(vehicle.id)
    );
}

function vehicleAvailabilitySuffix(vehicle: Vehicle): string {
    if (vehicle.status === 'UNAVAILABLE') return ' - niedostępny';

    return isVehicleUnavailableForDate(vehicle)
        ? ' - brak wolnych terminów'
        : '';
}
</script>

<template>
    <FormSection
        title="Dodaj blok czasu"
        description="Blok bez kursanta rezerwuje czas instruktora dla teorii albo jazdy."
    >
        <div id="event-block-heading" class="space-y-4">
            <div class="space-y-2">
                <UiLabel for="event-type">Typ</UiLabel>
                <UiSelect v-model="eventType">
                    <UiSelectTrigger
                        id="event-type"
                        class="w-full"
                        aria-label="Typ bloku: teoria lub jazda"
                    >
                        <UiSelectValue placeholder="Typ bloku" />
                    </UiSelectTrigger>
                    <UiSelectContent>
                        <UiSelectGroup>
                            <UiSelectItem value="THEORY">Teoria</UiSelectItem>
                            <UiSelectItem value="DRIVE">Jazda</UiSelectItem>
                        </UiSelectGroup>
                    </UiSelectContent>
                </UiSelect>
            </div>

            <div v-if="eventType === 'THEORY' && schoolId" class="space-y-2">
                <UiLabel for="event-course">Kurs opcjonalnie</UiLabel>
                <p
                    v-if="isCoursesLoading"
                    class="text-muted-foreground text-xs"
                    role="status"
                >
                    Wczytywanie kursów...
                </p>
                <p
                    v-else-if="coursesError"
                    class="text-destructive text-xs"
                    role="alert"
                >
                    {{ coursesError }}
                </p>
                <UiSelect
                    v-model="eventCourseId"
                    :disabled="isCoursesLoading || isEventSaving"
                >
                    <UiSelectTrigger
                        id="event-course"
                        class="w-full"
                        aria-label="Powiązanie bloku teorii z kursem"
                    >
                        <UiSelectValue placeholder="Bez powiazania z kursem" />
                    </UiSelectTrigger>
                    <UiSelectContent>
                        <UiSelectGroup>
                            <UiSelectItem
                                v-for="c in courses"
                                :key="c.id"
                                :value="c.id"
                            >
                                {{ c.name }} ({{ c.category }})
                            </UiSelectItem>
                        </UiSelectGroup>
                    </UiSelectContent>
                </UiSelect>
                <p class="text-muted-foreground text-xs">
                    Powiązanie z kursem nie dodaje kursantów na ten blok.
                </p>
            </div>

            <div v-if="eventType === 'DRIVE'" class="space-y-2">
                <UiLabel for="event-vehicle">Pojazd</UiLabel>
                <p
                    v-if="isVehiclesLoading"
                    class="text-muted-foreground text-xs"
                    role="status"
                >
                    Wczytywanie pojazdów...
                </p>
                <p
                    v-else-if="vehiclesError"
                    class="text-destructive text-xs"
                    role="alert"
                >
                    {{ vehiclesError }}
                </p>
                <UiSelect
                    v-model="eventVehicleId"
                    :disabled="
                        !schoolId || vehicles.length === 0 || isVehiclesLoading
                    "
                >
                    <UiSelectTrigger
                        id="event-vehicle"
                        class="w-full"
                        aria-label="Pojazd dla bloku jazdy"
                    >
                        <UiSelectValue placeholder="Wybierz pojazd" />
                    </UiSelectTrigger>
                    <UiSelectContent>
                        <UiSelectGroup>
                            <UiSelectItem
                                v-for="v in vehicles"
                                :key="v.id"
                                :value="v.id"
                                :disabled="isVehicleUnavailableForDate(v)"
                            >
                                {{ formatVehicleOptionLabel(v) }}
                            </UiSelectItem>
                        </UiSelectGroup>
                    </UiSelectContent>
                </UiSelect>
            </div>

            <ManagerInstructorEventTimeFields
                v-model:event-date-local="eventDateLocal"
                v-model:event-start-local="eventStartLocal"
                v-model:event-end-local="eventEndLocal"
                :allow-time-selection="
                    eventType !== 'DRIVE' || Boolean(eventVehicleId.trim())
                "
                :min-duration-minutes="minDurationMinutes"
                :available-start-times="availableStartTimes"
                :available-end-times="availableEndTimes"
                :is-availability-options-loading="isAvailabilityOptionsLoading"
                :availability-options-error="availabilityOptionsError"
            />

            <div
                v-if="eventAvailabilityStatus === 'checking'"
                class="text-muted-foreground flex items-center"
                role="status"
            >
                <LoaderCircle class="size-4 animate-spin" aria-hidden="true" />
                <span class="sr-only">Sprawdzanie dostępności terminu</span>
            </div>

            <p
                v-if="
                    eventAvailabilityStatus === 'unavailable' ||
                    eventAvailabilityStatus === 'error'
                "
                :class="[
                    'text-sm',
                    eventAvailabilityStatus === 'unavailable'
                        ? 'text-destructive'
                        : 'text-muted-foreground',
                ]"
                :role="
                    eventAvailabilityStatus === 'unavailable'
                        ? 'alert'
                        : 'status'
                "
            >
                {{ eventAvailabilityMessage }}
            </p>

            <p
                v-if="eventFormError"
                class="text-destructive text-sm"
                role="alert"
            >
                {{ eventFormError }}
            </p>
        </div>

        <template #footer>
            <ActionGroup label="Akcje bloku czasu" align="end">
                <UiButton
                    type="button"
                    :disabled="
                        isEventSaving ||
                        !isEventSubmitReady ||
                        eventAvailabilityStatus === 'checking' ||
                        eventAvailabilityStatus === 'unavailable'
                    "
                    :aria-busy="isEventSaving"
                    class="gap-2"
                    @click="emit('submit')"
                >
                    <Plus class="size-4" aria-hidden="true" />
                    {{ isEventSaving ? 'Zapisywanie...' : 'Dodaj blok' }}
                </UiButton>
            </ActionGroup>
        </template>
    </FormSection>
</template>
