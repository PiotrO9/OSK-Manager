<script setup lang="ts">
import { computed, toRef } from 'vue';
import UiDatePicker from '~/components/shadcn/date-picker/DatePicker.vue';
import UiTimePicker from '~/components/shadcn/time-picker/TimePicker.vue';
import { useManagerInstructorEventTimeFields } from '~/composables/instructors/manager/useManagerInstructorEventTimeFields';

const props = defineProps<{
    allowTimeSelection: boolean;
    minDurationMinutes: number;
    availableStartTimes?: readonly string[];
    availableEndTimes?: readonly string[];
    isAvailabilityOptionsLoading: boolean;
    availabilityOptionsError: string;
}>();
const eventDateLocal = defineModel<string>('eventDateLocal', {
    required: true,
});
const eventStartLocal = defineModel<string>('eventStartLocal', {
    required: true,
});
const eventEndLocal = defineModel<string>('eventEndLocal', { required: true });

const { eventDate, startTime, endTime, endMinExclusive } =
    useManagerInstructorEventTimeFields({
        eventDateLocal,
        eventStartLocal,
        eventEndLocal,
        minDurationMinutes: toRef(props, 'minDurationMinutes'),
    });
const areTimePrerequisitesComplete = computed(
    () => Boolean(eventDate.value) && props.allowTimeSelection,
);
</script>

<template>
    <div class="space-y-2">
        <UiLabel for="event-date">Data</UiLabel>
        <UiDatePicker
            id="event-date"
            v-model="eventDate"
            placeholder="Wybierz dzień bloku"
            :aria-required="true"
        />
    </div>

    <div class="grid gap-3 sm:grid-cols-2">
        <div class="space-y-2">
            <UiLabel for="event-start-time">Początek</UiLabel>
            <UiTimePicker
                id="event-start-time"
                v-model="startTime"
                label="Godzina początku bloku"
                context-label="Początek"
                placeholder="Wybierz godzinę"
                trigger-class="max-w-none"
                max-exclusive="23:00"
                :allowed-times="availableStartTimes"
                :disabled="
                    !areTimePrerequisitesComplete ||
                    isAvailabilityOptionsLoading
                "
            />
        </div>

        <div class="space-y-2">
            <UiLabel for="event-end-time">Koniec</UiLabel>
            <UiTimePicker
                id="event-end-time"
                v-model="endTime"
                label="Godzina końca bloku"
                context-label="Koniec"
                placeholder="Wybierz godzinę"
                trigger-class="max-w-none"
                :min-exclusive="endMinExclusive"
                :allowed-times="availableEndTimes"
                :disabled="
                    !areTimePrerequisitesComplete ||
                    isAvailabilityOptionsLoading
                "
            />
        </div>
    </div>

    <p
        v-if="isAvailabilityOptionsLoading"
        class="text-muted-foreground text-xs"
        role="status"
    >
        Pobieranie dostępnych godzin...
    </p>

    <p
        v-else-if="availabilityOptionsError"
        class="text-muted-foreground text-xs"
        role="status"
    >
        {{ availabilityOptionsError }}
    </p>

    <p
        v-else-if="
            areTimePrerequisitesComplete && availableStartTimes?.length === 0
        "
        class="text-destructive text-sm"
        role="alert"
    >
        Brak dostępnych godzin w wybranym dniu.
    </p>
</template>
