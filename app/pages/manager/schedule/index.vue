<script setup lang="ts">
import { appPaths } from '~~/shared/routing/appPaths';
import { toCalendarDate, type DateValue } from '@internationalized/date';
import { getPolishScheduleDay } from '~/utils/date/polishScheduleTime';
import {
    dateToCalendarDate,
    getMonday,
    isoDateStringToCalendarDate,
} from '~/utils/date/weeklyCalendarDates';
import type { DrivingSchool } from '~/types/schools/drivingSchool';
import { getApiFetchErrorMessage } from '~/utils/api/apiFetchErrorMessage';

definePageMeta({
    layout: 'app-shell',
    middleware: ['manager'],
});

const { intent, finishPlanning } = useStudentPlanningIntent();

onBeforeUnmount(() => {
    intent.value = null;
});

const route = useRoute();
const router = useRouter();
const { session } = useAuthSession();
const { fetchList: fetchSchoolsList, isListLoading: isSchoolsLoading } =
    useDrivingSchoolsApi();

const schools = ref<DrivingSchool[]>([]);
const schoolsLoadError = ref<string | null>(null);
const selectedSchoolId = useManagerScheduleSchoolSelection();
const schoolsLoaded = ref(false);
const schoolId = computed(() =>
    intent.value
        ? (schools.value.find((school) => school.id === intent.value?.schoolId)
              ?.id ?? '')
        : (schools.value.find((school) => school.id === selectedSchoolId.value)
              ?.id ??
          schools.value.find(
              (school) => school.id === session.value?.defaultOskId,
          )?.id ??
          schools.value.find((school) => school.isDefault)?.id ??
          schools.value[0]?.id ??
          ''),
);
const viewOptions = [
    { value: 'day', label: 'Dzień' },
    { value: 'week', label: 'Tydzień' },
] as const;
const period = useManagerSchedulePeriod();
const isDayView = computed(() => !!intent.value || period.value.view === 'day');
const selectedDay = computed(
    () =>
        isoDateStringToCalendarDate(period.value.date) ??
        getPolishScheduleDay(new Date()),
);
const weekStart = computed(() => {
    const { year, month, day } = selectedDay.value;

    return getMonday(new Date(year, month - 1, day));
});

function selectPeriod(view: 'day' | 'week', day = selectedDay.value) {
    period.value = { view, date: day.toString() };
}

function selectWeek(monday: Date) {
    const { year, month, day } = selectedDay.value;
    const weekdayOffset = (new Date(year, month - 1, day).getDay() + 6) % 7;

    return selectPeriod(
        'week',
        dateToCalendarDate(monday).add({ days: weekdayOffset }),
    );
}

const dayCalendarOpen = ref(false);
const dayFormatter = new Intl.DateTimeFormat('pl-PL', {
    dateStyle: 'long',
    timeZone: 'Europe/Warsaw',
});
const dayLabel = computed(() =>
    dayFormatter.format(selectedDay.value.toDate('Europe/Warsaw')),
);

function selectDay(value: DateValue | DateValue[] | undefined) {
    if (!value || Array.isArray(value)) return;

    dayCalendarOpen.value = false;

    return selectPeriod('day', toCalendarDate(value));
}

async function migrateScheduleQuery() {
    const { schoolId: legacySchool, date, week, view, ...query } = route.query;

    if ([legacySchool, date, week, view].every((value) => value === undefined))
        return;

    if (date !== undefined || week !== undefined || view !== undefined) {
        const day =
            typeof date === 'string'
                ? isoDateStringToCalendarDate(date)
                : undefined;
        const anchor = typeof week === 'string' ? new Date(week) : undefined;
        const fallback =
            anchor && Number.isFinite(anchor.getTime()) ? anchor : new Date();

        selectPeriod(
            view === 'day' ? 'day' : 'week',
            day ?? getPolishScheduleDay(fallback),
        );
    }

    if (
        legacySchool !== undefined &&
        !schoolsLoaded.value &&
        !schoolsLoadError.value
    )
        return;

    const id = Array.isArray(legacySchool) ? legacySchool[0] : legacySchool;

    if (id && schools.value.some((school) => school.id === id))
        selectedSchoolId.value = id;

    await router.replace({ path: route.path, query, hash: route.hash });
}

async function loadSchools(): Promise<void> {
    schoolsLoadError.value = null;

    try {
        schools.value = await fetchSchoolsList();
        schoolsLoaded.value = true;
    } catch (err) {
        schools.value = [];
        schoolsLoadError.value = getApiFetchErrorMessage(
            err,
            'Nie udało się pobrać listy OSK.',
        );
    }
}

onMounted(() => {
    watch(
        [schoolsLoaded, schoolsLoadError, () => route.query],
        migrateScheduleQuery,
        { immediate: true },
    );
    void loadSchools();
});

usePageMeta({
    title: () => 'Harmonogram OSK',
    description: () =>
        'Plan zajęć i dostępność instruktorów wybranego ośrodka.',
});
</script>

<template>
    <div class="flex flex-col gap-5">
        <PageHeader
            title="Harmonogram OSK"
            description="Plan zajęć i dostępność instruktorów wybranego ośrodka."
        >
            <template v-if="schools.length > 0" #actions>
                <div class="min-w-56">
                    <SchoolContextSelect
                        v-if="schools.length > 1"
                        id="schedule-school"
                        :schools="schools"
                        :model-value="schoolId"
                        :disabled="isSchoolsLoading || !!intent"
                        @update:model-value="selectedSchoolId = $event"
                    />
                    <SchoolContext v-else :school="schools[0] ?? null" />
                </div>
            </template>
        </PageHeader>

        <ErrorState
            v-if="schoolsLoaded && !schoolsLoadError && !schoolId"
            title="Nie wybrano OSK"
            description="Brak dostępnego ośrodka do wyświetlenia harmonogramu."
        >
            <template #action>
                <UiButton as-child variant="outline" size="sm">
                    <NuxtLink :to="appPaths.managerSchools()"
                        >Przejdz do OSK</NuxtLink
                    >
                </UiButton>
            </template>
        </ErrorState>

        <ErrorState
            v-else-if="schoolsLoadError"
            title="Nie udało się wczytać danych OSK"
            :description="schoolsLoadError"
            @retry="loadSchools"
        />

        <template v-if="isDayView && !schoolsLoaded && !schoolsLoadError">
            <div
                aria-hidden="true"
                class="flex min-h-10 flex-wrap items-center justify-between gap-3"
            >
                <UiSkeleton class="h-10 w-40 motion-reduce:animate-none" />
                <UiSkeleton
                    class="h-9 w-80 max-w-full motion-reduce:animate-none"
                />
            </div>
            <ManagerSchoolScheduleDaySkeleton />
        </template>
        <template v-else-if="schoolId">
            <div class="flex flex-wrap items-center justify-between gap-3">
                <UiButton v-if="intent" variant="outline" @click="intent = null"
                    >Anuluj planowanie</UiButton
                >
                <SegmentedControl
                    v-else
                    label="Widok harmonogramu"
                    :options="viewOptions"
                    :model-value="isDayView ? 'day' : 'week'"
                    @update:model-value="selectPeriod($event)"
                />
                <CalendarPeriodToolbar
                    v-if="isDayView"
                    v-model:calendar-open="dayCalendarOpen"
                    mode="day"
                    compact
                    :period-label="dayLabel"
                    :calendar-selected-model="selectedDay"
                    @previous="
                        selectPeriod('day', selectedDay.subtract({ days: 1 }))
                    "
                    @next="selectPeriod('day', selectedDay.add({ days: 1 }))"
                    @calendar-update="selectDay"
                >
                    <template #actions>
                        <UiButton
                            variant="outline"
                            size="sm"
                            @click="
                                selectPeriod(
                                    'day',
                                    getPolishScheduleDay(new Date()),
                                )
                            "
                            >Dzisiaj</UiButton
                        >
                    </template>
                </CalendarPeriodToolbar>
            </div>
            <ManagerSchoolScheduleDay
                v-if="isDayView"
                :key="schoolId"
                :school-id="schoolId"
                :date="selectedDay.toString()"
                :target="intent ?? undefined"
                @booked="finishPlanning"
            />
            <ManagerSchoolScheduleCalendar
                v-else
                class="py-0 md:[&>[data-slot=card-content]]:px-5"
                :school-id="schoolId"
                :week-start="weekStart"
                :show-schedule-count-badge="false"
                event-edit-enabled
                group-same-start
                @update:week-start="selectWeek"
            />
        </template>
    </div>
</template>
