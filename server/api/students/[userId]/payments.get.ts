import { executeBffAdapter } from '~~/server/utils/bff/bffAdapterExecutor';
import { bffUpstreamStudentPaymentsList } from '~~/server/utils/payments/paymentsBff';
import {
    parseOptionalUuidQuery,
    parseRequiredUuidRouterParam,
} from '~~/server/utils/validation/requestValidation';

export default defineEventHandler(async (event) => {
    const studentUserId = parseRequiredUuidRouterParam(event, 'userId', {
        required: 'Brak identyfikatora kursanta.',
        invalid: 'Nieprawidłowy identyfikator kursanta.',
    });

    const rawQuery = getQuery(event);
    const summaryOnly = rawQuery.view === 'summary';
    const schoolId = parseOptionalUuidQuery(rawQuery, 'schoolId');

    return executeBffAdapter(event, {
        upstream: ({ upstreamBase }) =>
            bffUpstreamStudentPaymentsList(
                event,
                upstreamBase,
                studentUserId,
                schoolId,
                summaryOnly,
            ),
        mock: async () => {
            await requireManagerFromCookie(event);

            return bffMockStudentPaymentsList(studentUserId, summaryOnly);
        },
    });
});
