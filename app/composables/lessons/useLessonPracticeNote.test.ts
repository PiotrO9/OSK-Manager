import { computed, effectScope, ref, shallowRef, watch } from 'vue';
import { beforeEach, afterEach, expect, it, vi } from 'vitest';
import { useLessonPracticeNote } from './useLessonPracticeNote';

const request = vi.fn();
const empty = { mode: 'edit', courseName: 'Kurs', note: null };

beforeEach(() => {
    vi.stubGlobal('computed', computed);
    vi.stubGlobal('shallowRef', shallowRef);
    vi.stubGlobal('watch', watch);
    vi.stubGlobal('requestBffData', request);
});
afterEach(() => {
    vi.unstubAllGlobals();
    request.mockReset();
});
it('does not replace the new lesson when a previous response arrives late', async () => {
    let resolveOld!: (result: unknown) => void;

    request
        .mockImplementationOnce(
            () =>
                new Promise((resolve) => {
                    resolveOld = resolve;
                }),
        )
        .mockResolvedValueOnce(empty);
    const lessonId = ref('old');
    const scope = effectScope();
    const state = scope.run(() => useLessonPracticeNote(lessonId))!;
    const signal = request.mock.calls[0]![2].signal as AbortSignal;

    lessonId.value = 'new';
    expect(signal.aborted).toBe(true);
    await vi.waitFor(() => expect(state.details.value).toEqual(empty));
    resolveOld({ ...empty, courseName: 'Stary kurs' });
    await Promise.resolve();
    expect(state.details.value).toEqual(empty);
    scope.stop();
});
it('keeps the draft on write failure and suppresses duplicate submits', async () => {
    request
        .mockResolvedValueOnce(empty)
        .mockRejectedValueOnce(new Error('offline'));
    const scope = effectScope();
    const state = scope.run(() => useLessonPracticeNote(ref('lesson')))!;

    await vi.waitFor(() => expect(state.details.value).toEqual(empty));
    state.draft.value = 'Parkowanie';
    const saved = state.save();

    await expect(state.save()).resolves.toBe(false);
    await expect(saved).resolves.toBe(false);
    expect(request).toHaveBeenCalledTimes(2);
    expect(state.draft.value).toBe('Parkowanie');
    expect(state.canSave.value).toBe(true);
    expect(state.error.value).toBeTruthy();
    scope.stop();
});
it('allows retry after a load error without offering a blank editor', async () => {
    request
        .mockRejectedValueOnce(new Error('offline'))
        .mockResolvedValueOnce(empty);
    const scope = effectScope();
    const state = scope.run(() => useLessonPracticeNote(ref('lesson')))!;

    await vi.waitFor(() => expect(state.error.value).toBeTruthy());
    expect(state.details.value).toBeNull();
    expect(state.canSave.value).toBe(false);
    state.retry();
    await vi.waitFor(() => expect(state.details.value).toEqual(empty));
    scope.stop();
});
