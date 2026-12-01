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
let scope = effectScope();
const report = { reportVersion: 'first', month: '2026-11', schoolId: 'school' };

beforeEach(() => {
    scope = effectScope();
    vi.stubGlobal('computed', computed);
    vi.stubGlobal('shallowRef', shallowRef);
    vi.stubGlobal('watch', watch);
    vi.stubGlobal('requestBffData', request);
    vi.stubGlobal('fetch', download);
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
