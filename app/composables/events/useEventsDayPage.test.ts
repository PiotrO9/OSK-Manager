import { parseDate } from '@internationalized/date';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { computed, ref } from 'vue';
import type { ScheduleLessonItem } from '~/types/schedule/schedule';
import type { InstructorListItem } from '~/types/instructors/instructor';

const fetchSchoolScheduleData = vi.fn();
const fetchMySchedule = vi.fn();
const fetchInstructorsList = vi.fn();

function installNuxtEventsDayGlobals(sessionValue: {
    role?: string;
    defaultOskId?: string | null;
}) {
    vi.stubGlobal('ref', ref);
    vi.stubGlobal('computed', computed);
    vi.stubGlobal('watch', vi.fn());
    vi.stubGlobal('onMounted', vi.fn());
    vi.stubGlobal('onBeforeUnmount', vi.fn());
    vi.stubGlobal('useRoute', () => ({ query: {} }));
    vi.stubGlobal('useRouter', () => ({ replace: vi.fn() }));
    const session = ref(sessionValue);

    vi.stubGlobal('useAuthSession', () => ({ session }));
    vi.stubGlobal('useSchoolScheduleApi', () => ({
        fetchSchoolScheduleData,
        isLoading: ref(false),
    }));
    vi.stubGlobal('useScheduleApi', () => ({ fetchMySchedule }));
    vi.stubGlobal('useInstructorsApi', () => ({
        fetchList: fetchInstructorsList,
        isListLoading: ref(false),
    }));

    return session;
}

function scheduleEvent(
    overrides: Partial<ScheduleLessonItem> = {},
): ScheduleLessonItem {
    return {
        id: 'event-1',
        kind: 'instructor_event',
        type: 'DRIVE',
        status: 'PLANNED',
        startTime: '2026-08-16T08:00:00+02:00',
        endTime: '2026-08-16T09:00:00+02:00',
        instructor: {
            id: 'user-1',
            firstName: 'Anna',
            lastName: 'Nowak',
        },
        participantCount: 1,
        capacity: 2,
        ...overrides,
    };
}

function instructor(
    overrides: Partial<InstructorListItem> = {},
): InstructorListItem {
    return {
        id: 'instructor-1',
        userId: 'user-1',
        firstName: 'Anna',
        lastName: 'Nowak',
        email: 'anna@example.com',
        ...overrides,
        avatarUrl: overrides.avatarUrl ?? null,
    };
}

describe('useEventsDayPage', () => {
    beforeEach(() => {
        vi.resetModules();
        vi.unstubAllGlobals();
        vi.clearAllMocks();
    });

    it('loads manager day events and preserves the grid contract', async () => {
        const event = scheduleEvent();
        const lesson = scheduleEvent({
            id: 'lesson-1',
            kind: 'lesson',
            type: 'PRACTICE',
            status: 'SCHEDULED',
            instructor: {
                id: 'user-1',
                firstName: 'Anna',
                lastName: 'Nowak',
            },
        });
        const legacyLesson = scheduleEvent({
            id: 'legacy-lesson',
            kind: undefined,
            type: 'PRACTICE',
            status: 'SCHEDULED',
            student: {
                id: 'student-1',
                firstName: 'Jan',
                lastName: 'Kowalski',
            },
        });

        fetchSchoolScheduleData.mockResolvedValue({
            items: [lesson, legacyLesson, event],
            instructors: [
                instructor({ avatarUrl: '/anna.png' }),
                instructor({
                    id: 'instructor-2',
                    userId: 'user-2',
                    firstName: 'Piotr',
                    lastName: 'Kowalski',
                    email: 'piotr@example.com',
                }),
            ],
            failedInstructorIds: [],
        });
        installNuxtEventsDayGlobals({
            role: 'MANAGER',
            defaultOskId: 'school-1',
        });

        const { useEventsDayPage } = await import('./useEventsDayPage');
        const page = useEventsDayPage();

        page.handleCalendarUpdate(parseDate('2026-08-16'));
        await page.loadEvents();

        expect(fetchSchoolScheduleData).toHaveBeenCalledExactlyOnceWith(
            'school-1',
            '2026-08-16',
            '2026-08-16',
            expect.objectContaining({
                signal: expect.any(AbortSignal),
                includeInstructorDetails: true,
            }),
        );
        expect(fetchInstructorsList).not.toHaveBeenCalled();
        expect(page.managerScheduleColumns.value[0]?.avatarUrl).toBe(
            '/anna.png',
        );
        expect(fetchMySchedule).not.toHaveBeenCalled();
        expect(page.events.value).toEqual([lesson, legacyLesson, event]);
        expect(
            page.managerScheduleColumns.value.map((column) => column.id),
        ).toEqual(['user-1']);

        const eventRow = page.managerScheduleRows.value.find(
            (row) => row.hour === 8,
        );
        const eventCell = eventRow?.cells.find(
            (cell) => cell.columnId === 'user-1',
        );

        expect(eventCell?.events).toEqual([lesson, legacyLesson, event]);
    });

    it('ignores stale manager day responses from older requests', async () => {
        const olderEvent = scheduleEvent({
            id: 'older',
            instructor: {
                id: 'older-user',
                firstName: 'Old',
                lastName: 'Instructor',
            },
        });
        const newerEvent = scheduleEvent({
            id: 'newer',
            instructor: {
                id: 'newer-user',
                firstName: 'New',
                lastName: 'Instructor',
            },
        });

        interface Response {
            items: ScheduleLessonItem[];
            instructors: InstructorListItem[];
            failedInstructorIds: string[];
        }
        let resolveOlderSchedule!: (value: Response) => void;

        fetchSchoolScheduleData
            .mockReturnValueOnce(
                new Promise<Response>((resolve) => {
                    resolveOlderSchedule = resolve;
                }),
            )
            .mockResolvedValueOnce({
                items: [newerEvent],
                instructors: [
                    instructor({
                        id: 'newer-instructor',
                        userId: 'newer-user',
                        firstName: 'New',
                        lastName: 'Instructor',
                    }),
                ],
                failedInstructorIds: [],
            });
        const session = installNuxtEventsDayGlobals({
            role: 'MANAGER',
            defaultOskId: 'school-1',
        });

        const { useEventsDayPage } = await import('./useEventsDayPage');
        const page = useEventsDayPage();

        const olderLoad = page.loadEvents();

        session.value.defaultOskId = 'school-2';
        const newerLoad = page.loadEvents();

        await newerLoad;

        expect(page.events.value).toEqual([newerEvent]);
        expect(page.managerScheduleColumns.value).toHaveLength(1);

        expect(
            fetchSchoolScheduleData.mock.calls.map(([schoolId]) => schoolId),
        ).toEqual(['school-1', 'school-2']);
        resolveOlderSchedule({
            items: [olderEvent],
            instructors: [
                instructor({ id: 'older-instructor', userId: 'older-user' }),
            ],
            failedInstructorIds: [],
        });
        await olderLoad;

        expect(page.events.value).toEqual([newerEvent]);
        expect(page.managerScheduleColumns.value[0]?.id).toBe('newer-user');
    });
});
