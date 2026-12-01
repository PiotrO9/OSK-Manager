<script setup lang="ts">
import { ChevronLeft, ChevronRight } from '@lucide/vue';

const props = withDefaults(
    defineProps<{
        isLoading: boolean;
        periodLabel: string;
        compact?: boolean;
        mode?: 'week' | 'day' | 'month';
        previousDisabled?: boolean;
        nextDisabled?: boolean;
    }>(),
    {
        compact: false,
        mode: 'week',
        previousDisabled: false,
        nextDisabled: false,
    },
);

const emit = defineEmits<{
    previous: [event: MouseEvent];
    next: [event: MouseEvent];
    previousKeydown: [event: KeyboardEvent];
    nextKeydown: [event: KeyboardEvent];
}>();

const displayLabel = computed(() =>
    props.periodLabel.replace(/(\d)\s*[-–]\s*(\d)/, '$1\u202f–\u202f$2'),
);
const navigationLabels = {
    day: ['Przejdź między dniami', 'Poprzedni dzień', 'Następny dzień'],
    week: [
        'Przejdź między tygodniami',
        'Poprzedni tydzień',
        'Następny tydzień',
    ],
    month: [
        'Przejdź między miesiącami',
        'Poprzedni miesiąc',
        'Następny miesiąc',
    ],
} as const;
</script>

<template>
    <div
        class="border-border bg-background inline-flex w-full items-center justify-self-center overflow-hidden rounded-lg border shadow-xs sm:col-start-2 sm:w-auto"
        :class="props.compact ? 'h-9' : 'h-10'"
        role="group"
        :aria-label="navigationLabels[mode][0]"
    >
        <UiButton
            type="button"
            variant="ghost"
            size="sm"
            class="border-border h-full shrink-0 rounded-none border-r px-2.5"
            :aria-label="navigationLabels[mode][1]"
            :disabled="props.isLoading || props.previousDisabled"
            @click="emit('previous', $event)"
            @keydown="emit('previousKeydown', $event)"
        >
            <ChevronLeft class="size-4" aria-hidden="true" />
        </UiButton>
        <p
            class="text-foreground min-w-0 flex-1 px-3 text-center text-sm font-semibold whitespace-nowrap"
            :class="
                props.compact
                    ? 'sm:min-w-44 sm:flex-none'
                    : 'sm:min-w-48 sm:flex-none'
            "
            aria-live="polite"
        >
            {{ displayLabel }}
        </p>
        <UiButton
            type="button"
            variant="ghost"
            size="sm"
            class="border-border h-full shrink-0 rounded-none border-l px-2.5"
            :aria-label="navigationLabels[mode][2]"
            :disabled="props.isLoading || props.nextDisabled"
            @click="emit('next', $event)"
            @keydown="emit('nextKeydown', $event)"
        >
            <ChevronRight class="size-4" aria-hidden="true" />
        </UiButton>
    </div>
</template>
