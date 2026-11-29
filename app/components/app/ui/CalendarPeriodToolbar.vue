<script setup lang="ts">
import type { DateValue } from '@internationalized/date';
import { CalendarDays } from '@lucide/vue';

const props = withDefaults(
    defineProps<{
        isLoading?: boolean;
        mode?: 'day' | 'week';
        periodLabel: string;
        calendarSelectedModel: DateValue | DateValue[];
        minValue?: DateValue;
        maxValue?: DateValue;
        compact?: boolean;
        inline?: boolean;
        ariaLabel?: string;
        previousDisabled?: boolean;
        nextDisabled?: boolean;
    }>(),
    {
        compact: false,
        mode: 'week',
        ariaLabel: undefined,
        minValue: undefined,
        maxValue: undefined,
        previousDisabled: false,
        nextDisabled: false,
    },
);

const emit = defineEmits<{
    previous: [event: MouseEvent];
    next: [event: MouseEvent];
    previousKeydown: [event: KeyboardEvent];
    nextKeydown: [event: KeyboardEvent];
    calendarUpdate: [value: DateValue[] | DateValue | undefined];
}>();

const calendarOpen = defineModel<boolean>('calendarOpen', { required: true });
</script>

<template>
    <div
        class="items-center"
        :class="[
            inline
                ? 'flex min-w-0 flex-wrap'
                : 'grid sm:grid-cols-[1fr_auto_1fr]',
            props.compact ? 'gap-2' : 'gap-3',
        ]"
        role="toolbar"
        :aria-label="
            props.ariaLabel ??
            (mode === 'day'
                ? 'Nawigacja dnia kalendarza'
                : 'Nawigacja tygodnia kalendarza')
        "
    >
        <CalendarPeriodNavigation
            :is-loading="props.isLoading"
            :mode="mode"
            :period-label="props.periodLabel"
            :compact="props.compact"
            :previous-disabled="props.previousDisabled"
            :next-disabled="props.nextDisabled"
            @previous="emit('previous', $event)"
            @next="emit('next', $event)"
            @previous-keydown="emit('previousKeydown', $event)"
            @next-keydown="emit('nextKeydown', $event)"
        />

        <div
            class="flex items-center gap-2"
            :class="
                inline ? '' : 'w-full justify-self-end sm:col-start-3 sm:w-auto'
            "
        >
            <UiPopover v-model:open="calendarOpen">
                <UiPopoverTrigger as-child>
                    <UiButton
                        type="button"
                        variant="outline"
                        size="sm"
                        class="w-full justify-center sm:w-auto"
                        :disabled="props.isLoading"
                        :aria-label="
                            mode === 'day'
                                ? 'Wybierz dzień w kalendarzu'
                                : 'Wybierz tydzień w kalendarzu (poniedziałek do niedzieli)'
                        "
                    >
                        <CalendarDays class="size-4" aria-hidden="true" />
                        {{
                            mode === 'day' ? 'Wybierz dzień' : 'Wybierz tydzień'
                        }}
                    </UiButton>
                </UiPopoverTrigger>
                <UiPopoverContent class="w-auto p-0" align="end">
                    <UiCalendar
                        :multiple="mode === 'week'"
                        :default-placeholder="
                            Array.isArray(calendarSelectedModel)
                                ? undefined
                                : calendarSelectedModel
                        "
                        fixed-weeks
                        :week-starts-on="1"
                        :min-value="props.minValue"
                        :max-value="props.maxValue"
                        :disable-days-outside-current-view="false"
                        :model-value="props.calendarSelectedModel"
                        locale="pl-PL"
                        @update:model-value="emit('calendarUpdate', $event)"
                    />
                </UiPopoverContent>
            </UiPopover>
            <slot name="actions" />
        </div>
    </div>
</template>
