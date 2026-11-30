import { describe, expect, it } from 'vitest';
import { bffMockEventsPost } from '~~/server/utils/events/eventsMockBff';
import { bffMockLessonsPost } from '~~/server/utils/lessons/lessonsMockBff';
import { mockStudentsListPayload } from '~~/server/utils/students/mockStudentsList';
import {
    bffMockStudentPaymentsList,
    bffMockUpdateStudentPayment,
} from '~~/server/utils/students/studentsMockBff';
import {
    bffMockVehiclesList,
    bffMockVehiclesUpdateStatus,
} from '~~/server/utils/vehicles/vehiclesMockBff';

describe('mock BFF adapters', () => {
    it('returns vehicle lists in the BFF success envelope', () => {
        expect(bffMockVehiclesList('school-1')).toMatchObject({
            success: true,
            data: expect.any(Array),
        });
    });

    it('returns temporary vehicle unavailability from the mock BFF', () => {
        const vehicle = (
            bffMockVehiclesList('school-temp').data as Array<{ id: string }>
        )[0];

        if (!vehicle) {
            throw new Error('Expected mock vehicle for school-temp');
        }

        expect(
            bffMockVehiclesUpdateStatus(vehicle.id, {
                status: 'UNAVAILABLE',
                unavailableUntil: '2026-07-10',
            }),
        ).toMatchObject({
            success: true,
            data: {
                status: 'UNAVAILABLE',
                unavailableUntil: '2026-07-10',
            },
        });
    });

    it('assigns an unresolved installment to exactly one student', () => {
        const students = mockStudentsListPayload(
            'payment-scope-tests',
            1,
            40,
        ).data;
        const paymentsFor = (userId: string) =>
            bffMockStudentPaymentsList(userId).data as {
                payments: { id: string; unassigned: boolean }[];
                summary: { unpaidAmount: string };
            };
        const first = students[0]!;
        const candidate = paymentsFor(first.userId).payments[0]!;
        const peer = students.find(
            (student) =>
                student.userId !== first.userId &&
                paymentsFor(student.userId).payments.some(
                    (row) => row.id === candidate.id,
                ),
        )!;

        expect(candidate.unassigned).toBe(true);
        expect(paymentsFor(peer.userId).summary.unpaidAmount).toBe('0.00');
        bffMockUpdateStudentPayment(first.userId, candidate.id, {
            assignToStudent: true,
        });
        expect(paymentsFor(first.userId).payments).toContainEqual(
            expect.objectContaining({ id: candidate.id, unassigned: false }),
        );
        expect(paymentsFor(first.userId).summary.unpaidAmount).toBe('500.00');
        expect(
            paymentsFor(peer.userId).payments.some(
                (row) => row.id === candidate.id,
            ),
        ).toBe(false);
        expect(paymentsFor(peer.userId).summary.unpaidAmount).toBe('0.00');
    });

    it('creates mock lesson payloads in the BFF success envelope', () => {
        expect(
            bffMockLessonsPost({
                courseId: 'course-1',
                studentId: 'student-1',
                instructorId: 'instructor-1',
                vehicleId: 'vehicle-1',
                lessonType: 'PRACTICE',
                startTime: '2026-06-26T09:00:00.000Z',
                endTime: '2026-06-26T10:00:00.000Z',
            }),
        ).toMatchObject({
            success: true,
            data: {
                lesson: {
                    instructorId: 'instructor-1',
                    vehicleId: 'vehicle-1',
                    lessonType: 'PRACTICE',
                    status: 'SCHEDULED',
                },
            },
        });
    });

    it('creates mock event payloads in the BFF success envelope', () => {
        expect(
            bffMockEventsPost({
                instructorId: 'instructor-1',
                type: 'DRIVE',
                startTime: '2026-06-26T09:00:00.000Z',
                endTime: '2026-06-26T10:00:00.000Z',
                vehicleId: 'vehicle-1',
            }),
        ).toMatchObject({
            success: true,
            data: {
                event: {
                    instructorId: 'instructor-1',
                    type: 'DRIVE',
                    vehicleId: 'vehicle-1',
                },
            },
        });
    });
});
