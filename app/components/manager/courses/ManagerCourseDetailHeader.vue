<script setup lang="ts">
import { ArrowLeft, Plus } from '@lucide/vue';
import type { RouteLocationRaw } from 'vue-router';

defineProps<{
    title: string;
    description: string;
    backToCoursesHref: RouteLocationRaw;
    createCourseTarget: RouteLocationRaw;
}>();
</script>

<template>
    <PageHeader
        class="[&_h1]:wrap-anywhere"
        :title="title"
        :description="description"
    >
        <template #actions>
            <UiButton
                as-child
                variant="outline"
                class="h-10 rounded-lg px-4 font-semibold shadow-xs"
            >
                <NuxtLink
                    :to="backToCoursesHref"
                    aria-label="Wróć do listy kursów"
                >
                    <ArrowLeft class="mr-2 size-4" aria-hidden="true" />
                    Lista kursów
                </NuxtLink>
            </UiButton>
            <UiButton
                as-child
                class="h-10 rounded-lg px-4 font-semibold shadow-xs"
            >
                <NuxtLink :to="createCourseTarget" aria-label="Dodaj nowy kurs">
                    <Plus class="mr-2 size-4" aria-hidden="true" />
                    Dodaj kurs
                </NuxtLink>
            </UiButton>
        </template>
    </PageHeader>
</template>
