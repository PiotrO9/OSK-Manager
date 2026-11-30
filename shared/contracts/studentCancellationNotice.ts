/** Same range as the nonnegative PostgreSQL INTEGER school setting. */
export function isStudentCancellationNoticeHours(
    value: unknown,
): value is number {
    return (
        typeof value === 'number' &&
        Number.isInteger(value) &&
        value >= 0 &&
        value <= 2147483647
    );
}
