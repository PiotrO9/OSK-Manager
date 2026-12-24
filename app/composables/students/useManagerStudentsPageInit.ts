import { resolveInitialSchoolId } from '~/utils/schools/resolveInitialSchoolId';
import { shallowRef, type Ref } from 'vue';
import {
    readQueryTruthyFlag,
    readUuidQueryValue,
} from '~/utils/students/managerStudentsPage';

interface SchoolRef {
    isDefault?: boolean;
    id: string;
}

interface UseManagerStudentsPageInitOptions {
    schools: Ref<SchoolRef[]>;
    activeSchoolId: Ref<string>;
    loadSchools: () => Promise<void>;
    loadCoursesForFilter: () => Promise<void>;
    loadStudents: () => Promise<void>;
    openInitialRegisterForm: () => void;
}

export function useManagerStudentsPageInit({
    schools,
    activeSchoolId,
    loadSchools,
    loadCoursesForFilter,
    loadStudents,
    openInitialRegisterForm,
}: UseManagerStudentsPageInitOptions) {
    const route = useRoute();
    const initialSchoolId = shallowRef('');

    const openRegisterFormFromQuery = computed((): boolean => {
        return readQueryTruthyFlag(route.query.register);
    });

    const prefillSchoolId = computed((): string | null => {
        return readUuidQueryValue(route.query.schoolId);
    });

    function resolveInitialActiveSchoolId() {
        return resolveInitialSchoolId(schools.value, prefillSchoolId.value);
    }

    onMounted(async () => {
        await loadSchools();
        initialSchoolId.value = resolveInitialActiveSchoolId();
        activeSchoolId.value = initialSchoolId.value;

        if (openRegisterFormFromQuery.value) {
            openInitialRegisterForm();
        }

        if (activeSchoolId.value) {
            await Promise.all([loadCoursesForFilter(), loadStudents()]);
        }
    });

    return {
        prefillSchoolId,
        initialSchoolId,
        resolveInitialActiveSchoolId,
    };
}
