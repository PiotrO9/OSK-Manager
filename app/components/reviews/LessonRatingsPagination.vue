<script setup lang="ts">
import { ChevronLeft, ChevronRight } from '@lucide/vue';
import { formatLessonRatingCount } from '~/utils/lessons/myReviews';

const props = defineProps<{
    navigationLabel: string;
    currentPage: number;
    totalPages: number;
    totalCount: number;
    isLoading: boolean;
}>();
const emit = defineEmits<{ pageChange: [page: number] }>();
</script>

<template>
    <nav
        v-if="props.totalPages > 1"
        class="border-border bg-muted/20 flex flex-col gap-3 border-t px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5"
        :aria-label="props.navigationLabel"
    >
        <p
            class="text-muted-foreground text-sm font-medium tabular-nums"
            aria-live="polite"
        >
            Strona {{ props.currentPage }} z {{ props.totalPages }} ·
            {{ formatLessonRatingCount(props.totalCount) }}
        </p>
        <div class="flex gap-2">
            <UiButton
                type="button"
                variant="outline"
                size="sm"
                class="h-11 flex-1 sm:h-9 sm:flex-none"
                :disabled="props.currentPage <= 1 || props.isLoading"
                @click="emit('pageChange', props.currentPage - 1)"
            >
                <ChevronLeft class="size-4" aria-hidden="true" />
                Poprzednia
            </UiButton>
            <UiButton
                type="button"
                variant="outline"
                size="sm"
                class="h-11 flex-1 sm:h-9 sm:flex-none"
                :disabled="
                    props.currentPage >= props.totalPages || props.isLoading
                "
                @click="emit('pageChange', props.currentPage + 1)"
            >
                Następna
                <ChevronRight class="size-4" aria-hidden="true" />
            </UiButton>
        </div>
    </nav>
</template>
