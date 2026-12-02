import { parseEventCapacity } from '~/utils/events/eventCapacity';
import type { Ref } from 'vue';
import type {
    InstructorEvent,
    TheoryEventEligibleStudentRow,
    TheoryEventEligibleStudentsData,
} from '~/types/events/instructorEvent';
import type { StudentListItem } from '~/types/students/student';
import { getApiFetchErrorMessage } from '~/utils/api/apiFetchErrorMessage';
import { theoryEligibleRowToStudentListItem } from '~/utils/events/theoryEventEligibleStudents';
import {
    formatManagerEventTheoryCapacitySummary,
    buildManagerEventTheoryStudentDraft,
    getManagerEventCapacityLimitError,
    getNextManagerEventTheoryStudentDraft,
    isManagerEventEligibleRowInteractive,
    isManagerEventTheoryEvent,
    isManagerEventTheoryRowChecked,
    isManagerEventTheoryStudentsDirty,
    readManagerEventStudentUserIds,
    resolveManagerEventCapacityForStudentPicker,
    sortManagerEventParticipantIds,
} from '~/utils/events/managerEventParticipants';

type FetchTheoryEligibleStudents = (
    eventId: string,
    options?: { startTime?: string; endTime?: string },
) => Promise<TheoryEventEligibleStudentsData>;

export function useManagerEventParticipants(input: {
    eventId: Ref<string>;
    loadedEvent: Ref<InstructorEvent | null>;
    formStartLocal: Ref<string>;
    formEndLocal: Ref<string>;
    formCapacityInput: Ref<string | number>;
    localDatetimeToIso: (local: string) => string | null;
    fetchTheoryEventEligibleStudents: FetchTheoryEligibleStudents;
}) {
    const theoryStudentsError = ref<string | null>(null);
    const theoryEligibleData = ref<TheoryEventEligibleStudentsData | null>(
        null,
    );
    const theoryEligibleError = ref<string | null>(null);
    const isTheoryEligibleLoading = ref(false);
    const theoryEligibleNoCourse = ref(false);
    const theoryStudentsBaseline = ref<string[]>([]);
    const draftTheoryStudentUserIds = ref<string[]>([]);
    let eligibleDebounceTimer: ReturnType<typeof setTimeout> | null = null;
    let eligibleSequence = 0;
    let isDisposed = false;

    function isTheoryRowChecked(s: StudentListItem): boolean {
        return isManagerEventTheoryRowChecked({
            row: s,
            draftIds: draftTheoryStudentUserIds.value,
        });
    }

    const studentAttendanceKnown = computed(
        (): boolean => input.loadedEvent.value?.studentAttendanceKnown ?? false,
    );

    const isTheoryStudentsDirty = computed((): boolean => {
        const ev = input.loadedEvent.value;

        return isManagerEventTheoryStudentsDirty({
            event: ev,
            draftIds: draftTheoryStudentUserIds.value,
            baselineIds: theoryStudentsBaseline.value,
        });
    });

    const capacityForStudentPicker = computed((): number | null => {
        const parsed = parseEventCapacity(input.formCapacityInput.value);

        return resolveManagerEventCapacityForStudentPicker({
            parsedCapacity: parsed,
            eventCapacity: input.loadedEvent.value?.capacity,
        });
    });

    const theoryCapacitySummary = computed((): string | null => {
        if (!studentAttendanceKnown.value) {
            return null;
        }

        return formatManagerEventTheoryCapacitySummary(
            theoryEligibleData.value,
            draftTheoryStudentUserIds.value.length,
            capacityForStudentPicker.value,
        );
    });

    function invalidateEligibleRequest(): void {
        if (eligibleDebounceTimer !== null) {
            clearTimeout(eligibleDebounceTimer);
            eligibleDebounceTimer = null;
        }

        eligibleSequence++;
        isTheoryEligibleLoading.value = false;
    }

    async function loadTheoryEligibleStudents(options?: {
        startTime: string;
        endTime: string;
    }): Promise<void> {
        if (isDisposed) return;

        invalidateEligibleRequest();
        const requestSequence = eligibleSequence;
        const id = input.eventId.value.trim();
        const event = input.loadedEvent.value;

        theoryEligibleError.value = null;
        theoryEligibleData.value = null;
        theoryEligibleNoCourse.value = false;

        if (!id || event?.id !== id || !isManagerEventTheoryEvent(event))
            return;

        if (!event.courseId?.trim()) {
            theoryEligibleNoCourse.value = true;

            return;
        }

        isTheoryEligibleLoading.value = true;

        try {
            const data = await input.fetchTheoryEventEligibleStudents(
                id,
                options,
            );

            if (requestSequence === eligibleSequence)
                theoryEligibleData.value = data;
        } catch (error) {
            if (requestSequence === eligibleSequence) {
                theoryEligibleError.value = getApiFetchErrorMessage(
                    error,
                    options
                        ? 'Nie udało się odświeżyć listy kursantów.'
                        : 'Nie udało się wczytać listy kursantów tego kursu.',
                );
            }
        } finally {
            if (requestSequence === eligibleSequence)
                isTheoryEligibleLoading.value = false;
        }
    }

    function getEligibleTimeRange() {
        const startTime = input.localDatetimeToIso(input.formStartLocal.value);
        const endTime = input.localDatetimeToIso(input.formEndLocal.value);

        return startTime &&
            endTime &&
            Date.parse(startTime) < Date.parse(endTime)
            ? { startTime, endTime }
            : null;
    }

    async function reloadTheoryEligibleStudents(): Promise<void> {
        if (isDisposed) return;

        const range = getEligibleTimeRange();

        if (!range) {
            invalidateEligibleRequest();
            theoryEligibleData.value = null;
            theoryEligibleError.value =
                'Uzupełnij prawidłowy termin wydarzenia przed odświeżeniem listy.';

            return;
        }

        await loadTheoryEligibleStudents(range);
    }

    function resetStudentDraftFromEvent(ev: InstructorEvent | null): void {
        if (!ev) {
            theoryStudentsBaseline.value = [];
            draftTheoryStudentUserIds.value = [];

            return;
        }

        const draft = buildManagerEventTheoryStudentDraft(ev);

        theoryStudentsBaseline.value = draft.baselineIds;
        draftTheoryStudentUserIds.value = draft.draftIds;
    }

    function isTheoryEligibleRowInteractive(
        row: TheoryEventEligibleStudentRow,
    ): boolean {
        return isManagerEventEligibleRowInteractive(
            row,
            isTheoryRowChecked(theoryEligibleRowToStudentListItem(row)),
            capacityForStudentPicker.value,
            draftTheoryStudentUserIds.value.length,
        );
    }

    function handleToggleTheoryStudent(
        s: StudentListItem,
        next: boolean,
    ): void {
        theoryStudentsError.value = null;

        const cap = capacityForStudentPicker.value;

        const capacityError = getManagerEventCapacityLimitError({
            nextChecked: next,
            capacity: cap,
            isAlreadyChecked: isTheoryRowChecked(s),
            draftCount: draftTheoryStudentUserIds.value.length,
        });

        if (capacityError) {
            theoryStudentsError.value = capacityError;

            return;
        }

        draftTheoryStudentUserIds.value = getNextManagerEventTheoryStudentDraft(
            {
                row: s,
                nextChecked: next,
                draftIds: draftTheoryStudentUserIds.value,
            },
        );
    }

    watch(
        [
            input.eventId,
            () => input.loadedEvent.value?.id,
            () => input.loadedEvent.value?.type,
            () => input.loadedEvent.value?.courseId,
        ],
        () => {
            void loadTheoryEligibleStudents();
        },
        { immediate: true, flush: 'sync' },
    );

    watch(
        () => {
            const ev = input.loadedEvent.value;

            if (!ev) {
                return null;
            }

            const arr = readManagerEventStudentUserIds(ev);

            return [
                ev.id,
                sortManagerEventParticipantIds(arr).join(','),
            ] as const;
        },
        () => {
            resetStudentDraftFromEvent(input.loadedEvent.value);
        },
        { immediate: true },
    );

    watch(
        [input.formStartLocal, input.formEndLocal],
        () => {
            invalidateEligibleRequest();
            theoryEligibleData.value = null;
            theoryEligibleError.value = null;

            const event = input.loadedEvent.value;
            const range = getEligibleTimeRange();

            if (
                !range ||
                event?.id !== input.eventId.value.trim() ||
                !event?.courseId?.trim() ||
                !isManagerEventTheoryEvent(event)
            )
                return;

            isTheoryEligibleLoading.value = true;
            eligibleDebounceTimer = setTimeout(() => {
                eligibleDebounceTimer = null;
                void loadTheoryEligibleStudents(range);
            }, 400);
        },
        { flush: 'sync' },
    );

    onBeforeUnmount(() => {
        isDisposed = true;
        invalidateEligibleRequest();
    });

    return {
        theoryStudentsError,
        theoryEligibleData,
        theoryEligibleError,
        isTheoryEligibleLoading,
        theoryEligibleNoCourse,
        theoryStudentsBaseline,
        draftTheoryStudentUserIds,
        theoryCapacitySummary,
        studentAttendanceKnown,
        isTheoryStudentsDirty,
        capacityForStudentPicker,
        sortedStudentIds: sortManagerEventParticipantIds,
        isTheoryRowChecked,
        isTheoryEligibleRowInteractive,
        handleToggleTheoryStudent,
        loadTheoryEligibleStudents,
        reloadTheoryEligibleStudents,
        resetStudentDraftFromEvent,
        refreshEligibleForCurrentTime: reloadTheoryEligibleStudents,
    };
}
