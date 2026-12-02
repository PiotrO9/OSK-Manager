import { describe, expect, it } from 'vitest';
import { ref } from 'vue';
import { useManagerStudentsAdvancedFilters } from '~/composables/students/useManagerStudentsAdvancedFilters';
import { useManagerInstructorsAdvancedFilters } from '~/composables/instructors/manager/useManagerInstructorsAdvancedFilters';
import type { StudentAdvancedFilter } from '~~/shared/utils/studentAdvancedFilters';

describe.each([
    ['student', () => useManagerStudentsAdvancedFilters()],
    ['instructor', () => useManagerInstructorsAdvancedFilters()],
] as const)('%s advanced filters', (_name, createEditor) => {
    it('rejects duplicate and excess rules, but edits an existing rule at the limit', () => {
        const editor = createEditor();
        const updateEmailDraft = (value: string) =>
            editor.updateDraft({
                field: 'email',
                condition: 'contains',
                value,
            });

        updateEmailDraft('first');
        expect(editor.applyDraft()).toBe(true);
        updateEmailDraft('first');
        expect(editor.applyDraft()).toBe(false);
        expect(editor.draftError.value).toBe('Taki filtr jest już aktywny.');
        expect(editor.advancedFiltersCount.value).toBe(1);

        for (let i = 1; i < 8; i++) {
            updateEmailDraft(`email-${i}`);
            expect(editor.applyDraft()).toBe(true);
        }

        const original = [...editor.advancedFilters.value];

        updateEmailDraft('ninth');
        expect(editor.applyDraft()).toBe(false);
        expect(editor.draftError.value).toBe(
            'Możesz dodać maksymalnie 8 filtrów.',
        );
        expect(editor.advancedFilters.value).toEqual(original);
        const firstId = original[0]!.id;

        editor.startEditFilter(firstId);
        editor.updateDraft({
            id: firstId,
            field: 'email',
            condition: 'contains',
            value: 'updated',
        });
        expect(editor.applyDraft()).toBe(true);
        expect(editor.advancedFilters.value).toEqual([
            { ...original[0], value: 'updated' },
            ...original.slice(1),
        ]);
    });

    it('resets the draft when the edited rule is removed', () => {
        const editor = createEditor();
        const emptyDraft = { ...editor.draft.value };

        editor.updateDraft({
            field: 'email',
            condition: 'contains',
            value: 'test',
        });
        expect(editor.applyDraft()).toBe(true);
        const id = editor.advancedFilters.value[0]!.id;

        editor.startEditFilter(id);
        editor.removeFilter(id);
        expect(editor.editedFilterId.value).toBeNull();
        expect(editor.draft.value).toEqual(emptyDraft);
        expect(editor.draftError.value).toBeNull();
        expect(editor.hasAdvancedFilters.value).toBe(false);
    });
});

it('clears concrete student course rules and preserves presence and unrelated rules', () => {
    const external = ref<StudentAdvancedFilter[]>([
        { id: 'course', field: 'courseId', operator: 'eq', value: 'course-1' },
        {
            id: 'other-course',
            field: 'courseId',
            operator: 'neq',
            value: 'course-2',
        },
        { id: 'empty', field: 'courseId', operator: 'is_empty' },
        { id: 'present', field: 'courseId', operator: 'is_not_empty' },
        { id: 'name', field: 'lastName', operator: 'contains', value: 'Nowak' },
    ]);
    const editor = useManagerStudentsAdvancedFilters({
        advancedFilters: external,
    });
    const retained = external.value.slice(2);
    const emptyDraft = { ...editor.draft.value };

    editor.startEditFilter('course');
    editor.clearConcreteCourseFilters();
    expect(external.value).toEqual(retained);
    expect(editor.editedFilterId.value).toBeNull();
    expect(editor.draft.value).toEqual(emptyDraft);
});
