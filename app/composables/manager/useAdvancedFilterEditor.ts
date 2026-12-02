import { computed, ref, shallowRef, type Ref } from 'vue';

interface AdvancedFilterEditorOptions<Rule, Draft> {
    advancedFilters: Ref<Rule[]>;
    maxCount: number;
    createDraft: () => Draft;
    toDraft: (rule: Rule) => Draft;
    buildFilter: (draft: Draft) => Rule | null;
    isDuplicate: (rules: readonly Rule[], candidate: Rule) => boolean;
}

export function useAdvancedFilterEditor<
    Rule extends { id: string },
    Draft extends object,
>(options: AdvancedFilterEditorOptions<Rule, Draft>) {
    const { advancedFilters } = options;
    const editedFilterId = ref<string | null>(null);
    const draft = shallowRef(options.createDraft());
    const draftError = ref<string | null>(null);

    const advancedFiltersCount = computed(() => advancedFilters.value.length);
    const hasAdvancedFilters = computed(() => advancedFilters.value.length > 0);

    function startNewFilter(): void {
        editedFilterId.value = null;
        draft.value = options.createDraft();
        draftError.value = null;
    }

    function startEditFilter(filterId: string): void {
        const filter = advancedFilters.value.find(
            (item) => item.id === filterId,
        );

        if (!filter) {
            startNewFilter();

            return;
        }

        editedFilterId.value = filterId;
        draft.value = options.toDraft(filter);
        draftError.value = null;
    }

    function updateDraft(nextDraft: Draft): void {
        draft.value = nextDraft;
        draftError.value = null;
    }

    function applyDraft(): boolean {
        const filter = options.buildFilter(draft.value);

        if (!filter) {
            draftError.value = 'Uzupełnij poprawnie filtr.';

            return false;
        }

        if (
            advancedFilters.value.length >= options.maxCount &&
            !editedFilterId.value
        ) {
            draftError.value = `Możesz dodać maksymalnie ${options.maxCount} filtrów.`;

            return false;
        }

        if (options.isDuplicate(advancedFilters.value, filter)) {
            draftError.value = 'Taki filtr jest już aktywny.';

            return false;
        }

        if (editedFilterId.value) {
            advancedFilters.value = advancedFilters.value.map((item) =>
                item.id === editedFilterId.value ? filter : item,
            );
        } else {
            advancedFilters.value = [...advancedFilters.value, filter];
        }

        startNewFilter();

        return true;
    }

    function removeFilter(filterId: string): void {
        advancedFilters.value = advancedFilters.value.filter(
            (item) => item.id !== filterId,
        );

        if (editedFilterId.value === filterId) {
            startNewFilter();
        }
    }

    function clearAdvancedFilters(): void {
        if (advancedFilters.value.length > 0) {
            advancedFilters.value = [];
        }

        startNewFilter();
    }

    return {
        advancedFilters,
        advancedFiltersCount,
        hasAdvancedFilters,
        editedFilterId,
        draft,
        draftError,
        startNewFilter,
        startEditFilter,
        updateDraft,
        applyDraft,
        removeFilter,
        clearAdvancedFilters,
    };
}
