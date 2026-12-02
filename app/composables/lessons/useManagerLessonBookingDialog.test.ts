import { beforeEach, describe, expect, it, vi } from 'vitest';
import { computed, nextTick, ref, watch, type Ref } from 'vue';
import type { CourseListItem } from '~/types/courses/course';
import type {
    LessonBookingSlotContext,
    StudentCourseWithKind,
} from '~/types/lessons/lessonBooking';
import { useManagerLessonBookingDialog } from './useManagerLessonBookingDialog';

vi.mock('./useManagerLessonBookingInstructors', async () => {
    const { ref } = await import('vue');

    return {
        useManagerLessonBookingInstructors: () => ({
            instructors: ref([
                { id: 'instructor-1', firstName: 'Jan', lastName: 'Kowalski' },
            ]),
            status: ref('success'),
            message: ref(''),
            reload: vi.fn(),
        }),
    };
});

const addToast = vi.fn();
const createLesson = vi.fn();
const fetchInstructorsList = vi.fn();
const loadModalData = vi.fn();
const fetchBookingOptions = vi.fn();
const isCreating = ref(false);
const isLoadingModalData = ref(false);
const modalError = ref<string | null>(null);
const availabilityStatus = ref<'idle' | 'unavailable'>('idle');
const availabilityMessage = ref('');
const recheckAvailability = vi.fn().mockResolvedValue('available');
const useScheduleAvailabilityCheck = vi.fn((_options: unknown) => ({
    status: availabilityStatus,
    message: availabilityMessage,
    recheck: recheckAvailability,
}));

function slotCtx(): LessonBookingSlotContext {
    return {
        date: '2026-08-20',
        startTime: '10:00',
        endTime: '11:30',
        schoolId: 'school-1',
        availableInstructors: [
            {
                id: 'instructor-1',
                firstName: 'Jan',
                lastName: 'Kowalski',
            },
        ],
    };
}

function course(): CourseListItem {
    return {
        id: 'course-1',
        name: 'Kurs B',
        category: 'B',
        courseType: {
            id: 'type-b',
            code: 'B',
            name: 'B',
        },
        type: 'PRACTICAL',
        totalHours: 30,
        instructor: null,
    };
}

function studentCourse(id: string): StudentCourseWithKind {
    return {
        id,
        name: `Kurs ${id}`,
        category: 'B',
        status: 'ACTIVE',
        kind: 'PRACTICAL',
    };
}

function installGlobals(): void {
    vi.stubGlobal('ref', ref);
    vi.stubGlobal('computed', computed);
    vi.stubGlobal('watch', watch);
    vi.stubGlobal('useAppToast', () => ({ addToast }));
    vi.stubGlobal('useLessonBookingApi', () => ({
        createLesson,
        isCreating,
        isLoadingModalData,
        loadModalData,
        fetchBookingOptions,
        modalError,
    }));
    vi.stubGlobal('useInstructorsApi', () => ({
        fetchList: fetchInstructorsList,
    }));
    vi.stubGlobal('useScheduleAvailabilityCheck', useScheduleAvailabilityCheck);
}

describe('useManagerLessonBookingDialog', () => {
    beforeEach(() => {
        vi.unstubAllGlobals();
        vi.resetAllMocks();
        isCreating.value = false;
        isLoadingModalData.value = false;
        modalError.value = null;
        availabilityStatus.value = 'idle';
        availabilityMessage.value = '';
        recheckAvailability.mockResolvedValue('available');
        installGlobals();
    });

    it.each([true, false])(
        'uses the requested student and course only when eligible (%s)',
        async (eligible) => {
            const target = { studentUserId: 'student-1', courseId: 'second' };
            const open = ref(false);

            loadModalData.mockResolvedValue({
                students: [
                    {
                        userId: 'student-1',
                        courses: eligible
                            ? [studentCourse('first'), studentCourse('second')]
                            : [studentCourse('first')],
                    },
                ],
                vehicles: [],
                availableVehicleIds: [],
            });
            const dialog = useManagerLessonBookingDialog({
                open,
                slotCtx: ref({ ...slotCtx(), target }),
                schoolCourses: ref([]),
                emitBooked: vi.fn(),
            });

            open.value = true;
            await vi.waitFor(() =>
                expect(dialog.students.value).toHaveLength(1),
            );
            expect(dialog.selectedCourseId.value).toBe(
                eligible ? 'second' : '',
            );
            expect(dialog.selectedStudentUserId.value).toBe(
                eligible ? 'student-1' : '',
            );

            if (!eligible)
                expect(dialog.formError.value).toContain('Wybierz inny termin');
        },
    );

    it('preserves the latest student selection when the opening request finishes late', async () => {
        const opening = Promise.withResolvers<unknown>();
        const open = ref(false);
        const target = {
            studentUserId: 'original',
            courseId: 'original-course',
        };
        const match = {
            userId: 'match',
            courses: [studentCourse('new-course')],
        };

        loadModalData.mockReturnValue(opening.promise);
        fetchBookingOptions.mockResolvedValue({
            items: [match],
            totalPages: 1,
        });
        const dialog = useManagerLessonBookingDialog({
            open,
            slotCtx: ref({ ...slotCtx(), target }),
            schoolCourses: ref([]),
            emitBooked: vi.fn(),
        });

        vi.useFakeTimers();

        try {
            open.value = true;
            await nextTick();
            expect(loadModalData).toHaveBeenCalledOnce();
            dialog.studentSearch.value = 'Nowak';
            await vi.advanceTimersByTimeAsync(250);
            expect(dialog.students.value).toEqual([match]);
            dialog.selectedStudentUserId.value = match.userId;
            dialog.selectedCourseId.value = 'new-course';

            opening.resolve({
                students: [
                    {
                        userId: target.studentUserId,
                        courses: [studentCourse(target.courseId)],
                    },
                ],
                totalPages: 5,
                vehicles: [],
                availableVehicleIds: ['vehicle-1'],
            });
            await vi.advanceTimersByTimeAsync(0);
            expect(dialog.availableVehicleIds.value).toEqual(['vehicle-1']);
            expect(dialog.students.value).toEqual([match]);
            expect(dialog.studentTotalPages.value).toBe(1);
            expect(dialog.selectedStudentUserId.value).toBe(match.userId);
            expect(dialog.selectedCourseId.value).toBe('new-course');
        } finally {
            vi.useRealTimers();
        }
    });

    it.each(['success', 'failure'])(
        'ignores a stale page %s while the next student search is loading',
        async (outcome) => {
            const previousPage = Promise.withResolvers<unknown>();
            const latest = Promise.withResolvers<unknown>();
            const oldStudent = { userId: 'old', courses: [] };
            const newStudent = { userId: 'new', courses: [] };

            fetchBookingOptions
                .mockResolvedValueOnce({ items: [oldStudent], totalPages: 3 })
                .mockReturnValueOnce(previousPage.promise)
                .mockReturnValueOnce(latest.promise);
            const dialog = useManagerLessonBookingDialog({
                open: ref(true),
                slotCtx: ref(slotCtx()),
                schoolCourses: ref([]),
                emitBooked: vi.fn(),
            });

            vi.useFakeTimers();

            try {
                dialog.studentSearch.value = 'Kowalski';
                await vi.advanceTimersByTimeAsync(250);
                dialog.loadMoreStudents();
                expect(fetchBookingOptions).toHaveBeenLastCalledWith(
                    expect.anything(),
                    'Kowalski',
                    2,
                );
                dialog.studentSearch.value = 'Nowak';
                await vi.advanceTimersByTimeAsync(250);
                expect(fetchBookingOptions).toHaveBeenLastCalledWith(
                    expect.anything(),
                    'Nowak',
                    1,
                );

                if (outcome === 'success')
                    previousPage.resolve({
                        items: [oldStudent],
                        totalPages: 3,
                    });
                else previousPage.reject(new Error('Previous search failed'));

                await vi.advanceTimersByTimeAsync(0);
                expect(dialog.isLoadingStudents.value).toBe(true);
                expect(dialog.studentsError.value).toBeNull();
                expect(dialog.students.value).toEqual([]);

                latest.resolve({ items: [newStudent], totalPages: 1 });
                await vi.advanceTimersByTimeAsync(0);
                expect(dialog.isLoadingStudents.value).toBe(false);
                expect(dialog.students.value).toEqual([newStudent]);
                expect(dialog.studentTotalPages.value).toBe(1);
            } finally {
                vi.useRealTimers();
            }
        },
    );

    it('filters vehicles by course and clears the stale selection immediately', async () => {
        const open = ref(false);
        const typeB = { id: 'type-b', code: 'B', name: 'B' };
        const typeA = { id: 'type-a', code: 'A', name: 'A' };

        loadModalData.mockResolvedValue({
            students: [
                {
                    userId: 'student-1',
                    firstName: 'A',
                    lastName: 'B',
                    email: 'a@b.test',
                    courses: [
                        { ...studentCourse('b'), courseTypeId: typeB.id },
                        { ...studentCourse('a'), courseTypeId: typeA.id },
                    ],
                },
            ],
            vehicles: [
                { id: 'car', status: 'ACTIVE', supportedCourseTypes: [typeB] },
                { id: 'bike', status: 'ACTIVE', supportedCourseTypes: [typeA] },
                { id: 'legacy', status: 'ACTIVE', supportedCourseTypes: [] },
                { id: 'busy', status: 'ACTIVE', supportedCourseTypes: [typeB] },
                {
                    id: 'unavailable',
                    status: 'UNAVAILABLE',
                    supportedCourseTypes: [typeB],
                },
            ],
            availableVehicleIds: ['car', 'bike', 'legacy', 'unavailable'],
        });
        fetchInstructorsList.mockResolvedValue([]);
        const dialog = useManagerLessonBookingDialog({
            open,
            slotCtx: ref(slotCtx()),
            schoolCourses: ref([course()]),
            emitBooked: vi.fn(),
        });

        open.value = true;
        await nextTick();
        await vi.waitFor(() => expect(dialog.students.value).toHaveLength(1));
        expect(dialog.vehicles.value).toEqual([]);
        dialog.selectedStudentUserId.value = 'student-1';
        await nextTick();
        dialog.selectedCourseId.value = 'b';
        expect(dialog.vehicles.value.map((v) => v.id)).toEqual(['car']);
        dialog.selectedVehicleId.value = 'car';
        dialog.selectedCourseId.value = 'a';
        expect(dialog.selectedVehicleId.value).toBe('');
        expect(dialog.vehicles.value.map((v) => v.id)).toEqual(['bike']);
    });

    it('ignores submit while lesson creation is already pending', async () => {
        isCreating.value = true;
        const emitBooked = vi.fn();
        const dialog = useManagerLessonBookingDialog({
            open: ref(true),
            slotCtx: ref(slotCtx()),
            schoolCourses: ref([course()]),
            emitBooked,
        });

        dialog.selectedStudentUserId.value = 'student-1';
        dialog.selectedCourseId.value = 'course-1';
        dialog.selectedInstructorId.value = 'instructor-1';
        dialog.selectedVehicleId.value = 'vehicle-1';

        await dialog.handleSubmit();

        expect(createLesson).not.toHaveBeenCalled();
        expect(emitBooked).not.toHaveBeenCalled();
    });

    it('requires an explicit instructor choice even when the slot has only one instructor', async () => {
        loadModalData.mockResolvedValue({
            students: [],
            vehicles: [],
            availableVehicleIds: [],
        });
        fetchInstructorsList.mockResolvedValue([
            {
                id: 'instructor-1',
                firstName: 'Jan',
                lastName: 'Kowalski',
                qualifiedCourseTypes: [{ id: 'type-b', code: 'B', name: 'B' }],
            },
        ]);
        const open = ref(false);
        const dialog = useManagerLessonBookingDialog({
            open,
            slotCtx: ref(slotCtx()),
            schoolCourses: ref([course()]),
            emitBooked: vi.fn(),
        });

        open.value = true;
        await nextTick();
        await vi.waitFor(() =>
            expect(fetchInstructorsList).toHaveBeenCalledOnce(),
        );
        expect(dialog.selectedInstructorId.value).toBe('');

        dialog.selectedStudentUserId.value = 'student-1';
        await nextTick();
        await Promise.resolve();
        dialog.selectedCourseId.value = 'course-1';
        await nextTick();
        expect(dialog.selectedInstructorId.value).toBe('');
        dialog.selectedVehicleId.value = 'vehicle-1';
        await dialog.handleSubmit();
        expect(createLesson).not.toHaveBeenCalled();
        expect(dialog.formError.value).toBe('Wybierz instruktora.');
    });

    it.each(['available', 'unavailable'])(
        'validates and books only the calendar instructor (%s)',
        async (status) => {
            const fixedInstructor = {
                id: 'fixed-instructor',
                firstName: 'Julia',
                lastName: 'Test',
            };
            const open = ref(false);

            loadModalData.mockResolvedValue({
                students: [],
                vehicles: [],
                availableVehicleIds: [],
            });
            recheckAvailability.mockResolvedValue(status);
            availabilityMessage.value =
                'Wybrany instruktor nie może prowadzić tej lekcji.';
            const dialog = useManagerLessonBookingDialog({
                open,
                slotCtx: ref({ ...slotCtx(), fixedInstructor }),
                schoolCourses: ref([course()]),
                emitBooked: vi.fn(),
            });

            open.value = true;
            await nextTick();
            expect(fetchInstructorsList).not.toHaveBeenCalled();
            expect(dialog.instructorLabel.value).toBe('Julia Test');
            expect(dialog.isInstructorFixed.value).toBe(true);
            dialog.selectedStudentUserId.value = 'student-1';
            await nextTick();
            dialog.selectedCourseId.value = 'course-1';
            dialog.selectedVehicleId.value = 'vehicle-1';
            dialog.selectedInstructorId.value = 'instructor-1';
            const options = useScheduleAvailabilityCheck.mock.calls[0]?.[0] as {
                candidate: Readonly<Ref<Record<string, string> | null>>;
            };

            expect(options.candidate.value?.instructorId).toBe(
                'fixed-instructor',
            );
            await dialog.handleSubmit();
            expect(recheckAvailability).toHaveBeenCalledOnce();

            if (status === 'available') {
                expect(createLesson).toHaveBeenCalledWith(
                    expect.objectContaining({
                        instructorId: 'fixed-instructor',
                    }),
                );
            } else {
                expect(createLesson).not.toHaveBeenCalled();
                expect(dialog.formError.value).toBe(availabilityMessage.value);
                expect(dialog.instructorLabel.value).toBe('Julia Test');
            }
        },
    );

    it('shows only courses attached to the selected eligible student', async () => {
        const dialog = useManagerLessonBookingDialog({
            open: ref(true),
            slotCtx: ref(slotCtx()),
            schoolCourses: ref([course()]),
            emitBooked: vi.fn(),
        });

        dialog.students.value = [
            {
                userId: 'student-1',
                firstName: 'A',
                lastName: 'B',
                email: 'a@example.com',
                courses: [studentCourse('course-1')],
            },
            {
                userId: 'student-2',
                firstName: 'C',
                lastName: 'D',
                email: 'c@example.com',
                courses: [studentCourse('course-2')],
            },
        ];
        dialog.selectedStudentUserId.value = 'student-1';
        await nextTick();
        expect(dialog.filteredCourses.value.map((item) => item.id)).toEqual([
            'course-1',
        ]);
        dialog.selectedStudentUserId.value = 'student-2';
        await nextTick();
        expect(dialog.filteredCourses.value.map((item) => item.id)).toEqual([
            'course-2',
        ]);
    });

    it('clears the previous student and course before searching the next page of results', async () => {
        const dialog = useManagerLessonBookingDialog({
            open: ref(true),
            slotCtx: ref(slotCtx()),
            schoolCourses: ref([course()]),
            emitBooked: vi.fn(),
        });

        dialog.selectedStudentUserId.value = 'student-1';
        await nextTick();
        dialog.selectedCourseId.value = 'course-1';

        dialog.studentSearch.value = 'Nowak';

        expect(dialog.selectedStudentUserId.value).toBe('');
        expect(dialog.selectedCourseId.value).toBe('');
        expect(dialog.isLoadingStudents.value).toBe(true);
        await vi.waitFor(() =>
            expect(fetchBookingOptions).toHaveBeenCalledWith(
                expect.anything(),
                'Nowak',
                1,
            ),
        );
    });

    it.each([
        { outcome: 'success', statusCode: 200 },
        { outcome: 'network', statusCode: undefined },
        { outcome: 'timeout', statusCode: 408 },
        { outcome: 'gateway', statusCode: 502 },
    ])(
        'submits once and reports the planning result ($outcome)',
        async ({ outcome, statusCode }) => {
            const preflight = Promise.withResolvers<string>();

            recheckAvailability.mockReturnValue(preflight.promise);

            if (outcome !== 'success') {
                createLesson.mockRejectedValueOnce({ statusCode });
            }

            const open = ref(true);
            const emitBooked = vi.fn();
            const emitUncertain = vi.fn();
            const target = { studentUserId: 'student-1', courseId: 'course-1' };
            const dialog = useManagerLessonBookingDialog({
                open,
                slotCtx: ref({ ...slotCtx(), target }),
                schoolCourses: ref([]),
                emitBooked,
                emitUncertain,
            });

            dialog.selectedStudentUserId.value = target.studentUserId;
            dialog.selectedCourseId.value = target.courseId;
            dialog.selectedInstructorId.value = 'instructor-1';
            dialog.selectedVehicleId.value = 'vehicle-1';
            const firstSubmit = dialog.handleSubmit();

            await dialog.handleSubmit();
            expect(recheckAvailability).toHaveBeenCalledOnce();
            preflight.resolve('available');
            await firstSubmit;
            expect(createLesson).toHaveBeenCalledOnce();
            expect(open.value).toBe(false);
            expect(addToast).not.toHaveBeenCalled();

            if (outcome === 'success') {
                const { startTime, endTime } = createLesson.mock.calls[0]![0];

                expect(emitBooked).toHaveBeenCalledWith({ startTime, endTime });
                expect(emitUncertain).not.toHaveBeenCalled();
            } else {
                expect(emitBooked).not.toHaveBeenCalled();
                expect(emitUncertain).toHaveBeenCalledOnce();
            }
        },
    );

    it('does not create a lesson when the preflight reports a conflict', async () => {
        const emitUnavailable = vi.fn();

        availabilityStatus.value = 'unavailable';
        availabilityMessage.value = 'Pojazd jest zajęty.';
        recheckAvailability.mockResolvedValue('unavailable');
        const dialog = useManagerLessonBookingDialog({
            emitUnavailable,
            open: ref(true),
            slotCtx: ref(slotCtx()),
            schoolCourses: ref([course()]),
            emitBooked: vi.fn(),
        });

        dialog.selectedStudentUserId.value = 'student-1';
        dialog.selectedCourseId.value = 'course-1';
        dialog.selectedInstructorId.value = 'instructor-1';
        dialog.selectedVehicleId.value = 'vehicle-1';

        const options = useScheduleAvailabilityCheck.mock.calls[0]?.[0] as {
            candidate: Readonly<Ref<Record<string, string> | null>>;
        };

        expect(options.candidate.value).toEqual({
            intent: 'lesson_create',
            courseId: 'course-1',
            studentId: 'student-1',
            instructorId: 'instructor-1',
            vehicleId: 'vehicle-1',
            date: '2026-08-20',
            startTime: '10:00',
            endTime: '11:30',
        });

        await dialog.handleSubmit();

        expect(recheckAvailability).toHaveBeenCalledOnce();
        expect(createLesson).not.toHaveBeenCalled();
        expect(dialog.formError.value).toBe('Pojazd jest zajęty.');
        expect(emitUnavailable).toHaveBeenCalledOnce();
    });

    it('keeps the completed form open when the final write loses a race', async () => {
        createLesson.mockRejectedValueOnce({ statusCode: 409 });
        loadModalData.mockResolvedValueOnce({
            students: [],
            vehicles: [],
            availableVehicleIds: [],
        });
        fetchInstructorsList.mockResolvedValueOnce([
            {
                id: 'instructor-1',
                firstName: 'Jan',
                lastName: 'Kowalski',
                email: '',
                avatarUrl: null,
                qualifiedCourseTypes: [{ id: 'type-b', code: 'B', name: 'B' }],
            },
        ]);
        const open = ref(false);
        const emitBooked = vi.fn();
        const emitUnavailable = vi.fn();
        const dialog = useManagerLessonBookingDialog({
            open,
            slotCtx: ref(slotCtx()),
            schoolCourses: ref([course()]),
            emitBooked,
            emitUnavailable,
        });

        open.value = true;
        await nextTick();
        await vi.waitFor(() =>
            expect(fetchInstructorsList).toHaveBeenCalledOnce(),
        );
        await nextTick();
        dialog.selectedStudentUserId.value = 'student-1';
        await nextTick();
        await Promise.resolve();
        dialog.selectedCourseId.value = 'course-1';
        dialog.selectedInstructorId.value = 'instructor-1';
        dialog.selectedVehicleId.value = 'vehicle-1';

        await dialog.handleSubmit();

        expect(open.value).toBe(true);
        expect(emitBooked).not.toHaveBeenCalled();
        expect(emitUnavailable).toHaveBeenCalledOnce();
        expect(dialog.selectedStudentUserId.value).toBe('student-1');
        expect(dialog.selectedCourseId.value).toBe('course-1');
        expect(dialog.selectedInstructorId.value).toBe('instructor-1');
        expect(dialog.selectedVehicleId.value).toBe('vehicle-1');
        expect(dialog.formError.value).toContain('został już zajęty');
    });
});
