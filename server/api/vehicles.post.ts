import { executeBffAdapter } from '~~/server/utils/bff/bffAdapterExecutor';

export default defineEventHandler(async (event) => {
    const body = await readBody(event);
    const schoolId = parseSchoolIdFromBody(body);

    if (!schoolId) {
        throw createError({
            statusCode: 400,
            message:
                'Pole schoolId jest wymagane i musi być poprawnym identyfikatorem UUID.',
        });
    }

    const fields = parseVehicleWriteFields(body);

    if (!fields) {
        throw createError({
            statusCode: 400,
            message: 'Nieprawidłowe dane żądania.',
        });
    }

    if (!fields.supportedCourseTypeIds?.length) {
        throw createError({
            statusCode: 400,
            message: 'Wybierz co najmniej jedną kategorię pojazdu.',
        });
    }

    if (!fields.name) {
        throw createError({
            statusCode: 400,
            message: 'Pole name jest wymagane.',
        });
    }

    if (!fields.registrationNumber) {
        throw createError({
            statusCode: 400,
            message: 'Pole registrationNumber jest wymagane.',
        });
    }

    const result = await executeBffAdapter(event, {
        upstream: ({ upstreamBase }) =>
            bffUpstreamVehiclesCreate(event, upstreamBase, {
                schoolId,
                supportedCourseTypeIds: fields.supportedCourseTypeIds,
                name: fields.name,
                registrationNumber: fields.registrationNumber,
                inspectionDate: fields.inspectionDate ?? null,
                insuranceDate: fields.insuranceDate ?? null,
                modelYear: fields.modelYear,
                mileageKm: fields.mileageKm,
            }),
        mock: async () => {
            await requireManagerFromCookie(event);

            return bffMockVehiclesCreate({
                schoolId,
                supportedCourseTypeIds: fields.supportedCourseTypeIds,
                name: fields.name,
                registrationNumber: fields.registrationNumber,
                inspectionDate: fields.inspectionDate ?? null,
                insuranceDate: fields.insuranceDate ?? null,
                modelYear: fields.modelYear,
                mileageKm: fields.mileageKm,
            });
        },
    });

    if (getHeader(event, 'prefer') === 'return=minimal') {
        setResponseHeader(event, 'Preference-Applied', 'return=minimal');

        return { success: true };
    }

    return result;
});
