import { expect, it } from 'vitest';
import { parseEventCapacity } from './eventCapacity';

it.each([
    [null, null],
    [undefined, null],
    ['', null],
    ['   ', null],
    [0, 0],
    ['0', 0],
    [' 3 ', 3],
    [2.9, 2],
    ['12.9', 12],
    [-1, false],
    ['-1', false],
    ['abc', false],
    [Number.NaN, null],
    [Number.POSITIVE_INFINITY, null],
] as const)('parses event capacity %p as %p', (raw, expected) => {
    expect(parseEventCapacity(raw)).toBe(expected);
});
