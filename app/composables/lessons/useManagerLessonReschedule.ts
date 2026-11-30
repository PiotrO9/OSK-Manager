import { computed, onScopeDispose, shallowRef, watch } from 'vue';
import { useManagerLessonsApi } from './useManagerLessonsApi';
import { useScheduleAvailabilityOptions } from '~/composables/schedule/useScheduleAvailabilityOptions';
import { useScheduleAvailabilityCheck } from '~/composables/schedule/useScheduleAvailabilityCheck';
import type { ManagerLessonDetail } from '~/types/lessons/managerLesson';
import { getApiErrorStatusCode } from '~/utils/api/apiEnvelope';
import { managerLessonEditErrorMessage } from '~/utils/lessons/managerLessonEditErrorMessage';
import { managerLessonNoHoursMessage } from '~/utils/lessons/managerLessonAvailabilityMessage';
import {
    exactRescheduleTimes,
    suggestRescheduleTimes,
    type RescheduleTime,
} from '~/utils/lessons/lessonRescheduleTimes';
import {
    getPolishScheduleDay,
    formatPolishScheduleTime,
} from '~/utils/date/polishScheduleTime';

export interface RescheduledLesson {
    lessonId: string;
    oldStartTime: string;
    oldEndTime: string;
    startTime: string;
    endTime: string;
}

function samePeriod(
    a: { startTime: string; endTime: string },
    b: { startTime: string; endTime: string },
) {
    return (
        Date.parse(a.startTime) === Date.parse(b.startTime) &&
        Date.parse(a.endTime) === Date.parse(b.endTime)
    );
}

function canMove(lesson: ManagerLessonDetail) {
    return (
        lesson.lessonType === 'PRACTICE' &&
        lesson.status === 'SCHEDULED' &&
        !!lesson.vehicleId &&
        Date.parse(lesson.startTime) > Date.now()
    );
}

export function useManagerLessonReschedule(
    getId: () => string | null,
    onMoved: (result: RescheduledLesson) => void,
) {
    const api = useManagerLessonsApi();
    const lesson = shallowRef<ManagerLessonDetail | null>(null);
    const day = shallowRef('');
    const selectedStart = shallowRef('');
    const expanded = shallowRef(false);
    const loading = shallowRef(false);
    const saving = shallowRef(false);
    const message = shallowRef('');
    const pendingRead = shallowRef<{
        time: RescheduleTime;
        conflict: boolean;
    } | null>(null);
    let sequence = 0;

    async function load() {
        const id = getId();
        const current = ++sequence;

        lesson.value = null;
        day.value = '';
        selectedStart.value = '';
        expanded.value = false;
        message.value = '';
        pendingRead.value = null;
        saving.value = false;
        loading.value = !!id;

        if (!id) return;

        try {
            const detail = await api.fetchLesson(id);

            if (sequence !== current) return;

            lesson.value = detail;
            day.value = getPolishScheduleDay(
                new Date(detail.startTime),
            ).toString();
        } catch (error) {
            if (sequence === current)
                message.value = managerLessonEditErrorMessage(
                    error,
                    'Nie udało się pobrać danych jazdy.',
                );
        } finally {
            if (sequence === current) loading.value = false;
        }
    }

    watch(getId, load, { immediate: true, flush: 'sync' });
    onScopeDispose(() => {
        sequence++;
    });

    const editable = computed(() => !!lesson.value && canMove(lesson.value));
    const candidate = computed(() => {
        const item = lesson.value;

        return editable.value && item?.vehicleId && day.value
            ? {
                  intent: 'lesson_edit' as const,
                  lessonId: item.id,
                  vehicleId: item.vehicleId,
                  instructorId: item.instructorId,
                  date: day.value,
                  keepDuration: true as const,
              }
            : null;
    });
    const options = useScheduleAvailabilityOptions({ candidate });
    const times = computed(() =>
        lesson.value
            ? exactRescheduleTimes(
                  day.value,
                  options.result.value?.options ?? [],
                  lesson.value.startTime,
                  lesson.value.endTime,
              )
            : [],
    );
    const displayedTimes = computed(() =>
        expanded.value || !lesson.value
            ? times.value
            : suggestRescheduleTimes(
                  times.value,
                  formatPolishScheduleTime(new Date(lesson.value.startTime)),
              ),
    );
    const selected = computed(() =>
        times.value.find((t) => t.start === selectedStart.value),
    );
    const check = useScheduleAvailabilityCheck({
        auto: false,
        candidate: computed(() => {
            const params = candidate.value;
            const time = selected.value;

            if (!params || !time) return null;

            return {
                intent: params.intent,
                lessonId: params.lessonId,
                instructorId: params.instructorId,
                vehicleId: params.vehicleId,
                date: params.date,
                startTime: time.start,
                endTime: time.end,
            };
        }),
    });
    const emptyMessage = computed(() => {
        const reason = options.result.value?.emptyReason;

        if (reason === 'DURATION_NOT_ALLOWED')
            return 'Czas trwania tej jazdy nie mieści się w aktualnych limitach szkoły.';

        if (reason === 'VEHICLE_UNAVAILABLE')
            return 'Pojazd przypisany do jazdy jest niedostępny. Wybierz inny dzień.';

        return reason
            ? managerLessonNoHoursMessage(reason)
            : 'Brak wolnego terminu o tej długości. Wybierz inny dzień.';
    });

    function chooseDay(date: string) {
        if (date === day.value || saving.value || pendingRead.value) return;

        selectedStart.value = '';
        expanded.value = false;
        message.value = '';
        day.value = date;
    }

    function finish(item: ManagerLessonDetail, time: RescheduleTime) {
        onMoved({
            lessonId: item.id,
            oldStartTime: item.startTime,
            oldEndTime: item.endTime,
            startTime: time.startTime,
            endTime: time.endTime,
        });
    }

    async function verifyWrite(
        item: ManagerLessonDetail,
        time: RescheduleTime,
        conflict: boolean,
    ) {
        const current = sequence;

        try {
            const fresh = await api.fetchLesson(item.id);

            if (current !== sequence) return;

            pendingRead.value = null;
            const sameResources =
                fresh.vehicleId === item.vehicleId &&
                fresh.instructorId === item.instructorId &&
                fresh.studentId === item.studentId &&
                fresh.courseId === item.courseId;

            if (
                !conflict &&
                sameResources &&
                fresh.status === 'SCHEDULED' &&
                samePeriod(fresh, time)
            ) {
                finish(item, time);

                return;
            }

            const changed =
                !sameResources ||
                !samePeriod(item, fresh) ||
                fresh.status !== item.status;

            selectedStart.value = '';

            if (changed)
                day.value = getPolishScheduleDay(
                    new Date(fresh.startTime),
                ).toString();

            lesson.value = fresh;
            message.value = changed
                ? 'Dane jazdy zmieniły się. Sprawdź aktualny termin i wybierz godzinę ponownie.'
                : conflict
                  ? 'Termin jest już niedostępny. Wybierz inną godzinę.'
                  : 'Sprawdzono jazdę. Nadal ma poprzedni termin.';
            await options.reload();
        } catch {
            if (current !== sequence) return;

            pendingRead.value = { time, conflict };
            message.value =
                'Nie udało się potwierdzić aktualnego terminu. Sprawdź stan jazdy ponownie.';
        }
    }

    async function save() {
        const item = lesson.value;
        const time = selected.value;

        if (!item || !time || saving.value || pendingRead.value) return;

        if (!canMove(item)) {
            await load();

            return;
        }

        const current = sequence;

        saving.value = true;
        message.value = '';

        try {
            const status = await check.recheck();

            if (current !== sequence) return;

            if (status !== 'available') {
                message.value =
                    status === 'unavailable'
                        ? check.message.value
                        : 'Nie udało się sprawdzić terminu. Spróbuj ponownie.';

                if (status === 'unavailable') {
                    selectedStart.value = '';
                    await options.reload();
                }

                return;
            }

            try {
                await api.updateLesson(item.id, {
                    startTime: time.startTime,
                    endTime: time.endTime,
                    expectedLessonState: {
                        startTime: item.startTime,
                        endTime: item.endTime,
                        vehicleId: item.vehicleId,
                        instructorId: item.instructorId,
                    },
                });
            } catch (error) {
                if (current !== sequence) return;

                const code = getApiErrorStatusCode(error);

                if (!code || code === 408 || code === 409 || code >= 500)
                    await verifyWrite(item, time, code === 409);
                else
                    message.value = managerLessonEditErrorMessage(
                        error,
                        'Nie udało się przenieść jazdy. Sprawdź jej aktualne dane.',
                    );

                return;
            }

            if (current === sequence) finish(item, time);
        } finally {
            if (current === sequence) saving.value = false;
        }
    }

    async function retryRead() {
        const item = lesson.value;
        const pending = pendingRead.value;

        if (!item || !pending || saving.value) return;

        const current = sequence;

        saving.value = true;

        try {
            await verifyWrite(item, pending.time, pending.conflict);
        } finally {
            if (current === sequence) saving.value = false;
        }
    }

    return {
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
        optionsStatus: options.status,
        emptyMessage,
        durationOutsidePolicy: computed(
            () => options.result.value?.emptyReason === 'DURATION_NOT_ALLOWED',
        ),
        reloadOptions: options.reload,
        load,
        chooseDay,
        save,
        retryRead,
    };
}
