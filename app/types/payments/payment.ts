export type StudentPaymentStatus = 'PAID' | 'UNPAID';

export interface StudentPaymentItem {
    unassigned?: boolean;
    id: string;
    courseId: string;
    courseName: string;
    paymentPlanId: string;
    amount: string;
    currency: string;
    status: StudentPaymentStatus;
    date: string | null;
    dueDate: string | null;
    paidAt: string | null;
    method: string | null;
}

export interface CoursePaymentTotals {
    paidAmount: string;
    unpaidAmount: string;
    overdueAmount: string;
    overdueCount: number;
    nextDueDate: string | null;
    currency: string;
}

export interface StudentPaymentsSummary extends CoursePaymentTotals {
    byCurrency?: CoursePaymentTotals[];
    schoolOverdue?: { amount: string; currency: string }[] | null;
}

export interface StudentPaymentsPayload {
    alreadyPaid?: boolean;
    payments: StudentPaymentItem[];
    paymentPlans: StudentPaymentPlan[];
    summary: StudentPaymentsSummary;
}

export interface StudentPaymentPlan {
    id: string;
    courseId: string;
    courseName: string;
    currency: string;
}

export interface CreateStudentPaymentPayload {
    paymentPlanId: string;
    amount: string;
    dueDate: string | null;
    method: string | null;
}

export interface UpdateStudentPaymentPayload {
    assignToStudent?: true;
    dueDate?: string | null;
    method?: string | null;
}

const PAYMENT_STATUS_LABELS: Record<StudentPaymentStatus, string> = {
    PAID: 'Opłacona',
    UNPAID: 'Nieopłacona',
};

export function formatPaymentStatusLabel(status: StudentPaymentStatus): string {
    return PAYMENT_STATUS_LABELS[status] ?? status;
}

export function getPaymentStatusVariant(
    status: StudentPaymentStatus,
): 'default' | 'secondary' {
    return status === 'PAID' ? 'default' : 'secondary';
}

function isPaymentStatus(value: string): value is StudentPaymentStatus {
    return value === 'PAID' || value === 'UNPAID';
}

function readString(record: Record<string, unknown>, key: string): string {
    const raw = record[key];

    return raw == null ? '' : String(raw).trim();
}

function readOptionalString(
    record: Record<string, unknown>,
    key: string,
): string | null {
    const value = readString(record, key);

    return value.length > 0 ? value : null;
}

function normalizePaymentItem(raw: unknown): StudentPaymentItem | null {
    if (!raw || typeof raw !== 'object') {
        return null;
    }

    const record = raw as Record<string, unknown>;
    const id = readString(record, 'id');
    const courseId = readString(record, 'courseId');
    const courseName = readString(record, 'courseName');
    const paymentPlanId = readString(record, 'paymentPlanId');
    const amount = readString(record, 'amount');
    const currency = readString(record, 'currency') || 'PLN';
    const statusRaw = readString(record, 'status');

    if (
        !id ||
        !courseId ||
        !courseName ||
        !paymentPlanId ||
        !amount ||
        !isPaymentStatus(statusRaw)
    ) {
        return null;
    }

    return {
        id,
        courseId,
        courseName,
        paymentPlanId,
        amount,
        currency,
        status: statusRaw,
        ...(record.unassigned === true && { unassigned: true }),
        date: readOptionalString(record, 'date'),
        dueDate: readOptionalString(record, 'dueDate'),
        paidAt: readOptionalString(record, 'paidAt'),
        method: readOptionalString(record, 'method'),
    };
}

function normalizePaymentPlan(raw: unknown): StudentPaymentPlan | null {
    if (!raw || typeof raw !== 'object') return null;

    const record = raw as Record<string, unknown>;
    const id = readString(record, 'id');
    const courseId = readString(record, 'courseId');
    const courseName = readString(record, 'courseName');

    if (!id || !courseId || !courseName) return null;

    return {
        id,
        courseId,
        courseName,
        currency: readString(record, 'currency') || 'PLN',
    };
}

const emptySummary: StudentPaymentsSummary = {
    paidAmount: '0.00',
    unpaidAmount: '0.00',
    overdueAmount: '0.00',
    overdueCount: 0,
    nextDueDate: null,
    currency: 'PLN',
};

function readCourseTotals(raw: unknown): CoursePaymentTotals {
    if (!raw || typeof raw !== 'object') {
        return emptySummary;
    }

    const record = raw as Record<string, unknown>;

    return {
        paidAmount: readString(record, 'paidAmount') || '0.00',
        unpaidAmount: readString(record, 'unpaidAmount') || '0.00',
        overdueAmount: readString(record, 'overdueAmount') || '0.00',
        overdueCount: Number(readString(record, 'overdueCount')) || 0,
        nextDueDate: readOptionalString(record, 'nextDueDate'),
        currency: readString(record, 'currency') || 'PLN',
    };
}

function readSchoolOverdue(
    raw: unknown,
): StudentPaymentsSummary['schoolOverdue'] {
    if (!Array.isArray(raw) || raw.length === 0) return null;

    const totals: { amount: string; currency: string }[] = [];

    for (const item of raw) {
        if (
            !item ||
            typeof item !== 'object' ||
            typeof item.amount !== 'string' ||
            !/^\d+(\.\d+)?$/.test(item.amount) ||
            typeof item.currency !== 'string' ||
            !/^[A-Z]{3}$/.test(item.currency)
        )
            return null;

        totals.push({ amount: item.amount, currency: item.currency });
    }

    return totals;
}

function readSummary(raw: unknown): StudentPaymentsSummary {
    const summary = readCourseTotals(raw);

    if (!raw || typeof raw !== 'object') return summary;

    const record = raw as Record<string, unknown>;

    return {
        ...summary,
        ...(Array.isArray(record.byCurrency)
            ? { byCurrency: record.byCurrency.map(readCourseTotals) }
            : {}),
        ...('schoolOverdue' in record
            ? { schoolOverdue: readSchoolOverdue(record.schoolOverdue) }
            : {}),
    };
}

export function normalizeStudentPayments(data: unknown): StudentPaymentItem[] {
    if (Array.isArray(data)) {
        return data
            .map((item) => normalizePaymentItem(item))
            .filter(
                (payment): payment is StudentPaymentItem => payment !== null,
            );
    }

    if (!data || typeof data !== 'object') {
        return [];
    }

    const record = data as Record<string, unknown>;

    for (const key of ['payments', 'items', 'data'] as const) {
        const nested = record[key];

        if (Array.isArray(nested)) {
            return normalizeStudentPayments(nested);
        }
    }

    return [];
}

export function normalizeStudentPaymentsPayload(
    data: unknown,
): StudentPaymentsPayload {
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
        return {
            payments: normalizeStudentPayments(data),
            paymentPlans: [],
            summary: emptySummary,
        };
    }

    const record = data as Record<string, unknown>;

    return {
        ...(typeof record.alreadyPaid === 'boolean'
            ? { alreadyPaid: record.alreadyPaid }
            : {}),
        payments: normalizeStudentPayments(record.payments ?? data),
        paymentPlans: Array.isArray(record.paymentPlans)
            ? record.paymentPlans
                  .map(normalizePaymentPlan)
                  .filter((plan): plan is StudentPaymentPlan => plan !== null)
            : [],
        summary: readSummary(record.summary),
    };
}
