<script setup lang="ts">
import { appPaths } from '~~/shared/routing/appPaths';
import { toCalendarDate, type DateValue } from '@internationalized/date';
import {
    getPolishScheduleDay,
    getSchoolCalendarAnchor,
} from '~/utils/date/polishScheduleTime';
import {
    dateToCalendarDate,
    formatDateOnly,
    getMonday,
    isoDateStringToCalendarDate,
} from '~/utils/date/weeklyCalendarDates';
import type { DrivingSchool } from '~/types/schools/drivingSchool';
import { getApiFetchErrorMessage } from '~/utils/api/apiFetchErrorMessage';

definePageMeta({
    layout: 'app-shell',
    middleware: ['manager'],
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
const schoolId = computed(
    () =>
        schools.value.find((school) => school.id === selectedSchoolId.value)
            ?.id ??
        schools.value.find(
            (school) => school.id === session.value?.defaultOskId,
        )?.id ??
        schools.value.find((school) => school.isDefault)?.id ??
        schools.value[0]?.id ??
        '',
);
const isDayView = computed(() => route.query.view === 'day');
const selectedDay = computed(() => {
    const date = route.query.date;
    const day = typeof date === 'string' && isoDateStringToCalendarDate(date);

    if (day) return day;

    const week = route.query.week;
    const anchor = typeof week === 'string' ? new Date(week) : null;

    if (anchor && Number.isFinite(anchor.getTime())) {
        return dateToCalendarDate(getSchoolCalendarAnchor(anchor));
    }

    return getPolishScheduleDay(new Date());
});
const weekStart = computed(() => {
    const { year, month, day } = selectedDay.value;

    return getMonday(new Date(year, month - 1, day));
});

function navigateSchedule(view: 'day' | 'week', day = selectedDay.value) {
    const monday = getMonday(new Date(day.year, day.month - 1, day.day));

    return router.push({
        query: {
            ...route.query,
            schoolId: undefined,
            view: view === 'day' ? 'day' : undefined,
            date: day.toString(),
            week: view === 'week' ? formatDateOnly(monday) : undefined,
        },
    });
}

function selectWeek(monday: Date) {
    const { year, month, day } = selectedDay.value;
    const weekdayOffset = (new Date(year, month - 1, day).getDay() + 6) % 7;

    return navigateSchedule(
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

    return navigateSchedule('day', toCalendarDate(value));
}

async function migrateSchoolQuery() {
    if (!schoolsLoaded.value || !('schoolId' in route.query)) return;

    const query = { ...route.query };
    const legacyId = Array.isArray(query.schoolId)
        ? query.schoolId[0]
        : query.schoolId;

    if (schools.value.some((school) => school.id === legacyId))
        selectedSchoolId.value = legacyId!;

    delete query.schoolId;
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

watch([schoolsLoaded, () => route.query.schoolId], migrateSchoolQuery);

onMounted(() => {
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
                        :disabled="isSchoolsLoading"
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
                <UiSkeleton class="h-5 w-32 motion-reduce:animate-none" />
                <UiSkeleton
                    class="h-9 w-80 max-w-full motion-reduce:animate-none"
                />
            </div>
            <ManagerSchoolScheduleDaySkeleton />
        </template>
        <template v-else-if="schoolId">
            <div class="flex flex-wrap items-center justify-between gap-3">
                <div
                    class="flex min-h-10 items-center gap-2.5 text-sm font-medium"
                >
                    <span
                        :class="
                            isDayView
                                ? 'text-foreground'
                                : 'text-muted-foreground'
                        "
                        >Dzień</span
                    >
                    <UiSwitch
                        aria-label="Widok tygodniowy"
                        :model-value="!isDayView"
                        @update:model-value="
                            navigateSchedule($event ? 'week' : 'day')
                        "
                    />
                    <span
                        :class="
                            isDayView
                                ? 'text-muted-foreground'
                                : 'text-foreground'
                        "
                        >Tydzień</span
                    >
                </div>
                <CalendarPeriodToolbar
                    v-if="isDayView"
                    v-model:calendar-open="dayCalendarOpen"
                    mode="day"
                    compact
                    :period-label="dayLabel"
                    :calendar-selected-model="selectedDay"
                    @previous="
                        navigateSchedule(
                            'day',
                            selectedDay.subtract({ days: 1 }),
                        )
                    "
                    @next="
                        navigateSchedule('day', selectedDay.add({ days: 1 }))
                    "
                    @calendar-update="selectDay"
                >
                    <template #actions>
                        <UiButton
                            variant="outline"
                            size="sm"
                            @click="
                                navigateSchedule(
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
            />
            <ManagerSchoolScheduleCalendar
                v-else
                :school-id="schoolId"
                :week-start="weekStart"
                event-edit-enabled
                group-same-start
                @update:week-start="selectWeek"
            />
        </template>
    </div>
</template>
