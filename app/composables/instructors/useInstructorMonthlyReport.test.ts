import { computed, effectScope, ref, shallowRef, watch } from 'vue';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useInstructorMonthlyReport } from './useInstructorMonthlyReport';
import {
    currentReportMonth,
    shiftReportMonth,
    reportDurationLabel,
} from '~/utils/instructors/monthlyReportDisplay';

const request = vi.fn();
const download = vi.fn();
const refreshAccessToken = vi.fn();
let scope = effectScope();
const report = { reportVersion: 'first', month: '2026-11', schoolId: 'school' };

beforeEach(() => {
    scope = effectScope();
    vi.stubGlobal('computed', computed);
    vi.stubGlobal('shallowRef', shallowRef);
    vi.stubGlobal('watch', watch);
    vi.stubGlobal('requestBffData', request);
    vi.stubGlobal('fetch', download);
    vi.stubGlobal('useAuthSession', () => ({ refreshAccessToken }));
});
afterEach(() => {
    scope.stop();
    vi.unstubAllGlobals();
    vi.resetAllMocks();
});
it('uses the Polish month and correctly navigates the year boundary', () => {
    expect(currentReportMonth(new Date('2026-11-30T23:30:00Z'))).toBe(
        '2026-12',
    );
    expect(shiftReportMonth('2026-12', 1)).toBe('2027-01');
    expect(shiftReportMonth('2027-01', -1)).toBe('2026-12');
    expect(reportDurationLabel(195)).toBe('3 h 15 min');
    expect(reportDurationLabel(0)).toBe('0 min');
});
it('discards the previous result when a filter changes and prevents downloading its CSV', async () => {
    let finish!: (value: unknown) => void;

    request
        .mockImplementationOnce(
            () =>
                new Promise((resolve) => {
                    finish = resolve;
                }),
        )
        .mockResolvedValue(report);
    const state = scope.run(() =>
        useInstructorMonthlyReport(ref('me'), ref('school')),
    )!;
    const signal = request.mock.calls[0]![2].signal as AbortSignal;

    state.status.value = 'CANCELLED';
    expect(signal.aborted).toBe(true);
    await state.downloadCsv();
    expect(download).not.toHaveBeenCalled();
    await vi.waitFor(() => expect(state.report.value).toEqual(report));
    finish({ reportVersion: 'old' });
    await Promise.resolve();
    expect(state.report.value).toEqual(report);
    expect(request.mock.calls[1]![1]).toContain('status=CANCELLED');
});
it('requires a fresh report after a conflicting export', async () => {
    request.mockResolvedValue(report);
    download.mockResolvedValue(new Response(null, { status: 409 }));
    const state = scope.run(() =>
        useInstructorMonthlyReport(ref('me'), ref('school')),
    )!;

    await vi.waitFor(() => expect(state.report.value).toEqual(report));
    await state.downloadCsv();
    expect(download.mock.calls[0]![0]).toContain(
        'format=csv&reportVersion=first',
    );
    expect(state.stale.value).toBe(true);
    await state.downloadCsv();
    expect(download).toHaveBeenCalledTimes(1);
    request.mockResolvedValue({ ...report, reportVersion: 'fresh' });
    state.refresh();
    await vi.waitFor(() =>
        expect(state.report.value?.reportVersion).toBe('fresh'),
    );
    expect(state.stale.value).toBe(false);
});
it('distinguishes a read failure from an empty report', async () => {
    request
        .mockRejectedValueOnce(new Error('offline'))
        .mockResolvedValueOnce({ ...report, rows: [] });
    const state = scope.run(() =>
        useInstructorMonthlyReport(ref('me'), ref('school')),
    )!;

    await vi.waitFor(() => expect(state.loadError.value).toBeTruthy());
    expect(state.report.value).toBeNull();
    state.refresh();
    await vi.waitFor(() => expect(state.report.value?.rows).toEqual([]));
    expect(state.loadError.value).toBe('');
});

it.each([false, true])(
    'stops after unauthorized CSV when refresh succeeds=%s but access remains denied',
    async (renewed) => {
        request.mockResolvedValue(report);
        download.mockResolvedValue(new Response(null, { status: 401 }));
        refreshAccessToken.mockResolvedValue(renewed);
        const state = scope.run(() =>
            useInstructorMonthlyReport(ref('me'), ref('school')),
        )!;

        await vi.waitFor(() => expect(state.report.value).toEqual(report));
        await state.downloadCsv();
        expect(refreshAccessToken).toHaveBeenCalledTimes(1);
        expect(download).toHaveBeenCalledTimes(renewed ? 2 : 1);
        expect(state.downloadError.value).toContain('Zaloguj');
        expect(state.exporting.value).toBe(false);
    },
);

it('downloads the same CSV once after renewing access', async () => {
    request.mockResolvedValue(report);
    download
        .mockResolvedValueOnce(new Response(null, { status: 401 }))
        .mockResolvedValueOnce(
            new Response('csv', { headers: { 'Content-Type': 'text/csv' } }),
        );
    refreshAccessToken.mockResolvedValue(true);
    const click = vi.fn();

    vi.stubGlobal('document', {
        createElement: () => ({ click, remove: vi.fn() }),
        body: { append: vi.fn() },
    });
    const state = scope.run(() =>
        useInstructorMonthlyReport(ref('me'), ref('school')),
    )!;

    await vi.waitFor(() => expect(state.report.value).toEqual(report));
    await Promise.all([state.downloadCsv(), state.downloadCsv()]);
    expect(refreshAccessToken).toHaveBeenCalledTimes(1);
    expect(download).toHaveBeenCalledTimes(2);
    expect(download.mock.calls[1]).toEqual(download.mock.calls[0]);
    expect(click).toHaveBeenCalledTimes(1);
    expect(state.downloadError.value).toBe('');
});
