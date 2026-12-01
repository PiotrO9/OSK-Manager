import type { VehicleHistoryType } from '~~/shared/contracts/vehicleHistory';

export const historyTypeLabels: Record<VehicleHistoryType, string> = {
    REPAIR: 'Naprawa',
    TIRE_CHANGE: 'Wymiana opon',
    INSPECTION: 'Badanie techniczne',
    INSURANCE_RENEWAL: 'Odnowienie OC',
};

const formatter = new Intl.DateTimeFormat('pl-PL', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
});

export function formatHistoryDate(value: string): string {
    return formatter.format(new Date(`${value}T12:00:00Z`));
}

export function isDocumentType(
    type: VehicleHistoryType,
): type is 'INSPECTION' | 'INSURANCE_RENEWAL' {
    return type === 'INSPECTION' || type === 'INSURANCE_RENEWAL';
}
