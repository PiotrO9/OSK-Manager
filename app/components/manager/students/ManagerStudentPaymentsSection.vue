<script setup lang="ts">
import UiDatePicker from '~/components/shadcn/date-picker/DatePicker.vue';
import { Check, CreditCard, Save, X } from '@lucide/vue';
import type {
    CreateStudentPaymentPayload,
    StudentPaymentItem,
    StudentPaymentPlan,
    StudentPaymentsSummary,
    UpdateStudentPaymentPayload,
} from '~/types/payments/payment';
import {
    buildCreateStudentPaymentPayload,
    buildStudentPaymentEditState,
    buildStudentPaymentPlanOptions,
    buildUpdateStudentPaymentPayload,
    canCreateStudentPayment,
    formatStudentPaymentAmount,
    type StudentPaymentEditState,
} from '~/utils/students/managerStudentPaymentsSection';

const props = defineProps<{
    studentName: string;
    payments: readonly StudentPaymentItem[];
    paymentPlans: readonly StudentPaymentPlan[];
    summary: StudentPaymentsSummary;
    isLoading: boolean;
    error: string | null;
    isSaving: boolean;
    actionError: string | null;
    createSuccessVersion: number;
    referenceDate?: Date;
}>();

const emit = defineEmits<{
    create: [payload: CreateStudentPaymentPayload];
    update: [paymentId: string, payload: UpdateStudentPaymentPayload];
    markPaid: [paymentId: string];
    markUnpaid: [paymentId: string];
}>();
const route = useRoute();
const focusedPaymentId = computed(() =>
    typeof route.query.paymentId === 'string' ? route.query.paymentId : '',
);

watch(
    [() => props.payments, focusedPaymentId],
    async ([payments, paymentId]) => {
        if (!paymentId || !payments.some((payment) => payment.id === paymentId))
            return;

        await nextTick();

        if (typeof document !== 'undefined') {
            document.getElementById(`payment-${paymentId}`)?.scrollIntoView({
                block: 'center',
            });
        }
    },
    { immediate: true },
);

const createPaymentPlanId = ref('');
const createAmount = ref('');
const createDueDate = ref('');
const createMethod = ref('');

watch(
    () => props.createSuccessVersion,
    () => {
        createAmount.value = '';
        createDueDate.value = '';
        createMethod.value = '';
    },
);

const editState = reactive<Record<string, StudentPaymentEditState>>({});

const paymentPlanOptions = computed(() =>
    buildStudentPaymentPlanOptions(props.paymentPlans),
);

watch(
    paymentPlanOptions,
    (options) => {
        if (
            !options.some((option) => option.id === createPaymentPlanId.value)
        ) {
            createPaymentPlanId.value = options[0]?.id ?? '';
        }
    },
    { immediate: true },
);

watch(
    () => props.payments,
    (payments) => {
        for (const payment of payments) {
            editState[payment.id] = buildStudentPaymentEditState(payment);
        }
    },
    { immediate: true },
);

const canCreatePayment = computed(() =>
    canCreateStudentPayment(
        createPaymentPlanId.value,
        createAmount.value,
        props.isSaving,
    ),
);

const assignedPayments = computed(() =>
    props.payments.filter((payment) => !payment.unassigned),
);
const unassignedPayments = computed(() =>
    props.payments.filter((payment) => payment.unassigned),
);

const paymentEditRows = computed(() =>
    assignedPayments.value.map((payment) => ({
        payment,
        state: editState[payment.id] ?? buildStudentPaymentEditState(payment),
    })),
);

function handleCreate(): void {
    if (!canCreatePayment.value) {
        return;
    }

    emit(
        'create',
        buildCreateStudentPaymentPayload({
            paymentPlanId: createPaymentPlanId.value,
            amount: createAmount.value,
            dueDate: createDueDate.value,
            method: createMethod.value,
        }),
    );
}

function handleUpdate(paymentId: string): void {
    const state = editState[paymentId];

    if (!state || props.isSaving) {
        return;
    }

    emit('update', paymentId, buildUpdateStudentPaymentPayload(state));
}
</script>

<template>
    <section
        aria-labelledby="student-payments-heading"
        class="border-border bg-card min-w-0 rounded-lg border shadow-xs"
    >
        <div
            class="border-border flex items-start justify-between gap-3 border-b px-5 py-4"
        >
            <div class="space-y-1">
                <h2
                    id="student-payments-heading"
                    class="text-foreground text-base font-semibold"
                >
                    Płatności
                </h2>
                <p class="text-muted-foreground text-sm">
                    Rozliczenie rat przypisanych do tego kursanta we wszystkich
                    jego kursach w tej szkole.
                </p>
            </div>
            <CreditCard
                class="text-muted-foreground size-5 shrink-0"
                aria-hidden="true"
            />
        </div>

        <div class="p-5">
            <LoadingState
                v-if="props.isLoading"
                title="Wczytywanie płatności"
            />
            <ErrorState
                v-else-if="props.error"
                title="Nie udało się pobrać płatności"
                :description="props.error"
            />
            <template v-else>
                <ManagerStudentPaymentsSummaryGrid
                    v-for="totals in props.summary.byCurrency ?? [
                        props.summary,
                    ]"
                    :key="totals.currency"
                    :summary="totals"
                    :overdue-unknown="!props.summary.schoolOverdue?.length"
                />

                <ManagerStudentUnassignedPayments
                    v-if="unassignedPayments.length"
                    :payments="unassignedPayments"
                    :student-name="props.studentName"
                    :is-saving="props.isSaving"
                    @assign="emit('update', $event, { assignToStudent: true })"
                />

                <ManagerStudentPaymentCreateForm
                    v-model:amount="createAmount"
                    v-model:due-date="createDueDate"
                    v-model:method="createMethod"
                    v-model:payment-plan-id="createPaymentPlanId"
                    :can-create-payment="canCreatePayment"
                    :is-saving="props.isSaving"
                    :payment-plan-options="paymentPlanOptions"
                    @create="handleCreate"
                />

                <p
                    v-if="props.actionError"
                    class="bg-destructive/10 text-destructive mb-4 rounded-lg px-3 py-2 text-sm"
                >
                    {{ props.actionError }}
                </p>

                <div
                    v-if="paymentPlanOptions.length === 0 && !props.isLoading"
                    class="border-border bg-muted/20 mb-4 rounded-lg border px-3 py-2 text-sm"
                >
                    Brak planu płatności dla kursów tego kursanta w wybranej
                    szkole.
                </div>

                <div v-if="assignedPayments.length > 0" class="mb-4 space-y-3">
                    <article
                        v-for="{ payment, state } in paymentEditRows"
                        :id="`payment-${payment.id}`"
                        :key="payment.id"
                        class="border-border rounded-lg border p-3"
                        :class="
                            payment.id === focusedPaymentId
                                ? 'ring-primary ring-2'
                                : ''
                        "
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
                                @click="handleUpdate(payment.id)"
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
                </div>

                <StudentPaymentsList
                    v-if="assignedPayments.length || !unassignedPayments.length"
                    :payments="assignedPayments"
                    :reference-date="props.referenceDate"
                    :is-loading="props.isLoading"
                    :error="props.error"
                />
            </template>
        </div>
    </section>
</template>
