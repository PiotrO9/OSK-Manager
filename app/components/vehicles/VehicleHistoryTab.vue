<script setup lang="ts">
import {
    CircleDot,
    ClipboardCheck,
    History,
    Plus,
    ShieldCheck,
    Wrench,
} from '@lucide/vue';
import {
    vehicleHistoryPageSchema,
    type VehicleHistoryDocuments,
    type VehicleHistoryEntry,
    type VehicleHistorySave,
} from '~~/shared/contracts/vehicleHistory';
import { requestBffData } from '~/composables/core/useApi';
import { buildVehiclePath } from '~/utils/vehicles/vehicleApiRequests';
import {
    historyTypeLabels,
    formatHistoryDate,
} from '~/utils/vehicles/vehicleHistory';
import VehicleHistoryEntrySheet from './VehicleHistoryEntrySheet.vue';

const props = defineProps<{ vehicleId: string }>();
const emit = defineEmits<{
    documentsChanged: [documents: VehicleHistoryDocuments];
}>();
const { addToast } = useAppToast();
const icons = {
    REPAIR: Wrench,
    TIRE_CHANGE: CircleDot,
    INSPECTION: ClipboardCheck,
    INSURANCE_RENEWAL: ShieldCheck,
};
const entries = shallowRef<VehicleHistoryEntry[]>([]);
const nextCursor = ref<string | null>(null);
const loading = ref(false);
const error = ref('');
const failedCursor = ref<string | null>(null);
const sheetOpen = ref(false);
const addButton = useTemplateRef<HTMLButtonElement>('addButton');
let ctrl: AbortController | undefined;

async function load(cursor: string | null = null) {
    ctrl?.abort();
    const request = new AbortController();

    ctrl = request;
    loading.value = true;
    error.value = '';

    try {
        const path = `${buildVehiclePath(props.vehicleId)}/history${
            cursor ? `?cursor=${encodeURIComponent(cursor)}` : ''
        }`;
        const page = await requestBffData('GET', path, {
            signal: request.signal,
            normalize: (raw) => vehicleHistoryPageSchema.parse(raw),
            fallbackMessage: 'Nie udało się wczytać historii pojazdu.',
        });

        if (request.signal.aborted) return;

        entries.value = cursor
            ? [...entries.value, ...page.entries]
            : page.entries;
        nextCursor.value = page.nextCursor;
        emit('documentsChanged', page.documents);
    } catch (err) {
        if (!request.signal.aborted) {
            failedCursor.value = cursor;
            error.value =
                err instanceof Error
                    ? err.message
                    : 'Nie udało się wczytać historii pojazdu.';
        }
    } finally {
        if (!request.signal.aborted) loading.value = false;
    }
}

function close() {
    sheetOpen.value = false;
    void nextTick(() => addButton.value?.focus());
}

function saved(result: VehicleHistorySave) {
    close();
    emit('documentsChanged', result.documents);
    addToast({ title: 'Dodano wpis do historii pojazdu', variant: 'success' });
    void load();
}

onMounted(() => void load());
onScopeDispose(() => ctrl?.abort());
</script>
<template>
    <section
        class="border-border bg-card rounded-lg border shadow-xs"
        aria-labelledby="vehicle-history-heading"
    >
        <header
            class="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-4"
        >
            <h2
                id="vehicle-history-heading"
                class="flex items-center gap-3 text-base font-semibold"
            >
                <History
                    class="text-muted-foreground size-4"
                    aria-hidden="true"
                />Historia pojazdu
            </h2>
            <UiButton as-child size="sm"
                ><button
                    ref="addButton"
                    type="button"
                    @click="sheetOpen = true"
                >
                    <Plus class="size-4" aria-hidden="true" />Dodaj wpis
                </button></UiButton
            >
        </header>
        <div class="px-5 py-4" :aria-busy="loading">
            <div
                v-if="loading && !entries.length"
                aria-label="Wczytywanie historii"
                class="space-y-4"
            >
                <UiSkeleton v-for="n in 3" :key="n" class="h-12 w-full" />
            </div>
            <p
                v-else-if="!entries.length && !error"
                class="text-muted-foreground py-5 text-center text-sm"
            >
                Brak wpisów w historii pojazdu.
            </p>
            <ol v-if="entries.length" aria-label="Wpisy historii pojazdu">
                <li
                    v-for="entry in entries"
                    :key="entry.id"
                    class="group relative flex gap-3 pb-5 last:pb-0"
                >
                    <span
                        class="bg-border absolute top-8 bottom-0 left-4 w-px group-last:hidden"
                        aria-hidden="true"
                    />
                    <span
                        class="bg-muted text-primary flex size-8 shrink-0 items-center justify-center rounded-full"
                        ><component
                            :is="icons[entry.type]"
                            class="size-4"
                            aria-hidden="true"
                    /></span>
                    <div class="min-w-0 flex-1">
                        <div
                            class="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1"
                        >
                            <h3 class="text-sm font-semibold">
                                {{ historyTypeLabels[entry.type] }}
                            </h3>
                            <time
                                :datetime="entry.eventDate"
                                class="text-muted-foreground text-xs"
                                >{{ formatHistoryDate(entry.eventDate) }}</time
                            >
                        </div>
                        <p
                            v-if="entry.validUntil"
                            class="text-muted-foreground mt-1 text-sm"
                        >
                            Ważne do {{ formatHistoryDate(entry.validUntil) }}
                        </p>
                        <p
                            v-if="entry.note"
                            class="mt-1 text-sm break-words whitespace-pre-wrap"
                        >
                            {{ entry.note }}
                        </p>
                    </div>
                </li>
            </ol>
            <div v-if="error" role="alert" class="space-y-2 py-2 text-sm">
                <p>{{ error }}</p>
                <UiButton
                    size="sm"
                    variant="outline"
                    @click="load(failedCursor)"
                    >Spróbuj ponownie</UiButton
                >
            </div>
            <UiButton
                v-else-if="nextCursor"
                variant="outline"
                size="sm"
                class="mt-4"
                :disabled="loading"
                @click="load(nextCursor)"
                >{{
                    loading ? 'Wczytywanie…' : 'Pokaż starsze wpisy'
                }}</UiButton
            >
        </div>
        <VehicleHistoryEntrySheet
            v-if="sheetOpen"
            :vehicle-id="props.vehicleId"
            @close="close"
            @saved="saved"
        />
    </section>
</template>
