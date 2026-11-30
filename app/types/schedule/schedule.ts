/** Lekcja w odpowiedzi GET /schedule, GET /schedule/me (BE ScheduleItemDto). */

export type LessonTypeCode = 'THEORY' | 'PRACTICE';

export interface SchedulePersonRef {
    id: string;
    firstName: string;
    lastName: string;
    avatarUrl?: string | null;
}

export interface ScheduleVehicleRef {
    id: string;
    name: string;
    registrationNumber: string;
}

export interface ScheduleLessonRating {
    id: string;
    rating: number;
    comment: string | null;
    createdAt: string;
}

export interface ScheduleLessonItem {
    cancellation?: {
        at: string | null;
        by: { firstName: string; lastName: string } | null;
    };
    id: string;
    /** `lesson` | `instructor_event` — z BE GET /schedule (opcjonalnie w odpowiedzi). */
    kind?: string;
    type: LessonTypeCode | string;
    status: string;
    studentCancellation?: {
        deadline: string;
        noticeHours: number;
        allowed: boolean;
    };
    startTime: string;
    endTime: string;
    /** Kod kategorii kursu, np. `A`, `B`, `C`; brak dla bloków bez kursu. */
    categoryCode?: string | null;
    instructor?: SchedulePersonRef;
    student?: SchedulePersonRef;
    vehicle?: ScheduleVehicleRef;
    rating?: ScheduleLessonRating | null;
    /** Tylko eventy instruktora (np. zajęcia grupowe). */
    capacity?: number | null;
    participantCount?: number | null;
    students?: SchedulePersonRef[];
}
