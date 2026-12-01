import { expect, test, type Page } from '@playwright/test';
import { authenticateMockUser } from '../../support/mockAuth';

const completed = {
    id: '60cfd18b-39d9-4bf3-a4f6-f151831915b4',
    kind: 'lesson',
    type: 'PRACTICE',
    status: 'COMPLETED',
    student: { id: '1', firstName: 'Kamil', lastName: 'Kursant' },
    startTime: '2026-11-30T08:00:00Z',
    endTime: '2026-11-30T09:00:00Z',
};
const upcoming = {
    ...completed,
    id: '0145ee37-a3ca-4b79-aef4-3c79d0d716a7',
    status: 'SCHEDULED',
    startTime: '2026-12-03T08:00:00Z',
    endTime: '2026-12-03T09:00:00Z',
};

async function openWeek(page: Page) {
    await page.clock.setFixedTime(new Date('2026-12-01T10:00:00Z'));
    await page.route('**/api/schedule/me?**', (route) =>
        route.fulfill({
            json: { success: true, data: { items: [completed, upcoming] } },
        }),
    );
    await page.goto('/moje-lekcje');
    await page.locator('html[data-app-ready=true]').waitFor();
    await page.getByRole('tab', { name: 'Lista' }).click();
    // Refresh after hydration so the browser receives the test schedule.
    await page.getByRole('button', { name: 'Następny tydzień' }).click();
    await page.getByRole('button', { name: 'Poprzedni tydzień' }).click();
}

test('instruktor zapisuje wskazówkę i widzi ją przed następną jazdą', async ({
    context,
    page,
    baseURL,
}) => {
    await authenticateMockUser(context, baseURL!, 'INSTRUCTOR');
    const requests: string[] = [];
    let text = '';

    await page.route('**/api/lessons/*/practice-note', async (route) => {
        const request = route.request();

        requests.push(request.method());

        if (request.method() === 'PUT') text = request.postDataJSON().text;

        const edit = request.url().includes(completed.id);

        await route.fulfill({
            json: {
                success: true,
                data: {
                    mode: edit ? 'edit' : 'read',
                    courseName: 'Kategoria B',
                    note: text
                        ? {
                              text,
                              authorName: 'Jan Instruktor',
                              lessonStartTime: completed.startTime,
                              updatedAt: '2026-12-01T10:00:00Z',
                          }
                        : null,
                },
            },
        });
    });
    await openWeek(page);
    const list = page.getByRole('tabpanel', { name: 'Lista' });
    const lessons = list.getByRole('listitem');

    await expect(lessons).toHaveCount(2);
    expect(requests).toEqual([]);

    await lessons.first().getByRole('button').click();
    const dialog = page.getByRole('dialog', { name: 'Szczegóły jazdy' });
    const editor = dialog.getByRole('textbox', {
        name: 'Co jeszcze przećwiczyć?',
    });

    await editor.fill('Parkowanie równoległe');
    await dialog.getByRole('button', { name: 'Zapisz notatkę' }).click();
    await expect.poll(() => requests).toEqual(['GET', 'PUT']);
    await expect(dialog).toBeHidden();
    await page.setViewportSize({ width: 390, height: 844 });
    await lessons.last().getByRole('button').click();
    await expect(dialog.getByText('Ostatnia wskazówka')).toBeVisible();
    await expect(dialog.getByText('Parkowanie równoległe')).toBeVisible();
    await expect(dialog).toContainText('Jan Instruktor');
    await expect(dialog.getByRole('textbox')).toHaveCount(0);
    expect(requests).toEqual(['GET', 'PUT', 'GET']);
});

test('kursant otwiera szczegóły swojej jazdy bez pobierania prywatnej notatki', async ({
    context,
    page,
    baseURL,
}) => {
    await authenticateMockUser(context, baseURL!, 'STUDENT');
    const requests: string[] = [];

    page.on('request', (request) => {
        if (request.url().includes('/practice-note'))
            requests.push(request.url());
    });
    await openWeek(page);
    await page
        .getByRole('button', { name: /Otwórz szczegóły jazdy/ })
        .last()
        .click();
    const dialog = page.getByRole('dialog', { name: 'Szczegóły jazdy' });

    await expect(dialog).toBeVisible();
    await expect(dialog.getByText('Ostatnia wskazówka')).toHaveCount(0);
    expect(requests).toEqual([]);
});

test('kalendarz otwiera szczegóły klawiaturą i pomija kartę przy braku wcześniejszej wskazówki', async ({
    context,
    page,
    baseURL,
}) => {
    await authenticateMockUser(context, baseURL!, 'INSTRUCTOR');
    await page.route(`**/api/lessons/${upcoming.id}/practice-note`, (route) =>
        route.fulfill({
            json: {
                success: true,
                data: { mode: 'read', courseName: 'Kategoria B', note: null },
            },
        }),
    );
    await openWeek(page);
    await page.getByRole('tab', { name: 'Kalendarz' }).click();
    const calendar = page.getByRole('tabpanel', { name: 'Kalendarz' });
    const nextLesson = calendar
        .getByRole('button', { name: /Kamil Kursant/ })
        .last();

    await nextLesson.focus();
    await page.keyboard.press('Enter');
    const dialog = page.getByRole('dialog', { name: 'Szczegóły jazdy' });

    await expect(dialog).toContainText('Kategoria B');
    await expect(dialog.getByText('Ostatnia wskazówka')).toHaveCount(0);
    await expect(dialog.getByRole('textbox')).toHaveCount(0);
});
