<script setup lang="ts">
import { handleTabListKeydown } from '~/utils/navigation/handleTabListKeydown';
import { LayoutList, Shield } from '@lucide/vue';
import type { VehiclesListPanelId } from '~/composables/vehicles/useVehiclesListPage';

defineProps<{
    activePanel: VehiclesListPanelId;
}>();

const emit = defineEmits<{
    tabSelect: [panel: VehiclesListPanelId];
}>();
</script>

<template>
    <div
        class="flex flex-wrap gap-1.5"
        role="tablist"
        aria-label="Widok listy pojazdów"
        @keydown="handleTabListKeydown"
    >
        <button
            id="vehicles-list-tab"
            type="button"
            role="tab"
            class="focus-visible:ring-primary inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
            :class="
                activePanel === 'simple'
                    ? 'border-primary-200 bg-primary-50 text-primary-700'
                    : 'border-border bg-background text-muted-foreground hover:text-foreground'
            "
            :aria-selected="activePanel === 'simple'"
            aria-controls="vehicles-list-panel"
            :tabindex="activePanel === 'simple' ? 0 : -1"
            @click="emit('tabSelect', 'simple')"
        >
            <LayoutList class="size-3.5" aria-hidden="true" />
            Lista
        </button>
        <button
            id="vehicles-status-tab"
            type="button"
            role="tab"
            class="focus-visible:ring-primary inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
            :class="
                activePanel === 'manager'
                    ? 'border-primary-200 bg-primary-50 text-primary-700'
                    : 'border-border bg-background text-muted-foreground hover:text-foreground'
            "
            :aria-selected="activePanel === 'manager'"
            aria-controls="vehicles-status-panel"
            :tabindex="activePanel === 'manager' ? 0 : -1"
            @click="emit('tabSelect', 'manager')"
        >
            <Shield class="size-3.5" aria-hidden="true" />
            Status
        </button>
    </div>
</template>
