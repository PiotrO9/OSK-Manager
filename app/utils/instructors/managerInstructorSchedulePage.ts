import { appPaths } from '~~/shared/routing/appPaths';
export { formatScheduleLessonDateTime as formatManagerInstructorScheduleRangeLabel } from '~/utils/schedule/managerScheduleLessonTable';

export interface ManagerInstructorScheduleRouteLike {
    params: {
        id?: unknown;
    };
    query?: Record<string, unknown>;
}

export function getManagerInstructorScheduleRouteString(raw: unknown): string {
    if (typeof raw === 'string') {
        return raw.trim();
    }

    if (Array.isArray(raw)) {
        return String(raw[0] ?? '').trim();
    }

    return '';
}

export function getManagerInstructorScheduleInstructorId(
    route: ManagerInstructorScheduleRouteLike,
): string {
    return getManagerInstructorScheduleRouteString(route.params.id);
}

export function formatManagerInstructorScheduleWeekCompact(
    monday: Date,
): string {
    const start = new Date(
        monday.getFullYear(),
        monday.getMonth(),
        monday.getDate(),
    );
    const end = new Date(
        monday.getFullYear(),
        monday.getMonth(),
        monday.getDate() + 6,
    );

    if (start.getMonth() !== end.getMonth()) {
        const shortDate = new Intl.DateTimeFormat('pl-PL', {
            day: 'numeric',
            month: 'short',
        });

        return `${shortDate.format(start)} – ${shortDate.format(end)}`;
    }

    const endLabel = new Intl.DateTimeFormat('pl-PL', {
        day: 'numeric',
        month: 'long',
    }).format(end);

    return `${start.getDate()}–${endLabel}`;
}

export function formatManagerInstructorScheduleWeekLabel(d: Date): string {
    return new Intl.DateTimeFormat('pl-PL', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
    }).format(d);
}

export function buildManagerInstructorScheduleBackHref(instructorId: string) {
    const id = instructorId.trim();

    if (!id) {
        return appPaths.managerInstructors();
    }

    return appPaths.managerInstructor(id);
}
