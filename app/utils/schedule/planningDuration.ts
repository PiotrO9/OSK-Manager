export interface PlanningDurationPolicy {
    defaultMinutes: number;
    minMinutes: number;
    maxMinutes: number;
}

export function getPlanningDurationOptions(
    policy: PlanningDurationPolicy | null | undefined,
    remainingMinutes: number,
): number[] {
    if (!policy) return [];

    // The availability endpoint accepts durations between 15 and 240 minutes.
    const min = Math.max(15, policy.minMinutes);
    const max = Math.min(240, policy.maxMinutes, remainingMinutes);

    if (!Number.isInteger(min) || !Number.isInteger(max) || max < min)
        return [];

    const options = new Set([min, max]);

    if (policy.defaultMinutes >= min && policy.defaultMinutes <= max)
        options.add(policy.defaultMinutes);

    for (let minutes = Math.ceil(min / 15) * 15; minutes <= max; minutes += 15)
        options.add(minutes);

    return [...options].sort((a, b) => a - b);
}
