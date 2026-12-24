<script setup lang="ts">
import { CalendarDays } from '@lucide/vue';
import UiDatePicker from '~/components/shadcn/date-picker/DatePicker.vue';
import { appPaths } from '~~/shared/routing/appPaths';
import {
    getPolishScheduleDay,
    formatPolishScheduleTime,
    POLISH_TIME_ZONE,
} from '~/utils/date/polishScheduleTime';
import {
    useManagerLessonReschedule,
    type RescheduledLesson,
} from '~/composables/lessons/useManagerLessonReschedule';

const props = defineProps<{ lessonId: string | null }>();
const emit = defineEmits<{
    rescheduled: [value: RescheduledLesson];
    closed: [];
}>();
const open = defineModel<boolean>('open', { required: true });
const {
    lesson,
    day,
    selectedStart,
    expanded,
    loading,
    saving,
    message,
    pendingRead,
    editable,
    times,
    displayedTimes,
    selected,
    optionsStatus,
    vehicleUnavailable,
    emptyMessage,
    durationOutsidePolicy,
    reloadOptions,
    load,
    chooseDay,
    save,
    retryRead,
} = useManagerLessonReschedule(
    () => (open.value ? props.lessonId : null),
    (result) => {
        emit('rescheduled', result);
        open.value = false;
    },
);
const dateFormatter = new Intl.DateTimeFormat('pl-PL', {
    weekday: 'short',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: POLISH_TIME_ZONE,
});

function periodLabel(startIso: string, endIso: string) {
    const start = new Date(startIso);

    return `${dateFormatter.format(start)} · ${formatPolishScheduleTime(
        start,
    )}–${formatPolishScheduleTime(new Date(endIso))}`;
}

function updateOpen(value: boolean) {
    if (!saving.value) open.value = value;
}

function chooseStart(start: string) {
    selectedStart.value = start;
    message.value = '';
}

function handleClosed(event: Event) {
    event.preventDefault();
    emit('closed');
}

const today = getPolishScheduleDay(new Date());
const maxDate = computed(() =>
    lesson.value?.bookingMaxDaysAhead != null
        ? today.add({ days: lesson.value.bookingMaxDaysAhead }).toString()
        : undefined,
);
const subtitle = computed(() => {
    const item = lesson.value;

    if (!item) return '';

    const teacher = item.lessonInstructor;

    return [
        teacher && [teacher.firstName, teacher.lastName].join(' '),
        item.lessonVehicle?.name,
        `${Math.round(
            (Date.parse(item.endTime) - Date.parse(item.startTime)) / 60000,
        )} min`,
    ]
        .filter(Boolean)
        .join(' · ');
});
</script>
<template>
    <UiSheet :open="open" @update:open="updateOpen">
        <UiSheetContent
            side="right"
            class="flex h-dvh w-full max-w-full flex-col gap-0 p-0 sm:w-96 sm:max-w-sm"
            @close-auto-focus="handleClosed"
        >
            <UiSheetHeader class="shrink-0 border-b px-5 py-4 pr-12 text-left">
                <UiSheetTitle>Przenieś jazdę</UiSheetTitle>
                <UiSheetDescription class="sr-only"
                    >Wybierz dzień i godzinę dla zaplanowanej
                    jazdy.</UiSheetDescription
                >
            </UiSheetHeader>
            <div
                class="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-4"
                :aria-busy="loading"
            >
                <div v-if="loading" class="space-y-3">
                    <UiSkeleton class="h-6 w-44" /><UiSkeleton
                        class="h-5 w-full"
                    />
                </div>
                <template v-else-if="lesson">
                    <div class="space-y-2 border-b pb-4">
                        <p class="font-semibold">
                            {{
                                lesson.student
                                    ? lesson.student.firstName +
                                      ' ' +
                                      lesson.student.lastName
                                    : 'Jazda praktyczna'
                            }}
                        </p>
                        <p class="text-muted-foreground text-sm">
                            {{ subtitle }}
                        </p>
                        <p class="flex items-center gap-2 text-sm">
                            <CalendarDays
                                aria-hidden="true"
                                class="size-4 shrink-0"
                            />Obecnie:
                            {{ periodLabel(lesson.startTime, lesson.endTime) }}
                        </p>
                    </div>
                    <template v-if="editable">
                        <div class="space-y-2">
                            <label
                                for="reschedule-date"
                                class="text-sm font-medium"
                                >Nowy dzień</label
                            >
                            <UiDatePicker
                                id="reschedule-date"
                                aria-label="Nowy dzień"
                                :model-value="day"
                                :min="today.toString()"
                                :max="maxDate"
                                :disabled="saving || !!pendingRead"
                                trigger-class="w-full"
                                @update:model-value="chooseDay"
                            />
                        </div>
                        <div
                            class="space-y-3"
                            :aria-busy="optionsStatus === 'loading'"
                        >
                            <h3 class="text-sm font-semibold">
                                {{
                                    expanded ||
                                    (optionsStatus === 'success' &&
                                        times.length <= 3)
                                        ? 'Dostępne godziny'
                                        : 'Proponowane godziny'
                                }}
                            </h3>
                            <UiSkeleton
                                v-if="optionsStatus === 'loading'"
                                class="h-11 w-full"
                            />
                            <div
                                v-else-if="optionsStatus === 'error'"
                                class="space-y-2"
                                role="alert"
                            >
                                <p v-if="vehicleUnavailable">
                                    Przypisany pojazd jest niedostępny. Zmień
                                    pojazd w edycji jazdy lub przywróć jego
                                    dostępność w sekcji „Pojazdy”.
                                </p>
                                <p v-else>
                                    Nie udało się pobrać dostępnych godzin.
                                </p>
                                <UiButton
                                    v-if="!vehicleUnavailable"
                                    size="sm"
                                    variant="outline"
                                    @click="reloadOptions()"
                                    >Spróbuj ponownie</UiButton
                                >
                            </div>
                            <template v-else-if="times.length">
                                <ManagerLessonTimeChoices
                                    v-model:expanded="expanded"
                                    :times="displayedTimes"
                                    :count="times.length"
                                    :selected="selectedStart"
                                    :disabled="saving || !!pendingRead"
                                    @select="chooseStart"
                                />
                            </template>
                            <p
                                v-else
                                class="text-muted-foreground text-sm"
                                role="status"
                            >
                                {{ emptyMessage }}
                                <NuxtLink
                                    v-if="durationOutsidePolicy"
                                    :to="appPaths.managerLessonEdit(lesson.id)"
                                    class="text-primary underline"
                                    >Otwórz edycję jazdy</NuxtLink
                                >
                            </p>
                        </div>
                    </template>
                    <div v-else class="space-y-2 text-sm">
                        <p>Tej jazdy nie można teraz przenieść.</p>
                        <NuxtLink
                            :to="appPaths.managerLessonEdit(lesson.id)"
                            class="text-primary underline"
                            >Szczegóły jazdy</NuxtLink
                        >
                    </div>
                </template>
                <div v-if="message" class="space-y-2 text-sm" role="alert">
                    <p>{{ message }}</p>
                    <UiButton
                        v-if="pendingRead"
                        variant="outline"
                        size="sm"
                        :disabled="saving"
                        @click="retryRead"
                        >Sprawdź stan jazdy</UiButton
                    >
                    <UiButton
                        v-else-if="!lesson && !loading"
                        variant="outline"
                        size="sm"
                        @click="load"
                        >Spróbuj ponownie</UiButton
                    >
                </div>
            </div>
            <footer
                class="shrink-0 space-y-3 border-t px-5 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))]"
            >
                <div aria-live="polite" class="text-sm">
                    <template v-if="selected"
                        ><span class="text-muted-foreground"
                            >Przenosisz na</span
                        >
                        <p class="font-semibold">
                            {{
                                periodLabel(
                                    selected.startTime,
                                    selected.endTime,
                                )
                            }}
                        </p></template
                    >
                    <span
                        v-else-if="editable && !pendingRead"
                        class="text-muted-foreground"
                        >Wybierz godzinę rozpoczęcia</span
                    >
                </div>
                <div class="flex flex-col gap-2 sm:flex-row-reverse">
                    <UiButton
                        class="min-h-11 sm:flex-1"
                        :disabled="!selected || saving || !!pendingRead"
                        @click="save"
                        >{{
                            saving ? 'Sprawdzanie…' : 'Potwierdź przeniesienie'
                        }}</UiButton
                    >
                    <UiButton
                        variant="outline"
                        class="min-h-11"
                        :disabled="saving"
                        @click="updateOpen(false)"
                        >Anuluj</UiButton
                    >
                </div>
            </footer>
        </UiSheetContent>
    </UiSheet>
</template>
