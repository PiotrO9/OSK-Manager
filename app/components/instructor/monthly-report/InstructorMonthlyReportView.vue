<script setup lang="ts">
import { ArrowLeft, Download } from '@lucide/vue';
import MonthlyReportLessons from './MonthlyReportLessons.vue';
import MonthlyReportSummary from './MonthlyReportSummary.vue';
import { useInstructorMonthlyReport } from '~/composables/instructors/useInstructorMonthlyReport';
import { useManagerInstructorSchoolContext } from '~/composables/instructors/manager/useManagerInstructorSchoolContext';
import {
    reportMonthLabel,
    shiftReportMonth,
} from '~/utils/instructors/monthlyReportDisplay';
const props = defineProps<{
    instructorId: string;
    backTo: string;
    backLabel: string;
}>();
const instructorId = toRef(() => props.instructorId);
const own = computed(() => instructorId.value === 'me');
const { session } = useAuthSession();
const manager = useManagerInstructorSchoolContext({ instructorId });
const choices = computed(() => session.value?.drivingSchools ?? []);
const selectedSchoolId = shallowRef('');
const ownSchool = computed(
    () =>
        choices.value.find((school) => school.id === selectedSchoolId.value) ??
        choices.value[0],
);
const schoolId = computed(() =>
    own.value ? (ownSchool.value?.id ?? '') : manager.schoolId.value,
);
const {
    month,
    status,
    report,
    loading,
    loadError,
    downloadError,
    stale,
    exporting,
    downloadCsv,
    refresh,
} = useInstructorMonthlyReport(instructorId, schoolId);
const school = computed(() =>
    own.value
        ? (ownSchool.value ?? null)
        : (session.value?.drivingSchools.find(
              (school) => school.id === schoolId.value,
          ) ?? (report.value ? { name: report.value.schoolName } : null)),
);
const instructorName = computed(
    () =>
        report.value?.instructorName ||
        (own.value ? session.value?.userName : manager.instructor.value?.name),
);
const ready = shallowRef(false);

onMounted(async () => {
    if (!own.value) await manager.loadInstructorSchoolContext();

    ready.value = true;
});
const pending = computed(
    () => !ready.value || manager.isSchoolContextLoading.value || loading.value,
);

function retry() {
    if (manager.schoolContextError.value)
        void manager.loadInstructorSchoolContext();
    else refresh();
}
</script>

<template>
    <div class="space-y-5">
        <NuxtLink
            :to="backTo"
            class="text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5 text-sm"
            ><ArrowLeft class="size-4" aria-hidden="true" />{{
                backLabel
            }}</NuxtLink
        >
        <PageHeader title="Rozliczenie miesiąca" :description="instructorName">
            <template #actions>
                <SchoolContextSelect
                    v-if="own && choices.length > 1"
                    id="report-school"
                    :schools="choices"
                    :model-value="schoolId"
                    @update:model-value="selectedSchoolId = $event"
                />
                <SchoolContext
                    v-else
                    :school="school"
                    :loading="pending && !school"
                />
            </template>
        </PageHeader>
        <div class="flex flex-col gap-2 sm:flex-row sm:items-center">
            <CalendarPeriodNavigation
                mode="month"
                :is-loading="false"
                :period-label="reportMonthLabel(month)"
                @previous="month = shiftReportMonth(month, -1)"
                @next="month = shiftReportMonth(month, 1)"
            />
            <UiButton
                type="button"
                :disabled="!report || pending || exporting || stale"
                @click="downloadCsv"
                ><Download class="size-4" aria-hidden="true" />{{
                    exporting ? 'Pobieranie…' : 'Pobierz CSV'
                }}</UiButton
            >
        </div>
        <div
            v-if="downloadError"
            class="border-border bg-card flex flex-wrap items-center gap-3 rounded-lg border p-3 text-sm"
            role="alert"
        >
            {{ downloadError
            }}<UiButton
                v-if="stale"
                size="sm"
                variant="outline"
                @click="refresh()"
                >Odśwież raport</UiButton
            >
        </div>
        <div
            v-if="pending"
            class="space-y-4"
            role="status"
            aria-label="Wczytywanie rozliczenia"
        >
            <UiSkeleton class="h-40 w-full rounded-xl" /><UiSkeleton
                class="h-64 w-full rounded-xl"
            />
        </div>
        <ErrorState
            v-else-if="manager.schoolContextError.value || loadError"
            :description="manager.schoolContextError.value || loadError"
            @retry="retry"
        />
        <EmptyState
            v-else-if="!schoolId"
            title="Brak przypisanego ośrodka"
            description="Rozliczenie jest dostępne dla instruktora przypisanego do szkoły."
        />
        <template v-else-if="report">
            <MonthlyReportSummary :summary="report.summary" />
            <MonthlyReportLessons v-model:status="status" :rows="report.rows" />
        </template>
    </div>
</template>
