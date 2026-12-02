import type { AvailabilitySlot } from '~/types/instructors/instructorSlots';

export interface ConnectedSlot<T extends AvailabilitySlot> {
    slot: T;
    joinsPrevious: boolean;
    joinsNext: boolean;
}

export function connectAdjacentSlots<T extends AvailabilitySlot>(
    slots: readonly T[],
    groupKey: (slot: T) => string = () => '',
): ConnectedSlot<T>[] {
    const sorted = [...slots].sort(
        (a, b) =>
            a.date.localeCompare(b.date) ||
            groupKey(a).localeCompare(groupKey(b)) ||
            a.startTime.localeCompare(b.startTime) ||
            a.endTime.localeCompare(b.endTime),
    );

    function areAdjacent(left: T | undefined, right: T | undefined): boolean {
        return (
            left !== undefined &&
            right !== undefined &&
            left.date === right.date &&
            groupKey(left) === groupKey(right) &&
            left.endTime === right.startTime
        );
    }

    return sorted.map((slot, index) => ({
        slot,
        joinsPrevious: areAdjacent(sorted[index - 1], slot),
        joinsNext: areAdjacent(slot, sorted[index + 1]),
    }));
}
