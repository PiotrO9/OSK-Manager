import { z } from 'zod';
export const PRACTICE_NOTE_MAX_LENGTH = 500;
export const practiceNoteDetailsSchema = z.object({
    mode: z.enum(['edit', 'read']),
    courseName: z.string(),
    note: z
        .object({
            text: z.string(),
            authorName: z.string(),
            lessonStartTime: z.iso.datetime({ offset: true }),
            updatedAt: z.iso.datetime({ offset: true }),
        })
        .nullable(),
});
export type PracticeNoteDetails = z.infer<typeof practiceNoteDetailsSchema>;
