<script setup lang="ts">
import { appPaths } from '~~/shared/routing/appPaths';
import { toCalendarDate, type DateValue } from '@internationalized/date';
import {
    formatPolishScheduleTime,
    getPolishScheduleDay,
} from '~/utils/date/polishScheduleTime';
import {
    dateToCalendarDate,
    getMonday,
    isoDateStringToCalendarDate,
} from '~/utils/date/weeklyCalendarDates';
import type { DrivingSchool } from '~/types/schools/drivingSchool';
import type { LessonBookingPeriod } from '~/types/lessons/lessonBooking';
import { useCoursePracticeBalance } from '~/composables/students/useStudentPracticeSummary';
import { getApiFetchErrorMessage } from '~/utils/api/apiFetchErrorMessage';

import type { RescheduledLesson } from '~/composables/lessons/useManagerLessonReschedule';
import type { ScheduleLessonItem } from '~/types/schedule/schedule';
import { getManagerScheduleLessonAction } from '~/utils/lessons/managerLessonEditability';
import { getPlanningDurationOptions } from '~/utils/schedule/planningDuration';

definePageMeta({
    layout: 'app-shell',
    middleware: ['manager'],
});

const { intent, finishPlanning } = useStudentPlanningIntent();
const {
    summary,
    isLoading: balanceLoading,
    hasError: balanceError,
    refresh: refreshBalance,
} = useCoursePracticeBalance(
    () => intent.value?.studentUserId,
    () => intent.value?.courseId,
);
const lastBooked = shallowRef<LessonBookingPeriod | null>(null);
const uncertain = ref(false);
const daySchedule = useTemplateRef('daySchedule');
const availableMinutes = computed(() =>
    summary.value?.canBook && !uncertain.value
        ? (summary.value.remainingMinutes ?? 0)
        : 0,
);

const chosenMinutes = ref<number>();
const durationOptions = computed(() =>
    getPlanningDurationOptions(
        summary.value?.planningDuration,
        availableMinutes.value,
    ),
);
const durationMinutes = computed(() => {
    const options = durationOptions.value;
    const preferred =
        chosenMinutes.value ?? summary.value?.planningDuration?.defaultMinutes;

    if (preferred === undefined) return undefined;

    return options.findLast((minutes) => minutes <= preferred) ?? options[0];
});

watch([() => intent.value?.courseId, () => intent.value?.studentUserId], () => {
    chosenMinutes.value = undefined;
});

function recordBooking(booking: LessonBookingPeriod) {
    lastBooked.value = booking;
    refreshBalance();
}

function refreshPlanning() {
    uncertain.value = false;
    refreshBalance();
    void daySchedule.value?.reload();
}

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

const weekSchedule = useTemplateRef('weekSchedule');
const confirmation = useTemplateRef('confirmation');
const rescheduleOpen = ref(false);
const noShowLesson = shallowRef<ScheduleLessonItem | null>(null);
const noShowOpen = ref(false);
const selectedLessonId = ref('');
const scheduleMessage = ref('');
let returnFocus: HTMLElement | null = null;

function openLessonAction(lesson: ScheduleLessonItem, trigger: HTMLElement) {
    const action = getManagerScheduleLessonAction(lesson);

    if (intent.value || !action) return;

    scheduleMessage.value = '';
    returnFocus = trigger;

    if (action === 'no-show') {
        noShowLesson.value = { ...lesson };
        noShowOpen.value = true;
    } else {
        selectedLessonId.value = lesson.id;
        rescheduleOpen.value = true;
    }
}

function finishNoShow(outcome: 'confirmed' | 'conflict') {
    scheduleMessage.value =
        outcome === 'confirmed'
            ? 'Potwierdzono nieobecność kursanta.'
            : 'Dane jazdy uległy zmianie. Sprawdź jej aktualny stan w harmonogramie.';
    noShowOpen.value = false;

    if (isDayView.value) void daySchedule.value?.reload();
    else void weekSchedule.value?.reloadWeek();
}

function restoreLessonFocus() {
    if (scheduleMessage.value) confirmation.value?.focus();
    else if (returnFocus?.isConnected) returnFocus.focus();

    returnFocus = null;
    selectedLessonId.value = '';
    noShowLesson.value = null;
}

function recordReschedule(result: RescheduledLesson) {
    const start = new Date(result.startTime);
    const end = new Date(result.endTime);
    const date = getPolishScheduleDay(start);

    scheduleMessage.value = `Przeniesiono jazdę na ${dayFormatter.format(start)}, ${formatPolishScheduleTime(start)}–${formatPolishScheduleTime(end)}.`;
    rescheduleOpen.value = false;

    if (isDayView.value) {
        if (date.compare(selectedDay.value) === 0)
            void daySchedule.value?.reload();
        else selectPeriod('day', date);
    } else {
        const sameWeek =
            weekStart.value.getTime() ===
            getMonday(new Date(date.year, date.month - 1, date.day)).getTime();

        selectPeriod('week', date);

        if (sameWeek) void weekSchedule.value?.reloadWeek();
    }
}

watch(schoolId, () => {
    noShowOpen.value = false;
    rescheduleOpen.value = false;
    scheduleMessage.value = '';
});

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
        <div
            class="flex flex-col gap-5"
            :class="{
                '2xl:flex-row 2xl:items-center 2xl:justify-between': intent,
            }"
        >
            <PageHeader
                title="Harmonogram OSK"
                :class="{ '2xl:flex-1': intent }"
                :description="
                    intent
                        ? 'Planowanie jazd z kartoteki kursanta.'
                        : 'Plan zajęć i dostępność instruktorów wybranego ośrodka.'
                "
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
            <div
                v-if="schoolId"
                class="flex flex-wrap items-center justify-between gap-3"
                :class="{ '2xl:shrink-0': intent }"
            >
                <SegmentedControl
                    v-if="!intent"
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
        </div>
        <p
            v-if="scheduleMessage"
            ref="confirmation"
            role="status"
            tabindex="-1"
            class="text-foreground text-sm font-medium"
        >
            {{ scheduleMessage }}
        </p>
        <StudentPlanningHeader
            v-if="intent"
            :intent="intent"
            :summary="summary"
            :duration-options="durationOptions"
            :duration-minutes="durationMinutes"
            :loading="balanceLoading"
            :error="balanceError"
            :last-booked="lastBooked"
            :uncertain="uncertain"
            @update:duration-minutes="chosenMinutes = $event"
            @retry="refreshBalance"
            @refresh-schedule="refreshPlanning"
            @finish="finishPlanning"
        />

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
            <ManagerSchoolScheduleDay
                v-if="isDayView"
                ref="daySchedule"
                :key="schoolId"
                :school-id="schoolId"
                :date="selectedDay.toString()"
                :target="intent ?? undefined"
                :lesson-actions-enabled="!intent"
                :remaining-minutes="availableMinutes"
                :slot-duration-minutes="durationMinutes"
                @lesson-action-requested="openLessonAction"
                @booked="recordBooking"
                @unavailable="refreshBalance"
                @uncertain="uncertain = true"
            />
            <ManagerSchoolScheduleCalendar
                v-else
                ref="weekSchedule"
                class="py-0 md:[&>[data-slot=card-content]]:px-5"
                :school-id="schoolId"
                :week-start="weekStart"
                :show-schedule-count-badge="false"
                lesson-actions-enabled
                event-edit-enabled
                group-same-start
                @lesson-action-requested="openLessonAction"
                @update:week-start="selectWeek"
            />
        </template>
        <ManagerLessonNoShowDialog
            v-if="noShowLesson"
            v-model:open="noShowOpen"
            :lesson="noShowLesson"
            @result="finishNoShow"
            @closed="restoreLessonFocus"
        />
        <ManagerLessonRescheduleSheet
            v-if="selectedLessonId"
            v-model:open="rescheduleOpen"
            :lesson-id="selectedLessonId"
            @rescheduled="recordReschedule"
            @closed="restoreLessonFocus"
        />
    </div>
</template>
