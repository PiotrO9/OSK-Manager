import { effectScope } from 'vue';
import { expect, it, vi } from 'vitest';
import { useVehicleHistoryList } from './useVehicleHistoryList';

const request = vi.hoisted(() => vi.fn());

vi.mock('~/composables/core/useApi', () => ({ requestBffData: request }));

it('retains the first history page after an error and retries the failed cursor', async () => {
    const docs = { insuranceDate: null, inspectionDate: null };
    const first = { id: 'first' };
    const second = { id: 'second' };
    const cursor = 'cursor-two';
    const notify = vi.fn();

    request
        .mockResolvedValueOnce({
            entries: [first],
            nextCursor: cursor,
            documents: docs,
        })
        .mockRejectedValueOnce(new Error('Page unavailable'))
        .mockResolvedValueOnce({
            entries: [first, second],
            nextCursor: null,
            documents: docs,
        })
        .mockResolvedValueOnce({
            entries: [{ id: 'fresh' }],
            nextCursor: null,
            documents: docs,
        });
    const scope = effectScope();
    const history = scope.run(() => useVehicleHistoryList('vehicle', notify))!;

    await history.reload();
    await history.loadMore();
    expect(history.entries.value).toEqual([first]);
    expect(history.error.value).toBe('Page unavailable');
    expect(history.nextCursor.value).toBe(cursor);
    await history.retry();
    expect(history.entries.value).toEqual([first, second]);
    expect(history.error.value).toBe('');
    expect(history.nextCursor.value).toBeNull();
    expect(request.mock.calls.map(([, url]) => url)).toEqual([
        '/api/vehicles/vehicle/history',
        '/api/vehicles/vehicle/history?cursor=cursor-two',
        '/api/vehicles/vehicle/history?cursor=cursor-two',
    ]);
    await history.reload();
    expect(history.entries.value).toEqual([{ id: 'fresh' }]);
    expect(notify).toHaveBeenCalledTimes(3);
    scope.stop();
});
