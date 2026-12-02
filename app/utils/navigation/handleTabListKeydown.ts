export function handleTabListKeydown(event: KeyboardEvent): void {
    if (
        !(event.currentTarget instanceof HTMLElement) ||
        !(event.target instanceof HTMLElement)
    )
        return;

    const tabs = Array.from(
        event.currentTarget.querySelectorAll<HTMLButtonElement>(
            'button[role="tab"]:not(:disabled)',
        ),
    );
    const currentTab = event.target.closest('button');
    const index = currentTab ? tabs.indexOf(currentTab) : -1;

    if (index < 0) return;

    let nextIndex: number;

    switch (event.key) {
        case 'ArrowLeft':
            nextIndex = (index - 1 + tabs.length) % tabs.length;
            break;
        case 'ArrowRight':
            nextIndex = (index + 1) % tabs.length;
            break;
        case 'Home':
            nextIndex = 0;
            break;
        case 'End':
            nextIndex = tabs.length - 1;
            break;
        default:
            return;
    }

    event.preventDefault();
    const tab = tabs[nextIndex]!;

    tab.focus();
    tab.click();
}
