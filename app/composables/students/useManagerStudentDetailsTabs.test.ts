import { beforeEach, describe, expect, it, vi } from 'vitest';
import { shallowRef } from 'vue';

const routerPush = vi.fn();

function installNuxtStudentDetailsTabsGlobals(): void {
    vi.stubGlobal('shallowRef', shallowRef);
    vi.stubGlobal('useRouter', () => ({
        push: routerPush,
    }));
}

describe('useManagerStudentDetailsTabs', () => {
    beforeEach(() => {
        vi.unstubAllGlobals();
        vi.clearAllMocks();
    });

    it('uses lessons for missing, invalid or array tab query values', async () => {
        const { normalizeManagerStudentDetailsTab } =
            await import('./useManagerStudentDetailsTabs');

        expect(normalizeManagerStudentDetailsTab('overview')).toBe('lessons');
        expect(normalizeManagerStudentDetailsTab(undefined)).toBe('lessons');
        expect(normalizeManagerStudentDetailsTab('unknown')).toBe('lessons');
        expect(normalizeManagerStudentDetailsTab(['payments'])).toBe('lessons');
        expect(normalizeManagerStudentDetailsTab('formalities')).toBe(
            'formalities',
        );
        expect(normalizeManagerStudentDetailsTab('payments')).toBe('payments');
    });

    it('switches tabs in local state without touching the router', async () => {
        installNuxtStudentDetailsTabsGlobals();
        const { useManagerStudentDetailsTabs } =
            await import('./useManagerStudentDetailsTabs');
        const tabs = useManagerStudentDetailsTabs();

        expect(tabs.activeTab.value).toBe('lessons');

        tabs.setActiveTab('formalities');

        expect(tabs.activeTab.value).toBe('formalities');
        expect(routerPush).not.toHaveBeenCalled();
    });

    it('does not change state or history for the active tab', async () => {
        installNuxtStudentDetailsTabsGlobals();
        const { useManagerStudentDetailsTabs } =
            await import('./useManagerStudentDetailsTabs');
        const tabs = useManagerStudentDetailsTabs();

        tabs.setActiveTab('lessons');

        expect(tabs.activeTab.value).toBe('lessons');
        expect(routerPush).not.toHaveBeenCalled();
    });
});
