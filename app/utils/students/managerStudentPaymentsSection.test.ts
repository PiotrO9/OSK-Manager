import { describe, expect, it } from 'vitest';
import type { StudentPaymentItem } from '~/types/payments/payment';
import {
    buildCreateStudentPaymentPayload,
    buildStudentPaymentEditState,
    buildStudentPaymentPlanOptions,
    buildUpdateStudentPaymentPayload,
    canCreateStudentPayment,
    formatStudentPaymentAmount,
    formatStudentPaymentDate,
    toStudentPaymentDateInput,
} from './managerStudentPaymentsSection';

const payment = (
    overrides: Partial<StudentPaymentItem> = {},
): StudentPaymentItem => ({
    id: 'payment-1',
    courseId: 'course-1',
    courseName: 'Kurs B',
    paymentPlanId: 'plan-1',
    amount: '1000.00',
    currency: 'PLN',
    status: 'UNPAID',
    date: null,
    dueDate: '2026-09-12T00:00:00.000Z',
    paidAt: null,
    method: 'przelew',
    ...overrides,
});

describe('manager student payments section utilities', () => {
    it('formats amounts and preserves non-numeric values', () => {
        expect(formatStudentPaymentAmount('1000.00', 'PLN')).toMatch(
            /^1000\s*zł$/,
        );
        expect(formatStudentPaymentAmount('1000,50', 'PLN')).toMatch(
            /^1000,50\s*zł$/,
        );
        expect(formatStudentPaymentAmount('brak', 'PLN')).toBe('brak PLN');
        expect(formatStudentPaymentAmount('100', '')).toMatch(/^100\s*zł$/);
        expect(formatStudentPaymentAmount('12,50', '')).toMatch(/^12,50\s*zł$/);
        expect(formatStudentPaymentAmount('brak', '')).toBe('brak');
    });

    it('formats payment dates and date inputs', () => {
        expect(toStudentPaymentDateInput(null)).toBe('');
        expect(toStudentPaymentDateInput('2026-09-12T00:00:00.000Z')).toBe(
            '2026-09-12',
        );
        expect(formatStudentPaymentDate(null)).toBe('-');
        expect(formatStudentPaymentDate('invalid')).toBe('invalid');
        expect(formatStudentPaymentDate('2026-09-12T00:00:00.000Z')).toBe(
            '12.09.2026',
        );
    });

    it('offers a plan even before the first payment and deduplicates plans', () => {
        expect(
            buildStudentPaymentPlanOptions([
                {
                    id: 'plan-1',
                    courseId: 'course-1',
                    courseName: 'Kurs B',
                    currency: 'PLN',
                },
                {
                    id: 'plan-1',
                    courseId: 'course-1',
                    courseName: 'Kurs B',
                    currency: 'PLN',
                },
                {
                    id: 'plan-2',
                    courseId: 'course-2',
                    courseName: 'Kurs A',
                    currency: 'PLN',
                },
            ]),
        ).toEqual([
            { id: 'plan-1', label: 'Kurs B' },
            { id: 'plan-2', label: 'Kurs A' },
        ]);
    });

    it('builds edit state from a payment item', () => {
        expect(buildStudentPaymentEditState(payment())).toEqual({
            dueDate: '2026-09-12',
            method: 'przelew',
        });
        expect(
            buildStudentPaymentEditState(
                payment({ dueDate: null, method: null }),
            ),
        ).toEqual({
            dueDate: '',
            method: '',
        });
    });

    it.each([
        '',
        ' ',
        '0',
        '00,00',
        '-9',
        '1,0,1',
        'abc',
        '0.001',
        '1.',
        '1e3',
    ])('blocks invalid amount %j', (amount) => {
        expect(canCreateStudentPayment('plan', amount, false)).toBe(false);
    });

    it.each([
        ['0,01', '0.01'],
        ['125,45', '125.45'],
        ['1.10', '1.10'],
        ['125', '125'],
    ])('sends %s as a decimal string', (amount, expected) => {
        expect(canCreateStudentPayment('plan', amount, false)).toBe(true);
        expect(
            buildCreateStudentPaymentPayload({
                paymentPlanId: 'plan',
                amount,
                dueDate: '',
                method: '',
            }).amount,
        ).toBe(expected);
    });

    it('guards payment creation and builds create/update payloads', () => {
        expect(canCreateStudentPayment('plan-1', '10', false)).toBe(true);
        expect(canCreateStudentPayment('', '10', false)).toBe(false);
        expect(canCreateStudentPayment('plan-1', ' ', false)).toBe(false);
        expect(canCreateStudentPayment('plan-1', '10', true)).toBe(false);

        expect(
            buildCreateStudentPaymentPayload({
                paymentPlanId: 'plan-1',
                amount: ' 10,50 ',
                dueDate: '',
                method: ' przelew ',
            }),
        ).toEqual({
            paymentPlanId: 'plan-1',
            amount: '10.50',
            dueDate: null,
            method: 'przelew',
        });

        expect(
            buildUpdateStudentPaymentPayload({
                dueDate: '',
                method: ' gotówka ',
            }),
        ).toEqual({
            dueDate: null,
            method: 'gotówka',
        });
    });
});
