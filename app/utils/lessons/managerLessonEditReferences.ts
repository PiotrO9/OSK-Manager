import type { InstructorListItem } from '~/types/instructors/instructor';
import type { AssignedCourseInstructor } from '~/types/lessons/managerLesson';
import type { StudentDetail } from '~/types/students/student';
import type { Vehicle } from '~/types/vehicles/vehicle';

export { readInstructorReference as parseInstructorListItemFromApi } from '~/utils/instructors/instructorReference';

export function formatManagerLessonInstructorDisplayName(
    item: InstructorListItem,
): string {
    const parts = [item.firstName, item.lastName]
        .map((part) => part.trim())
        .filter((part) => part.length > 0);

    return parts.length > 0 ? parts.join(' ') : '—';
}

export function formatManagerLessonStudentDisplayName(
    student: StudentDetail,
): string {
    const parts = [student.firstName, student.lastName]
        .map((part) => part.trim())
        .filter((part) => part.length > 0);

    return parts.length > 0 ? parts.join(' ') : '—';
}

export function buildManagerLessonInstructorsForSelect(params: {
    instructors: readonly InstructorListItem[];
    selectedInstructorId: string;
    assignedInstructorId?: string | null;
    assignedInstructor?: AssignedCourseInstructor | null;
    embeddedInstructor?: InstructorListItem;
    fallbackLabel?: string | null;
}): InstructorListItem[] {
    const list = [...params.instructors];
    const id = params.selectedInstructorId.trim();

    if (!id || list.some((item) => item.id === id)) {
        return list;
    }

    const embedded =
        params.embeddedInstructor?.id === id ? params.embeddedInstructor : null;
    const fallback = params.fallbackLabel?.trim();
    const synthetic: InstructorListItem = embedded ?? {
        id,
        firstName: fallback ? fallback : 'Aktualny',
        lastName: '',
        email: '',
        avatarUrl: null,
    };

    return [synthetic, ...list];
}

export function buildManagerLessonVehiclesForSelect(params: {
    vehicles: readonly Vehicle[];
    selectedVehicleId: string;
    embeddedVehicle?: Vehicle;
    fallbackVehicle?: Vehicle | null;
}): Vehicle[] {
    const list = [...params.vehicles];
    const id = params.selectedVehicleId.trim();

    if (!id || list.some((vehicle) => vehicle.id === id)) {
        return list;
    }

    const embedded =
        params.embeddedVehicle?.id === id ? params.embeddedVehicle : null;
    const fallback = params.fallbackVehicle;
    const synthetic: Vehicle = embedded ?? {
        id,
        name: fallback?.name ?? 'Aktualny pojazd',
        registrationNumber: fallback?.registrationNumber ?? '—',
        supportedCourseTypes: fallback?.supportedCourseTypes ?? [],
        status: fallback?.status ?? 'ACTIVE',
        unavailableUntil: fallback?.unavailableUntil ?? null,
        isDefault: fallback?.isDefault ?? false,
        inspectionDate: fallback?.inspectionDate ?? null,
        insuranceDate: fallback?.insuranceDate ?? null,
        modelYear: fallback?.modelYear ?? null,
        mileageKm: fallback?.mileageKm ?? null,
        updatedAt: fallback?.updatedAt ?? null,
    };

    return [synthetic, ...list];
}
