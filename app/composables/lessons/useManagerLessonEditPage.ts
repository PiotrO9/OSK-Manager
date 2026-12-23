import { useManagerLessonCancellation } from './useManagerLessonCancellation';
import { appPaths } from '~~/shared/routing/appPaths';
import { managerLessonEditErrorMessage } from '~/utils/lessons/managerLessonEditErrorMessage';
import { buildEventsDayReturnRoute } from '~/utils/events/eventsDayNavigation';
import { getLocalTimeZone, today } from '@internationalized/date';
import { dateValueToIsoDateString } from '~/utils/date/weeklyCalendarDates';
import { getApiErrorStatusCode } from '~/utils/api/apiEnvelope';
import type {
    AssignedCourseInstructor,
    ManagerLessonDetail,
} from '~/types/lessons/managerLesson';
import { isManagerLessonEditable } from '~/utils/lessons/managerLessonEditability';
import { mergeManagerLessonAfterUpdate } from '~/utils/lessons/managerLessonsApi';
import {
    getManagerLessonStatusLabel,
    getManagerLessonStatusTone,
} from '~/utils/lessons/managerLessonEditPresentation';

const FORM_ID = 'manager-lesson-edit-form';

export function useManagerLessonEditPage() {
    const route = useRoute();
    const scheduleSchoolId = useManagerScheduleSchoolSelection();
    const { addToast } = useAppToast();
    const {
        fetchLesson,
        updateLesson,
        cancelLesson,
        isFetchLoading,
        isUpdateLoading,
        isCancelLoading,
    } = useManagerLessonsApi();
    const { fetchList: fetchVehiclesList, fetchVehicleById } = useVehiclesApi();
    const { fetchList: fetchInstructorsList } = useInstructorsApi();

    const workingWeekdays = ref<number[] | undefined>();
    const dayOffDates = ref<string[]>([]);
    const workingExceptionDates = ref<string[]>([]);
    let availabilityDaysSequence = 0;

    function getLessonIdFromRoute(): string {
        const raw = route.params.id;

        if (typeof raw === 'string') {
            return raw.trim();
        }

        if (Array.isArray(raw)) {
            return String(raw[0] ?? '').trim();
        }

        return '';
    }

    const loadedLesson = ref<ManagerLessonDetail | null>(null);
    const lessonId = computed(getLessonIdFromRoute);
    const schoolId = computed(() => loadedLesson.value?.schoolId?.trim() ?? '');

    usePageMeta({
        title: () => 'Edycja jazdy praktycznej',
        description: () => 'Zmień termin, pojazd lub instruktora lekcji.',
    });

    const assignedCourseInstructor = ref<AssignedCourseInstructor | null>(null);
    const loadError = ref<string | null>(null);
    const notFound = ref(false);
    const isNotEditable = ref(false);
    const submittingLesson = ref<string | null>(null);
    const isSaving = computed(
        () =>
            isUpdateLoading.value || submittingLesson.value === lessonId.value,
    );
    const {
        formStartLocal,
        formEndLocal,
        formVehicleId,
        formInstructorId,
        formError,
        isFormDirty,
        isFormComplete,
        applyPrefill,
        buildPatchPayload,
        lessonAvailabilityStatus,
        lessonAvailabilityMessage,
        availableVehicleIds,
        recheckLessonAvailability,
    } = useManagerLessonEditForm(loadedLesson);

    const {
        vehiclesError,
        isVehiclesLoading,
        instructorsError,
        instructorOptionsError,
        hasAvailableInstructors,
        isInstructorsLoading,
        studentDisplayName,
        instructorsForSelect,
        vehiclesForSelect,
        instructorSelectLabel,
        clearFallbacks,
        loadLessonReferences,
        loadVehicles,
        loadInstructors,
    } = useManagerLessonEditReferences({
        schoolId,
        loadedLesson,
        formInstructorId,
        formStartLocal,
        formEndLocal,
        formVehicleId,
        fetchVehiclesList,
        fetchVehicleById,
        fetchInstructorsList,
    });

    let loadSequence = 0;

    function trackLessonOpening(id: string): () => boolean {
        const requestSequence = loadSequence;

        return () =>
            requestSequence === loadSequence && loadedLesson.value?.id === id;
    }

    const {
        isCancelDialogOpen,
        cancelError,
        canCancelLesson,
        cancelLessonLabel,
        handleRequestCancelLesson,
        handleConfirmCancelLesson,
    } = useManagerLessonCancellation({
        loadedLesson,
        isSaving,
        isCancelLoading,
        studentDisplayName,
        trackLessonOpening,
        fetchLesson,
        cancelLesson,
        addToast,
        navigateTo,
    });

    const scheduleBackHref = computed(() => {
        const eventsDayRoute = buildEventsDayReturnRoute(
            route.query.from,
            route.query.date,
            schoolId.value,
        );

        if (eventsDayRoute) {
            return eventsDayRoute;
        }

        return appPaths.managerSchedule();
    });

    const lessonStatusLabel = computed(() =>
        getManagerLessonStatusLabel(loadedLesson.value?.status),
    );
    const lessonStatusTone = computed(() =>
        getManagerLessonStatusTone(loadedLesson.value?.status),
    );
    const nowMs = ref(Date.now());
    let clockId: ReturnType<typeof setInterval> | null = null;

    onMounted(() => {
        clockId = setInterval(() => {
            nowMs.value = Date.now();
        }, 1000);
    });
    onUnmounted(() => {
        loadSequence++;

        if (clockId !== null) clearInterval(clockId);
    });
    const canChangeInstructor = computed(
        () =>
            loadedLesson.value?.status === 'SCHEDULED' &&
            new Date(loadedLesson.value.startTime).getTime() > nowMs.value,
    );

    watch(
        [formInstructorId, () => loadedLesson.value?.bookingMaxDaysAhead],
        async () => {
            const requestSequence = ++availabilityDaysSequence;
            const instructorId = formInstructorId.value.trim();

            workingWeekdays.value = undefined;
            dayOffDates.value = [];
            workingExceptionDates.value = [];

            if (!instructorId) return;

            const base = `/api/instructors/${encodeURIComponent(instructorId)}/availability`;
            const from = dateValueToIsoDateString(today(getLocalTimeZone()));
            const to = dateValueToIsoDateString(
                today(getLocalTimeZone()).add({
                    days: loadedLesson.value?.bookingMaxDaysAhead ?? 30,
                }),
            );

            try {
                const [weekly, exceptions] = await Promise.all([
                    requestBffData<{ dayOfWeek: number }[]>(
                        'GET',
                        `${base}/weekly`,
                        {
                            fallbackMessage:
                                'Nie udało się pobrać grafiku instruktora.',
                            normalize: (raw) =>
                                (raw as { weekly?: { dayOfWeek: number }[] })
                                    ?.weekly ?? [],
                        },
                    ),
                    requestBffData<{ date: string; isDayOff: boolean }[]>(
                        'GET',
                        `${base}/exceptions?from=${from}&to=${to}`,
                        {
                            fallbackMessage:
                                'Nie udało się pobrać wyjątków grafiku.',
                            normalize: (raw) =>
                                (
                                    raw as {
                                        exceptions?: {
                                            date: string;
                                            isDayOff: boolean;
                                        }[];
                                    }
                                )?.exceptions ?? [],
                        },
                    ),
                ]);

                if (requestSequence !== availabilityDaysSequence) return;

                workingWeekdays.value = weekly.map((entry) => entry.dayOfWeek);
                dayOffDates.value = exceptions
                    .filter((entry) => entry.isDayOff)
                    .map((entry) => entry.date);
                workingExceptionDates.value = exceptions
                    .filter((entry) => !entry.isDayOff)
                    .map((entry) => entry.date);
            } catch {
                // Gdy grafik nie jest dostępny, walidacja API nadal sprawdza termin.
            }
        },
        { immediate: true },
    );

    async function leaveEditor(lesson: ManagerLessonDetail) {
        loadedLesson.value = null;
        isNotEditable.value = true;
        addToast({
            title:
                lesson.status === 'CANCELLED'
                    ? 'Jazda została odwołana'
                    : 'Nie można edytować tej jazdy',
            description: 'Nie można już zmienić jej terminu.',
            variant: 'info',
        });
        await navigateTo(
            buildEventsDayReturnRoute(
                route.query.from,
                route.query.date,
                lesson.schoolId ?? '',
            ) ?? appPaths.managerSchedule(),
            { replace: true },
        );
    }

    async function checkEditability(id: string, isCurrent: () => boolean) {
        const lesson = await fetchLesson(id).catch(() => null);

        if (!isCurrent()) return false;

        if (!lesson || isManagerLessonEditable(lesson.status, lesson.endTime))
            return true;

        await leaveEditor(lesson);

        return false;
    }

    async function loadLesson(): Promise<void> {
        const id = lessonId.value;
        const requestSequence = ++loadSequence;

        isCancelDialogOpen.value = false;
        cancelError.value = null;
        formError.value = null;

        if (!id) {
            loadedLesson.value = null;
            loadError.value = 'Brak identyfikatora lekcji.';
            notFound.value = false;

            return;
        }

        loadError.value = null;
        notFound.value = false;
        isNotEditable.value = false;
        loadedLesson.value = null;
        assignedCourseInstructor.value = null;

        try {
            const lesson = await fetchLesson(id);

            if (requestSequence !== loadSequence) {
                return;
            }

            if (lesson.schoolId) scheduleSchoolId.value = lesson.schoolId;

            if (!isManagerLessonEditable(lesson.status, lesson.endTime)) {
                await leaveEditor(lesson);

                return;
            }

            assignedCourseInstructor.value =
                lesson.assignedCourseInstructor ?? null;
            loadedLesson.value = lesson;
            clearFallbacks();
            applyPrefill(lesson);
            loadLessonReferences(lesson);
        } catch (err: unknown) {
            if (requestSequence !== loadSequence) {
                return;
            }

            loadedLesson.value = null;

            const status = getApiErrorStatusCode(err);

            if (status === 404) {
                notFound.value = true;
                loadError.value = null;
            } else {
                notFound.value = false;
                loadError.value = managerLessonEditErrorMessage(
                    err,
                    'Nie udało się wczytać lekcji.',
                );
            }
        }
    }

    watch(lessonId, () => void loadLesson(), {
        immediate: true,
        flush: 'sync',
    });
    watch(
        schoolId,
        () => {
            void loadVehicles();
            void loadInstructors();
        },
        { immediate: true },
    );

    function handleBack(): void {
        void navigateTo(scheduleBackHref.value);
    }

    async function handleSubmit(): Promise<void> {
        if (isNotEditable.value || isCancelLoading.value || isSaving.value)
            return;

        formError.value = null;

        if (
            loadedLesson.value &&
            !isManagerLessonEditable(
                loadedLesson.value.status,
                loadedLesson.value.endTime,
            )
        ) {
            formError.value = 'Zakończonej jazdy nie można już edytować.';

            return;
        }

        if (!isFormDirty.value) {
            return;
        }

        const id = lessonId.value;

        if (!id) {
            formError.value = 'Brak identyfikatora lekcji.';

            return;
        }

        const result = buildPatchPayload();

        if (!result.ok) {
            formError.value = result.error;

            return;
        }

        if (
            (result.payload.instructorId ||
                result.payload.startTime ||
                result.payload.endTime) &&
            loadedLesson.value &&
            Date.parse(loadedLesson.value.startTime) <= Date.now()
        ) {
            formError.value =
                'Jazda już się rozpoczęła. Nie można zmienić jej terminu ani instruktora.';

            return;
        }

        if (Object.keys(result.payload).length === 0) {
            return;
        }

        if (loadedLesson.value) {
            result.payload.expectedLessonState = {
                instructorId: loadedLesson.value.instructorId,
                startTime: loadedLesson.value.startTime,
                endTime: loadedLesson.value.endTime,
                vehicleId: loadedLesson.value.vehicleId,
            };
        }

        const isCurrent = trackLessonOpening(id);

        submittingLesson.value = id;

        try {
            const availabilityStatus = await recheckLessonAvailability();

            if (!isCurrent() || availabilityStatus === 'unavailable') return;

            if (
                availabilityStatus === 'error' &&
                !(await checkEditability(id, isCurrent))
            )
                return;

            const updated = await updateLesson(id, result.payload);

            if (!isCurrent()) return;

            const lesson = loadedLesson.value
                ? mergeManagerLessonAfterUpdate(loadedLesson.value, updated)
                : updated;

            loadedLesson.value = lesson;
            clearFallbacks();
            applyPrefill(updated);
            loadLessonReferences(lesson);

            addToast({
                title: 'Zapisano lekcję',
                description: 'Zmiany zostały zapisane.',
                variant: 'success',
            });
        } catch (err: unknown) {
            if (!isCurrent()) return;

            if (
                getApiErrorStatusCode(err) === 400 &&
                !(await checkEditability(id, isCurrent))
            )
                return;

            formError.value = managerLessonEditErrorMessage(
                err,
                'Nie udało się zapisać lekcji.',
            );
        } finally {
            if (submittingLesson.value === id) submittingLesson.value = null;
        }
    }

    return {
        FORM_ID,
        loadedLesson,
        assignedCourseInstructor,
        workingWeekdays,
        dayOffDates,
        workingExceptionDates,
        loadError,
        notFound,
        isNotEditable,
        formStartLocal,
        formEndLocal,
        formVehicleId,
        formInstructorId,
        formError,
        vehiclesError,
        isVehiclesLoading,
        instructorsError,
        instructorOptionsError,
        hasAvailableInstructors,
        canChangeInstructor,
        isInstructorsLoading,
        studentDisplayName,
        isSaving,
        isCancelLoading,
        isCancelDialogOpen,
        cancelError,
        canCancelLesson,
        cancelLessonLabel,
        isFetchLoading,
        schoolId,
        lessonStatusLabel,
        lessonStatusTone,
        instructorsForSelect,
        vehiclesForSelect,
        instructorSelectLabel,
        scheduleBackHref,
        isFormDirty,
        isFormComplete,
        lessonAvailabilityStatus,
        lessonAvailabilityMessage,
        availableVehicleIds,
        loadLesson,
        handleBack,
        handleRequestCancelLesson,
        handleConfirmCancelLesson,
        handleSubmit,
    };
}
