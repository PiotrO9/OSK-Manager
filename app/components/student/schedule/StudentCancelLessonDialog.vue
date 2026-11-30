<script setup lang="ts">
defineProps<{
    isCancelling: boolean;
    canConfirm: boolean;
    deadlineMessage: string;
    pendingCancelLessonLabel: string;
}>();

defineEmits<{
    cancel: [];
    confirm: [];
}>();

const open = defineModel<boolean>('open', {
    required: true,
});
</script>

<template>
    <UiDialog v-model:open="open">
        <UiDialogContent :show-close-button="false">
            <UiDialogHeader>
                <UiDialogTitle>Odwołać jazdę?</UiDialogTitle>
                <UiDialogDescription>
                    <span role="status">{{ deadlineMessage }}</span>
                    <span
                        v-if="pendingCancelLessonLabel"
                        class="text-foreground mt-2 block font-medium"
                    >
                        {{ pendingCancelLessonLabel }}
                    </span>
                </UiDialogDescription>
            </UiDialogHeader>

            <UiDialogFooter>
                <UiButton
                    type="button"
                    variant="outline"
                    :disabled="isCancelling"
                    @click="$emit('cancel')"
                >
                    Zachowaj jazdę
                </UiButton>
                <UiButton
                    type="button"
                    variant="destructive"
                    :activation-delay-seconds="5"
                    :activation-delay-active="open"
                    :disabled="isCancelling || !canConfirm"
                    :aria-busy="isCancelling"
                    @click="$emit('confirm')"
                >
                    {{ isCancelling ? 'Odwoływanie…' : 'Odwołaj jazdę' }}
                </UiButton>
            </UiDialogFooter>
        </UiDialogContent>
    </UiDialog>
</template>
