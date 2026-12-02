import { ref, shallowRef, watch, type Ref } from 'vue';
import type { CalendarDate } from '@internationalized/date';
import type { RescheduledLesson } from '~/composables/lessons/useManagerLessonReschedule';
import type { ScheduleLessonItem } from '~/types/schedule/schedule';
import { getManagerScheduleLessonAction } from '~/utils/lessons/managerLessonEditability';
import {
    formatPolishScheduleTime,
    getPolishScheduleDay,
} from '~/utils/date/polishScheduleTime';

interface ScheduleLessonActionOptions {
    schoolId: Readonly<Ref<string>>;
    allowLessonActions: () => boolean;
    formatDay: (date: Date) => string;
    reloadSchedule: () => void;
    showScheduleDate: (date: CalendarDate) => void;
    focusConfirmation: () => void;
}

export function useManagerScheduleLessonActions(
    options: ScheduleLessonActionOptions,
) {
    const rescheduleOpen = ref(false);
    const noShowLesson = shallowRef<ScheduleLessonItem | null>(null);
    const noShowOpen = ref(false);
    const selectedLessonId = ref('');
    const scheduleMessage = ref('');
    let returnFocus: HTMLElement | null = null;

    function openLessonAction(
        lesson: ScheduleLessonItem,
        trigger: HTMLElement,
    ) {
        const action = getManagerScheduleLessonAction(lesson);

        if (!options.allowLessonActions() || !action) return;

        scheduleMessage.value = '';
        returnFocus = trigger;

        if (action === 'no-show') {
            noShowLesson.value = { ...lesson };
            noShowOpen.value = true;
        } else {
            selectedLessonId.value = lesson.id;
            rescheduleOpen.value = true;
        }
    }

    function finishNoShow(outcome: 'confirmed' | 'conflict') {
        if (!noShowOpen.value) return;

        scheduleMessage.value =
            outcome === 'confirmed'
                ? 'Potwierdzono nieobecność kursanta.'
                : 'Dane jazdy uległy zmianie. Sprawdź jej aktualny stan w harmonogramie.';
        noShowOpen.value = false;

        options.reloadSchedule();
    }

    function restoreLessonFocus() {
        if (scheduleMessage.value) options.focusConfirmation();
        else if (returnFocus?.isConnected) returnFocus.focus();

        returnFocus = null;
        selectedLessonId.value = '';
        noShowLesson.value = null;
    }

    function recordReschedule(result: RescheduledLesson) {
        if (!rescheduleOpen.value) return;

        const start = new Date(result.startTime);
        const end = new Date(result.endTime);
        const date = getPolishScheduleDay(start);

        scheduleMessage.value = `Przeniesiono jazdę na ${options.formatDay(start)}, ${formatPolishScheduleTime(start)}–${formatPolishScheduleTime(end)}.`;
        rescheduleOpen.value = false;

        options.showScheduleDate(date);
    }

    watch(options.schoolId, () => {
        returnFocus = null;
        noShowOpen.value = false;
        rescheduleOpen.value = false;
        scheduleMessage.value = '';
    });

    return {
        rescheduleOpen,
        noShowLesson,
        noShowOpen,
        selectedLessonId,
        scheduleMessage,
        openLessonAction,
        finishNoShow,
        restoreLessonFocus,
        recordReschedule,
    };
}
