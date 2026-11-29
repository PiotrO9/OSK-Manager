<script setup lang="ts" generic="T extends string">
defineProps<{
    label: string;
    options: readonly { value: T; label: string }[];
}>();

const model = defineModel<T>({ required: true });
const groupName = useId();
</script>

<template>
    <div
        role="radiogroup"
        :aria-label="label"
        class="border-border bg-muted inline-grid auto-cols-fr grid-flow-col rounded-lg border p-0.5"
    >
        <label v-for="option in options" :key="option.value" class="relative">
            <input
                v-model="model"
                type="radio"
                :name="groupName"
                :value="option.value"
                class="peer absolute inset-0 z-10 h-full w-full cursor-pointer opacity-0"
            />
            <span
                class="text-muted-foreground peer-hover:text-foreground peer-checked:bg-background peer-checked:text-foreground peer-focus-visible:ring-ring flex min-h-8 items-center justify-center rounded-md px-4 text-sm font-medium whitespace-nowrap transition-colors peer-checked:shadow-sm peer-focus-visible:ring-2 motion-reduce:transition-none"
            >
                {{ option.label }}
            </span>
        </label>
    </div>
</template>
