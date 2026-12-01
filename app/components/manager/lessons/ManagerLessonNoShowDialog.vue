<script setup lang="ts">
import type { ScheduleLessonItem } from '~/types/schedule/schedule';
import { getApiErrorStatusCode } from '~/utils/api/apiEnvelope';
import { getApiFetchErrorMessage } from '~/utils/api/apiFetchErrorMessage';
import { displayPrimaryLine } from '~/utils/schedule/managerScheduleCalendarUtils';
import { POLISH_TIME_ZONE } from '~/utils/date/polishScheduleTime';

const props = defineProps<{ lesson: ScheduleLessonItem }>();
const emit = defineEmits<{
    result: [outcome: 'confirmed' | 'conflict'];
    closed: [];
}>();
const open = defineModel<boolean>('open', { required: true });
const busy = ref(false);
const error = ref('');
const formatter = new Intl.DateTimeFormat('pl-PL', {
    timeZone: POLISH_TIME_ZONE,
    dateStyle: 'long',
    timeStyle: 'short',
});
const period = computed(() =>
    formatter.formatRange(
        new Date(props.lesson.startTime),
        new Date(props.lesson.endTime),
    ),
);
const minutes = computed(() =>
    Math.round(
        (Date.parse(props.lesson.endTime) -
            Date.parse(props.lesson.startTime)) /
            60_000,
    ),
);

async function confirm() {
    if (busy.value) return;

    busy.value = true;
    error.value = '';

    try {
        await requestBffSuccess(
            'PATCH',
            `/api/lessons/${encodeURIComponent(props.lesson.id)}/no-show`,
            {
                body: {
                    expectedStartTime: props.lesson.startTime,
                    expectedEndTime: props.lesson.endTime,
                },
                fallbackMessage: 'Nie udało się potwierdzić nieobecności.',
            },
        );
        emit('result', 'confirmed');
    } catch (cause) {
        const status = getApiErrorStatusCode(cause);

        if (status === 409 || status === 404) emit('result', 'conflict');
        else
            error.value = getApiFetchErrorMessage(
                cause,
                'Nie udało się potwierdzić nieobecności.',
            );
    } finally {
        busy.value = false;
    }
}
</script>

<template>
    <UiDialog :open="open" @update:open="!busy && (open = $event)">
        <UiDialogContent
            :show-close-button="!busy"
            @close-auto-focus.prevent="emit('closed')"
        >
            <UiDialogHeader>
                <UiDialogTitle>Potwierdzić nieobecność kursanta?</UiDialogTitle>
                <UiDialogDescription
                    >{{ displayPrimaryLine(lesson, 'student') }} ·
                    {{ period }}</UiDialogDescription
                >
            </UiDialogHeader>
            <p class="text-sm">
                Z pakietu kursanta zostanie rozliczone
                <strong>{{ minutes }} min</strong>. Instruktorowi zostanie
                uznane <strong>{{ minutes }} min</strong>.
            </p>
            <p v-if="error" role="alert" class="text-destructive text-sm">
                {{ error }}
            </p>
            <UiDialogFooter>
                <UiButton
                    type="button"
                    variant="outline"
                    :disabled="busy"
                    @click="open = false"
                    >Wróć</UiButton
                >
                <UiButton
                    type="button"
                    variant="destructive"
                    :disabled="busy"
                    :aria-busy="busy"
                    @click="confirm"
                >
                    {{ busy ? 'Zapisywanie…' : 'Potwierdź nieobecność' }}
                </UiButton>
            </UiDialogFooter>
        </UiDialogContent>
    </UiDialog>
</template>
