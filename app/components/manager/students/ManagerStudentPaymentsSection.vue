<script setup lang="ts">
import { CreditCard } from '@lucide/vue';
import type {
    CreateStudentPaymentPayload,
    StudentPaymentItem,
    StudentPaymentPlan,
    StudentPaymentsSummary,
    UpdateStudentPaymentPayload,
} from '~/types/payments/payment';
import {
    buildCreateStudentPaymentPayload,
    buildStudentPaymentPlanOptions,
    canCreateStudentPayment,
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
                    :key="props.createSuccessVersion"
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
                    <ManagerStudentPaymentEditRow
                        v-for="payment in assignedPayments"
                        :key="payment.id"
                        :payment="payment"
                        :is-saving="props.isSaving"
                        :is-highlighted="payment.id === focusedPaymentId"
                        @update="
                            (paymentId, payload) =>
                                emit('update', paymentId, payload)
                        "
                        @mark-paid="emit('markPaid', $event)"
                        @mark-unpaid="emit('markUnpaid', $event)"
                    />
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
