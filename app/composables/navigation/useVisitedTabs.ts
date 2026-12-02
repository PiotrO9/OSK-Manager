import { shallowReactive, shallowRef, watch } from 'vue';

export function useVisitedTabs<Tab extends string>({
    tabs,
    initialTab,
    entityId,
}: {
    tabs: readonly { value: Tab }[];
    initialTab: Tab;
    entityId: () => string | undefined;
}) {
    const activeTab = shallowRef(initialTab);
    const visitedTabs = shallowReactive(new Set<Tab>([initialTab]));

    function handleTabChange(value: string | number): void {
        const tab =
            tabs.find((item) => item.value === value)?.value ?? initialTab;

        activeTab.value = tab;
        visitedTabs.add(tab);
    }

    function isTabVisible(tab: Tab): boolean {
        return activeTab.value === tab;
    }

    watch(
        entityId,
        () => {
            visitedTabs.clear();
            visitedTabs.add(initialTab);
            activeTab.value = initialTab;
        },
        { flush: 'sync' },
    );

    return { activeTab, visitedTabs, isTabVisible, handleTabChange };
}
