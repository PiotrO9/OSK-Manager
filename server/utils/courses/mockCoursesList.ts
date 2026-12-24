import {
    mockInstructorBelongsToSchool,
    mockInstructorsListPayload,
} from '~~/server/utils/instructors/mockInstructorsList';
import {
    MOCK_DEFAULT_OFFERED_COURSE_TYPES,
    type MockDrivingSchoolOfferedType,
} from '~~/server/utils/schools/mockDrivingSchoolsStore';

/** Kształt pojedynczego kursu w `data.courses` wg courses-api.md (BE). */
export interface MockCourseListRow {
    id: string;
    name: string;
    category: string;
    courseType?: MockDrivingSchoolOfferedType;
    type: 'THEORY_GROUP' | 'PRACTICAL' | 'EXTRA';
    totalHours: number;
    instructor: {
        profileId?: string;
        id: string;
        name: string;
        avatarUrl: string | null;
    } | null;
    /** Tylko typ THEORY_GROUP; brak pola = domyślne 24 w szczegółach (seedy demo). */
    capacity?: number | null;
    theoryStartDate?: string | null;
    theoryEndDate?: string | null;
}

type GlobalWithStore = typeof globalThis & {
    __mockCoursesListBySchool?: Record<string, MockCourseListRow[]>;
};

function getStore(): Record<string, MockCourseListRow[]> {
    const globalStore = globalThis as GlobalWithStore;

    if (!globalStore.__mockCoursesListBySchool) {
        globalStore.__mockCoursesListBySchool = {};
    }

    return globalStore.__mockCoursesListBySchool;
}

function ensureSeedForSchool(schoolId: string): MockCourseListRow[] {
    const store = getStore();

    if (store[schoolId]) {
        return store[schoolId]!;
    }

    const short = schoolId.replace(/-/g, '').slice(0, 8);

    store[schoolId] = [
        {
            id: crypto.randomUUID(),
            name: `Kurs teorii — demo (${short})`,
            category: 'B',
            type: 'THEORY_GROUP',
            totalHours: 30,
            theoryStartDate: '2026-11-01',
            theoryEndDate: '2026-11-30',
            instructor: resolveInstructorRefForSchool(
                schoolId,
                mockInstructorsListPayload(schoolId).instructors[0]?.id ?? null,
            ),
        },
        {
            id: crypto.randomUUID(),
            name: `Jazdy praktyczne — demo (${short})`,
            category: 'B',
            type: 'PRACTICAL',
            totalHours: 30,
            instructor: null,
        },
        {
            id: crypto.randomUUID(),
            name: `Kurs dodatkowy — demo (${short})`,
            category: 'B',
            type: 'EXTRA',
            totalHours: 10,
            instructor: resolveInstructorRefForSchool(
                schoolId,
                mockInstructorsListPayload(schoolId).instructors[1]?.id ?? null,
            ),
        },
    ];

    return store[schoolId]!;
}

function getOrCreateSchoolCoursesBucket(schoolId: string): MockCourseListRow[] {
    const store = getStore();

    if (!store[schoolId]) {
        store[schoolId] = [];
    }

    return store[schoolId]!;
}

function resolveMockCourseDetailCapacity(
    row: MockCourseListRow,
): number | null {
    if (row.type !== 'THEORY_GROUP') {
        return null;
    }

    if (row.capacity !== undefined) {
        return row.capacity;
    }

    return 24;
}

function resolveMockCourseTypeByCategory(
    category: string,
): MockDrivingSchoolOfferedType {
    const code = category.trim();
    const hit = MOCK_DEFAULT_OFFERED_COURSE_TYPES.find(
        (courseType) => courseType.code === code,
    );

    return hit ?? { id: code || crypto.randomUUID(), code, name: code };
}

function resolveInstructorRefForSchool(
    schoolId: string,
    instructorProfileId: string | null,
): {
    profileId?: string;
    id: string;
    name: string;
    avatarUrl: string | null;
} | null {
    if (!instructorProfileId) {
        return null;
    }

    const rows = mockInstructorsListPayload(schoolId).instructors;
    const instructor = rows.find(
        (candidateInstructor) => candidateInstructor.id === instructorProfileId,
    );

    if (!instructor) {
        return {
            id: instructorProfileId,
            name: 'Instruktor',
            avatarUrl: null,
        };
    }

    const parts = [instructor.firstName, instructor.lastName]
        .map((namePart) => namePart.trim())
        .filter((namePart) => namePart.length > 0);

    const name = parts.length > 0 ? parts.join(' ') : '—';

    return {
        id: instructorProfileId,
        profileId: instructorProfileId,
        name,
        avatarUrl: instructor.avatarUrl,
    };
}

export function mockInstructorQualifiedForCategory(
    schoolId: string,
    instructorProfileId: string,
    category: string,
): boolean {
    const row = mockInstructorsListPayload(schoolId).instructors.find(
        (item) => item.id === instructorProfileId,
    );

    if (!row) {
        return false;
    }

    const code = category.trim();

    return (
        row.qualifiedCourseTypes?.some(
            (courseType) => courseType.code === code,
        ) ?? false
    );
}

/** Odpowiedź POST `/courses` (płaski DTO) wg courses-api.md. */
export interface MockCourseCreateResponse {
    id: string;
    name: string;
    category: string;
    courseType: MockDrivingSchoolOfferedType;
    kind: MockCourseListRow['type'];
    totalHours: number;
    capacity: number | null;
    theoryStartDate: string | null;
    theoryEndDate: string | null;
    schoolId: string;
    instructorId: string | null;
    status: string;
    createdAt: string;
}

export function mockCoursesPushCreate(
    schoolId: string,
    input: {
        name: string;
        category: string;
        kind: MockCourseListRow['type'];
        totalHours: number;
        capacity: number | null;
        theoryStartDate: string | null;
        theoryEndDate: string | null;
        instructorId: string | null;
    },
): MockCourseCreateResponse {
    const id = crypto.randomUUID();
    const instructorRef = resolveInstructorRefForSchool(
        schoolId,
        input.instructorId,
    );

    const listRow: MockCourseListRow = {
        id,
        name: input.name,
        category: input.category,
        courseType: resolveMockCourseTypeByCategory(input.category),
        type: input.kind,
        totalHours: input.totalHours,
        instructor: instructorRef,
    };

    if (input.kind === 'THEORY_GROUP') {
        listRow.capacity = input.capacity;
        listRow.theoryStartDate = input.theoryStartDate;
        listRow.theoryEndDate = input.theoryEndDate;
    }

    const bucket = getOrCreateSchoolCoursesBucket(schoolId);

    bucket.push(listRow);

    const createdAt = new Date().toISOString();

    return {
        id,
        name: input.name,
        category: input.category,
        courseType: resolveMockCourseTypeByCategory(input.category),
        kind: input.kind,
        totalHours: input.totalHours,
        capacity: input.kind === 'THEORY_GROUP' ? input.capacity : null,
        theoryStartDate:
            input.kind === 'THEORY_GROUP' ? input.theoryStartDate : null,
        theoryEndDate:
            input.kind === 'THEORY_GROUP' ? input.theoryEndDate : null,
        schoolId,
        instructorId: input.instructorId,
        status: 'ACTIVE',
        createdAt,
    };
}

/** Kształt `data.course` jak w GET `/courses/:id` wg courses-api.md (BE). */
export interface MockCourseDetailRow extends MockCourseListRow {
    capacity: number | null;
    hasActivity?: boolean;
}

/** Szczegóły kursu z mocka (tylko istniejące ID z listy dla danego seeda). */
export function mockCoursesGetById(
    courseId: string,
): (MockCourseDetailRow & { schoolId: string }) | null {
    const id = courseId.trim();

    if (!id) {
        return null;
    }

    const store = getStore();

    for (const [schoolId, rows] of Object.entries(store)) {
        const row = rows.find((course) => course.id === id);

        if (!row) {
            continue;
        }

        return {
            ...row,
            courseType:
                row.courseType ?? resolveMockCourseTypeByCategory(row.category),
            capacity: resolveMockCourseDetailCapacity(row),
            hasActivity: false,
            theoryStartDate: row.theoryStartDate ?? null,
            theoryEndDate: row.theoryEndDate ?? null,
            schoolId,
        };
    }

    return null;
}

export type MockCoursesPatchInstructorOutcome =
    | { outcome: 'ok'; course: MockCourseDetailRow & { schoolId: string } }
    | { outcome: 'course_not_found' }
    | { outcome: 'instructor_not_in_school' }
    | { outcome: 'instructor_not_qualified' };

export function mockCoursesPatchDetails(
    courseId: string,
    patch: Partial<
        Pick<
            MockCourseListRow,
            | 'name'
            | 'category'
            | 'type'
            | 'totalHours'
            | 'capacity'
            | 'theoryStartDate'
            | 'theoryEndDate'
        >
    >,
): (MockCourseDetailRow & { schoolId: string }) | null {
    const store = getStore();

    for (const [schoolId, rows] of Object.entries(store)) {
        const row = rows.find((item) => item.id === courseId);

        if (!row) continue;

        Object.assign(row, patch);
        row.courseType = resolveMockCourseTypeByCategory(row.category);

        return {
            ...row,
            schoolId,
            capacity: resolveMockCourseDetailCapacity(row),
        };
    }

    return null;
}

/** PATCH instruktora (mock) — `instructorId` = profil lub null. */
export function mockCoursesPatchInstructor(
    courseId: string,
    instructorProfileId: string | null,
): MockCoursesPatchInstructorOutcome {
    const id = courseId.trim();

    if (!id) {
        return { outcome: 'course_not_found' };
    }

    const store = getStore();

    for (const [schoolId, rows] of Object.entries(store)) {
        const idx = rows.findIndex((course) => course.id === id);

        if (idx === -1) {
            continue;
        }

        if (
            instructorProfileId !== null &&
            !mockInstructorBelongsToSchool(schoolId, instructorProfileId)
        ) {
            return { outcome: 'instructor_not_in_school' };
        }

        const row = rows[idx]!;

        if (
            instructorProfileId !== null &&
            !mockInstructorQualifiedForCategory(
                schoolId,
                instructorProfileId,
                row.category,
            )
        ) {
            return { outcome: 'instructor_not_qualified' };
        }

        row.instructor = resolveInstructorRefForSchool(
            schoolId,
            instructorProfileId,
        );

        return {
            outcome: 'ok',
            course: {
                ...row,
                capacity: resolveMockCourseDetailCapacity(row),
                schoolId,
            },
        };
    }

    return { outcome: 'course_not_found' };
}

/** Kształt `data` jak w odpowiedzi BE listy kursów. */
export function mockCoursesListPayload(schoolId: string): {
    courses: MockCourseListRow[];
} {
    return {
        courses: ensureSeedForSchool(schoolId).map((row) => ({
            ...row,
            courseType:
                row.courseType ?? resolveMockCourseTypeByCategory(row.category),
        })),
    };
}

export function mockCoursesDelete(courseId: string): boolean {
    const store = getStore();

    for (const courses of Object.values(store)) {
        const index = courses.findIndex((course) => course.id === courseId);

        if (index < 0) continue;

        courses.splice(index, 1);

        return true;
    }

    return false;
}
