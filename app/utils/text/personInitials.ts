export function getPersonInitials(
    person: { firstName: string; lastName: string } | null | undefined,
    fallback: string,
): string {
    if (!person) {
        return fallback;
    }

    const first = person.firstName.trim().charAt(0);
    const last = person.lastName.trim().charAt(0);

    return (first + last).toUpperCase() || fallback;
}
