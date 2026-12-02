import { expect, test } from '@playwright/test';
import { authenticateMockUser } from '../../support/mockAuth';

test('instruktor otwiera poranną i wieczorną jazdę z osi godzin kalendarza', async ({
    context,
    baseURL,
    page,
}) => {
    await authenticateMockUser(context, baseURL!, 'INSTRUCTOR');
    await page.clock.setFixedTime(new Date('2026-12-01T10:00:00Z'));

    const lessons = [
        {
            id: '60cfd18b-39d9-4bf3-a4f6-f151831915b4',
            firstName: 'Anna',
            start: '04:00',
            end: '05:00',
        },
        {
            id: '0145ee37-a3ca-4b79-aef4-3c79d0d716a7',
            firstName: 'Kamil',
            start: '21:00',
            end: '22:00',
        },
    ];
    const items = lessons.map(({ id, firstName, start, end }) => ({
        id,
        kind: 'lesson',
        type: 'PRACTICE',
        status: 'SCHEDULED',
        student: { id: firstName, firstName, lastName: 'Kursant' },
        startTime: new Date(`2026-12-03T${start}:00+01:00`).toISOString(),
        endTime: new Date(`2026-12-03T${end}:00+01:00`).toISOString(),
    }));

    await page.route('**/api/schedule/me?**', (route) => {
        const week = new URL(route.request().url()).searchParams.get(
            'dateFrom',
        );

        return route.fulfill({
            json: {
                success: true,
                data: { items: week === '2026-11-30' ? items : [] },
            },
        });
    });
    await page.route('**/api/lessons/*/practice-note', (route) =>
        route.fulfill({
            json: {
                success: true,
                data: { mode: 'read', courseName: 'Kategoria B', note: null },
            },
        }),
    );
    await page.goto('/moje-lekcje');
    await page.locator('html[data-app-ready=true]').waitFor();
    await page.getByRole('tab', { name: 'Kalendarz' }).click();
    const calendar = page.getByRole('tabpanel', { name: 'Kalendarz' });

    await page.getByRole('button', { name: 'Następny tydzień' }).click();
    await expect(calendar.getByText('07:00', { exact: true })).toBeVisible();
    await expect(calendar.getByText('04:00', { exact: true })).toHaveCount(0);
    await expect(calendar.getByText('21:00', { exact: true })).toHaveCount(0);
    await page.getByRole('button', { name: 'Poprzedni tydzień' }).click();

    for (const lesson of lessons) {
        await expect(
            calendar.getByText(lesson.start, { exact: true }),
        ).toBeVisible();
        await calendar
            .getByRole('button', { name: new RegExp(lesson.start) })
            .click();
        const dialog = page.getByRole('dialog', { name: 'Szczegóły jazdy' });

        await expect(dialog).toContainText(`${lesson.firstName} Kursant`);
        await expect(dialog).toContainText(lesson.start);
        await expect(dialog).toContainText(lesson.end);
        await page.keyboard.press('Escape');
        await expect(dialog).toBeHidden();
    }
});

for (const width of [390, 1440]) {
    test(`strzałki zmieniają fokus i zakładkę moich lekcji przy ${width}px`, async ({
        context,
        baseURL,
        page,
    }) => {
        await page.setViewportSize({ width, height: 900 });
        await authenticateMockUser(context, baseURL!, 'INSTRUCTOR');
        await page.goto('/moje-lekcje', { waitUntil: 'domcontentloaded' });
        await page.locator('html[data-app-ready=true]').waitFor();
        const list = page.getByRole('tab', { name: 'Lista', exact: true });
        const calendar = page.getByRole('tab', {
            name: 'Kalendarz',
            exact: true,
        });

        await list.click();
        await list.press('ArrowRight');
        await expect(calendar).toBeFocused();
        await expect(calendar).toHaveAttribute('aria-selected', 'true');
        await expect(
            page.getByRole('tabpanel', { name: 'Kalendarz' }),
        ).toBeVisible();
        await calendar.press('ArrowLeft');
        await expect(list).toBeFocused();
        await expect(list).toHaveAttribute('aria-selected', 'true');
        await expect(
            page.getByRole('tabpanel', { name: 'Lista' }),
        ).toBeVisible();
    });
}

test('pusty terminarz kursanta pokazuje polskie etykiety jazd i wykładów', async ({
    page,
    context,
    baseURL,
}) => {
    await authenticateMockUser(context, baseURL!, 'STUDENT');
    await page.route('**/api/schedule/me?*', (route) =>
        route.fulfill({ json: { success: true, data: { items: [] } } }),
    );
    await page.goto('/moje-lekcje', { waitUntil: 'domcontentloaded' });
    await page.locator('html[data-app-ready=true]').waitFor();
    await expect(
        page.getByRole('link', { name: 'Dodaj jazdę', exact: true }),
    ).toBeVisible();
    await page.getByRole('tab', { name: 'Lista', exact: true }).click();
    await page.getByRole('button', { name: 'Następny tydzień' }).click();
    await expect(
        page.getByText('Brak zaplanowanych jazd i wykładów w tym tygodniu.', {
            exact: true,
        }),
    ).toBeVisible();
});
