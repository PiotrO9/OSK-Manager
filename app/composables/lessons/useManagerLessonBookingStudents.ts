import type { Ref } from 'vue';
import type {
    LessonBookingEligibleStudent,
    LessonBookingSlotContext,
    StudentCourseWithKind,
} from '~/types/lessons/lessonBooking';
import type { useLessonBookingApi } from './useLessonBookingApi';
import { getApiFetchErrorMessage } from '~/utils/api/apiFetchErrorMessage';
import { filterManagerLessonBookingCourses } from '~/utils/lessons/managerLessonBookingDialog';

interface BookingStudentOptions {
    open: Readonly<Ref<boolean>>;
    slotCtx: Readonly<Ref<LessonBookingSlotContext | null>>;
    fetchBookingOptions: ReturnType<
        typeof useLessonBookingApi
    >['fetchBookingOptions'];
}

export function useManagerLessonBookingStudents(
    options: BookingStudentOptions,
) {
    const students = ref<LessonBookingEligibleStudent[]>([]);
    const studentSearch = ref('');
    const studentPage = ref(1);
    const studentTotalPages = ref(0);
    const isLoadingStudents = ref(false);
    const studentsError = ref<string | null>(null);
    const selectedStudentUserId = ref('');
    const selectedCourseId = ref('');

    const filteredCourses = computed(() =>
        filterManagerLessonBookingCourses(
            students.value.find(
                (student) => student.userId === selectedStudentUserId.value,
            )?.courses ?? [],
        ),
    );

    const selectedCourse = computed((): StudentCourseWithKind | null => {
        const courseId = selectedCourseId.value.trim();

        if (!courseId) {
            return null;
        }

        return (
            filteredCourses.value.find((course) => course.id === courseId) ??
            null
        );
    });

    let studentsLoadSequence = 0;
    let resettingSearch = false;

    watch(
        selectedStudentUserId,
        () => {
            selectedCourseId.value = '';
        },
        { flush: 'sync' },
    );

    function invalidateRequests() {
        studentsLoadSequence++;
        isLoadingStudents.value = false;
    }

    function reset() {
        invalidateRequests();
        resettingSearch = true;
        studentSearch.value = '';
        resettingSearch = false;
        students.value = [];
        selectedStudentUserId.value = '';
        selectedCourseId.value = '';
        studentPage.value = 1;
        studentTotalPages.value = 0;
        studentsError.value = null;

        return studentsLoadSequence;
    }

    function applyInitialStudents(
        requestSequence: number,
        rows: LessonBookingEligibleStudent[],
        totalPages: number,
        target: LessonBookingSlotContext['target'],
    ): string | null {
        if (requestSequence !== studentsLoadSequence) return null;

        students.value = rows;
        studentTotalPages.value = totalPages;

        if (!target) return null;

        const student = rows.find((row) => row.userId === target.studentUserId);

        if (!student?.courses.some((course) => course.id === target.courseId))
            return 'Wybrany kurs nie jest dostępny u tego instruktora. Wybierz inny termin.';

        selectedStudentUserId.value = target.studentUserId;
        selectedCourseId.value = target.courseId;

        return null;
    }

    async function loadStudentsPage(page: number): Promise<void> {
        const ctx = options.slotCtx.value;

        if (!options.open.value || !ctx) return;

        const requestSequence = ++studentsLoadSequence;

        isLoadingStudents.value = true;
        studentsError.value = null;

        try {
            const result = await options.fetchBookingOptions(
                ctx,
                studentSearch.value,
                page,
            );

            if (requestSequence !== studentsLoadSequence) return;

            students.value =
                page === 1
                    ? result.items
                    : [...students.value, ...result.items];
            studentPage.value = page;
            studentTotalPages.value = result.totalPages;
        } catch (err: unknown) {
            if (requestSequence !== studentsLoadSequence) return;

            studentsError.value = getApiFetchErrorMessage(
                err,
                'Nie udało się pobrać kursantów do rezerwacji.',
            );
        } finally {
            if (requestSequence === studentsLoadSequence)
                isLoadingStudents.value = false;
        }
    }

    watch(
        studentSearch,
        (_search, _old, onCleanup) => {
            if (!options.open.value || resettingSearch) return;

            selectedStudentUserId.value = '';
            selectedCourseId.value = '';
            students.value = [];
            isLoadingStudents.value = true;
            studentPage.value = 1;
            studentTotalPages.value = 0;
            studentsError.value = null;
            const searchSequence = ++studentsLoadSequence;
            const timer = setTimeout(() => {
                if (searchSequence === studentsLoadSequence)
                    void loadStudentsPage(1);
            }, 250);

            onCleanup(() => clearTimeout(timer));
        },
        { flush: 'sync' },
    );

    function loadMoreStudents(): void {
        if (
            !isLoadingStudents.value &&
            studentPage.value < studentTotalPages.value
        ) {
            void loadStudentsPage(studentPage.value + 1);
        }
    }

    return {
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
        reset,
        invalidateRequests,
        applyInitialStudents,
    };
}
