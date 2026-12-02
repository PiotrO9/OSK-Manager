import type { InstructorListItem } from '~/types/instructors/instructor';
import { readAvatarUrlFromRecord } from '~/types/profileAvatar';

export function readInstructorReference(
    raw: unknown,
): InstructorListItem | null {
    if (!raw || typeof raw !== 'object') {
        return null;
    }

    const record = raw as Record<string, unknown>;
    const id = typeof record.id === 'string' ? record.id.trim() : '';

    if (!id) {
        return null;
    }

    const firstName =
        typeof record.firstName === 'string'
            ? record.firstName.trim()
            : typeof record.first_name === 'string'
              ? record.first_name.trim()
              : '';
    const lastName =
        typeof record.lastName === 'string'
            ? record.lastName.trim()
            : typeof record.last_name === 'string'
              ? record.last_name.trim()
              : '';
    const email =
        typeof record.email === 'string'
            ? record.email.trim()
            : typeof record.Email === 'string'
              ? record.Email.trim()
              : '';

    return {
        id,
        firstName,
        lastName,
        email,
        avatarUrl: readAvatarUrlFromRecord(record),
    };
}
