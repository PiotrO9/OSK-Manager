import { executeBffAdapter } from '~~/server/utils/bff/bffAdapterExecutor';
import {
    parseRequiredUuidRouterParam,
    parseOptionalSchoolIdFromBody,
    readOptionalDateString,
    readTrimmedBodyString,
} from '~~/server/utils/validation/requestValidation';
import { bffUpstreamUpdateStudentPayment } from '~~/server/utils/payments/paymentsBff';

function readUpdateBody(raw: unknown): {
    schoolId?: string;
    assignToStudent?: true;
    dueDate?: string | null;
    method?: string | null;
} {
    if (!raw || typeof raw !== 'object') {
        throw createError({
            statusCode: 400,
            message: 'Oczekiwano treści JSON.',
        });
    }

    const body = raw as Record<string, unknown>;
    const schoolId = parseOptionalSchoolIdFromBody(body);

    if ('assignToStudent' in body) {
        if (
            body.assignToStudent !== true ||
            'dueDate' in body ||
            'method' in body
        ) {
            throw createError({
                statusCode: 400,
                message: 'Nieprawidłowe przypisanie raty.',
            });
        }

        return { schoolId, assignToStudent: true };
    }

    const update: {
        schoolId?: string;
        dueDate?: string | null;
        method?: string | null;
    } = { schoolId };

    if ('dueDate' in body) {
        update.dueDate = readOptionalDateString(body, 'dueDate') ?? null;
    }

    if ('method' in body) {
        update.method = readTrimmedBodyString(body, 'method') || null;
    }

    return update;
}

export default defineEventHandler(async (event) => {
    const studentUserId = parseRequiredUuidRouterParam(event, 'userId', {
        required: 'Brak identyfikatora kursanta.',
        invalid: 'Nieprawidłowy identyfikator kursanta.',
    });
    const paymentId = parseRequiredUuidRouterParam(event, 'paymentId', {
        required: 'Brak identyfikatora płatności.',
        invalid: 'Nieprawidłowy identyfikator płatności.',
    });
    const body = readUpdateBody(await readBody(event));

    return executeBffAdapter(event, {
        upstream: ({ upstreamBase }) =>
            bffUpstreamUpdateStudentPayment(
                event,
                upstreamBase,
                studentUserId,
                paymentId,
                body,
            ),
        mock: async () => {
            await requireManagerFromCookie(event);

            return bffMockUpdateStudentPayment(studentUserId, paymentId, body);
        },
    });
});
