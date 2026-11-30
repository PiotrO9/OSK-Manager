<script setup lang="ts">
import type { ScheduleLessonItem } from '~/types/schedule/schedule';
import { formatScheduleLessonDateTime } from '~/utils/schedule/managerScheduleLessonTable';

defineProps<{
    cancellation: NonNullable<ScheduleLessonItem['cancellation']>;
}>();
</script>

<template>
    <details class="mt-2 text-sm">
        <summary
            class="text-primary focus-visible:ring-ring w-fit cursor-pointer rounded focus-visible:ring-2"
        >
            Szczegóły odwołania
        </summary>
        <dl class="mt-2 space-y-2">
            <div>
                <dt class="text-muted-foreground text-xs">Odwołano przez</dt>
                <dd>
                    {{
                        cancellation.by
                            ? [
                                  cancellation.by.firstName,
                                  cancellation.by.lastName,
                              ].join(' ')
                            : 'Brak danych o osobie odwołującej'
                    }}
                </dd>
            </div>
            <div v-if="cancellation.at">
                <dt class="text-muted-foreground text-xs">Data odwołania</dt>
                <dd>{{ formatScheduleLessonDateTime(cancellation.at) }}</dd>
            </div>
        </dl>
    </details>
</template>
