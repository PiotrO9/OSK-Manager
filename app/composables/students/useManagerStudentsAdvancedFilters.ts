import type { StudentAdvancedFilter } from '~~/shared/utils/studentAdvancedFilters';
import { ref, type Ref } from 'vue';
import { useAdvancedFilterEditor } from '~/composables/manager/useAdvancedFilterEditor';
import {
    buildStudentAdvancedFilterFromDraft,
    getDefaultStudentAdvancedFilterDraft,
    getStudentAdvancedFilterDraftFromRule,
    isDuplicateStudentAdvancedFilter,
    studentAdvancedFilterMaxCount,
} from '~~/shared/utils/studentAdvancedFilters';

interface UseManagerStudentsAdvancedFiltersOptions {
    advancedFilters?: Ref<StudentAdvancedFilter[]>;
}

export function useManagerStudentsAdvancedFilters(
    options: UseManagerStudentsAdvancedFiltersOptions = {},
) {
    const editor = useAdvancedFilterEditor({
        advancedFilters:
            options.advancedFilters ?? ref<StudentAdvancedFilter[]>([]),
        maxCount: studentAdvancedFilterMaxCount,
        createDraft: getDefaultStudentAdvancedFilterDraft,
        toDraft: getStudentAdvancedFilterDraftFromRule,
        buildFilter: buildStudentAdvancedFilterFromDraft,
        isDuplicate: isDuplicateStudentAdvancedFilter,
    });
    const { advancedFilters, draft, editedFilterId, startNewFilter } = editor;

    function clearConcreteCourseFilters(): void {
        advancedFilters.value = advancedFilters.value.filter(
            (filter) =>
                filter.field !== 'courseId' ||
                filter.operator === 'is_empty' ||
                filter.operator === 'is_not_empty',
        );

        if (
            draft.value.field === 'courseId' ||
            (editedFilterId.value &&
                !advancedFilters.value.some(
                    (rule) => rule.id === editedFilterId.value,
                ))
        ) {
            startNewFilter();
        }
    }

    return { ...editor, clearConcreteCourseFilters };
}
