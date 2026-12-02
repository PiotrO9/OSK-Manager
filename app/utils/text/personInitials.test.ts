import { expect, it } from 'vitest';
import { getPersonInitials } from './personInitials';

it.each([
    ['  łukasz ', '  żak ', 'ŁŻ'],
    ['  anna ', '', 'A'],
    ['', '  nowak ', 'N'],
])(
    'uses the available first letters of %p and %p',
    (firstName, lastName, expected) => {
        expect(getPersonInitials({ firstName, lastName }, 'K')).toBe(expected);
    },
);
it.each(['K', '?'])(
    'uses the supplied fallback %s when there are no initials',
    (fallback) => {
        expect(
            getPersonInitials({ firstName: ' ', lastName: '' }, fallback),
        ).toBe(fallback);
        expect(getPersonInitials(null, fallback)).toBe(fallback);
        expect(getPersonInitials(undefined, fallback)).toBe(fallback);
    },
);
