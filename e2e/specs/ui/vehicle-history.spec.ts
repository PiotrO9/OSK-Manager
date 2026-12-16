import { expectDetailLandmarks } from '../../support/detailLandmarks';
import { expect, test } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { authenticateMockUser } from '../../support/mockAuth';
import type { VehicleHistoryEntry } from '../../../shared/contracts/vehicleHistory';

const school = {
    id: '123e4567-e89b-12d3-a456-426614174000',
    name: 'OSK Testowa',
    city: 'Warszawa',
};
const vehicle = {
    id: '33333333-3333-4333-8333-333333333333',
    schoolId: school.id,
    name: 'Toyota testowa',
    registrationNumber: 'WA12345',
    status: 'ACTIVE',
    isDefault: false,
    modelYear: 2020,
    mileageKm: 1000,
    photoUrl: null,
    supportedCourseTypes: [],
};

for (const width of [1440, 390]) {
    test(`saves vehicle history from its profile at ${width}px`, async ({
        page,
        context,
        baseURL,
    }) => {
        await page.setViewportSize({ width, height: 900 });
        await authenticateMockUser(context, baseURL!, 'MANAGER');
        const entries: VehicleHistoryEntry[] = [];
        const documents = {
            insuranceDate: null as string | null,
            inspectionDate: null,
        };
        const envelope = (data: unknown) => ({ json: { success: true, data } });

        await page.route('**/api/driving-schools', (r) =>
            r.fulfill(envelope([school])),
        );
        await page.route('**/api/driving-schools/default', (r) =>
            r.fulfill(envelope(school)),
        );
        await page.route('**/api/vehicles?*', (r) =>
            r.fulfill(
                envelope({
                    vehicles: [{ ...vehicle, ...documents }],
                    defaultVehicleId: null,
                }),
            ),
        );
        const path = `**/api/vehicles/${vehicle.id}`;

        await page.route(path, (r) =>
            r.fulfill(envelope({ ...vehicle, ...documents })),
        );
        await page.route(`${path}/history/preview`, async (r) => {
            const { validUntil } = r.request().postDataJSON();

            await r.fulfill(
                envelope({
                    effect:
                        documents.insuranceDate &&
                        validUntil < documents.insuranceDate
                            ? 'ARCHIVE'
                            : 'UPDATE',
                    currentValidUntil: documents.insuranceDate,
                    documentVersion: 'a'.repeat(64),
                }),
            );
        });
        await page.route(`${path}/history`, async (r) => {
            if (r.request().method() === 'GET')
                return r.fulfill(
                    envelope({ entries, nextCursor: null, documents }),
                );

            const data = r.request().postDataJSON();

            expect(data.clientRequestId).toMatch(/^[a-f0-9-]{36}$/);
            const entry = {
                id: randomUUID(),
                type: data.type,
                eventDate: data.eventDate,
                validUntil: data.validUntil ?? null,
                note: data.note ?? null,
                createdAt: new Date().toISOString(),
            };
            let effect = 'RECORDED';

            if (data.type === 'INSURANCE_RENEWAL') {
                expect(data.documentVersion).toBe('a'.repeat(64));
                effect =
                    documents.insuranceDate &&
                    data.validUntil < documents.insuranceDate
                        ? 'ARCHIVED'
                        : 'UPDATED';

                if (effect === 'UPDATED')
                    documents.insuranceDate = data.validUntil;
            }

            entries.push(entry);
            entries.sort((a, b) => b.eventDate.localeCompare(a.eventDate));
            await r.fulfill(envelope({ entry, effect, documents }));
        });
        await page.goto(`/pojazdy/${vehicle.id}`);
        await expectDetailLandmarks(page);
        await page.getByRole('tab', { name: 'Historia' }).click();
        const addButton = page.getByRole('button', { name: 'Dodaj wpis' });

        await addButton.click();
        await expect(
            page
                .getByRole('dialog')
                .getByRole('button', { name: 'Zamknij', exact: true }),
        ).toBeVisible();
        await page.keyboard.press('Escape');
        await expect(page.getByRole('dialog')).toHaveCount(0);
        await expect(addButton).toBeFocused();
        const scenarios: [string, string, string, string, string][] =
            width === 390
                ? [
                      [
                          'Wymiana opon',
                          'Data zdarzenia',
                          '2026-04-04',
                          '',
                          'Opony letnie',
                      ],
                  ]
                : [
                      [
                          'Odnowienie OC',
                          'Data odnowienia',
                          '2026-05-04',
                          '2027-05-04',
                          'Nowa polisa',
                      ],
                      [
                          'Odnowienie OC',
                          'Data odnowienia',
                          '2025-05-04',
                          '2026-05-04',
                          'Poprzednia polisa',
                      ],
                  ];

        for (const [label, dateLabel, date, end, note] of scenarios) {
            await addButton.click();
            const drawer = page.getByRole('dialog');

            await drawer.getByLabel('Rodzaj wpisu').selectOption({ label });
            await drawer.getByLabel(dateLabel).fill(date);

            if (end) await drawer.getByLabel('Ważne do').fill(end);

            await drawer.getByLabel('Notatka').fill(note);

            if (note === 'Poprzednia polisa')
                await expect(
                    drawer.getByText(/wpis trafi do historii|wpis archiwalny/i),
                ).toBeVisible();

            await drawer.getByRole('button', { name: 'Zapisz wpis' }).click();
            await expect(drawer).toHaveCount(0);
            await expect(addButton).toBeFocused();
            await expect(page.getByText(note, { exact: true })).toBeVisible();
        }

        expect(documents.insuranceDate).toBe(
            width === 390 ? null : '2027-05-04',
        );
    });
}
