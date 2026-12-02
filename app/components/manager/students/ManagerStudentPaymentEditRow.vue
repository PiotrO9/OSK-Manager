<script setup lang="ts">
import { Check, Save, X } from '@lucide/vue';
import UiDatePicker from '~/components/shadcn/date-picker/DatePicker.vue';
import type {
    StudentPaymentItem,
    UpdateStudentPaymentPayload,
} from '~/types/payments/payment';
import {
    buildStudentPaymentEditState,
    buildUpdateStudentPaymentPayload,
    formatStudentPaymentAmount,
} from '~/utils/students/managerStudentPaymentsSection';

const props = defineProps<{
    payment: StudentPaymentItem;
    isSaving: boolean;
    isHighlighted: boolean;
}>();
const emit = defineEmits<{
    update: [paymentId: string, payload: UpdateStudentPaymentPayload];
    markPaid: [paymentId: string];
    markUnpaid: [paymentId: string];
}>();
const state = ref(buildStudentPaymentEditState(props.payment));

watch([() => props.payment.dueDate, () => props.payment.method], () => {
    state.value = buildStudentPaymentEditState(props.payment);
});

function handleUpdate(): void {
    if (props.isSaving) return;

    emit(
        'update',
        props.payment.id,
        buildUpdateStudentPaymentPayload(state.value),
    );
}
</script>

<template>
    <article
        :id="`payment-${payment.id}`"
        class="border-border rounded-lg border p-3"
        :class="isHighlighted ? 'ring-primary ring-2' : ''"
    >
        <div
            class="grid gap-3 lg:grid-cols-[minmax(0,1fr)_150px_150px_auto_auto]"
        >
            <div class="min-w-0">
                <p class="text-foreground font-semibold">
                    {{ payment.courseName }}
                </p>
                <p class="text-muted-foreground text-xs">
                    {{
                        formatStudentPaymentAmount(
                            payment.amount,
                            payment.currency,
                        )
                    }}
                </p>
            </div>
            <UiDatePicker
                v-model="state.dueDate"
                trigger-class="bg-background rounded-lg"
                clearable
                :disabled="props.isSaving"
                aria-label="Termin płatności"
            />
            <UiInput
                v-model="state.method"
                class="bg-background rounded-lg"
                placeholder="Metoda"
                aria-label="Metoda płatności"
                :disabled="props.isSaving"
            />
            <UiButton
                type="button"
                variant="outline"
                class="h-11 rounded-lg px-3 sm:h-10"
                :disabled="props.isSaving"
                @click="handleUpdate"
            >
                <Save class="mr-2 size-4" aria-hidden="true" />
                Zapisz
            </UiButton>
            <UiButton
                v-if="payment.status === 'UNPAID'"
                type="button"
                class="h-11 rounded-lg px-3 sm:h-10"
                :disabled="props.isSaving"
                @click="emit('markPaid', payment.id)"
            >
                <Check class="mr-2 size-4" aria-hidden="true" />
                Opłacona
            </UiButton>
            <UiButton
                v-else
                type="button"
                variant="outline"
                class="h-11 rounded-lg px-3 sm:h-10"
                :disabled="props.isSaving"
                @click="emit('markUnpaid', payment.id)"
            >
                <X class="mr-2 size-4" aria-hidden="true" />
                Cofnij
            </UiButton>
        </div>
    </article>
</template>
