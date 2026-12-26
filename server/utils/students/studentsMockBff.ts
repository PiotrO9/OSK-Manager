import { randomUUID } from 'node:crypto';
import { mockCoursesGetById } from '~~/server/utils/courses/mockCoursesList';
import type { StudentAdvancedFilter } from '~~/shared/utils/studentAdvancedFilters';
import {
    mockCourseParticipantAssign,
    mockStudentDetailPayload,
    mockStudentProcessStatusPayload,
    mockStudentsListPayload,
    mockUpdateStudentNotes,
} from './mockStudentsList';

function dataSuccess(data: unknown): { success: true; data: unknown } {
    return { success: true, data };
}

interface MockPayment {
    ownerUserId: string | null;
    id: string;
    courseId: string;
    courseName: string;
    paymentPlanId: string;
    amount: string;
    currency: string;
    status: 'PAID' | 'UNPAID';
    date: string | null;
    dueDate: string | null;
    paidAt: string | null;
    method: string | null;
}

const mockStudentPayments: MockPayment[] = [];
const mockPlansByCourse = new Map<string, string>();

function studentPaymentPlans(studentUserId: string) {
    const student = mockStudentDetailPayload(studentUserId);

    if (!student)
        throw createError({ statusCode: 404, message: 'Student not found' });

    return student.courses.map((course) => {
        let id = mockPlansByCourse.get(course.id);

        if (!id) {
            id = randomUUID();
            mockPlansByCourse.set(course.id, id);
            mockStudentPayments.push({
                id: randomUUID(),
                ownerUserId: null,
                courseId: course.id,
                courseName: course.name,
                paymentPlanId: id,
                amount: '500.00',
                currency: 'PLN',
                status: 'UNPAID',
                date: '2026-07-10T00:00:00.000Z',
                dueDate: '2026-07-10T00:00:00.000Z',
                paidAt: null,
                method: null,
            });
        }

        return {
            id,
            courseId: course.id,
            courseName: course.name,
            currency: 'PLN',
        };
    });
}

function toIsoDate(date: string | null): string | null {
    return date ? `${date}T00:00:00.000Z` : null;
}

function mockStudentPaymentsPayload(studentUserId: string) {
    const paymentPlans = studentPaymentPlans(studentUserId);
    const planIds = new Set(paymentPlans.map((plan) => plan.id));
    const payments = mockStudentPayments.filter(
        (item) =>
            planIds.has(item.paymentPlanId) &&
            (item.ownerUserId === null || item.ownerUserId === studentUserId),
    );
    let ambiguousOverdue = false;
    const today = new Date();
    const todayStart = new Date(
        Date.UTC(
            today.getUTCFullYear(),
            today.getUTCMonth(),
            today.getUTCDate(),
        ),
    );
    let paidAmount = 0;
    let unpaidAmount = 0;
    let overdueAmount = 0;
    let overdueCount = 0;
    let nextDueDate: string | null = null;
    let nextDueTime = Number.POSITIVE_INFINITY;

    for (const payment of payments) {
        if (payment.ownerUserId === null) {
            if (
                payment.status === 'UNPAID' &&
                payment.dueDate &&
                new Date(payment.dueDate) < todayStart
            )
                ambiguousOverdue = true;

            continue;
        }

        const amount = Number(payment.amount);

        if (!Number.isFinite(amount)) {
            continue;
        }

        if (payment.status === 'PAID') {
            paidAmount += amount;
            continue;
        }

        unpaidAmount += amount;

        if (!payment.dueDate) {
            continue;
        }

        const dueDate = new Date(payment.dueDate);

        if (dueDate < todayStart) {
            overdueAmount += amount;
            overdueCount += 1;
        } else if (dueDate.getTime() < nextDueTime) {
            nextDueTime = dueDate.getTime();
            nextDueDate = payment.dueDate;
        }
    }

    return {
        payments: payments.map(({ ownerUserId, ...payment }) => ({
            ...payment,
            unassigned: ownerUserId === null,
        })),
        paymentPlans,
        summary: {
            paidAmount: paidAmount.toFixed(2),
            unpaidAmount: unpaidAmount.toFixed(2),
            overdueAmount: overdueAmount.toFixed(2),
            overdueCount,
            nextDueDate,
            currency: 'PLN',
            schoolOverdue: ambiguousOverdue
                ? null
                : [{ amount: overdueAmount.toFixed(2), currency: 'PLN' }],
        },
    };
}

export function bffMockStudentsList(params: {
    schoolId?: string;
    page: number;
    limit: number;
    courseId?: string;
    search?: string;
    view?: string;
    filters?: readonly StudentAdvancedFilter[];
}): { success: true; data: unknown } {
    const schoolId =
        params.schoolId ??
        (params.courseId
            ? mockCoursesGetById(params.courseId)?.schoolId
            : undefined);

    if (!schoolId)
        throw createError({
            statusCode: params.courseId ? 404 : 400,
            message: 'Nie znaleziono zakresu szkoły.',
        });

    if (params.courseId !== undefined) {
        const course = mockCoursesGetById(params.courseId);

        if (!course || course.schoolId !== schoolId) {
            throw createError({
                statusCode: 404,
                message: 'Course not found',
            });
        }
    }

    for (const filter of params.filters ?? []) {
        if (
            filter.field !== 'courseId' ||
            (filter.operator !== 'eq' && filter.operator !== 'neq')
        ) {
            continue;
        }

        const course = mockCoursesGetById(filter.value);

        if (!course || course.schoolId !== schoolId) {
            throw createError({
                statusCode: 404,
                message: 'Course not found',
            });
        }
    }

    return dataSuccess(
        mockStudentsListPayload(
            schoolId,
            params.page,
            params.limit,
            params.courseId,
            params.search,
            params.view,
            params.filters,
        ),
    );
}

export function bffMockStudentDetail(studentUserId: string): {
    success: true;
    data: unknown;
} {
    const detail = mockStudentDetailPayload(studentUserId);

    if (!detail) {
        throw createError({
            statusCode: 404,
            message: 'Student not found',
        });
    }

    return dataSuccess(detail);
}

export function bffMockStudentProcessStatus(
    studentUserId: string,
    schoolId?: string,
): { success: true; data: unknown } {
    schoolId ??= mockStudentDetailPayload(studentUserId)?.schoolId;

    if (!schoolId)
        throw createError({ statusCode: 404, message: 'Student not found' });

    const status = mockStudentProcessStatusPayload(studentUserId, schoolId);

    if (!status) {
        throw createError({
            statusCode: 404,
            message: 'Student not found',
        });
    }

    return dataSuccess(status);
}

export function bffMockUpdateStudentNotes(
    studentUserId: string,
    notes: string | null,
    notesMaxLen: number,
    expectedNotes: string | null,
): { success: true; data: unknown } {
    if (mockStudentDetailPayload(studentUserId)?.notes !== expectedNotes)
        throw createError({
            statusCode: 409,
            message: 'Notatka zmieniła się w innej sesji.',
        });

    const updated = mockUpdateStudentNotes(studentUserId, notes);

    if (!updated.ok) {
        if (updated.code === 'NOT_FOUND') {
            throw createError({
                statusCode: 404,
                message: 'Nie znaleziono kursanta.',
            });
        }

        throw createError({
            statusCode: 400,
            message: `Notatka nie może przekraczać ${notesMaxLen} znaków.`,
        });
    }

    return dataSuccess({
        userId: updated.userId,
        notes: updated.notes,
    });
}

export function bffMockStudentAssignToCourse(
    studentUserId: string,
    courseId: string,
): { success: true; data: unknown } {
    const result = mockCourseParticipantAssign({
        studentUserId,
        courseId,
    });

    if (!result.ok) {
        if (result.code === 'COURSE_NOT_FOUND') {
            throw createError({
                statusCode: 404,
                message: 'Course not found',
            });
        }

        if (result.code === 'STUDENT_NOT_IN_SCHOOL') {
            throw createError({
                statusCode: 403,
                message: 'Forbidden',
            });
        }

        throw createError({
            statusCode: 409,
            message: 'Student is already enrolled in this course',
        });
    }

    return dataSuccess({ participant: result.participant });
}

export function bffMockStudentPaymentsList(
    studentUserId: string,
    summaryOnly = false,
): {
    success: true;
    data: unknown;
} {
    const data = mockStudentPaymentsPayload(studentUserId);

    return dataSuccess(
        summaryOnly
            ? { summary: { schoolOverdue: data.summary.schoolOverdue } }
            : data,
    );
}

export function bffMockCreateStudentPayment(
    studentUserId: string,
    body: {
        paymentPlanId: string;
        amount: string;
        dueDate: string | null;
        method: string | null;
    },
): { success: true; data: unknown } {
    const existingPlan = studentPaymentPlans(studentUserId).find(
        (plan) => plan.id === body.paymentPlanId,
    );

    if (!existingPlan) {
        throw createError({
            statusCode: 404,
            message: 'Payment plan not found',
        });
    }

    const dueDate = toIsoDate(body.dueDate);

    mockStudentPayments.unshift({
        ownerUserId: studentUserId,
        id: randomUUID(),
        courseId: existingPlan.courseId,
        courseName: existingPlan.courseName,
        paymentPlanId: body.paymentPlanId,
        amount: body.amount,
        currency: existingPlan.currency,
        status: 'UNPAID',
        date: dueDate ?? new Date().toISOString(),
        dueDate,
        paidAt: null,
        method: body.method,
    });

    return dataSuccess(mockStudentPaymentsPayload(studentUserId));
}

export function bffMockUpdateStudentPayment(
    studentUserId: string,
    paymentId: string,
    body: {
        dueDate?: string | null;
        method?: string | null;
        assignToStudent?: true;
    },
): { success: true; data: unknown } {
    if (body.assignToStudent) {
        const plans = studentPaymentPlans(studentUserId);
        const candidate = mockStudentPayments.find(
            (item) =>
                item.id === paymentId &&
                item.ownerUserId === null &&
                plans.some((plan) => plan.id === item.paymentPlanId),
        );

        if (!candidate)
            throw createError({
                statusCode: 409,
                message: 'Payment unavailable for assignment',
            });

        candidate.ownerUserId = studentUserId;

        return dataSuccess(mockStudentPaymentsPayload(studentUserId));
    }

    const payment = mockStudentPayments.find(
        (item) => item.id === paymentId && item.ownerUserId === studentUserId,
    );

    if (!payment) {
        throw createError({
            statusCode: 404,
            message: 'Payment not found',
        });
    }

    if ('dueDate' in body) {
        payment.dueDate = toIsoDate(body.dueDate ?? null);

        if (payment.status === 'UNPAID') {
            payment.date = payment.dueDate;
        }
    }

    if ('method' in body) {
        payment.method = body.method ?? null;
    }

    return dataSuccess(mockStudentPaymentsPayload(studentUserId));
}

export function bffMockMarkStudentPaymentPaid(
    studentUserId: string,
    paymentId: string,
): {
    success: true;
    data: unknown;
} {
    const payment = mockStudentPayments.find(
        (item) => item.id === paymentId && item.ownerUserId === studentUserId,
    );

    if (!payment) {
        throw createError({
            statusCode: 404,
            message: 'Payment not found',
        });
    }

    const alreadyPaid = payment.status === 'PAID';

    if (!alreadyPaid) {
        payment.status = 'PAID';
        payment.paidAt = new Date().toISOString();
        payment.date = payment.paidAt;
    }

    return dataSuccess({
        ...mockStudentPaymentsPayload(studentUserId),
        alreadyPaid,
    });
}

export function bffMockMarkStudentPaymentUnpaid(
    studentUserId: string,
    paymentId: string,
): {
    success: true;
    data: unknown;
} {
    const payment = mockStudentPayments.find(
        (item) => item.id === paymentId && item.ownerUserId === studentUserId,
    );

    if (!payment) {
        throw createError({
            statusCode: 404,
            message: 'Payment not found',
        });
    }

    payment.status = 'UNPAID';
    payment.paidAt = null;
    payment.date = payment.dueDate;

    return dataSuccess(mockStudentPaymentsPayload(studentUserId));
}
