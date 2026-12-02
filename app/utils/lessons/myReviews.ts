import { formatPolishCount } from '~/utils/text/polishPlural';
import type { LessonRatingsPeriod } from '~/types/lessons/lessonRating';

export type MyReviewsPeriod = Extract<
    LessonRatingsPeriod,
    'last7days' | 'last30days' | 'all'
>;

export function formatLessonRatingValue(value: number | null): string {
    if (value === null || !Number.isFinite(value)) {
        return '—';
    }

    return new Intl.NumberFormat('pl-PL', {
        minimumFractionDigits: 0,
        maximumFractionDigits: 2,
    }).format(value);
}

export function formatLessonRatingCount(count: number): string {
    const safeCount = Math.max(0, Math.trunc(count));

    return formatPolishCount(safeCount, ['opinia', 'opinie', 'opinii']);
}
