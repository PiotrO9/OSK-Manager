import { ref } from 'vue';
import { expect, it } from 'vitest';
import { useVisitedTabs } from './useVisitedTabs';

it('retains visited panels for the current record and starts fresh for the next one', () => {
    const record = ref<string | undefined>('first');
    const { activeTab, visitedTabs, isTabVisible, handleTabChange } =
        useVisitedTabs({
            tabs: [{ value: 'overview' }, { value: 'details' }] as const,
            initialTab: 'overview',
            entityId: () => record.value,
        });

    expect([...visitedTabs]).toEqual(['overview']);
    handleTabChange('details');
    expect(isTabVisible('details')).toBe(true);
    handleTabChange('overview');
    expect(isTabVisible('details')).toBe(false);
    expect(visitedTabs.has('details')).toBe(true);
    handleTabChange('details');
    record.value = 'second';
    expect(activeTab.value).toBe('overview');
    expect([...visitedTabs]).toEqual(['overview']);
    expect(isTabVisible('details')).toBe(false);
});
