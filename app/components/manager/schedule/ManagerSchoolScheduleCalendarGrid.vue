<script setup lang="ts">
import type { ScheduleLessonItem } from '~/types/schedule/schedule';
import type {
    ManagerSchoolScheduleCalendarBlockActions,
    ManagerSchoolScheduleCalendarGridLayout,
    ManagerSchoolScheduleCalendarGridState,
} from '~/types/schedule/managerSchoolScheduleCalendarComponents';
import type { ScheduleSameStartGroup } from '~/utils/schedule/managerScheduleSameStartGroups';

const props = defineProps<{
    blockActions: ManagerSchoolScheduleCalendarBlockActions;
    compact?: boolean;
    groupSameStart?: boolean;
    layout: ManagerSchoolScheduleCalendarGridLayout;
    state: ManagerSchoolScheduleCalendarGridState;
}>();

const emit = defineEmits<{
    blockKeydown: [event: KeyboardEvent, lesson: ScheduleLessonItem];
    blockSelect: [lesson: ScheduleLessonItem];
}>();

const selectedGroup = shallowRef<ScheduleSameStartGroup | null>(null);

watch(
    () => props.state.weekRangeLabel,
    () => {
        selectedGroup.value = null;
    },
);

let groupTrigger: HTMLElement | null = null;
let pendingLesson: ScheduleLessonItem | null = null;

function openGroup(group: ScheduleSameStartGroup, trigger: HTMLElement) {
    groupTrigger = trigger;
    selectedGroup.value = group;
}

function requestGroupLessonAction(lesson: ScheduleLessonItem) {
    pendingLesson = lesson;
    selectedGroup.value = null;
}

function onGroupClosed(event: Event) {
    if (
        pendingLesson &&
        groupTrigger &&
        props.blockActions.requestLessonAction
    ) {
        event.preventDefault();
        props.blockActions.requestLessonAction(pendingLesson, groupTrigger);
    }

    pendingLesson = null;
    groupTrigger = null;
}

function selectGroupLesson(lesson: ScheduleLessonItem): void {
    selectedGroup.value = null;
    emit('blockSelect', lesson);
}

function emitBlockKeydown(
    event: KeyboardEvent,
    lesson: ScheduleLessonItem,
): void {
    emit('blockKeydown', event, lesson);
}
</script>

<template>
    <div class="border-border relative overflow-x-auto rounded-2xl border">
        <div class="sr-only" role="status">
            <span
                >Oś godzin: {{ state.baseHour }}:00–{{ state.endHour }}:00</span
            >
            <span
                v-if="state.eventEditEnabled"
                class="text-foreground border-border border-l pl-2"
            >
                Blok czasu lub jazda praktyczna: kliknij lub Enter, aby
                edytować.
            </span>
            <span
                class="border-border flex flex-wrap items-center gap-2 border-l pl-2"
                aria-hidden="true"
            >
                <span class="inline-flex items-center gap-1">
                    <span
                        class="border-primary-600/80 bg-primary-500/30 inline-block size-2.5 shrink-0 rounded-sm border"
                    />
                    <span>jazda</span>
                </span>
                <span class="inline-flex items-center gap-1">
                    <span
                        class="border-warning-600/80 bg-warning-500/30 inline-block size-2.5 shrink-0 rounded-sm border"
                    />
                    <span>teoria</span>
                </span>
            </span>
            <UiBadge v-if="state.displayLoading" variant="secondary">
                Ładowanie…
            </UiBadge>
            <UiBadge
                v-else-if="
                    !state.displayError &&
                    state.scheduleItemsCount !== undefined
                "
                variant="outline"
            >
                {{ state.scheduleCountBadgeLabel }}:
                {{ state.scheduleItemsCount }}
            </UiBadge>
        </div>

        <div
            :class="
                compact ? 'relative min-w-[560px]' : 'relative min-w-[720px]'
            "
        >
            <div
                v-if="state.displayLoading"
                class="bg-background/80 absolute inset-0 z-10 flex items-center justify-center backdrop-blur-[1px]"
                role="status"
                aria-live="polite"
            >
                <div class="flex w-full max-w-md flex-col gap-2 p-4">
                    <UiSkeleton class="h-8 w-full" />
                    <UiSkeleton class="h-32 w-full" />
                    <UiSkeleton class="h-32 w-full" />
                </div>
            </div>

            <div
                class="flex"
                role="grid"
                :aria-label="`Harmonogram lekcji, ${state.weekRangeLabel}`"
            >
                <WeekCalendarHourGutter
                    :hour-labels="layout.hourLabels"
                    :grid-height-px="layout.gridHeightPx"
                />

                <div class="grid min-w-0 flex-1 grid-cols-7">
                    <ManagerSchoolScheduleCalendarDayColumn
                        v-for="day in state.weekDays"
                        :key="day.dateStr"
                        :block-actions="blockActions"
                        :base-hour="state.baseHour"
                        :day="day"
                        :display-error="state.displayError"
                        :display-loading="state.displayLoading"
                        :empty-day-message="state.emptyDayMessage"
                        :grid-height-px="layout.gridHeightPx"
                        :lesson-block-height-px="layout.lessonBlockHeightPx"
                        :lesson-block-top-px="layout.lessonBlockTopPx"
                        :lessons="layout.lessonsForDate(day.dateStr)"
                        :group-same-start="props.groupSameStart ?? false"
                        :practice-primary-line="state.practicePrimaryLine"
                        :show-instructor-subtitle="state.showInstructorSubtitle"
                        @block-select="emit('blockSelect', $event)"
                        @block-keydown="emitBlockKeydown"
                        @group-select="openGroup"
                    />
                </div>
            </div>
        </div>

        <ManagerScheduleSameStartDialog
            v-if="props.groupSameStart"
            :group="selectedGroup"
            :block-actions="blockActions"
            :practice-primary-line="state.practicePrimaryLine"
            @close="selectedGroup = null"
            @select="selectGroupLesson"
            @lesson-action="requestGroupLessonAction"
            @closed="onGroupClosed"
        />
    </div>
</template>
