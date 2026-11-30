<script setup lang="ts">
import { ChevronDown } from '@lucide/vue';

defineProps<{
    times: readonly { start: string }[];
    count: number;
    selected: string;
    disabled?: boolean;
}>();
const emit = defineEmits<{ select: [start: string] }>();
const expanded = defineModel<boolean>('expanded', { required: true });
</script>
<template>
    <div class="grid grid-cols-3 gap-2">
        <UiButton
            v-for="time in times"
            :key="time.start"
            type="button"
            class="min-h-11 tabular-nums"
            :variant="time.start === selected ? 'default' : 'outline'"
            :aria-pressed="time.start === selected"
            :disabled="disabled"
            @click="emit('select', time.start)"
            >{{ time.start }}</UiButton
        >
    </div>
    <UiButton
        v-if="count > 3"
        type="button"
        size="sm"
        variant="ghost"
        class="text-primary px-0"
        :aria-expanded="expanded"
        @click="expanded = !expanded"
        >{{
            expanded
                ? 'Pokaż propozycje'
                : `Pokaż wszystkie godziny (${count})`
        }}<ChevronDown
            class="size-4"
            :class="{ 'rotate-180': expanded }"
            aria-hidden="true"
    /></UiButton>
</template>
