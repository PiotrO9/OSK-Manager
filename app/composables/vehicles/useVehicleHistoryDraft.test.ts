import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { computed, effectScope, ref, shallowRef, watch } from 'vue';
import { useVehicleHistoryDraft } from './useVehicleHistoryDraft';

const { request } = vi.hoisted(() => ({ request: vi.fn() }));

vi.mock('~/composables/core/useApi', () => ({ requestBffData: request }));

describe('useVehicleHistoryDraft', () => {
    let scope = effectScope();

    function createDraft() {
        return scope.run(() => useVehicleHistoryDraft('vehicle-1'))!;
    }

    const preview = {
        effect: 'CHOICE',
        currentValidUntil: '2026-03-08',
        documentVersion: 'a'.repeat(64),
    };

    beforeEach(() => {
        scope = effectScope();
        request.mockReset();
        vi.stubGlobal('computed', computed);
        vi.stubGlobal('ref', ref);
        vi.stubGlobal('shallowRef', shallowRef);
        vi.stubGlobal('watch', watch);
    });
    afterEach(() => {
        scope.stop();
        vi.unstubAllGlobals();
    });
    it('retries the same service entry with its original request id and omits document fields', async () => {
        request
            .mockRejectedValueOnce(new Error('offline'))
            .mockResolvedValue({});
        const draft = createDraft();

        draft.note.value = ' Nowe opony ';
        await draft.save();
        expect(draft.saveError.value).toBe('offline');
        const original = request.mock.calls[0]![2].body;

        await draft.save();
        expect(request.mock.calls[1]![2].body).toEqual(original);
        expect(original.note).toBe('Nowe opony');
        expect(original).not.toHaveProperty('validUntil');
        draft.note.value = 'Korekta';
        await draft.save();
        expect(request.mock.calls[2]![2].body.clientRequestId).not.toBe(
            original.clientRequestId,
        );
    });
    it('discards late previews when the user changes event type', async () => {
        let resolve!: (value: unknown) => void;

        request.mockImplementationOnce(
            () =>
                new Promise((r) => {
                    resolve = r;
                }),
        );
        const draft = createDraft();

        draft.type.value = 'INSPECTION';
        draft.eventDate.value = '2025-03-02';
        draft.validUntil.value = '2026-03-02';
        expect(draft.canSave.value).toBe(false);
        draft.type.value = 'TIRE_CHANGE';
        resolve(preview);
        await Promise.resolve();
        expect(draft.preview.value).toBeNull();
        expect(draft.canSave.value).toBe(true);
    });
    it('refetches the preview after a conflict and preserves inputs while resetting an old override', async () => {
        request
            .mockResolvedValueOnce(preview)
            .mockRejectedValueOnce(
                Object.assign(new Error('Conflict'), { statusCode: 409 }),
            )
            .mockResolvedValueOnce({
                ...preview,
                documentVersion: 'b'.repeat(64),
            })
            .mockResolvedValueOnce({});
        const draft = createDraft();

        draft.type.value = 'INSURANCE_RENEWAL';
        draft.eventDate.value = '2025-03-02';
        draft.validUntil.value = '2026-03-02';
        draft.note.value = ' Polisa ';
        await vi.waitFor(() => expect(draft.canSave.value).toBe(true));
        expect(draft.override.value).toBe(false);
        draft.override.value = true;
        await draft.save();
        expect(draft.note.value).toBe(' Polisa ');
        expect(draft.override.value).toBe(false);
        expect(draft.saveError.value).toContain('zmienił');
        await draft.save();
        expect(request.mock.calls[3]![2].body).toMatchObject({
            applyToDocument: false,
            documentVersion: 'b'.repeat(64),
        });
    });
});
