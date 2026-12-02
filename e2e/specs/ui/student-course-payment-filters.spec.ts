import { expect, test, type Page } from '@playwright/test';
import { authenticateMockUser } from '../../support/mockAuth';

test.beforeEach(async ({ context, baseURL }) => {
    await authenticateMockUser(context, baseURL!, 'STUDENT');
});

async function openFilters(
    page: Page,
    path: string,
    endpoint: string,
    data: unknown,
    regionName: string,
    groupName: string,
    count: number,
) {
    const loading = Promise.withResolvers<undefined>();

    await page.route(endpoint, async (route) => {
        await loading.promise;
        await route.fulfill({ json: { success: true, data } });
    });
    await page.goto(path);
    const region = page.getByRole('region', { name: regionName });
    const group = region.getByRole('group', { name: groupName });

    await expect(region).toHaveAttribute('aria-busy', 'true');
    await expect(group.locator('button:disabled')).toHaveCount(count);
    loading.resolve(undefined);
    await expect(region).toHaveAttribute('aria-busy', 'false');

    return { region, group };
}

test('selects a course filter while retaining the whole programme summary', async ({
    page,
}) => {
    const course = {
        id: 'active',
        schoolId: 'school',
        name: 'Jazdy aktywne',
        type: 'PRACTICAL',
        status: 'ACTIVE',
        totalHours: 20,
    };
    const courses = [
        course,
        {
            ...course,
            id: 'finished',
            name: 'Jazdy zakończone',
            status: 'FINISHED',
            totalHours: 10,
        },
    ];
    const { region, group } = await openFilters(
        page,
        '/moje-kursy',
        '**/api/me/courses',
        courses,
        'Filtrowanie kursów',
        'Pokaż kursy',
        3,
    );

    await expect(
        group.getByRole('button', { name: 'Wszystkie 2' }),
    ).toHaveAttribute('aria-pressed', 'true');
    await expect(
        group.getByRole('button', { name: 'Aktywne 1' }),
    ).toBeEnabled();
    const finished = group.getByRole('button', { name: 'Ukończone 1' });

    await finished.click();
    await expect(finished).toHaveAttribute('aria-pressed', 'true');
    await expect(group.getByRole('button', { pressed: true })).toHaveCount(1);
    await expect(region.getByText('1 wynik', { exact: true })).toBeVisible();
    await expect(region.getByText('2 kursy', { exact: true })).toBeVisible();
    await expect(
        region.getByText('1 aktywny · 30 godz. programu'),
    ).toBeVisible();
    await expect(page.getByText(course.name, { exact: true })).toHaveCount(0);
    await expect(
        page
            .getByText('Jazdy zakończone', { exact: true })
            .filter({ visible: true }),
    ).toBeVisible();
});

test('selects a payment filter and displays totals for the selected status', async ({
    page,
}) => {
    const payment = {
        id: 'unpaid',
        courseId: 'course',
        courseName: 'Kurs do opłacenia',
        paymentPlanId: 'plan',
        amount: '90',
        currency: 'PLN',
        status: 'UNPAID',
        dueDate: '2000-01-01',
    };
    const data = {
        payments: [
            payment,
            {
                ...payment,
                id: 'paid',
                courseName: 'Opłacony kurs',
                amount: '10',
                status: 'PAID',
            },
        ],
        summary: {
            paidAmount: '10',
            unpaidAmount: '90',
            overdueAmount: '90',
            overdueCount: 1,
            currency: 'PLN',
        },
    };
    const { region, group } = await openFilters(
        page,
        '/moje-oplaty',
        '**/api/me/payments',
        data,
        'Filtrowanie opłat',
        'Pokaż opłaty',
        4,
    );

    await expect(
        group.getByRole('button', { name: 'Do opłacenia 1' }),
    ).toHaveAttribute('aria-pressed', 'true');
    await expect(
        group.getByRole('button', { name: 'Wszystkie 2' }),
    ).toBeEnabled();
    await expect(
        group.getByRole('button', { name: 'Zaległe 1' }),
    ).toBeEnabled();
    const paid = group.getByRole('button', { name: 'Opłacone 1', exact: true });

    await paid.click();
    await expect(paid).toHaveAttribute('aria-pressed', 'true');
    await expect(group.getByRole('button', { pressed: true })).toHaveCount(1);
    await expect(region.getByText('1 wynik', { exact: true })).toBeVisible();
    await expect(
        region.getByText('10 zł opłacono', { exact: true }),
    ).toBeVisible();
    await expect(region.getByText('1 pozycja', { exact: true })).toBeVisible();
    await expect(
        page.getByText(payment.courseName, { exact: true }),
    ).toHaveCount(0);
    await expect(
        page
            .getByText('Opłacony kurs', { exact: true })
            .filter({ visible: true }),
    ).toBeVisible();
});
