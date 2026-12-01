import { z } from 'zod';

export const monthlyReportStatusSchema = z.enum([
    'COMPLETED',
    'NO_SHOW',
    'CANCELLED',
    'SCHEDULED',
]);
export type MonthlyReportStatus = z.infer<typeof monthlyReportStatusSchema>;
const minutes = z.number().int().nonnegative();

export const monthlyReportSchema = z.object({
    month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
    instructorId: z.uuid(),
    instructorName: z.string(),
    schoolId: z.uuid(),
    schoolName: z.string(),
    reportVersion: z.string().regex(/^[a-f0-9]{64}$/),
    summary: z.object({
        completedMinutes: minutes,
        noShowMinutes: minutes,
        cancelledMinutes: minutes,
        creditedMinutes: minutes,
    }),
    rows: z.array(
        z.object({
            lessonId: z.uuid(),
            startTime: z.iso.datetime({ offset: true }),
            endTime: z.iso.datetime({ offset: true }),
            status: monthlyReportStatusSchema,
            durationMinutes: minutes,
            creditedMinutes: minutes,
        }),
    ),
});
export type InstructorMonthlyReport = z.infer<typeof monthlyReportSchema>;
