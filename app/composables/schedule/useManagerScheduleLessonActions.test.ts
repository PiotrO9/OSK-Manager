import { nextTick, ref } from 'vue';
import { afterEach, expect, it, vi } from 'vitest';
import { useManagerScheduleLessonActions } from './useManagerScheduleLessonActions';

afterEach(() => vi.useRealTimers());

it.each([
    ['no-show', '2026-12-01'],
    ['reschedule', '2026-12-03'],
] as const)(
    'closes the %s dialog on a school change and ignores its late result',
    async (action, day) => {
        vi.useFakeTimers({ now: new Date('2026-12-02T12:00:00Z') });
        const schoolId = ref('first');
        const reloadSchedule = vi.fn();
        const showScheduleDate = vi.fn();
        const focusConfirmation = vi.fn();
        const trigger = { isConnected: true, focus: vi.fn() };
        const actions = useManagerScheduleLessonActions({
            schoolId,
            allowLessonActions: () => true,
            formatDay: String,
            reloadSchedule,
            showScheduleDate,
            focusConfirmation,
        });
        const lesson = {
            id: 'lesson',
            type: 'PRACTICE',
            status: 'SCHEDULED',
            startTime: `${day}T09:00:00Z`,
            endTime: `${day}T10:00:00Z`,
        };

        actions.openLessonAction(lesson, trigger as unknown as HTMLElement);
        expect(actions.noShowOpen.value).toBe(action === 'no-show');
        expect(actions.rescheduleOpen.value).toBe(action === 'reschedule');
        schoolId.value = 'second';
        await nextTick();
        expect(actions.noShowOpen.value).toBe(false);
        expect(actions.rescheduleOpen.value).toBe(false);

        if (action === 'no-show') actions.finishNoShow('confirmed');
        else
            actions.recordReschedule({
                lessonId: lesson.id,
                oldStartTime: lesson.startTime,
                oldEndTime: lesson.endTime,
                startTime: '2026-12-10T09:00:00Z',
                endTime: '2026-12-10T10:00:00Z',
            });

        actions.restoreLessonFocus();
        expect(actions.scheduleMessage.value).toBe('');
        expect(reloadSchedule).not.toHaveBeenCalled();
        expect(showScheduleDate).not.toHaveBeenCalled();
        expect(focusConfirmation).not.toHaveBeenCalled();
        expect(trigger.focus).not.toHaveBeenCalled();
    },
);
