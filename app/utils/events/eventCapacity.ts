export function parseEventCapacity(raw: unknown): number | null | false {
    if (raw === null || raw === undefined) {
        return null;
    }

    if (typeof raw === 'number') {
        if (!Number.isFinite(raw)) {
            return null;
        }

        if (raw < 0) {
            return false;
        }

        return Math.trunc(raw);
    }

    const text = String(raw).trim();

    if (text === '') {
        return null;
    }

    const capacity = Number.parseInt(text, 10);

    if (!Number.isFinite(capacity) || capacity < 0) {
        return false;
    }

    return capacity;
}
