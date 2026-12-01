<script setup lang="ts">
import type { VehicleHistorySave } from '~~/shared/contracts/vehicleHistory';
import { useVehicleHistoryDraft } from '~/composables/vehicles/useVehicleHistoryDraft';
import {
    historyTypeLabels,
    formatHistoryDate,
} from '~/utils/vehicles/vehicleHistory';

const props = defineProps<{ vehicleId: string }>();
const emit = defineEmits<{ close: []; saved: [value: VehicleHistorySave] }>();
const {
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
} = useVehicleHistoryDraft(props.vehicleId);
const eventLabel = computed(() =>
    type.value === 'INSURANCE_RENEWAL'
        ? 'Data odnowienia'
        : type.value === 'INSPECTION'
          ? 'Data badania'
          : 'Data zdarzenia',
);

async function submit() {
    const result = await save();

    if (result) emit('saved', result);
}
</script>
<template>
    <UiSheet :open="true" @update:open="!$event && !saving && emit('close')">
        <UiSheetContent
            side="right"
            class="flex h-dvh w-full max-w-full flex-col gap-0 p-0 sm:w-[26rem] sm:max-w-[26rem]"
        >
            <UiSheetHeader class="shrink-0 border-b px-5 py-4 pr-12 text-left">
                <UiSheetTitle>Dodaj wpis</UiSheetTitle>
                <UiSheetDescription
                    >Historia serwisowa i dokumenty pojazdu.</UiSheetDescription
                >
            </UiSheetHeader>
            <form
                id="vehicle-history-entry"
                class="min-h-0 flex-1 overflow-y-auto px-5 py-4"
                @submit.prevent="submit"
            >
                <fieldset :disabled="saving" class="space-y-5">
                    <div class="space-y-2">
                        <UiLabel for="vehicle-history-type"
                            >Rodzaj wpisu</UiLabel
                        >
                        <UiNativeSelect
                            id="vehicle-history-type"
                            v-model="type"
                            class="min-w-52"
                        >
                            <option
                                v-for="(label, key) in historyTypeLabels"
                                :key="key"
                                :value="key"
                            >
                                {{ label }}
                            </option>
                        </UiNativeSelect>
                    </div>
                    <div class="space-y-2">
                        <UiLabel for="vehicle-history-date">{{
                            eventLabel
                        }}</UiLabel>
                        <UiInput
                            id="vehicle-history-date"
                            v-model="eventDate"
                            type="date"
                            required
                        />
                    </div>
                    <div v-if="isDocument" class="space-y-2">
                        <UiLabel for="vehicle-history-expiry">Ważne do</UiLabel>
                        <UiInput
                            id="vehicle-history-expiry"
                            v-model="validUntil"
                            type="date"
                            :min="eventDate"
                            required
                        />
                        <p
                            v-if="validUntil && validUntil < eventDate"
                            role="alert"
                            class="text-destructive text-sm"
                        >
                            Termin ważności musi przypadać w dniu zdarzenia lub
                            później.
                        </p>
                    </div>
                    <div
                        v-if="
                            isDocument &&
                            (previewPending || previewError || preview)
                        "
                        class="bg-muted/40 border-border space-y-3 rounded-lg border p-3 text-sm"
                        aria-live="polite"
                    >
                        <p v-if="previewPending">
                            Sprawdzanie terminu dokumentu…
                        </p>
                        <template v-else-if="previewError"
                            ><p>{{ previewError }}</p>
                            <UiButton
                                type="button"
                                size="sm"
                                variant="outline"
                                @click="refreshPreview"
                                >Spróbuj ponownie</UiButton
                            ></template
                        >
                        <template v-else-if="preview">
                            <p v-if="preview.effect === 'UPDATE'">
                                Wpis zaktualizuje termin w zakładce Dokumenty na
                                {{ formatHistoryDate(validUntil) }}.
                            </p>
                            <p v-else-if="preview.effect === 'ARCHIVE'">
                                Wpis trafi do historii. Aktualny termin
                                dokumentu pozostanie bez zmian.
                            </p>
                            <template v-else>
                                <p>
                                    Wpis trafi do historii. Możesz również
                                    zaktualizować termin dokumentu.
                                </p>
                                <label
                                    class="flex cursor-pointer items-center gap-2"
                                    ><input
                                        v-model="override"
                                        type="checkbox"
                                        class="accent-primary size-4"
                                    />
                                    Ustaw jako aktualny termin</label
                                >
                            </template>
                            <p
                                v-if="preview.currentValidUntil"
                                class="text-muted-foreground"
                            >
                                Obecny termin:
                                {{
                                    formatHistoryDate(preview.currentValidUntil)
                                }}
                            </p>
                        </template>
                    </div>
                    <div class="space-y-2">
                        <UiLabel for="vehicle-history-note"
                            >Notatka (opcjonalnie)</UiLabel
                        >
                        <UiTextarea
                            id="vehicle-history-note"
                            v-model="note"
                            :maxlength="500"
                            rows="3"
                        />
                    </div>
                    <p
                        v-if="saveError"
                        role="alert"
                        class="text-destructive text-sm"
                    >
                        {{ saveError }}
                    </p>
                </fieldset>
            </form>
            <UiSheetFooter class="shrink-0 border-t px-5 py-4">
                <UiButton
                    type="button"
                    variant="outline"
                    :disabled="saving"
                    @click="emit('close')"
                    >Anuluj</UiButton
                >
                <UiButton
                    type="submit"
                    form="vehicle-history-entry"
                    :disabled="!canSave"
                    >{{ saving ? 'Zapisywanie…' : 'Zapisz wpis' }}</UiButton
                >
            </UiSheetFooter>
        </UiSheetContent>
    </UiSheet>
</template>
