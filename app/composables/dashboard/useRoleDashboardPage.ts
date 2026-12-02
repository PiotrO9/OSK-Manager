import { reactive } from 'vue';
import { getPolishScheduleDay } from '~/utils/date/polishScheduleTime';
import type { CurrentUserCourseItem } from '~/types/courses/course';
import type { LessonRatingsSummary } from '~/types/lessons/lessonRating';
import type { StudentPaymentsSummary } from '~/types/payments/payment';
import type { ScheduleLessonItem } from '~/types/schedule/schedule';
import { getMyCoursesFeaturedCourse } from '~/utils/courses/myCoursesPage';
import { getApiFetchErrorMessage } from '~/utils/api/apiFetchErrorMessage';

type DashboardRole = 'STUDENT' | 'INSTRUCTOR';

function emptyPaymentsSummary(): StudentPaymentsSummary {
    return {
        paidAmount: '0.00',
        unpaidAmount: '0.00',
        overdueAmount: '0.00',
        overdueCount: 0,
        nextDueDate: null,
        currency: 'PLN',
    };
}

export function useRoleDashboardPage(role: () => DashboardRole) {
    const { fetchMySchedule } = useScheduleApi();
    const { fetchMyCourses } = useCoursesApi();
    const { fetchMyPayments } = usePaymentsApi();
    const { fetchOwnInstructorRatings } = useLessonRatingsListApi();
    const scheduleItems = ref<ScheduleLessonItem[]>([]);
    const courses = ref<CurrentUserCourseItem[]>([]);
    const paymentSummary = ref<StudentPaymentsSummary>(emptyPaymentsSummary());
    const ratingsSummary = shallowRef<LessonRatingsSummary | null>(null);
    const isLoading = shallowRef(true);
    const errorMessage = shallowRef<string | null>(null);
    const studentSectionStatus = reactive<
        Record<
            'schedule' | 'courses' | 'payments',
            'loading' | 'ready' | 'unavailable'
        >
    >({ schedule: 'loading', courses: 'loading', payments: 'loading' });
    let loadSequence = 0;

    const upcomingItems = computed(() => {
        const now = Date.now();

        return scheduleItems.value
            .filter((item) => {
                const status = item.status.trim().toUpperCase();
                const start = new Date(item.startTime).getTime();

                return (
                    Number.isFinite(start) &&
                    start >= now &&
                    status !== 'CANCELLED' &&
                    status !== 'CANCELED'
                );
            })
            .sort((a, b) => a.startTime.localeCompare(b.startTime));
    });
    const nextItem = computed(() => upcomingItems.value[0] ?? null);
    const todayItems = computed(() => {
        const today = getPolishScheduleDay(new Date()).toString();

        return scheduleItems.value.filter((item) => {
            const start = new Date(item.startTime);

            return (
                Number.isFinite(start.getTime()) &&
                getPolishScheduleDay(start).toString() === today
            );
        });
    });
    const featuredCourse = computed(() =>
        getMyCoursesFeaturedCourse(courses.value),
    );
    const averageRating = computed(
        () => ratingsSummary.value?.averageRating ?? null,
    );
    const ratingsCount = computed(
        () => ratingsSummary.value?.totalCount ?? null,
    );

    async function load(): Promise<void> {
        const sequence = ++loadSequence;
        const currentRole = role();
        const today = getPolishScheduleDay(new Date());
        const dateFrom = today.toString();
        const dateTo = today.add({ days: 13 }).toString();

        isLoading.value = true;
        errorMessage.value = null;

        const failures: string[] = [];
        const schedulePromise = fetchMySchedule(dateFrom, dateTo)
            .then((items) => {
                if (sequence === loadSequence) {
                    scheduleItems.value = items;
                    studentSectionStatus.schedule = 'ready';
                }
            })
            .catch((error: unknown) => {
                if (sequence === loadSequence)
                    studentSectionStatus.schedule = 'unavailable';

                failures.push(
                    getApiFetchErrorMessage(
                        error,
                        'Nie udało się pobrać najbliższych zajęć.',
                    ),
                );
            });
        const rolePromises: Promise<void>[] = [];

        if (currentRole === 'STUDENT') {
            rolePromises.push(
                fetchMyCourses()
                    .then((items) => {
                        if (sequence === loadSequence) {
                            courses.value = items;
                            studentSectionStatus.courses = 'ready';
                        }
                    })
                    .catch((error: unknown) => {
                        if (sequence === loadSequence)
                            studentSectionStatus.courses = 'unavailable';

                        failures.push(
                            getApiFetchErrorMessage(
                                error,
                                'Nie udało się pobrać postępu kursu.',
                            ),
                        );
                    }),
                fetchMyPayments()
                    .then((payload) => {
                        if (sequence === loadSequence) {
                            paymentSummary.value = payload.summary;
                            studentSectionStatus.payments = 'ready';
                        }
                    })
                    .catch((error: unknown) => {
                        if (sequence === loadSequence)
                            studentSectionStatus.payments = 'unavailable';

                        failures.push(
                            getApiFetchErrorMessage(
                                error,
                                'Nie udało się pobrać rozliczeń.',
                            ),
                        );
                    }),
            );
        } else {
            rolePromises.push(
                fetchOwnInstructorRatings()
                    .then((payload) => {
                        if (sequence === loadSequence) {
                            ratingsSummary.value = payload.summary;
                        }
                    })
                    .catch((error: unknown) => {
                        failures.push(
                            getApiFetchErrorMessage(
                                error,
                                'Nie udało się pobrać opinii.',
                            ),
                        );
                    }),
            );
        }

        await Promise.all([schedulePromise, ...rolePromises]);

        if (sequence !== loadSequence) return;

        errorMessage.value = failures[0] ?? null;
        isLoading.value = false;
    }

    onMounted(() => {
        void load();
    });

    return {
        averageRating,
        errorMessage: readonly(errorMessage),
        featuredCourse,
        isLoading: readonly(isLoading),
        load,
        nextItem,
        paymentSummary: computed(() => paymentSummary.value),
        ratingsCount,
        scheduleItems: readonly(scheduleItems),
        studentSectionStatus: readonly(studentSectionStatus),
        todayItems,
        upcomingItems,
    };
}
