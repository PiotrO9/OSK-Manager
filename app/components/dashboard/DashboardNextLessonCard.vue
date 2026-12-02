<script setup lang="ts">
import { appPaths } from '~~/shared/routing/appPaths';
import { CalendarClock, CarFront, ChevronRight, UserRound } from '@lucide/vue';
import {
    formatPolishScheduleTime,
    POLISH_TIME_ZONE,
} from '~/utils/date/polishScheduleTime';
import type { ScheduleLessonItem } from '~/types/schedule/schedule';

const props = defineProps<{
    item: ScheduleLessonItem | null;
    role: 'STUDENT' | 'INSTRUCTOR';
    studentPhoneHref?: string | null;
    isLoading: boolean;
    isUnavailable?: boolean;
}>();

const personLabel = computed(() => {
    const person =
        props.role === 'STUDENT' ? props.item?.instructor : props.item?.student;

    if (!person) return null;

    return `${person.firstName} ${person.lastName}`.trim();
});

const dateLabel = computed(() => {
    if (!props.item) return '';

    const start = new Date(props.item.startTime);
    const end = new Date(props.item.endTime);

    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return '';

    const day = new Intl.DateTimeFormat('pl-PL', {
        timeZone: POLISH_TIME_ZONE,
        weekday: 'long',
        day: 'numeric',
        month: 'long',
    }).format(start);

    return `${day}, ${formatPolishScheduleTime(start)}–${formatPolishScheduleTime(end)}`;
});
</script>

<template>
    <section
        class="border-border bg-card overflow-hidden rounded-2xl border shadow-sm"
        aria-labelledby="dashboard-next-lesson-heading"
    >
        <div
            class="border-border flex items-center justify-between border-b p-4 md:p-5"
        >
            <div class="flex items-center gap-3">
                <span
                    class="bg-primary-50 text-primary-700 flex size-11 items-center justify-center rounded-xl"
                >
                    <CalendarClock class="size-5" aria-hidden="true" />
                </span>
                <div>
                    <h2
                        id="dashboard-next-lesson-heading"
                        class="text-foreground text-lg font-bold"
                    >
                        Najbliższe zajęcia
                    </h2>
                    <p class="text-muted-foreground text-xs">
                        Plan na najbliższe 14 dni
                    </p>
                </div>
            </div>
            <NuxtLink
                :to="appPaths.myLessons()"
                class="text-primary focus-visible:ring-primary inline-flex min-h-11 items-center gap-1 rounded-lg px-2 text-sm font-semibold hover:underline focus-visible:ring-2 focus-visible:outline-none"
            >
                Wszystkie
                <ChevronRight class="size-4" aria-hidden="true" />
            </NuxtLink>
        </div>

        <div class="p-4 md:p-5">
            <div v-if="isLoading" class="space-y-2" role="status">
                <UiSkeleton class="h-6 w-40" />
                <UiSkeleton class="h-5 w-64 max-w-full" />
            </div>

            <p v-else-if="isUnavailable" class="text-muted-foreground text-sm">
                Dane o najbliższych zajęciach są chwilowo niedostępne.
            </p>

            <div v-else-if="item" class="space-y-3">
                <div class="flex flex-wrap items-center gap-2">
                    <StatusBadge
                        :label="
                            item.type.toUpperCase() === 'THEORY'
                                ? 'Teoria'
                                : 'Jazda praktyczna'
                        "
                        tone="info"
                        subtle
                    />
                    <span
                        v-if="item.categoryCode"
                        class="text-muted-foreground text-xs font-semibold"
                    >
                        Kat. {{ item.categoryCode }}
                    </span>
                </div>
                <p class="text-foreground text-lg font-bold capitalize">
                    {{ dateLabel }}
                </p>
                <div
                    class="text-muted-foreground flex flex-wrap gap-x-5 gap-y-2 text-sm"
                >
                    <span
                        v-if="personLabel"
                        class="inline-flex items-center gap-1.5"
                    >
                        <UserRound class="size-4" aria-hidden="true" />
                        {{ personLabel }}
                    </span>
                    <UiButton
                        v-if="role === 'INSTRUCTOR' && studentPhoneHref"
                        as-child
                        variant="outline"
                        size="sm"
                        class="min-h-11"
                    >
                        <a :href="studentPhoneHref">Zadzwoń do kursanta</a>
                    </UiButton>
                    <span
                        v-if="item.vehicle"
                        class="inline-flex items-center gap-1.5"
                    >
                        <CarFront class="size-4" aria-hidden="true" />
                        {{ item.vehicle.name }} ·
                        {{ item.vehicle.registrationNumber }}
                    </span>
                </div>
            </div>

            <EmptyState
                v-else
                title="Brak zaplanowanych zajęć"
                description="W najbliższych 14 dniach nie ma zajęć w terminarzu."
            />
        </div>
    </section>
</template>
