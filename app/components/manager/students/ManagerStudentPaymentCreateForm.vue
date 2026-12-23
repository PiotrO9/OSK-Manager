<script setup lang="ts">
import UiDatePicker from '~/components/shadcn/date-picker/DatePicker.vue';
import {
    studentPaymentAmountError,
    type StudentPaymentPlanOption,
} from '~/utils/students/managerStudentPaymentsSection';

defineProps<{
    canCreatePayment: boolean;
    isSaving: boolean;
    paymentPlanOptions: readonly StudentPaymentPlanOption[];
}>();

const emit = defineEmits<{
    create: [];
}>();

const amount = defineModel<string>('amount', { required: true });
const dueDate = defineModel<string>('dueDate', { required: true });
const method = defineModel<string>('method', { required: true });
const paymentPlanId = defineModel<string>('paymentPlanId', { required: true });

const amountTouched = ref(false);
const amountError = computed(() =>
    amountTouched.value ? studentPaymentAmountError(amount.value) : '',
);

const paymentMethods = [
    { value: 'transfer', label: 'Przelew' },
    { value: 'card', label: 'Karta' },
    { value: 'cash', label: 'Gotówka' },
] as const;
</script>

<template>
    <form
        class="border-border bg-background/70 mb-4 grid gap-3 rounded-xl border p-3 lg:grid-cols-[minmax(0,1.5fr)_120px_150px_150px_auto]"
        @submit.prevent="emit('create')"
    >
        <UiSelect
            v-model="paymentPlanId"
            :disabled="paymentPlanOptions.length === 0 || isSaving"
        >
            <UiSelectTrigger
                class="bg-background w-full min-w-0 rounded-lg"
                aria-label="Plan płatności"
            >
                <UiSelectValue placeholder="Plan płatności" />
            </UiSelectTrigger>
            <UiSelectContent>
                <UiSelectItem
                    v-for="option in paymentPlanOptions"
                    :key="option.id"
                    :value="option.id"
                >
                    {{ option.label }}
                </UiSelectItem>
            </UiSelectContent>
        </UiSelect>
        <label for="student-payment-amount" class="sr-only"
            >Kwota płatności</label
        >
        <UiInput
            id="student-payment-amount"
            v-model="amount"
            class="bg-background rounded-lg"
            inputmode="decimal"
            :aria-invalid="amountError ? 'true' : undefined"
            :aria-describedby="
                amountError ? 'student-payment-amount-error' : undefined
            "
            placeholder="Kwota"
            :disabled="isSaving"
            @blur="amountTouched = true"
            @keydown.enter="amountTouched = true"
        />
        <p
            v-if="amountError"
            id="student-payment-amount-error"
            role="alert"
            class="text-destructive text-sm lg:order-last lg:col-span-full"
        >
            {{ amountError }}
        </p>
        <label for="student-payment-due-date" class="sr-only"
            >Termin płatności</label
        >
        <UiDatePicker
            id="student-payment-due-date"
            v-model="dueDate"
            :disabled="isSaving"
            placeholder="Termin płatności"
            trigger-class="min-w-0 max-w-none rounded-lg"
        />
        <UiSelect v-model="method" :disabled="isSaving">
            <UiSelectTrigger
                class="bg-background w-full min-w-0 rounded-lg"
                aria-label="Metoda płatności"
            >
                <UiSelectValue placeholder="Metoda" />
            </UiSelectTrigger>
            <UiSelectContent>
                <UiSelectItem
                    v-for="paymentMethod in paymentMethods"
                    :key="paymentMethod.value"
                    :value="paymentMethod.value"
                >
                    {{ paymentMethod.label }}
                </UiSelectItem>
            </UiSelectContent>
        </UiSelect>
        <UiButton
            type="submit"
            class="h-11 rounded-lg px-3 sm:h-10"
            :disabled="!canCreatePayment"
        >
            Dodaj
        </UiButton>
    </form>
</template>
