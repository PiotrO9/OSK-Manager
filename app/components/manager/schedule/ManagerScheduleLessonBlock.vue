<script setup lang="ts">
import { BookOpen } from '@lucide/vue';
import { getManagerScheduleLessonAction } from '~/utils/lessons/managerLessonEditability';
import ManagerScheduleVehicleIcon from './ManagerScheduleVehicleIcon.vue';
import type { ScheduleLessonItem } from '~/types/schedule/schedule';
import {
    displayInstructorSubtitle,
    displayPrimaryLine,
    displayVehicle,
    isoToHm,
    isTheoryLessonType,
    lessonBlockClasses,
} from '~/utils/schedule/managerScheduleCalendarUtils';
import {
    instructorEventStatusBadgeVariant,
    labelForInstructorEventStatusRaw,
    normalizeInstructorEventStatus,
} from '~/utils/events/instructorEventStatusDisplay';
import { isScheduleInstructorEvent } from '~/utils/schedule/scheduleInstructorEvent';
import { isInformationalTheoryScheduleBlock } from '~/utils/schedule/managerSchoolScheduleCalendarInteractions';

const props = withDefaults(
    defineProps<{
        lesson: ScheduleLessonItem;
        requestLessonAction?: (
            lesson: ScheduleLessonItem,
            trigger: HTMLElement,
        ) => void;
        topPx: number;
        heightPx: number;
        accessibilityLabel: string;
        interactiveClasses: string;
        isClickable: boolean;
        practicePrimaryLine: 'student' | 'instructor';
        showInstructorSubtitle?: boolean;
    }>(),
    {
        showInstructorSubtitle: true,
        requestLessonAction: undefined,
    },
);

const emit = defineEmits<{
    select: [lesson: ScheduleLessonItem];
    keydown: [event: KeyboardEvent, lesson: ScheduleLessonItem];
}>();

const isInformationalTheory = computed(() =>
    isInformationalTheoryScheduleBlock(props.lesson, props.isClickable),
);
</script>

<template>
    <div
        class="schedule-lesson absolute inset-x-1.5 z-0"
        :style="{
            top: `${topPx}px`,
            '--schedule-block-height': `${heightPx}px`,
        }"
    >
        <UiTooltipProvider>
            <UiTooltip :disabled="!isInformationalTheory">
                <UiTooltipTrigger as-child>
                    <div
                        class="schedule-lesson-block box-border overflow-hidden rounded-md border px-2 py-1.5 text-xs leading-tight shadow-sm hover:shadow-lg focus-visible:shadow-lg"
                        :class="[
                            {
                                'pr-8':
                                    requestLessonAction &&
                                    getManagerScheduleLessonAction(lesson),
                            },
                            lessonBlockClasses(lesson.type),
                            interactiveClasses,
                            isInformationalTheory
                                ? 'focus-visible:ring-ring cursor-help focus-visible:ring-2 focus-visible:ring-offset-1 focus-visible:outline-none'
                                : '',
                        ]"
                        :title="
                            isInformationalTheory
                                ? undefined
                                : accessibilityLabel
                        "
                        :role="isClickable ? 'button' : 'group'"
                        :aria-label="accessibilityLabel"
                        :tabindex="
                            isClickable || isInformationalTheory ? 0 : undefined
                        "
                        @click="emit('select', lesson)"
                        @keydown="emit('keydown', $event, lesson)"
                    >
                        <div
                            v-if="isTheoryLessonType(lesson.type)"
                            class="mb-0.5 flex flex-wrap items-center gap-x-1 gap-y-0.5"
                        >
                            <BookOpen
                                class="text-warning-700 size-3 shrink-0"
                                aria-hidden="true"
                            />
                            <UiBadge
                                variant="secondary"
                                class="border-warning-500/40 bg-warning-500/20 text-warning-950 px-1 py-0 text-[11px] font-semibold"
                            >
                                Teoria
                            </UiBadge>
                            <span
                                class="ml-auto max-w-full shrink-0 font-medium tabular-nums"
                            >
                                {{ isoToHm(lesson.startTime) }}-{{
                                    isoToHm(lesson.endTime)
                                }}
                            </span>
                        </div>
                        <span v-else class="mb-0.5 flex items-center gap-1">
                            <ManagerScheduleVehicleIcon
                                class="text-primary-700 size-3 shrink-0"
                                :category-code="lesson.categoryCode"
                            />
                            <span class="font-medium tabular-nums">
                                {{ isoToHm(lesson.startTime) }}-{{
                                    isoToHm(lesson.endTime)
                                }}
                            </span>
                        </span>
                        <span
                            class="block truncate text-xs font-medium"
                            :class="
                                isTheoryLessonType(lesson.type)
                                    ? 'text-warning-950/95'
                                    : ''
                            "
                        >
                            {{
                                displayPrimaryLine(lesson, practicePrimaryLine)
                            }}
                        </span>
                        <span
                            v-if="
                                !isScheduleInstructorEvent(lesson) &&
                                lesson.status === 'NO_SHOW'
                            "
                            class="block text-xs font-medium"
                            >Nieobecność kursanta</span
                        >
                        <span
                            v-if="isScheduleInstructorEvent(lesson)"
                            class="mt-0.5 block"
                        >
                            <UiBadge
                                :variant="
                                    instructorEventStatusBadgeVariant(
                                        normalizeInstructorEventStatus(
                                            lesson.status,
                                        ),
                                    )
                                "
                                class="px-1 py-0 text-[11px] font-medium"
                            >
                                {{
                                    labelForInstructorEventStatusRaw(
                                        lesson.status,
                                    )
                                }}
                            </UiBadge>
                        </span>
                        <span
                            v-if="
                                showInstructorSubtitle &&
                                isTheoryLessonType(lesson.type) &&
                                displayInstructorSubtitle(lesson)
                            "
                            class="text-warning-900 block truncate text-[11px] leading-snug"
                        >
                            {{ displayInstructorSubtitle(lesson) }}
                        </span>
                        <span
                            v-if="
                                !isTheoryLessonType(lesson.type) &&
                                displayVehicle(lesson)
                            "
                            class="block truncate text-[11px] opacity-85"
                        >
                            {{ displayVehicle(lesson) }}
                        </span>
                        <span
                            v-if="
                                showInstructorSubtitle &&
                                !isTheoryLessonType(lesson.type) &&
                                displayInstructorSubtitle(lesson)
                            "
                            class="text-primary-900 block truncate text-[11px] leading-snug"
                        >
                            {{ displayInstructorSubtitle(lesson) }}
                        </span>
                    </div>
                </UiTooltipTrigger>
                <UiTooltipContent
                    v-if="isInformationalTheory"
                    side="top"
                    align="start"
                    class="max-w-72 text-left"
                >
                    {{ accessibilityLabel }}
                </UiTooltipContent>
            </UiTooltip>
        </UiTooltipProvider>
        <ManagerScheduleLessonActionButton
            v-if="requestLessonAction && getManagerScheduleLessonAction(lesson)"
            compact
            :lesson="lesson"
            class="absolute top-0.5 right-0.5"
            @select="requestLessonAction"
        />
    </div>
</template>

<style scoped>
.schedule-lesson-block {
    height: var(--schedule-block-height);
    min-height: var(--schedule-block-height);
}

.schedule-lesson:focus-within {
    z-index: 20;
}

.schedule-lesson:hover {
    z-index: 30;
}

.schedule-lesson:hover .schedule-lesson-block,
.schedule-lesson:focus-within .schedule-lesson-block {
    height: auto;
}

.schedule-lesson:hover .truncate,
.schedule-lesson:focus-within .truncate {
    text-overflow: clip;
    white-space: normal;
    overflow-wrap: anywhere;
}
</style>
