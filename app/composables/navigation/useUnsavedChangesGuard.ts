import { onBeforeUnmount, onMounted, shallowRef, type Ref } from 'vue';
import { onBeforeRouteLeave } from 'vue-router';

export function useUnsavedChangesGuard({
    isDirty,
    isSaving,
}: {
    isDirty: Readonly<Ref<boolean>>;
    isSaving: Readonly<Ref<boolean>>;
}) {
    const isLeaveDialogOpen = shallowRef(false);
    let leaveDecision: Promise<boolean> | null = null;
    let resolveLeave: ((allow: boolean) => void) | null = null;

    function finishLeave(allow: boolean) {
        const resolve = resolveLeave;

        resolveLeave = null;
        leaveDecision = null;
        isLeaveDialogOpen.value = false;
        resolve?.(allow);
    }

    onBeforeRouteLeave(() => {
        if (isSaving.value) return false;

        if (!isDirty.value) return true;

        if (leaveDecision) return leaveDecision;

        isLeaveDialogOpen.value = true;
        leaveDecision = new Promise<boolean>((resolve) => {
            resolveLeave = resolve;
        });

        return leaveDecision;
    });

    function handleBeforeUnload(event: BeforeUnloadEvent) {
        if (!isDirty.value && !isSaving.value) return;

        event.preventDefault();
        event.returnValue = '';
    }

    onMounted(() => {
        window.addEventListener('beforeunload', handleBeforeUnload);
    });
    onBeforeUnmount(() => {
        window.removeEventListener('beforeunload', handleBeforeUnload);
        finishLeave(false);
    });

    return {
        isLeaveDialogOpen,
        cancelLeave: () => finishLeave(false),
        confirmDiscard: () => finishLeave(true),
    };
}
