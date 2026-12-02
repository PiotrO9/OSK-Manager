import { ref, type Ref } from 'vue';
import { useAdvancedFilterEditor } from '~/composables/manager/useAdvancedFilterEditor';
import type { InstructorAdvancedFilter } from '~~/shared/utils/instructorAdvancedFilters';
import {
    buildInstructorAdvancedFilterFromDraft,
    getDefaultInstructorAdvancedFilterDraft,
    getInstructorAdvancedFilterDraftFromRule,
    instructorAdvancedFilterMaxCount,
    isDuplicateInstructorAdvancedFilter,
} from '~~/shared/utils/instructorAdvancedFilters';

interface UseManagerInstructorsAdvancedFiltersOptions {
    advancedFilters?: Ref<InstructorAdvancedFilter[]>;
}

export function useManagerInstructorsAdvancedFilters(
    options: UseManagerInstructorsAdvancedFiltersOptions = {},
) {
    return useAdvancedFilterEditor({
        advancedFilters:
            options.advancedFilters ?? ref<InstructorAdvancedFilter[]>([]),
        maxCount: instructorAdvancedFilterMaxCount,
        createDraft: getDefaultInstructorAdvancedFilterDraft,
        toDraft: getInstructorAdvancedFilterDraftFromRule,
        buildFilter: buildInstructorAdvancedFilterFromDraft,
        isDuplicate: isDuplicateInstructorAdvancedFilter,
    });
}
