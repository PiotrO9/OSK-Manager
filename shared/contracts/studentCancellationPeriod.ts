export function readChangedLessonPeriod(details: unknown) {
    if (!details || typeof details !== 'object') return undefined;

    const { currentStartTime, currentEndTime } = details as Record<
        string,
        unknown
    >;

    if (
        typeof currentStartTime !== 'string' ||
        typeof currentEndTime !== 'string' ||
        !(Date.parse(currentStartTime) < Date.parse(currentEndTime))
    )
        return undefined;

    return { currentStartTime, currentEndTime };
}
