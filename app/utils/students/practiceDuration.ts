export function formatDuration(minutes: number): string {
    const hours = Math.floor(minutes / 60);
    const remainder = minutes % 60;

    if (!remainder) return `${hours} h`;

    return hours ? `${hours} h ${remainder} min` : `${remainder} min`;
}
