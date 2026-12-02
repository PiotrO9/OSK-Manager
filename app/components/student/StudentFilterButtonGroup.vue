<script setup lang="ts" generic="T extends string">
defineProps<{
    options: readonly { value: T; label: string; count: number }[];
    groupLabel: string;
    title: string;
    isLoading: boolean;
}>();
const model = defineModel<T>({ required: true });
</script>

<template>
    <div
        class="flex min-w-0 flex-wrap items-center gap-2"
        role="group"
        :aria-label="groupLabel"
    >
        <span class="text-foreground mr-1 text-sm font-semibold">
            {{ title }}
        </span>
        <button
            v-for="option in options"
            :key="option.value"
            type="button"
            class="focus-visible:ring-ring min-h-9 cursor-pointer rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:ring-2 focus-visible:outline-none"
            :class="
                model === option.value
                    ? 'border-primary-300 bg-primary-50 text-primary-800 dark:border-primary-500/50 dark:bg-primary-500/15 dark:text-primary-200'
                    : 'border-border bg-background text-muted-foreground hover:bg-muted hover:text-foreground'
            "
            :aria-pressed="model === option.value"
            :disabled="isLoading"
            @click="model = option.value"
        >
            {{ option.label }}
            <span class="ml-1 tabular-nums">{{ option.count }}</span>
        </button>
    </div>
</template>
