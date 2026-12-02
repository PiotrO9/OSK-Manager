import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
    computed,
    effectScope,
    onScopeDispose,
    nextTick,
    ref,
    watch,
} from 'vue';
import type {
    InstructorEvent,
    TheoryEventEligibleStudentsData,
} from '~/types/events/instructorEvent';
import { useManagerEventParticipants } from './useManagerEventParticipants';

function eligible(used: number): TheoryEventEligibleStudentsData {
    return {
        courseId: 'course',
        capacity: { limit: 10, used, remaining: 10 - used },
        students: [],
    };
}

function setup() {
    const eventId = ref('first');
    const loadedEvent = ref<InstructorEvent>({
        id: 'first',
        instructorId: 'instructor',
        type: 'THEORY',
        courseId: 'course',
        startTime: '2026-09-10T10:00:00Z',
        endTime: '2026-09-10T11:00:00Z',
        vehicleId: null,
        capacity: 10,
        createdAt: '2026-09-01T10:00:00Z',
    });
    const formStartLocal = ref('2026-09-10T10:00');
    const formEndLocal = ref('2026-09-10T11:00');
    const pending = Promise.withResolvers<TheoryEventEligibleStudentsData>();
    const fetch = vi.fn().mockReturnValueOnce(pending.promise);
    const scope = effectScope();

    vi.stubGlobal('onBeforeUnmount', (cleanup: () => void) => {
        onScopeDispose(cleanup);
    });
    const participants = scope.run(() =>
        useManagerEventParticipants({
            eventId,
            loadedEvent,
            formStartLocal,
            formEndLocal,
            formCapacityInput: ref('10'),
            parseCapacity: Number,
            localDatetimeToIso: (value) => (value ? `${value}:00Z` : null),
            fetchTheoryEventEligibleStudents: fetch,
        }),
    )!;

    return {
        eventId,
        loadedEvent,
        formEndLocal,
        pending,
        fetch,
        participants,
        scope,
    };
}

describe('theory participant eligibility', () => {
    beforeEach(() => {
        vi.useFakeTimers();
        vi.stubGlobal('computed', computed);
        vi.stubGlobal('ref', ref);
        vi.stubGlobal('watch', watch);
    });
    afterEach(() => {
        vi.useRealTimers();
        vi.unstubAllGlobals();
    });

    it('ignores a previous time window even before the debounced reload starts', async () => {
        const { formEndLocal, pending, fetch, participants, scope } = setup();

        fetch.mockResolvedValueOnce(eligible(2));
        formEndLocal.value = '2026-09-10T12:00';
        await nextTick();
        pending.resolve(eligible(1));
        await vi.advanceTimersByTimeAsync(0);
        expect(fetch).toHaveBeenCalledTimes(1);
        expect(participants.theoryEligibleData.value).toBeNull();
        expect(participants.isTheoryEligibleLoading.value).toBe(true);
        await vi.runAllTimersAsync();
        expect(fetch).toHaveBeenLastCalledWith('first', {
            startTime: '2026-09-10T10:00:00Z',
            endTime: '2026-09-10T12:00:00Z',
        });
        expect(participants.theoryEligibleData.value).toEqual(eligible(2));
        expect(participants.isTheoryEligibleLoading.value).toBe(false);
        formEndLocal.value = '2026-09-10T12:30';
        await nextTick();
        expect(participants.isTheoryEligibleLoading.value).toBe(true);
        formEndLocal.value = '2026-09-10T09:00';
        await nextTick();
        expect(participants.isTheoryEligibleLoading.value).toBe(false);
        await vi.runAllTimersAsync();
        expect(fetch).toHaveBeenCalledTimes(2);
        scope.stop();
    });

    it.each([
        'reloadTheoryEligibleStudents',
        'refreshEligibleForCurrentTime',
    ] as const)(
        'runs %s immediately and discards its response after the event changes',
        async (refresh) => {
            const {
                formEndLocal,
                pending,
                fetch,
                participants,
                eventId,
                loadedEvent,
                scope,
            } = setup();

            pending.resolve(eligible(1));
            await vi.advanceTimersByTimeAsync(0);
            formEndLocal.value = '2026-09-10T12:00';
            await nextTick();
            const firstEventRefresh =
                Promise.withResolvers<TheoryEventEligibleStudentsData>();

            fetch
                .mockReturnValueOnce(firstEventRefresh.promise)
                .mockResolvedValueOnce(eligible(3));
            const refreshing = participants[refresh]();

            expect(fetch).toHaveBeenLastCalledWith('first', {
                startTime: '2026-09-10T10:00:00Z',
                endTime: '2026-09-10T12:00:00Z',
            });
            eventId.value = 'second';
            loadedEvent.value = { ...loadedEvent.value, id: 'second' };
            await vi.advanceTimersByTimeAsync(0);
            firstEventRefresh.resolve(eligible(2));
            await refreshing;
            await vi.runAllTimersAsync();
            expect(fetch).toHaveBeenCalledTimes(3);
            expect(participants.theoryEligibleData.value).toEqual(eligible(3));
            scope.stop();
        },
    );
});
