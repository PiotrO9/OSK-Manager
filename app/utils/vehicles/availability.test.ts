import { describe, expect, it } from 'vitest';
import type { Vehicle } from '~/types/vehicles/vehicle';
import {
    getVehiclePresetDate,
    formatYmdDatePl,
    isUnavailableUntilSelectable,
    vehicleAvailabilityLabel,
} from './availability';

function vehicle(overrides: Partial<Vehicle>): Vehicle {
    return {
        id: 'vehicle-1',
        name: 'Toyota',
        registrationNumber: 'KR 12345',
        status: 'ACTIVE',
        unavailableUntil: null,
        isDefault: false,
        inspectionDate: null,
        insuranceDate: null,
        modelYear: null,
        mileageKm: null,
        updatedAt: null,
        ...overrides,
    };
}

describe('vehicle availability helpers', () => {
    const now = new Date('2026-07-03T12:00:00.000Z');

    it('formats unavailableUntil as DD.MM.YYYY', () => {
        expect(formatYmdDatePl('2026-07-10')).toBe('10.07.2026');
    });

    it('builds a temporary unavailable label when a date exists', () => {
        expect(
            vehicleAvailabilityLabel(
                vehicle({
                    status: 'UNAVAILABLE',
                    unavailableUntil: '2026-07-10',
                }),
            ),
        ).toBe('Nieaktywny do 10.07.2026');
    });

    it('builds an indefinite unavailable label without a date', () => {
        expect(
            vehicleAvailabilityLabel(
                vehicle({ status: 'UNAVAILABLE', unavailableUntil: null }),
            ),
        ).toBe('Nieaktywny');
    });

    it('generates preset end dates from the school day', () => {
        expect(getVehiclePresetDate(7, now)).toBe('2026-07-10');
        expect(getVehiclePresetDate(14, now)).toBe('2026-07-17');
    });

    it.each([
        ['2026-12-17T22:59:59Z', '2026-12-24', '2026-12-31'],
        ['2026-12-17T23:00:00Z', '2026-12-25', '2027-01-01'],
        ['2026-12-18T00:01:00Z', '2026-12-25', '2027-01-01'],
        ['2026-07-02T21:59:59Z', '2026-07-09', '2026-07-16'],
        ['2026-07-02T22:00:00Z', '2026-07-10', '2026-07-17'],
    ] as const)(
        'uses Warsaw calendar days at %s',
        (instant, week, fortnight) => {
            expect(getVehiclePresetDate(7, new Date(instant))).toBe(week);
            expect(getVehiclePresetDate(14, new Date(instant))).toBe(fortnight);
        },
    );

    it('rejects yesterday from midnight in Warsaw', () => {
        const midnight = new Date('2026-12-17T23:00:00Z');

        expect(isUnavailableUntilSelectable('2026-12-17', midnight)).toBe(
            false,
        );
        expect(isUnavailableUntilSelectable('2026-12-18', midnight)).toBe(true);
    });

    it('validates selectable temporary dates', () => {
        expect(isUnavailableUntilSelectable('', now)).toBe(false);
        expect(isUnavailableUntilSelectable('2026-07-02', now)).toBe(false);
        expect(isUnavailableUntilSelectable('2026-07-03', now)).toBe(true);
        expect(isUnavailableUntilSelectable('2026-07-04', now)).toBe(true);
    });
});
