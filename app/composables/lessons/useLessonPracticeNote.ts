import type { Ref } from 'vue';
import type { PracticeNoteDetails } from '~~/shared/contracts/lessonPracticeNote';
import { getApiFetchErrorMessage } from '~/utils/api/apiFetchErrorMessage';

export function useLessonPracticeNote(lessonId: Readonly<Ref<string>>) {
    const details = shallowRef<PracticeNoteDetails | null>(null);
    const draft = shallowRef('');
    const loading = shallowRef(false);
    const saving = shallowRef(false);
    const error = shallowRef('');
    const reloadKey = shallowRef(0);
    const canSave = computed(
        () =>
            details.value?.mode === 'edit' &&
            !saving.value &&
            draft.value.trim() !== (details.value.note?.text ?? ''),
    );
    const path = computed(
        () =>
            `/api/lessons/${encodeURIComponent(lessonId.value)}/practice-note`,
    );
    let active: AbortController | undefined;

    watch(
        [path, reloadKey],
        async ([url], _, onCleanup) => {
            const request = new AbortController();

            active = request;
            onCleanup(() => request.abort());
            details.value = null;
            draft.value = '';
            error.value = '';
            loading.value = true;
            saving.value = false;

            try {
                const loaded = await requestBffData<PracticeNoteDetails>(
                    'GET',
                    url,
                    {
                        signal: request.signal,
                        fallbackMessage: 'Nie udało się pobrać notatki.',
                    },
                );

                if (request.signal.aborted) return;

                details.value = loaded;
                draft.value = loaded.note?.text ?? '';
            } catch (cause) {
                if (!request.signal.aborted)
                    error.value = getApiFetchErrorMessage(
                        cause,
                        'Nie udało się pobrać notatki.',
                    );
            } finally {
                if (!request.signal.aborted) loading.value = false;
            }
        },
        { immediate: true, flush: 'sync' },
    );

    async function save(): Promise<boolean> {
        const request = active;

        if (!canSave.value || !request) return false;

        error.value = '';
        saving.value = true;

        try {
            const updated = await requestBffData<PracticeNoteDetails>(
                'PUT',
                path.value,
                {
                    body: { text: draft.value.trim() },
                    signal: request.signal,
                    fallbackMessage: 'Nie udało się zapisać notatki.',
                },
            );

            if (request.signal.aborted) return false;

            details.value = updated;
            draft.value = updated.note?.text ?? '';

            return true;
        } catch (cause) {
            if (!request.signal.aborted)
                error.value = getApiFetchErrorMessage(
                    cause,
                    'Nie udało się zapisać notatki.',
                );

            return false;
        } finally {
            if (!request.signal.aborted) saving.value = false;
        }
    }

    return {
        details,
        draft,
        error,
        loading,
        saving,
        canSave,
        save,
        retry: () => {
            reloadKey.value++;
        },
    };
}
