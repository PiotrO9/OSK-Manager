<script setup lang="ts">
import type { StudentPaymentItem } from '~/types/payments/payment';
import { formatPaymentStatusLabel } from '~/types/payments/payment';
import {
    formatStudentPaymentAmount,
    formatStudentPaymentDate,
} from '~/utils/students/managerStudentPaymentsSection';

defineProps<{
    payments: readonly StudentPaymentItem[];
    studentName: string;
    isSaving: boolean;
}>();
const emit = defineEmits<{ assign: [paymentId: string] }>();
</script>

<template>
    <section
        class="border-border mb-4 rounded-lg border p-3"
        aria-label="Raty bez przypisanej osoby"
    >
        <h3 class="text-sm font-semibold">Raty bez przypisanej osoby</h3>
        <p class="text-muted-foreground mt-1 text-sm">
            Sprawdź, do kogo należy rata. Po przypisaniu pojawi się w
            rozliczeniu wybranego kursanta.
        </p>
        <ul class="mt-2 divide-y">
            <li
                v-for="payment in payments"
                :id="`payment-${payment.id}`"
                :key="payment.id"
                class="flex flex-wrap items-center justify-between gap-2 py-2"
            >
                <div>
                    <p class="text-sm font-medium">
                        {{ payment.courseName }} ·
                        {{
                            formatStudentPaymentAmount(
                                payment.amount,
                                payment.currency,
                            )
                        }}
                    </p>
                    <p class="text-muted-foreground text-xs">
                        {{ formatPaymentStatusLabel(payment.status) }} · Termin:
                        {{ formatStudentPaymentDate(payment.dueDate) }}
                    </p>
                </div>
                <UiButton
                    type="button"
                    variant="outline"
                    size="sm"
                    :disabled="isSaving"
                    @click="emit('assign', payment.id)"
                    >Przypisz do: {{ studentName }}</UiButton
                >
            </li>
        </ul>
    </section>
</template>
