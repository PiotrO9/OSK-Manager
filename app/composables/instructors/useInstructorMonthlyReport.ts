import type { Ref } from 'vue';
import type {
    InstructorMonthlyReport,
    MonthlyReportStatus,
} from '~~/shared/contracts/instructorMonthlyReport';
import { currentReportMonth } from '~/utils/instructors/monthlyReportDisplay';
import { getApiFetchErrorMessage } from '~/utils/api/apiFetchErrorMessage';

export function useInstructorMonthlyReport(
    instructorId: Readonly<Ref<string>>,
    schoolId: Readonly<Ref<string>>,
) {
    const { refreshAccessToken } = useAuthSession();
    const month = shallowRef(currentReportMonth());
    const status = shallowRef<MonthlyReportStatus | 'all'>('all');
    const report = shallowRef<InstructorMonthlyReport | null>(null);
    const loading = shallowRef(true);
    const loadError = shallowRef('');
    const downloadError = shallowRef('');
    const stale = shallowRef(false);
    const exporting = shallowRef(false);
    const revision = shallowRef(0);
    const endpoint = computed(() => {
        if (!schoolId.value) return '';

        const query = new URLSearchParams({
            schoolId: schoolId.value,
            month: month.value,
        });

        if (status.value !== 'all') query.set('status', status.value);

        return `/api/instructors/${encodeURIComponent(instructorId.value)}/monthly-report?${query}`;
    });
    let currentRequest: AbortController | undefined;

    watch(
        [endpoint, revision],
        async ([path], _, onCleanup) => {
            const request = new AbortController();

            currentRequest = request;
            onCleanup(() => request.abort());
            report.value = null;
            loadError.value = '';
            downloadError.value = '';
            stale.value = false;
            exporting.value = false;
            loading.value = Boolean(path);

            if (!path || import.meta.server) return;

            try {
                const result = await requestBffData<InstructorMonthlyReport>(
                    'GET',
                    path,
                    {
                        signal: request.signal,
                        fallbackMessage: 'Nie udało się pobrać rozliczenia.',
                    },
                );

                if (!request.signal.aborted) report.value = result;
            } catch (error) {
                if (!request.signal.aborted)
                    loadError.value = getApiFetchErrorMessage(
                        error,
                        'Nie udało się pobrać rozliczenia.',
                    );
            } finally {
                if (!request.signal.aborted) loading.value = false;
            }
        },
        { immediate: true, flush: 'sync' },
    );

    async function downloadCsv() {
        const data = report.value;
        const request = currentRequest;

        if (!data || !request || exporting.value || stale.value) return;

        exporting.value = true;
        downloadError.value = '';

        try {
            const urlPath = `${endpoint.value}&format=csv&reportVersion=${encodeURIComponent(data.reportVersion)}`;
            const fetchCsv = () =>
                fetch(urlPath, {
                    signal: request.signal,
                    credentials: 'same-origin',
                });
            let response = await fetchCsv();

            if (request.signal.aborted) return;

            if (response.status === 401) {
                const renewed = await refreshAccessToken();

                if (request.signal.aborted) return;

                if (renewed) response = await fetchCsv();

                if (request.signal.aborted) return;

                if (response.status === 401) {
                    downloadError.value =
                        'Sesja wygasła. Zaloguj się ponownie, aby pobrać CSV.';

                    return;
                }
            }

            if (response.status === 409) {
                stale.value = true;
                downloadError.value =
                    'Dane raportu zmieniły się. Odśwież raport, aby pobrać aktualny CSV.';

                return;
            }

            if (
                !response.ok ||
                !response.headers
                    .get('Content-Type')
                    ?.toLowerCase()
                    .startsWith('text/csv')
            )
                throw new Error('Nie udało się pobrać pliku CSV.');

            const blob = await response.blob();

            if (request.signal.aborted) return;

            const url = URL.createObjectURL(blob);
            const link = document.createElement('a');

            link.href = url;
            link.download = `rozliczenie-${data.instructorId}-${data.month}.csv`;
            document.body.append(link);
            link.click();
            link.remove();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
        } catch {
            if (!request.signal.aborted)
                downloadError.value =
                    'Nie udało się pobrać pliku CSV. Spróbuj ponownie.';
        } finally {
            if (!request.signal.aborted) exporting.value = false;
        }
    }

    function refresh() {
        revision.value++;
    }

    return {
        month,
        status,
        report,
        loading,
        loadError,
        downloadError,
        stale,
        exporting,
        downloadCsv,
        refresh,
    };
}
