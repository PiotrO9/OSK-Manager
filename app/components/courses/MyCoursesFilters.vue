<script setup lang="ts">
import StudentFilterButtonGroup from '~/components/student/StudentFilterButtonGroup.vue';
import type {
    MyCoursesFilterOption,
    MyCoursesToolbarSummary,
} from '~/composables/courses/useMyCoursesPage';
import type { MyCoursesFilter } from '~/utils/courses/myCoursesPage';

const props = defineProps<{
    options: readonly MyCoursesFilterOption[];
    resultLabel: string;
    summary: MyCoursesToolbarSummary;
    isLoading: boolean;
}>();

const model = defineModel<MyCoursesFilter>({ required: true });
</script>

<template>
    <section
        class="border-border bg-card flex min-w-0 flex-col gap-3 rounded-lg border px-4 py-3 shadow-xs md:flex-row md:items-center md:justify-between md:gap-6"
        :aria-busy="props.isLoading"
        aria-label="Filtrowanie kursów"
    >
        <div class="flex min-w-0 flex-col gap-2">
            <StudentFilterButtonGroup
                v-model="model"
                :options="props.options"
                :is-loading="props.isLoading"
                group-label="Pokaż kursy"
                title="Kursy"
            />

            <p
                class="text-muted-foreground text-xs font-medium"
                aria-live="polite"
            >
                {{ props.isLoading ? 'Wczytywanie…' : props.resultLabel }}
            </p>
        </div>

        <div
            class="border-border min-w-0 border-t pt-3 md:max-w-[30rem] md:border-t-0 md:pt-0 md:text-right"
            aria-live="polite"
        >
            <template v-if="props.isLoading">
                <div
                    class="bg-muted ml-0 h-5 w-36 animate-pulse rounded motion-reduce:animate-none md:ml-auto"
                    aria-hidden="true"
                />
                <span class="sr-only">Wczytywanie podsumowania kursów…</span>
            </template>
            <template v-else>
                <p
                    class="text-foreground text-base leading-tight font-bold tabular-nums"
                >
                    {{ props.summary.primary }}
                </p>
                <p
                    class="text-muted-foreground mt-1 text-xs leading-snug font-medium"
                >
                    {{ props.summary.secondary }}
                </p>
            </template>
        </div>
    </section>
</template>
