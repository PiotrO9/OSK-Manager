import { getLocalTimeZone, today } from '@internationalized/date';
import {
    vehicleHistoryPreviewInputSchema,
    vehicleHistoryPreviewSchema,
    vehicleHistorySaveSchema,
    type VehicleHistoryPreview,
    type VehicleHistoryType,
} from '~~/shared/contracts/vehicleHistory';
import { requestBffData } from '~/composables/core/useApi';
import { getApiErrorStatusCode } from '~/utils/api/apiEnvelope';
import { buildVehiclePath } from '~/utils/vehicles/vehicleApiRequests';
import { isDocumentType } from '~/utils/vehicles/vehicleHistory';

export function useVehicleHistoryDraft(vehicleId: string) {
    const endpoint = `${buildVehiclePath(vehicleId)}/history`;
    const type = ref<VehicleHistoryType>('REPAIR');
    const eventDate = ref(today(getLocalTimeZone()).toString());
    const validUntil = ref('');
    const note = ref('');
    const override = ref(false);
    const preview = shallowRef<VehicleHistoryPreview | null>(null);
    const previewPending = ref(false);
    const previewError = ref('');
    const saveError = ref('');
    const saving = ref(false);
    const revision = ref(0);
    const isDocument = computed(() => isDocumentType(type.value));
    const validDates = computed(
        () =>
            eventDate.value &&
            (!isDocument.value ||
                (validUntil.value && validUntil.value >= eventDate.value)),
    );
    const canSave = computed(
        () =>
            !!validDates.value &&
            (!isDocument.value || !!preview.value) &&
            !saving.value,
    );
    let lastBody = '';
    let requestId = '';

    watch(
        [type, eventDate, validUntil, revision],
        async (_, __, onCleanup) => {
            preview.value = null;
            override.value = false;
            previewError.value = '';
            previewPending.value = false;
            const input = vehicleHistoryPreviewInputSchema.safeParse({
                type: type.value,
                eventDate: eventDate.value,
                validUntil: validUntil.value,
            });

            if (!input.success || !validDates.value) return;

            const ctrl = new AbortController();

            onCleanup(() => ctrl.abort());
            previewPending.value = true;

            try {
                const result = await requestBffData(
                    'POST',
                    `${endpoint}/preview`,
                    {
                        body: input.data,
                        signal: ctrl.signal,
                        normalize: (raw) =>
                            vehicleHistoryPreviewSchema.parse(raw),
                        fallbackMessage:
                            'Nie udało się sprawdzić terminu dokumentu.',
                    },
                );

                if (!ctrl.signal.aborted) preview.value = result;
            } catch (err) {
                if (!ctrl.signal.aborted)
                    previewError.value =
                        err instanceof Error
                            ? err.message
                            : 'Nie udało się sprawdzić terminu dokumentu.';
            } finally {
                if (!ctrl.signal.aborted) previewPending.value = false;
            }
        },
        { flush: 'sync' },
    );
    function refreshPreview() {
        revision.value++;
    }

    async function save() {
        if (!canSave.value) return;

        const body = {
            type: type.value,
            eventDate: eventDate.value,
            ...(note.value.trim() && { note: note.value.trim() }),
            ...(isDocument.value &&
                preview.value && {
                    validUntil: validUntil.value,
                    documentVersion: preview.value.documentVersion,
                    applyToDocument:
                        preview.value.effect === 'CHOICE' && override.value,
                }),
        };
        const fingerprint = JSON.stringify(body);

        if (fingerprint !== lastBody) {
            requestId = crypto.randomUUID();
            lastBody = fingerprint;
        }

        saving.value = true;
        saveError.value = '';

        try {
            return await requestBffData('POST', endpoint, {
                body: { ...body, clientRequestId: requestId },
                retry: 0,
                normalize: (raw) => vehicleHistorySaveSchema.parse(raw),
                fallbackMessage: 'Nie udało się zapisać wpisu.',
            });
        } catch (err) {
            if (isDocument.value && getApiErrorStatusCode(err) === 409) {
                saveError.value =
                    'Termin dokumentu zmienił się. Sprawdź aktualne dane i ponownie zatwierdź wpis.';
                refreshPreview();
            } else {
                saveError.value =
                    err instanceof Error
                        ? err.message
                        : 'Nie udało się zapisać wpisu.';
            }
        } finally {
            saving.value = false;
        }
    }

    return {
        type,
        eventDate,
        validUntil,
        note,
        override,
        preview,
        previewPending,
        previewError,
        saveError,
        saving,
        isDocument,
        canSave,
        refreshPreview,
        save,
    };
}
