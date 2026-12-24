import { expect, it } from 'vitest';
import { resolveInitialSchoolId } from './resolveInitialSchoolId';
it('prefers an available selection, then the default school, then the first school', () => {
    const schools = [{ id: 'a' }, { id: 'b', isDefault: true }];

    expect(resolveInitialSchoolId(schools, 'a')).toBe('a');
    expect(resolveInitialSchoolId(schools, 'deleted')).toBe('b');
    expect(resolveInitialSchoolId([{ id: 'a' }, { id: 'b' }])).toBe('a');
    expect(resolveInitialSchoolId([{ id: 'b' }])).toBe('b');
    expect(resolveInitialSchoolId([])).toBe('');
});
