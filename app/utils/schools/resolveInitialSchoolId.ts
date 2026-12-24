import type { DrivingSchool } from '~/types/schools/drivingSchool';

export function resolveInitialSchoolId(
    schools: Pick<DrivingSchool, 'id' | 'isDefault'>[],
    preferred?: string | null,
): string {
    return (
        schools.find((school) => school.id === preferred)?.id ??
        schools.find((school) => school.isDefault)?.id ??
        schools[0]?.id ??
        ''
    );
}
