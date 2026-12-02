<script setup lang="ts">
import { Loader2, Pencil, Star, Trash2 } from '@lucide/vue';
import type { DrivingSchool } from '~/types/schools/drivingSchool';

const props = defineProps<{
    school: DrivingSchool;
    deletingId: string | null;
    settingDefaultId: string | null;
}>();
const emit = defineEmits<{
    requestEdit: [school: DrivingSchool];
    requestDelete: [school: DrivingSchool];
    setDefault: [school: DrivingSchool];
}>();

const isActionDisabled = computed(
    () => props.deletingId !== null || props.settingDefaultId !== null,
);
</script>

<template>
    <div class="flex justify-end gap-1.5 max-md:flex-wrap max-md:gap-2">
        <UiButton
            v-if="school.isDefault !== true"
            type="button"
            variant="ghost"
            size="sm"
            class="max-md:h-11"
            :disabled="isActionDisabled"
            @click="emit('setDefault', school)"
        >
            <Loader2
                v-if="props.settingDefaultId === school.id"
                class="size-4 animate-spin"
                aria-hidden="true"
            />
            <Star v-else class="size-4" aria-hidden="true" />
            Ustaw domyślną
        </UiButton>
        <UiButton
            type="button"
            variant="outline"
            size="sm"
            class="max-md:h-11"
            :disabled="isActionDisabled"
            @click="emit('requestEdit', school)"
        >
            <Pencil class="size-4" aria-hidden="true" />
            Edytuj
        </UiButton>
        <UiButton
            type="button"
            variant="ghost"
            size="icon"
            class="max-md:size-11"
            :disabled="isActionDisabled"
            :aria-label="`Usuń szkołę ${school.name}`"
            @click="emit('requestDelete', school)"
        >
            <Loader2
                v-if="props.deletingId === school.id"
                class="size-4 animate-spin"
                aria-hidden="true"
            />
            <Trash2 v-else class="size-4" aria-hidden="true" />
        </UiButton>
    </div>
</template>
