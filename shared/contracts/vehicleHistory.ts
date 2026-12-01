import { z } from 'zod';

export const vehicleHistoryTypeSchema = z.enum([
    'REPAIR',
    'TIRE_CHANGE',
    'INSPECTION',
    'INSURANCE_RENEWAL',
]);
export type VehicleHistoryType = z.infer<typeof vehicleHistoryTypeSchema>;
const documentType = z.enum(['INSPECTION', 'INSURANCE_RENEWAL']);
const date = z.iso.date().refine((day) => !day.startsWith('0000-'));
const version = z.string().regex(/^[0-9a-f]{64}$/);

function hasValidDates(input: { eventDate: string; validUntil: string }) {
    return input.validUntil >= input.eventDate;
}

const documents = z.object({
    insuranceDate: date.nullable(),
    inspectionDate: date.nullable(),
});
const entry = z.object({
    id: z.uuid(),
    type: vehicleHistoryTypeSchema,
    eventDate: date,
    validUntil: date.nullable(),
    note: z.string().nullable(),
    createdAt: z.iso.datetime({ offset: true }),
});

export type VehicleHistoryEntry = z.infer<typeof entry>;
export type VehicleHistoryDocuments = z.infer<typeof documents>;
export const vehicleHistoryPageSchema = z.object({
    entries: z.array(entry),
    nextCursor: z.uuid().nullable(),
    documents,
});
export const vehicleHistoryPreviewInputSchema = z
    .strictObject({ type: documentType, eventDate: date, validUntil: date })
    .refine(hasValidDates, { path: ['validUntil'] });
export const vehicleHistoryPreviewSchema = z.object({
    effect: z.enum(['UPDATE', 'ARCHIVE', 'CHOICE']),
    currentValidUntil: date.nullable(),
    documentVersion: version,
});
const base = {
    clientRequestId: z.uuid(),
    eventDate: date,
    note: z.string().trim().max(500).nullish(),
};

export const vehicleHistorySaveInputSchema = z.union([
    z.strictObject({ ...base, type: z.enum(['REPAIR', 'TIRE_CHANGE']) }),
    z
        .strictObject({
            ...base,
            type: documentType,
            validUntil: date,
            documentVersion: version,
            applyToDocument: z.boolean().optional(),
        })
        .refine(hasValidDates, { path: ['validUntil'] }),
]);
export const vehicleHistorySaveSchema = z.object({
    entry,
    effect: z.enum(['UPDATED', 'ARCHIVED', 'RECORDED']),
    documents,
});
export type VehicleHistoryPreview = z.infer<typeof vehicleHistoryPreviewSchema>;
export type VehicleHistorySave = z.infer<typeof vehicleHistorySaveSchema>;
