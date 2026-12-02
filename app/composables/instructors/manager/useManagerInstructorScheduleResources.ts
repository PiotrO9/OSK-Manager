import { watch, type Ref } from 'vue';
import type { CourseListItem } from '~/types/courses/course';
import { useSchoolVehicles } from '~/composables/vehicles/useSchoolVehicles';
import { getApiFetchErrorMessage } from '~/utils/api/apiFetchErrorMessage';

interface UseManagerInstructorScheduleResourcesOptions {
    schoolId: Ref<string>;
}

export function useManagerInstructorScheduleResources({
    schoolId,
}: UseManagerInstructorScheduleResourcesOptions) {
    const { vehicles, vehiclesError, isVehiclesLoading, loadVehicles } =
        useSchoolVehicles(() => schoolId.value);
    const { fetchList: fetchCoursesList } = useCoursesApi();

    const courses = ref<CourseListItem[]>([]);
    const coursesError = ref<string | null>(null);
    const isCoursesLoading = ref(false);
    let coursesLoadSequence = 0;
    let loadedSchoolId: string | null = null;

    watch(
        schoolId,
        () => {
            loadedSchoolId = null;
        },
        { flush: 'sync' },
    );

    async function loadCourses(): Promise<void> {
        const schoolIdSnapshot = schoolId.value;
        const requestSequence = ++coursesLoadSequence;

        coursesError.value = null;
        courses.value = [];

        if (!schoolIdSnapshot) {
            isCoursesLoading.value = false;

            return;
        }

        isCoursesLoading.value = true;

        try {
            const items = await fetchCoursesList(schoolIdSnapshot);

            if (requestSequence !== coursesLoadSequence) {
                return;
            }

            courses.value = items;
        } catch (err: unknown) {
            if (requestSequence !== coursesLoadSequence) {
                return;
            }

            coursesError.value = getApiFetchErrorMessage(
                err,
                'Nie udało się pobrać listy kursów.',
            );
        } finally {
            if (requestSequence === coursesLoadSequence) {
                isCoursesLoading.value = false;
            }
        }
    }

    async function loadResources(): Promise<void> {
        const schoolIdSnapshot = schoolId.value;

        if (
            schoolIdSnapshot &&
            loadedSchoolId === schoolIdSnapshot &&
            !vehiclesError.value &&
            !coursesError.value
        ) {
            return;
        }

        await Promise.all([loadVehicles(), loadCourses()]);

        if (
            schoolIdSnapshot &&
            schoolId.value === schoolIdSnapshot &&
            !vehiclesError.value &&
            !coursesError.value
        ) {
            loadedSchoolId = schoolIdSnapshot;
        }
    }

    return {
        vehicles,
        vehiclesError,
        isVehiclesLoading,
        courses,
        coursesError,
        isCoursesLoading,
        loadVehicles,
        loadCourses,
        loadResources,
    };
}
