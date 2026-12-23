<script setup lang="ts">
import { useSessionStorage } from '@vueuse/core';
import StudentPracticeGauge from './StudentPracticeGauge.vue';
import { formatDuration } from '~/utils/students/practiceDuration';
import { CalendarPlus, Wallet } from '@lucide/vue';
import type { StudentDetail } from '~/types/students/student';
import type { StudentPaymentsSummary } from '~/types/payments/payment';
import { formatStudentPaymentAmount } from '~/utils/students/managerStudentPaymentsSection';
import { useStudentPlanningIntent } from '~/composables/schedule/useStudentPlanningIntent';
import { useStudentPracticeSummary } from '~/composables/students/useStudentPracticeSummary';
import { getStudentDetailsDisplayName } from '~/utils/students/studentDetailsPage';

const props = defineProps<{
    student: StudentDetail;
    paymentsSummary: StudentPaymentsSummary;
    paymentsLoading: boolean;
    paymentsError: string | null;
}>();
const { startPlanning, takeReturningCourse } = useStudentPlanningIntent();
const { session } = useAuthSession();
const lastCourse = useSessionStorage(
    `manager-practice-course:${session.value?.userId ?? ''}:${props.student.userId}`,
    '',
);
const { courseId, summary, isLoading, hasError } = useStudentPracticeSummary(
    () => props.student,
    takeReturningCourse(props.student.userId) ?? lastCourse.value,
);

watch(
    courseId,
    (id) => {
        lastCourse.value = id;
    },
    { immediate: true },
);
const selectedCourse = computed(() =>
    props.student.courses.find(({ id }) => id === courseId.value),
);
const isFinished = computed(
    () => selectedCourse.value?.status.trim().toUpperCase() === 'FINISHED',
);
const canPlan = computed(
    () =>
        !isFinished.value &&
        summary.value?.canBook &&
        summary.value.courseId === courseId.value,
);

async function planLessons() {
    const course = selectedCourse.value;

    if (!course || !canPlan.value) return;

    await startPlanning({
        studentUserId: props.student.userId,
        studentProfileId: props.student.id,
        schoolId: props.student.schoolId,
        courseId: course.id,
        courseName: course.name,
        category: course.category,
        studentName: getStudentDetailsDisplayName(props.student),
    });
}
</script>

<template>
    <section
        aria-label="Bilans kursanta"
        class="bg-card grid min-w-0 gap-4 rounded-lg border p-4 shadow-xs sm:px-5 sm:pb-5 md:grid-cols-3 md:gap-x-0"
    >
        <div
            class="flex min-w-0 flex-col items-start justify-center gap-2 md:pr-5"
        >
            <div class="w-full min-w-0 space-y-1 sm:w-auto">
                <label
                    v-if="student.courses.length > 1"
                    for="practice-summary-course"
                    class="text-muted-foreground text-xs font-medium"
                    >Kurs</label
                >
                <UiSelect v-if="student.courses.length > 1" v-model="courseId">
                    <UiSelectTrigger
                        id="practice-summary-course"
                        class="w-full min-w-44"
                        ><UiSelectValue
                    /></UiSelectTrigger>
                    <UiSelectContent
                        ><UiSelectItem
                            v-for="course in student.courses"
                            :key="course.id"
                            :value="course.id"
                            >{{ course.name }}</UiSelectItem
                        ></UiSelectContent
                    >
                </UiSelect>
                <h2 v-else class="text-foreground text-base font-semibold">
                    {{ student.courses[0]?.name ?? 'Brak przypisanego kursu' }}
                </h2>
            </div>
            <p
                v-if="summary?.totalMinutes != null"
                class="text-muted-foreground pb-1 text-sm"
            >
                Pakiet
                <strong class="text-foreground font-semibold">{{
                    formatDuration(summary.totalMinutes)
                }}</strong>
            </p>
            <UiButton
                v-if="courseId"
                class="w-full sm:w-auto"
                :disabled="!canPlan"
                :aria-describedby="
                    isFinished ? 'finished-course-reason' : undefined
                "
                @click="planLessons"
                ><CalendarPlus aria-hidden="true" class="size-4" /> Zaplanuj
                jazdy</UiButton
            >
            <p
                v-if="isFinished"
                id="finished-course-reason"
                class="text-muted-foreground text-sm"
            >
                Kurs zakończony. Rezerwacje są niedostępne.
            </p>
        </div>
        <div
            v-if="courseId"
            aria-live="polite"
            :aria-busy="isLoading"
            class="min-w-0 md:col-span-2 md:self-center md:border-l"
        >
            <div
                v-if="isLoading"
                aria-label="Wczytywanie bilansu jazd"
                class="grid justify-items-center gap-4 md:grid-cols-2 md:items-center"
            >
                <UiSkeleton
                    class="aspect-[2/1] w-56 max-w-full shrink-0 rounded-t-full"
                />
                <div class="grid min-w-44 gap-1.5">
                    <UiSkeleton
                        v-for="row in 3"
                        :key="row"
                        class="h-5 w-full"
                    />
                </div>
            </div>
            <p v-else-if="hasError" class="text-muted-foreground text-sm">
                Nie udało się wczytać godzin.
            </p>
            <StudentPracticeGauge
                v-else-if="summary && summary.totalMinutes !== null"
                :summary="summary"
                :is-finished="isFinished"
            />
            <p v-else class="text-muted-foreground text-sm">
                Kurs bez pakietu jazd
            </p>
        </div>
        <dl
            class="bg-muted/40 flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 rounded-md px-3 py-2 text-sm md:col-span-3"
        >
            <dt class="text-muted-foreground flex items-center gap-2">
                <Wallet class="size-4 shrink-0" aria-hidden="true" />
                Zaległość kursanta w tej szkole
            </dt>
            <dd v-if="paymentsLoading" aria-label="Wczytywanie zaległości">
                <UiSkeleton class="mt-1 h-5 w-20" />
            </dd>
            <dd v-else-if="paymentsError">Nie udało się wczytać płatności.</dd>
            <dd
                v-else-if="paymentsSummary.schoolOverdue?.length"
                class="font-semibold tabular-nums"
            >
                {{
                    paymentsSummary.schoolOverdue
                        .map((item) =>
                            formatStudentPaymentAmount(
                                item.amount,
                                item.currency,
                            ),
                        )
                        .join(' · ')
                }}
            </dd>
            <dd v-else>Brak danych o indywidualnej zaległości</dd>
        </dl>
    </section>
</template>
