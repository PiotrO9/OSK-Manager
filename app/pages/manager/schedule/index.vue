<script setup lang="ts">
import { appPaths } from '~~/shared/routing/appPaths';
import { ChevronLeft, ChevronRight } from '@lucide/vue';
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
const schoolIdError = ref<string | null>(null);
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
            schoolId: schoolId.value,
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

function changeDate(event: Event) {
    const input = event.target as HTMLInputElement;
    const day = isoDateStringToCalendarDate(input.value);

    if (day) return navigateSchedule('day', day);

    input.value = selectedDay.value.toString();
}

function readSchoolIdFromQuery(): string {
    const raw = route.query.schoolId;
    const s = Array.isArray(raw) ? raw[0] : raw;

    if (typeof s !== 'string') {
        return '';
    }

    return s.trim();
}

const schoolId = computed((): string => {
    const q = readSchoolIdFromQuery();

    if (q) {
        return q;
    }

    const def = session.value?.defaultOskId;

    return typeof def === 'string' ? def.trim() : '';
});

async function handleSchoolChange(value: string): Promise<void> {
    const nextSchoolId = value.trim();

    if (!nextSchoolId || nextSchoolId === schoolId.value) {
        return;
    }

    await router.push({
        query: {
            ...route.query,
            schoolId: nextSchoolId,
        },
    });
}

async function loadSchools(): Promise<void> {
    schoolsLoadError.value = null;

    try {
        schools.value = await fetchSchoolsList();
    } catch (err) {
        schools.value = [];
        schoolsLoadError.value = getApiFetchErrorMessage(
            err,
            'Nie udało się pobrać listy OSK.',
        );
    }
}

watch(
    () => schoolId.value,
    (selectedSchoolId) => {
        schoolIdError.value = null;

        if (!selectedSchoolId) {
            schoolIdError.value =
                'Brak identyfikatora szkoły. Dodaj ?schoolId= do adresu lub ustaw domyslna OSK.';
        }
    },
    { immediate: true },
);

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
                        @update:model-value="handleSchoolChange"
                    />
                    <SchoolContext v-else :school="schools[0] ?? null" />
                </div>
            </template>
        </PageHeader>

        <ErrorState
            v-if="schoolIdError"
            title="Nie wybrano OSK"
            :description="schoolIdError"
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

        <template v-if="schoolId && !schoolIdError">
            <div class="flex flex-wrap items-center justify-between gap-3">
                <div
                    role="group"
                    aria-label="Widok harmonogramu"
                    class="flex gap-1"
                >
                    <UiButton
                        :variant="isDayView ? 'default' : 'outline'"
                        :aria-pressed="isDayView"
                        @click="navigateSchedule('day')"
                        >Dzień</UiButton
                    >
                    <UiButton
                        :variant="isDayView ? 'outline' : 'default'"
                        :aria-pressed="!isDayView"
                        @click="navigateSchedule('week')"
                        >Tydzień</UiButton
                    >
                </div>
                <div v-if="isDayView" class="flex flex-wrap items-center gap-2">
                    <UiButton
                        variant="outline"
                        size="icon"
                        aria-label="Poprzedni dzień"
                        @click="
                            navigateSchedule(
                                'day',
                                selectedDay.subtract({ days: 1 }),
                            )
                        "
                        ><ChevronLeft aria-hidden="true"
                    /></UiButton>
                    <label>
                        <span class="sr-only">Data harmonogramu</span>
                        <input
                            type="date"
                            class="border-input bg-background h-10 rounded-md border px-2"
                            :value="selectedDay.toString()"
                            @change="changeDate"
                        />
                    </label>
                    <UiButton
                        variant="outline"
                        size="icon"
                        aria-label="Następny dzień"
                        @click="
                            navigateSchedule(
                                'day',
                                selectedDay.add({ days: 1 }),
                            )
                        "
                        ><ChevronRight aria-hidden="true"
                    /></UiButton>
                    <UiButton
                        variant="outline"
                        @click="
                            navigateSchedule(
                                'day',
                                getPolishScheduleDay(new Date()),
                            )
                        "
                        >Dzisiaj</UiButton
                    >
                </div>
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
