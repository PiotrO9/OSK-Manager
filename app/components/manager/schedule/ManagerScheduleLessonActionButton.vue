<script setup lang="ts">
import { CalendarClock, UserRoundX } from '@lucide/vue';
import { getManagerScheduleLessonAction } from '~/utils/lessons/managerLessonEditability';
import type { ScheduleLessonItem } from '~/types/schedule/schedule';
import {
    displayPrimaryLine,
    isoToHm,
} from '~/utils/schedule/managerScheduleCalendarUtils';

const props = defineProps<{ lesson: ScheduleLessonItem; compact?: boolean }>();
const emit = defineEmits<{
    select: [lesson: ScheduleLessonItem, trigger: HTMLElement];
}>();
const noShow = computed(
    () => getManagerScheduleLessonAction(props.lesson) === 'no-show',
);
const actionLabel = computed(() =>
    noShow.value ? 'Potwierdź nieobecność' : 'Przenieś jazdę',
);
const label = computed(
    () =>
        `${actionLabel.value} · ${displayPrimaryLine(props.lesson, 'student')} · ${isoToHm(props.lesson.startTime)}–${isoToHm(props.lesson.endTime)}`,
);
</script>

<template>
    <button
        type="button"
        :aria-label="label"
        :title="label"
        class="bg-background text-primary hover:border-primary hover:bg-accent hover:text-accent-foreground focus-visible:ring-ring inline-flex shrink-0 cursor-pointer items-center justify-center gap-1 rounded border px-2 text-xs font-medium focus-visible:ring-2"
        :class="compact ? 'size-7 p-0' : 'min-h-9'"
        @click="emit('select', lesson, $event.currentTarget as HTMLElement)"
    >
        <component
            :is="noShow ? UserRoundX : CalendarClock"
            class="size-3.5"
            aria-hidden="true"
        />
        <span v-if="!compact">{{ noShow ? 'Nieobecność' : 'Przenieś' }}</span>
    </button>
</template>
