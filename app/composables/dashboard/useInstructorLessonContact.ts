import { computed, shallowRef, watch } from 'vue';
import type { ScheduleLessonItem } from '~/types/schedule/schedule';

export function useInstructorLessonContact(
    nextItem: () => ScheduleLessonItem | null,
) {
    const phoneHref = shallowRef<string | null>(null);
    const lessonId = computed(() => {
        const item = nextItem();

        return item?.kind === 'lesson' &&
            item.type === 'PRACTICE' &&
            item.status === 'SCHEDULED' &&
            item.student?.id
            ? item.id
            : null;
    });

    watch(
        [lessonId, () => nextItem()?.student?.id],
        async ([id], _, onCleanup) => {
            phoneHref.value = null;

            if (!id) return;

            const controller = new AbortController();

            onCleanup(() => controller.abort());

            try {
                const { phone } = await requestBffData<{
                    phone: string | null;
                }>(
                    'GET',
                    `/api/lessons/${encodeURIComponent(id)}/student-contact`,
                    {
                        signal: controller.signal,
                        fallbackMessage:
                            'Nie udało się pobrać kontaktu do kursanta.',
                    },
                );

                if (controller.signal.aborted || !phone) return;

                const dialable = phone.replace(/[\s().-]/g, '');

                if (/^\+?\d+$/.test(dialable)) {
                    phoneHref.value = `tel:${dialable}`;
                }
            } catch {
                // Contact is optional. The lesson remains visible if the request fails.
            }
        },
        { immediate: true },
    );

    return phoneHref;
}
