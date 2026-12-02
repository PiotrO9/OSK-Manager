import { describe, expect, it } from 'vitest';
import {
    buildManagerLessonInstructorsForSelect,
    buildManagerLessonVehiclesForSelect,
    parseInstructorListItemFromApi,
} from '~/utils/lessons/managerLessonEditReferences';
import type { InstructorListItem } from '~/types/instructors/instructor';
import type { Vehicle } from '~/types/vehicles/vehicle';

const instructor: InstructorListItem = {
    id: 'instructor-1',
    firstName: 'Jan',
    lastName: 'Kowalski',
    email: 'jan@example.test',
    avatarUrl: null,
};

const vehicle: Vehicle = {
    supportedCourseTypes: [{ id: 'type-b', code: 'B', name: 'B' }],
    id: 'vehicle-1',
    name: 'Toyota Yaris',
    registrationNumber: 'WA12345',
    status: 'ACTIVE',
    unavailableUntil: null,
    isDefault: false,
    inspectionDate: null,
    insuranceDate: null,
    modelYear: null,
    mileageKm: null,
    updatedAt: null,
};

describe('manager lesson edit reference helpers', () => {
    it('normalizes nested instructor payload variants', () => {
        expect(
            parseInstructorListItemFromApi({
                id: ' instructor-1 ',
                first_name: ' Jan ',
                last_name: ' Kowalski ',
                Email: ' jan@example.test ',
                avatarUrl: ' ',
                phone: '123',
            }),
        ).toEqual(instructor);
    });

    it('prefers camelCase fields and leaves phone outside the lesson contract', () => {
        expect(
            parseInstructorListItemFromApi({
                id: ' instructor-2 ',
                firstName: ' Ewa ',
                first_name: 'Inne',
                lastName: ' Lis ',
                last_name: 'Inne',
                email: ' ewa@example.test ',
                Email: 'other@example.test',
                avatarUrl: ' /ewa.png ',
                avatar_url: '/old.png',
                phone: '123',
            }),
        ).toStrictEqual({
            id: 'instructor-2',
            firstName: 'Ewa',
            lastName: 'Lis',
            email: 'ewa@example.test',
            avatarUrl: '/ewa.png',
        });
    });

    it.each([null, {}, { id: 42 }, { id: '  ' }])(
        'rejects invalid lesson instructor %p',
        (raw) => {
            expect(parseInstructorListItemFromApi(raw)).toBeNull();
        },
    );

    it('prepends a synthetic instructor when the selected one is missing', () => {
        expect(
            buildManagerLessonInstructorsForSelect({
                instructors: [instructor],
                selectedInstructorId: 'instructor-2',
                fallbackLabel: 'Anna Nowak',
            }),
        ).toEqual([
            {
                id: 'instructor-2',
                firstName: 'Anna Nowak',
                lastName: '',
                email: '',
                avatarUrl: null,
            },
            instructor,
        ]);
    });

    it('keeps the existing instructor list when the selected one is present', () => {
        expect(
            buildManagerLessonInstructorsForSelect({
                instructors: [instructor],
                selectedInstructorId: 'instructor-1',
                fallbackLabel: 'Anna Nowak',
            }),
        ).toEqual([instructor]);
    });

    it('keeps available substitutes even when the course has an assigned instructor', () => {
        const assigned = {
            ...instructor,
            id: 'instructor-2',
            firstName: 'Anna',
        };
        const unrelated = {
            ...instructor,
            id: 'instructor-3',
            firstName: 'Ola',
        };

        expect(
            buildManagerLessonInstructorsForSelect({
                instructors: [instructor, assigned, unrelated],
                selectedInstructorId: instructor.id,
                assignedInstructorId: assigned.id,
            }),
        ).toEqual([instructor, assigned, unrelated]);
    });

    it('does not add an unavailable course instructor to the options', () => {
        expect(
            buildManagerLessonInstructorsForSelect({
                instructors: [instructor],
                selectedInstructorId: instructor.id,
                assignedInstructorId: 'instructor-2',
                assignedInstructor: {
                    id: 'instructor-2',
                    name: 'Anna Nowak',
                },
            }).map((item) => ({ id: item.id, firstName: item.firstName })),
        ).toEqual([{ id: instructor.id, firstName: instructor.firstName }]);
    });

    it('prepends a synthetic vehicle from fallback data when missing', () => {
        expect(
            buildManagerLessonVehiclesForSelect({
                vehicles: [vehicle],
                selectedVehicleId: 'vehicle-2',
                fallbackVehicle: { ...vehicle, id: 'vehicle-2' },
            }),
        ).toEqual([{ ...vehicle, id: 'vehicle-2' }, vehicle]);
    });
});
