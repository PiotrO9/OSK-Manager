<script setup lang="ts">
import { CalendarDays, NotebookPen } from '@lucide/vue';
import type { ScheduleLessonItem } from '~/types/schedule/schedule';
import { PRACTICE_NOTE_MAX_LENGTH } from '~~/shared/contracts/lessonPracticeNote';
import {
    displaySchedulePerson,
    labelForScheduleLessonStatus,
} from '~/utils/schedule/managerScheduleLessonTable';
import {
    getStudentScheduleStatusTone,
    displayStudentScheduleTimeRange,
} from '~/utils/schedule/studentScheduleGroupedList';
import { POLISH_TIME_ZONE } from '~/utils/date/polishScheduleTime';
import { useLessonPracticeNote } from '~/composables/lessons/useLessonPracticeNote';

const props = defineProps<{ lesson: ScheduleLessonItem }>();
const emit = defineEmits<{ close: [] }>();
const { details, draft, loading, saving, error, canSave, save, retry } =
    useLessonPracticeNote(toRef(() => props.lesson.id));
const dateFormat = new Intl.DateTimeFormat('pl-PL', {
    timeZone: POLISH_TIME_ZONE,
    dateStyle: 'long',
});
const textId = useId();

async function saveNote() {
    if (await save()) emit('close');
}
</script>
<template>
    <UiDialog :open="true" @update:open="!$event && !saving && emit('close')">
        <UiDialogContent
            class="max-h-[90dvh] overflow-y-auto sm:max-w-lg"
            :show-close-button="!saving"
        >
            <UiDialogHeader>
                <UiDialogTitle>Szczegóły jazdy</UiDialogTitle>
                <UiDialogDescription class="sr-only"
                    >Informacje o jeździe praktycznej
                    kursanta.</UiDialogDescription
                >
            </UiDialogHeader>
            <div class="space-y-3">
                <StatusBadge
                    :label="labelForScheduleLessonStatus(lesson.status)"
                    :tone="getStudentScheduleStatusTone(lesson.status)"
                    subtle
                />
                <div>
                    <p class="text-lg font-semibold">
                        {{ displaySchedulePerson(lesson.student) }}
                    </p>
                    <p v-if="details" class="text-muted-foreground text-sm">
                        {{ details.courseName }}
                    </p>
                </div>
                <p class="flex items-center gap-2 text-sm">
                    <CalendarDays
                        class="text-muted-foreground size-4"
                        aria-hidden="true"
                    />{{ dateFormat.format(new Date(lesson.startTime)) }} ·
                    {{ displayStudentScheduleTimeRange(lesson) }}
                </p>
            </div>
            <p
                v-if="loading"
                role="status"
                class="text-muted-foreground text-sm"
            >
                Wczytywanie szczegółów…
            </p>
            <div
                v-else-if="details?.mode === 'edit'"
                class="border-border space-y-2 border-t pt-4"
            >
                <div class="flex items-center justify-between gap-2">
                    <UiLabel :for="textId">Co jeszcze przećwiczyć?</UiLabel
                    ><span class="text-muted-foreground text-xs"
                        >Opcjonalnie</span
                    >
                </div>
                <UiTextarea
                    :id="textId"
                    v-model="draft"
                    rows="4"
                    :maxlength="PRACTICE_NOTE_MAX_LENGTH"
                    :disabled="saving"
                />
                <div
                    class="text-muted-foreground flex flex-wrap justify-between gap-1 text-xs"
                >
                    <span v-if="details.note"
                        >{{ details.note.authorName }} ·
                        {{
                            dateFormat.format(new Date(details.note.updatedAt))
                        }}</span
                    >
                    <span class="ms-auto"
                        >{{ draft.length }} /
                        {{ PRACTICE_NOTE_MAX_LENGTH }}</span
                    >
                </div>
            </div>
            <section
                v-else-if="details?.note"
                aria-label="Ostatnia wskazówka"
                class="bg-primary/5 flex gap-3 rounded-lg p-4"
            >
                <NotebookPen
                    class="text-primary mt-0.5 size-5 shrink-0"
                    aria-hidden="true"
                />
                <div class="min-w-0 space-y-2">
                    <h3 class="font-semibold">Ostatnia wskazówka</h3>
                    <p class="text-sm break-words whitespace-pre-wrap">
                        {{ details.note.text }}
                    </p>
                    <p class="text-muted-foreground text-xs">
                        {{ details.note.authorName }} · jazda
                        {{
                            dateFormat.format(
                                new Date(details.note.lessonStartTime),
                            )
                        }}
                    </p>
                </div>
            </section>
            <div v-if="error" class="space-y-2">
                <p role="alert" class="text-destructive text-sm">{{ error }}</p>
                <UiButton
                    v-if="!details"
                    variant="outline"
                    type="button"
                    @click="retry"
                    >Spróbuj ponownie</UiButton
                >
            </div>
            <UiDialogFooter class="border-border border-t pt-4">
                <UiButton
                    variant="outline"
                    type="button"
                    :disabled="saving"
                    @click="emit('close')"
                    >Zamknij</UiButton
                >
                <UiButton
                    v-if="details?.mode === 'edit'"
                    type="button"
                    :disabled="!canSave"
                    @click="saveNote"
                    >{{ saving ? 'Zapisywanie…' : 'Zapisz notatkę' }}</UiButton
                >
            </UiDialogFooter>
        </UiDialogContent>
    </UiDialog>
</template>
