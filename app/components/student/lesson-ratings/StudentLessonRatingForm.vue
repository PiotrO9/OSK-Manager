<script setup lang="ts">
import { buttonVariants } from '@/components/shadcn/button';
import type { ScheduleLessonItem } from '~/types/schedule/schedule';

const props = defineProps<{
    lesson: ScheduleLessonItem;
    isSubmitting?: boolean;
}>();

const emit = defineEmits<{
    submit: [payload: { rating: number; comment: string | null }];
}>();

const rating = shallowRef<number | null>(null);
const comment = shallowRef('');
const validationMessage = shallowRef<string | null>(null);

watch(
    () => props.lesson.id,
    () => {
        rating.value = null;
        comment.value = '';
        validationMessage.value = null;
    },
);

function handleSubmit(): void {
    if (rating.value === null) {
        validationMessage.value = 'Wybierz ocenę od 1 do 5.';

        return;
    }

    validationMessage.value = null;
    const trimmedComment = comment.value.trim();

    emit('submit', {
        rating: rating.value,
        comment: trimmedComment.length > 0 ? trimmedComment : null,
    });
}
</script>

<template>
    <form class="flex flex-col gap-4" @submit.prevent="handleSubmit">
        <fieldset class="flex flex-col gap-2">
            <legend class="text-foreground text-sm font-medium">
                Ocena lekcji
            </legend>
            <div class="flex flex-wrap gap-2">
                <label
                    v-for="value in [1, 2, 3, 4, 5]"
                    :key="value"
                    class="relative"
                >
                    <input
                        v-model="rating"
                        type="radio"
                        name="lesson-rating"
                        :value="value"
                        :disabled="isSubmitting"
                        :aria-label="'Ocena ' + value + ' z 5'"
                        class="peer absolute inset-0 size-full cursor-pointer opacity-0 disabled:cursor-not-allowed"
                    />
                    <span
                        :class="
                            buttonVariants({
                                size: 'sm',
                                variant:
                                    rating === value ? 'default' : 'outline',
                            })
                        "
                        class="peer-focus-visible:ring-ring peer-focus-visible:ring-2 peer-focus-visible:ring-offset-2 peer-disabled:opacity-50"
                        >{{ value }}</span
                    >
                </label>
            </div>
        </fieldset>

        <div class="flex flex-col gap-2">
            <UiLabel for="lesson-rating-comment">Komentarz</UiLabel>
            <UiTextarea
                id="lesson-rating-comment"
                v-model="comment"
                rows="4"
                maxlength="5000"
                :disabled="isSubmitting"
                placeholder="Opcjonalnie opisz, jak przebiegła lekcja."
            />
        </div>

        <p
            v-if="validationMessage"
            class="text-destructive text-sm"
            role="alert"
            aria-live="polite"
        >
            {{ validationMessage }}
        </p>

        <div class="flex flex-wrap justify-end gap-2">
            <UiButton
                type="submit"
                :disabled="isSubmitting"
                :aria-busy="isSubmitting"
            >
                {{ isSubmitting ? 'Zapisywanie...' : 'Dodaj opinię' }}
            </UiButton>
        </div>
    </form>
</template>
