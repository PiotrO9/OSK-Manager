import { beforeEach, describe, expect, it, vi } from 'vitest';
import { computed, nextTick, reactive, ref, watch } from 'vue';

const requestBffData = vi.fn();
const fetchScheduleForStudent = vi.fn();
const fetchProcessStatus = vi.fn();
const fetchStudentPayments = vi.fn();
const createStudentPayment = vi.fn();
const updateStudentPayment = vi.fn();
const markStudentPaymentPaid = vi.fn();
const markStudentPaymentUnpaid = vi.fn();

function installNuxtStudentDetailsGlobals(route: {
    params: Record<string, unknown>;
    query: Record<string, unknown>;
}): void {
    vi.stubGlobal('onMounted', vi.fn());
    vi.stubGlobal('ref', ref);
    vi.stubGlobal('computed', computed);
    vi.stubGlobal('watch', watch);
    vi.stubGlobal('useRoute', () => route);
    vi.stubGlobal('useRouter', () => ({
        replace: vi.fn(),
    }));
    vi.stubGlobal('usePageMeta', vi.fn());
    vi.stubGlobal('requestBffData', requestBffData);
    vi.stubGlobal('useScheduleApi', () => ({
        fetchScheduleForStudent,
    }));
    vi.stubGlobal('useStudentsApi', () => ({
        fetchProcessStatus,
    }));
    vi.stubGlobal('useAppToast', () => ({ addToast: vi.fn() }));
    vi.stubGlobal('usePaymentsApi', () => ({
        createStudentPayment,
        fetchStudentPayments,
        markStudentPaymentPaid,
        markStudentPaymentUnpaid,
        updateStudentPayment,
    }));
}

describe('useManagerStudentDetailsPage', () => {
    beforeEach(() => {
        vi.unstubAllGlobals();
        vi.clearAllMocks();
    });

    it('loads student details without school id in the route', async () => {
        requestBffData.mockResolvedValue({
            id: 'student-profile-1',
            userId: 'student-user-1',
            schoolId: 'school-1',
            firstName: 'Anna',
            lastName: 'Nowak',
            email: 'anna@example.com',
            pkkNumber: null,
            notes: null,
            courses: [],
        });
        fetchProcessStatus.mockResolvedValue({ steps: [] });
        fetchStudentPayments.mockResolvedValue({
            payments: [],
            summary: {
                paidAmount: '0.00',
                unpaidAmount: '0.00',
                overdueAmount: '0.00',
                overdueCount: 0,
                nextDueDate: null,
                currency: 'PLN',
            },
        });
        fetchScheduleForStudent.mockResolvedValue([]);
        const route = reactive({
            params: { userId: 'student-user-1' },
            query: {},
        });

        installNuxtStudentDetailsGlobals(route);
        const { useManagerStudentDetailsPage } =
            await import('./useManagerStudentDetailsPage');
        const page = useManagerStudentDetailsPage();

        expect(requestBffData).not.toHaveBeenCalled();
        expect(fetchProcessStatus).not.toHaveBeenCalled();
        expect(fetchStudentPayments).not.toHaveBeenCalled();
        vi.mocked(onMounted).mock.calls[0]![0]();

        await nextTick();
        await Promise.resolve();
        await nextTick();

        expect(page.student.value?.schoolId).toBe('school-1');
        expect(page.isLoading.value).toBe(false);
        expect(requestBffData).toHaveBeenCalledTimes(1);
        expect(fetchProcessStatus).not.toHaveBeenCalled();
        expect(fetchStudentPayments).toHaveBeenLastCalledWith(
            'student-user-1',
            undefined,
            true,
        );
        expect(fetchStudentPayments).toHaveBeenCalledTimes(1);
        expect(page.errorMessage.value).toBeNull();
        expect(requestBffData).toHaveBeenCalledWith(
            'GET',
            '/api/students/student-user-1',
            {
                fallbackMessage: 'Nie udało się wczytać danych kursanta.',
            },
        );

        requestBffData.mockResolvedValue({
            ...page.student.value,
            id: 'student-profile-2',
            userId: 'student-user-2',
            firstName: 'Jan',
        });
        route.params.userId = 'student-user-2';
        await nextTick();
        await Promise.resolve();
        expect(page.student.value?.firstName).toBe('Jan');
        expect(fetchStudentPayments).toHaveBeenLastCalledWith(
            'student-user-2',
            undefined,
            true,
        );
        page.handleTabOpened('payments');
        page.handleTabOpened('payments');
        page.handleTabOpened('formalities');
        page.handleTabOpened('formalities');
        expect(fetchStudentPayments).toHaveBeenCalledTimes(3);
        expect(fetchProcessStatus).toHaveBeenCalledTimes(1);
        expect(fetchStudentPayments).toHaveBeenLastCalledWith('student-user-2');
        expect(fetchProcessStatus).toHaveBeenLastCalledWith({
            userId: 'student-user-2',
        });
    });
});
