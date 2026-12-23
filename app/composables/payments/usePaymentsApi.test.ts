import { beforeEach, describe, expect, it, vi } from 'vitest';
import { normalizeStudentPaymentsPayload } from '~/types/payments/payment';

const requestBffData = vi.fn();

describe('usePaymentsApi', () => {
    it.each([true, false])(
        'keeps the mark-paid result (%s) with the full balance',
        (alreadyPaid) => {
            const payload = {
                alreadyPaid,
                payments: [],
                paymentPlans: [],
                summary: {
                    paidAmount: '100.00',
                    unpaidAmount: '0.00',
                    overdueAmount: '0.00',
                    overdueCount: 0,
                    nextDueDate: null,
                    currency: 'PLN',
                },
            };

            expect(normalizeStudentPaymentsPayload(payload)).toEqual(payload);
        },
    );
    it('preserves confirmed currency amounts and keeps unknown individual debt unavailable', () => {
        const schoolOverdue = [
            { amount: '0.00', currency: 'EUR' },
            { amount: '0.00', currency: 'PLN' },
        ];
        const normalize = (raw: unknown) =>
            normalizeStudentPaymentsPayload({ summary: { schoolOverdue: raw } })
                .summary.schoolOverdue;

        expect(normalize(schoolOverdue)).toEqual(schoolOverdue);
        expect(normalize(null)).toBeNull();
        expect(normalize([{ amount: '', currency: 'EUR' }])).toBeNull();
        expect(normalize([])).toBeNull();
        expect(
            normalizeStudentPaymentsPayload({}).summary.schoolOverdue,
        ).toBeUndefined();
    });
    beforeEach(() => {
        vi.clearAllMocks();
        vi.stubGlobal('requestBffData', requestBffData);
    });

    it('keeps the payments summary returned for the current student', async () => {
        requestBffData.mockImplementation(
            async (
                _method: string,
                _path: string,
                options: { normalize: (data: unknown) => unknown },
            ) =>
                options.normalize({
                    payments: [
                        {
                            id: 'payment-1',
                            courseId: 'course-1',
                            courseName: 'Kategoria B',
                            paymentPlanId: 'plan-1',
                            amount: '900.00',
                            currency: 'PLN',
                            status: 'UNPAID',
                            date: '2026-08-26T00:00:00.000Z',
                            dueDate: '2026-08-26T00:00:00.000Z',
                            paidAt: null,
                            method: null,
                        },
                    ],
                    summary: {
                        paidAmount: '0.00',
                        unpaidAmount: '900.00',
                        overdueAmount: '900.00',
                        overdueCount: 1,
                        nextDueDate: null,
                        currency: 'PLN',
                    },
                }),
        );
        const { usePaymentsApi } = await import('./usePaymentsApi');
        const api = usePaymentsApi();

        const result = await api.fetchMyPayments();

        expect(result.summary).toEqual({
            paidAmount: '0.00',
            unpaidAmount: '900.00',
            overdueAmount: '900.00',
            overdueCount: 1,
            nextDueDate: null,
            currency: 'PLN',
        });
        expect(result.payments).toHaveLength(1);
    });

    it('normalizes payment plans independently of payment rows', async () => {
        requestBffData.mockImplementation(
            async (
                _method: string,
                _path: string,
                options: { normalize: (data: unknown) => unknown },
            ) =>
                options.normalize({
                    payments: [],
                    paymentPlans: [
                        {
                            id: 'plan-1',
                            courseId: 'course-1',
                            courseName: 'Kurs B',
                            currency: 'PLN',
                        },
                    ],
                }),
        );
        const { usePaymentsApi } = await import('./usePaymentsApi');

        const result = await usePaymentsApi().fetchStudentPayments(
            'student-1',
            'school-1',
        );

        expect(result.payments).toEqual([]);
        expect(result.paymentPlans).toEqual([
            {
                id: 'plan-1',
                courseId: 'course-1',
                courseName: 'Kurs B',
                currency: 'PLN',
            },
        ]);
    });

    it('creates payment without redundant school id', async () => {
        requestBffData.mockResolvedValue({ payments: [], summary: {} });
        const { usePaymentsApi } = await import('./usePaymentsApi');
        const api = usePaymentsApi();

        await api.createStudentPayment(' student-1 ', {
            paymentPlanId: 'plan-1',
            amount: '1200.00',
            dueDate: '2026-09-01',
            method: null,
        });

        expect(requestBffData).toHaveBeenCalledWith(
            'POST',
            '/api/students/student-1/payments',
            {
                body: {
                    paymentPlanId: 'plan-1',
                    amount: '1200.00',
                    dueDate: '2026-09-01',
                    method: null,
                },
                fallbackMessage: 'Nie udało się dodać płatności.',
                normalize: expect.any(Function),
            },
        );
    });

    it('sends assignment as an explicit standalone action', async () => {
        requestBffData.mockResolvedValue({ payments: [], summary: {} });
        const { usePaymentsApi } = await import('./usePaymentsApi');

        await usePaymentsApi().updateStudentPayment('anna', 'legacy', {
            assignToStudent: true,
        });
        expect(requestBffData).toHaveBeenCalledWith(
            'PATCH',
            '/api/students/anna/payments/legacy',
            expect.objectContaining({ body: { assignToStudent: true } }),
        );
    });
    it('marks payment paid without redundant school id', async () => {
        requestBffData.mockResolvedValue({ payments: [], summary: {} });
        const { usePaymentsApi } = await import('./usePaymentsApi');
        const api = usePaymentsApi();

        await api.markStudentPaymentPaid(' student-1 ', ' payment-1 ');

        expect(requestBffData).toHaveBeenCalledWith(
            'PATCH',
            '/api/students/student-1/payments/payment-1/mark-paid',
            {
                body: {},
                fallbackMessage:
                    'Nie udało się oznaczyć płatności jako opłaconej.',
                normalize: expect.any(Function),
            },
        );
    });
});
