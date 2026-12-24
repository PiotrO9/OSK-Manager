<script setup lang="ts">
import UiDatePicker from '~/components/shadcn/date-picker/DatePicker.vue';
import { parseDate } from '@internationalized/date';
import { POLISH_TIME_ZONE } from '~/utils/date/polishScheduleTime';
import {
    useLessonEditTimePicker,
    type LessonEditTimePickerProps,
} from '~/composables/lessons/useLessonEditTimePicker';

const props = defineProps<LessonEditTimePickerProps>();
const emit = defineEmits<{
    select: [startLocal: string, endLocal: string];
    closed: [];
}>();
const open = defineModel<boolean>('open', { required: true });
const {
    day,
    today,
    maxDate,
    isDateDisabled,
    duration,
    changeDuration,
    expanded,
    times,
    displayed,
    start,
    end,
    slot,
    selectedEnd,
    chooseStart,
    status,
    reload,
    vehicleUnavailable,
    emptyMessage,
    nextDay,
    searchStatus,
    findNextDay,
} = useLessonEditTimePicker(props, open);
const formatDate = (value: string) =>
    parseDate(value).toDate(POLISH_TIME_ZONE).toLocaleDateString('pl-PL', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
        timeZone: POLISH_TIME_ZONE,
    });

function confirm() {
    if (status.value !== 'success' || !slot.value || !selectedEnd.value) return;

    emit(
        'select',
        `${day.value}T${start.value}`,
        `${day.value}T${selectedEnd.value}`,
    );
    open.value = false;
}
</script>
<template>
    <UiSheet v-model:open="open">
        <UiSheetContent
            side="right"
            class="flex h-dvh w-full max-w-full flex-col gap-0 p-0 sm:w-96 sm:max-w-sm"
            @close-auto-focus.prevent="emit('closed')"
        >
            <UiSheetHeader class="shrink-0 border-b px-5 py-4 pr-12 text-left">
                <UiSheetTitle>Zmień termin</UiSheetTitle>
                <UiSheetDescription
                    >Wybierz termin dla instruktora i pojazdu z
                    formularza.</UiSheetDescription
                >
            </UiSheetHeader>
            <div class="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-4">
                <div class="space-y-2">
                    <UiLabel for="lesson-edit-day">Nowy dzień</UiLabel>
                    <UiDatePicker
                        id="lesson-edit-day"
                        v-model="day"
                        aria-label="Nowy dzień"
                        :min="today.toString()"
                        :max="maxDate"
                        :is-date-disabled="isDateDisabled"
                        trigger-class="w-full"
                    />
                </div>
                <div class="flex flex-wrap items-center justify-between gap-2">
                    <span class="text-sm"
                        >Czas trwania · {{ duration }} min</span
                    >
                    <UiButton
                        type="button"
                        variant="outline"
                        size="sm"
                        :aria-pressed="changeDuration"
                        @click="changeDuration = !changeDuration"
                        >{{
                            changeDuration
                                ? 'Zachowaj czas trwania'
                                : 'Zmień czas trwania'
                        }}</UiButton
                    >
                </div>
                <section class="space-y-3" :aria-busy="status === 'loading'">
                    <h3 class="text-sm font-semibold">
                        {{
                            expanded ||
                            (status === 'success' && times.length <= 3)
                                ? 'Dostępne godziny'
                                : 'Proponowane godziny'
                        }}
                    </h3>
                    <UiSkeleton
                        v-if="status === 'loading'"
                        class="h-11 w-full"
                    />
                    <div
                        v-else-if="status === 'error'"
                        class="space-y-2"
                        role="alert"
                    >
                        <p v-if="vehicleUnavailable">
                            Przypisany pojazd jest niedostępny. Wybierz inny
                            pojazd w formularzu lub przywróć jego dostępność w
                            sekcji „Pojazdy”.
                        </p>
                        <p v-else>Nie udało się pobrać dostępnych godzin.</p>
                        <UiButton
                            v-if="!vehicleUnavailable"
                            type="button"
                            size="sm"
                            variant="outline"
                            @click="reload()"
                            >Spróbuj ponownie</UiButton
                        >
                    </div>
                    <template v-else-if="times.length">
                        <ManagerLessonTimeChoices
                            v-model:expanded="expanded"
                            :times="displayed"
                            :count="times.length"
                            :selected="start"
                            @select="chooseStart"
                        />
                        <div v-if="changeDuration && slot" class="space-y-2">
                            <UiLabel for="lesson-edit-end"
                                >Koniec jazdy</UiLabel
                            >
                            <select
                                id="lesson-edit-end"
                                class="border-input bg-background h-10 w-full rounded-md border px-3 text-sm"
                                :value="selectedEnd"
                                @change="
                                    end = ($event.target as HTMLSelectElement)
                                        .value
                                "
                            >
                                <option
                                    v-for="time in slot.ends"
                                    :key="time"
                                    :value="time"
                                >
                                    {{ time }}
                                </option>
                            </select>
                        </div>
                    </template>
                    <div
                        v-else-if="status === 'success'"
                        class="space-y-2 text-sm"
                        role="status"
                    >
                        <p>{{ emptyMessage }}</p>
                        <UiButton
                            v-if="
                                searchStatus === 'idle' ||
                                searchStatus === 'error'
                            "
                            type="button"
                            size="sm"
                            variant="outline"
                            @click="findNextDay"
                            >Znajdź najbliższy wolny dzień</UiButton
                        >
                        <p v-if="searchStatus === 'error'">
                            Nie udało się sprawdzić kolejnych dni. Spróbuj
                            ponownie.
                        </p>
                        <p v-if="searchStatus === 'loading'">
                            Szukam wolnego terminu…
                        </p>
                        <p v-else-if="searchStatus === 'none'">
                            Brak terminów w najbliższych 14 dniach okna
                            rezerwacji.
                        </p>
                        <UiButton
                            v-else-if="nextDay"
                            type="button"
                            size="sm"
                            variant="outline"
                            @click="day = nextDay"
                            >Sprawdź {{ formatDate(nextDay) }}</UiButton
                        >
                    </div>
                </section>
            </div>
            <footer
                class="shrink-0 space-y-3 border-t px-5 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))]"
            >
                <p class="text-sm" aria-live="polite">
                    {{
                        slot && selectedEnd
                            ? `${formatDate(day)} · ${start}–${selectedEnd}`
                            : 'Wybierz godzinę rozpoczęcia'
                    }}
                </p>
                <div class="flex flex-col gap-2 sm:flex-row-reverse">
                    <UiButton
                        type="button"
                        class="min-h-11 sm:flex-1"
                        :disabled="
                            !slot || !selectedEnd || status !== 'success'
                        "
                        @click="confirm"
                        >Wybierz termin</UiButton
                    >
                    <UiButton
                        type="button"
                        class="min-h-11"
                        variant="outline"
                        @click="open = false"
                        >Anuluj</UiButton
                    >
                </div>
            </footer>
        </UiSheetContent>
    </UiSheet>
</template>
