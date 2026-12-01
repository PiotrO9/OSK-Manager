import type { H3Event } from 'h3';
import { z } from 'zod';
import {
    PRACTICE_NOTE_MAX_LENGTH,
    practiceNoteDetailsSchema,
} from '~~/shared/contracts/lessonPracticeNote';
import { requireInstructorFromCookie } from '~~/server/utils/auth/requireInstructorFromCookie';
import { executeBffAdapter } from '~~/server/utils/bff/bffAdapterExecutor';
import { upstreamRequest } from '~~/server/utils/upstream/upstreamRequest';
import { parseRequiredUuidRouterParam } from '~~/server/utils/validation/requestValidation';

export async function handleLessonPracticeNote(
    event: H3Event,
    method: 'GET' | 'PUT',
) {
    setResponseHeader(event, 'Cache-Control', 'private, no-store');
    const lessonId = parseRequiredUuidRouterParam(event, 'lessonId', {
        required: 'Brak identyfikatora jazdy.',
        invalid: 'Nieprawidłowy identyfikator jazdy.',
    });
    let body: { text: string } | undefined;

    if (method === 'PUT') {
        const input = z
            .object({ text: z.string().trim().max(PRACTICE_NOTE_MAX_LENGTH) })
            .safeParse(await readBody(event));

        if (!input.success)
            throw createError({
                statusCode: 400,
                message: 'Podaj poprawną treść notatki.',
            });

        body = input.data;
    }

    return executeBffAdapter(event, {
        upstream: async ({ upstreamBase }) => {
            const { data } = await upstreamRequest(event, upstreamBase, {
                method,
                body,
                path: `/lessons/${lessonId}/practice-note`,
                fallbackError: 'Nie udało się wykonać operacji na notatce.',
            });
            const result = practiceNoteDetailsSchema.safeParse(data);

            if (!result.success)
                throw createError({
                    statusCode: 502,
                    message: 'Nieprawidłowa odpowiedź serwera.',
                });

            return { success: true, data: result.data };
        },
        mock: async () => {
            await requireInstructorFromCookie(event);
            // The mock schedule has no persisted driving lessons.
            throw createError({
                statusCode: 404,
                message: 'Nie znaleziono jazdy.',
            });
        },
    });
}
