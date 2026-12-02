import { vehicleSupportsCourseType } from '~/utils/vehicles/courseCompatibility';
import type { Ref } from 'vue';
import type { CourseListItem } from '~/types/courses/course';
import type { InstructorListItem } from '~/types/instructors/instructor';
import type {
    LessonBookingPeriod,
    LessonBookingInstructorOption,
    LessonBookingSlotContext,
} from '~/types/lessons/lessonBooking';
import type { Vehicle } from '~/types/vehicles/vehicle';
import type { LessonCreateAvailabilityRequest } from '~/types/schedule/scheduleAvailability';
import { getApiFetchErrorMessage } from '~/utils/api/apiFetchErrorMessage';
import { useManagerLessonBookingStudents } from './useManagerLessonBookingStudents';
import { useManagerLessonBookingInstructors } from './useManagerLessonBookingInstructors';
import {
    buildManagerLessonBookingSubmitBody,
    formatManagerLessonBookingSlotWhenLabel,
    readManagerLessonBookingFetchStatusCode,
} from '~/utils/lessons/managerLessonBookingDialog';

interface UseManagerLessonBookingDialogOptions {
    open: Ref<boolean>;
    slotCtx: Readonly<Ref<LessonBookingSlotContext | null>>;
    schoolCourses: Readonly<Ref<readonly CourseListItem[]>>;
    emitBooked: (period: LessonBookingPeriod) => void;
    emitUnavailable?: () => void;
    emitUncertain?: () => void;
}

export function useManagerLessonBookingDialog(
    options: UseManagerLessonBookingDialogOptions,
) {
    const { addToast } = useAppToast();
    const {
        loadModalData,
        fetchBookingOptions,
        createLesson,
        isLoadingModalData,
        isCreating: isPosting,
        modalError: loadModalError,
    } = useLessonBookingApi();
    const isSubmitting = ref(false);
    const isCreating = computed(() => isSubmitting.value || isPosting.value);
    const { fetchList: fetchInstructorsList } = useInstructorsApi();

    const studentSelection = useManagerLessonBookingStudents({
        open: options.open,
        slotCtx: options.slotCtx,
        fetchBookingOptions,
    });
    const {
        students,
        studentSearch,
        studentPage,
        studentTotalPages,
        isLoadingStudents,
        studentsError,
        selectedStudentUserId,
        selectedCourseId,
        filteredCourses,
        selectedCourse,
        loadMoreStudents,
    } = studentSelection;
    const vehicles = ref<Vehicle[]>([]);
    const availableVehicleIds = ref<string[]>([]);
    const schoolInstructors = ref<InstructorListItem[]>([]);

    const selectedInstructorId = ref('');
    const isInstructorFixed = computed(() =>
        Boolean(options.slotCtx.value?.fixedInstructor),
    );
    const bookingInstructorId = computed(
        () =>
            options.slotCtx.value?.fixedInstructor?.id ??
            selectedInstructorId.value.trim(),
    );
    const selectedVehicleId = ref('');
    const formError = ref<string | null>(null);

    const instructorOptions = useManagerLessonBookingInstructors({
        open: options.open,
        slotCtx: options.slotCtx,
        selectedCourse,
        studentId: selectedStudentUserId,
        vehicleId: selectedVehicleId,
        schoolInstructors,
    });
    const filteredAvailableInstructors = instructorOptions.instructors;
    const defaultInstructorId = computed(
        () =>
            options.schoolCourses.value.find(
                (course) => course.id === selectedCourseId.value,
            )?.instructor?.id ?? '',
    );

    const resolvedInstructor = computed(
        (): LessonBookingInstructorOption | null => {
            if (options.slotCtx.value?.fixedInstructor) {
                return options.slotCtx.value.fixedInstructor;
            }

            const id = selectedInstructorId.value.trim();

            if (!options.slotCtx.value || !id) {
                return null;
            }

            return (
                filteredAvailableInstructors.value.find(
                    (item) => item.id === id,
                ) ?? null
            );
        },
    );

    const instructorLabel = computed(() => {
        const instructor = resolvedInstructor.value;

        if (!instructor) {
            return '—';
        }

        return `${instructor.firstName} ${instructor.lastName}`.trim();
    });

    const slotWhenLabel = computed(() =>
        formatManagerLessonBookingSlotWhenLabel(options.slotCtx.value),
    );

    const categoryVehicles = computed(() =>
        vehicles.value.filter(
            (vehicle) =>
                vehicleSupportsCourseType(
                    vehicle,
                    selectedCourse.value?.courseTypeId,
                ) &&
                vehicle.status === 'ACTIVE' &&
                availableVehicleIds.value.includes(vehicle.id),
        ),
    );

    watch(
        [selectedCourseId, categoryVehicles],
        () => {
            if (
                selectedVehicleId.value &&
                !categoryVehicles.value.some(
                    (vehicle) => vehicle.id === selectedVehicleId.value,
                )
            )
                selectedVehicleId.value = '';
        },
        { flush: 'sync' },
    );

    const availabilityCandidate =
        computed<LessonCreateAvailabilityRequest | null>(() => {
            const ctx = options.slotCtx.value;
            const courseId = selectedCourseId.value.trim();
            const studentId = selectedStudentUserId.value.trim();
            const instructorId = bookingInstructorId.value;
            const vehicleId = selectedVehicleId.value.trim();

            if (
                !options.open.value ||
                !ctx ||
                !courseId ||
                !studentId ||
                !instructorId ||
                !vehicleId
            ) {
                return null;
            }

            return {
                intent: 'lesson_create',
                courseId,
                studentId,
                instructorId,
                vehicleId,
                date: ctx.date,
                startTime: ctx.startTime,
                endTime: ctx.endTime,
            };
        });
    const availability = useScheduleAvailabilityCheck({
        candidate: availabilityCandidate,
    });

    let loadSequence = 0;

    watch(
        [options.open, options.slotCtx],
        async ([isOpen, ctx]) => {
            if (!isOpen || !ctx) {
                loadSequence += 1;
                studentSelection.invalidateRequests();

                return;
            }

            const requestSequence = ++loadSequence;

            const initialStudentsSequence = studentSelection.reset();

            vehicles.value = [];
            availableVehicleIds.value = [];
            schoolInstructors.value = [];
            selectedInstructorId.value = '';
            selectedVehicleId.value = '';
            formError.value = null;

            try {
                const [data, instructorRows] = await Promise.all([
                    loadModalData(ctx),
                    ctx.fixedInstructor
                        ? []
                        : fetchInstructorsList(ctx.schoolId),
                ]);

                if (requestSequence !== loadSequence) {
                    return;
                }

                const targetError = studentSelection.applyInitialStudents(
                    initialStudentsSequence,
                    data.students,
                    data.totalPages ?? 0,
                    ctx.target,
                );

                if (targetError) formError.value = targetError;

                vehicles.value = data.vehicles;
                availableVehicleIds.value = data.availableVehicleIds;
                schoolInstructors.value = instructorRows;
            } catch (err: unknown) {
                if (requestSequence !== loadSequence) return;

                formError.value = getApiFetchErrorMessage(
                    err,
                    'Nie udało się wczytać danych do rezerwacji. Otwórz formularz ponownie.',
                );
            }
        },
        { flush: 'post' },
    );

    watch(
        filteredAvailableInstructors,
        (items) => {
            const selected = selectedInstructorId.value.trim();

            if (selected && items.some((item) => item.id === selected)) {
                return;
            }

            selectedInstructorId.value = '';
        },
        { flush: 'sync' },
    );

    function handleClose(): void {
        options.open.value = false;
    }

    async function handleSubmit(): Promise<void> {
        if (isCreating.value) {
            return;
        }

        formError.value = null;

        const result = buildManagerLessonBookingSubmitBody({
            slotCtx: options.slotCtx.value,
            studentUserId: selectedStudentUserId.value,
            courseId: selectedCourseId.value,
            instructorId: bookingInstructorId.value,
            vehicleId: selectedVehicleId.value,
        });

        if (!result.ok) {
            formError.value = result.error;

            return;
        }

        if (!resolvedInstructor.value) {
            formError.value =
                'Wybierz instruktora z aktualnej listy dostępnych instruktorów.';

            return;
        }

        const planning = Boolean(options.slotCtx.value?.target);
        const submittingSequence = loadSequence;

        isSubmitting.value = true;

        try {
            const availabilityStatus = await availability.recheck();

            if (!options.open.value || loadSequence !== submittingSequence)
                return;

            if (availabilityStatus === 'unavailable') {
                options.emitUnavailable?.();
                formError.value =
                    availability.message.value ||
                    'Wybrany termin jest niedostępny.';

                return;
            }

            try {
                await createLesson(result.body);
            } catch (err) {
                const code = readManagerLessonBookingFetchStatusCode(err);

                if (planning && (!code || code >= 500 || code === 408)) {
                    options.emitUncertain?.();
                    options.open.value = false;

                    return;
                }

                if (code === 409) options.emitUnavailable?.();

                formError.value = getApiFetchErrorMessage(
                    err,
                    code === 409
                        ? 'Slot lub pojazd został już zajęty. Odśwież kalendarz i spróbuj ponownie.'
                        : 'Nie udało się utworzyć rezerwacji.',
                );

                return;
            }

            if (!planning)
                addToast({
                    title: 'Rezerwacja utworzona',
                    description: 'Lekcja została zapisana w systemie.',
                    variant: 'success',
                });

            options.emitBooked({
                startTime: result.body.startTime,
                endTime: result.body.endTime,
            });
            options.open.value = false;
        } finally {
            isSubmitting.value = false;
        }
    }

    return {
        students,
        studentSearch,
        studentPage,
        studentTotalPages,
        isLoadingStudents,
        studentsError,
        loadMoreStudents,
        vehicles: categoryVehicles,
        availableVehicleIds,
        selectedInstructorId,
        isInstructorFixed,
        bookingInstructorId,
        selectedStudentUserId,
        selectedCourseId,
        selectedVehicleId,
        formError,
        isLoadingModalData,
        isCreating,
        loadModalError,
        filteredCourses,
        filteredAvailableInstructors,
        defaultInstructorId,
        instructorOptionsStatus: instructorOptions.status,
        instructorOptionsMessage: instructorOptions.message,
        reloadInstructorOptions: instructorOptions.reload,
        instructorLabel,
        slotWhenLabel,
        lessonAvailabilityStatus: availability.status,
        lessonAvailabilityMessage: availability.message,
        handleClose,
        handleSubmit,
    };
}
