import { expect, test } from '@playwright/test';
import { authenticateMockUser } from '../../support/mockAuth';

const studentUserId = 'payment-test-student';
const schoolId = 'payment-test-school';
const paymentPlanId = 'payment-test-plan';

const existingPayment = {
    id: 'existing-payment',
    courseId: 'course-1',
    courseName: 'Kurs B',
    paymentPlanId,
    amount: '100.00',
    currency: 'PLN',
    status: 'UNPAID',
    date: null,
    dueDate: null,
    paidAt: null,
    method: null,
};

const summary = {
    paidAmount: '0.00',
    unpaidAmount: '100.00',
    overdueAmount: '0.00',
    overdueCount: 0,
    nextDueDate: null,
    currency: 'PLN',
};

for (const width of [1440, 390]) {
    test(`payment date picker preserves PATCH values and clearing at ${width}px`, async ({
        context,
        page,
        baseURL,
    }) => {
        await authenticateMockUser(context, baseURL!, 'MANAGER');
        const todayIso = new Intl.DateTimeFormat('sv-SE', {
            timeZone: 'Europe/Warsaw',
        }).format(new Date());

        await page.setViewportSize({ width, height: 1000 });
        const payload = {
            payments: [
                { ...existingPayment, dueDate: '2026-10-31', method: 'cash' },
            ],
            paymentPlans: [
                {
                    id: paymentPlanId,
                    courseId: 'course-1',
                    courseName: 'Kurs B',
                    currency: 'PLN',
                },
            ],
            summary,
        };
        const patches: { dueDate: string | null; method: string }[] = [];

        await page.route(`**/api/students/${studentUserId}`, (route) =>
            route.fulfill({
                json: {
                    success: true,
                    data: {
                        id: 'student-profile-1',
                        userId: studentUserId,
                        schoolId,
                        firstName: 'Anna',
                        lastName: 'Kowalska',
                        email: 'anna@example.com',
                        courses: [],
                    },
                },
            }),
        );
        await page.route(`**/api/students/${studentUserId}/payments`, (route) =>
            route.fulfill({ json: { success: true, data: payload } }),
        );
        await page.route(
            `**/api/students/${studentUserId}/payments/existing-payment`,
            async (route) => {
                const patch = route.request().postDataJSON();

                patches.push(patch);
                Object.assign(payload.payments[0]!, patch);
                await route.fulfill({ json: { success: true, data: payload } });
            },
        );
        await page.goto(`/menedzer/kursanci/${studentUserId}`);
        await page.getByRole('tab', { name: 'Płatności', exact: true }).click();
        const row = page.locator('#payment-existing-payment');
        const date = row.getByRole('button', {
            name: 'Termin płatności',
            exact: true,
        });
        const method = row.getByRole('textbox', {
            name: 'Metoda płatności',
            exact: true,
        });

        await expect(date).toContainText('31 października 2026');
        const fieldHeight = width < 640 ? 44 : 40;

        expect((await date.boundingBox())!.height).toBe(fieldHeight);
        expect((await method.boundingBox())!.height).toBe(fieldHeight);
        await method.fill('Przelew ręczny');
        await date.click();
        await page
            .getByRole('button', { name: 'Dzisiaj', exact: true })
            .click();
        await row.getByRole('button', { name: 'Zapisz', exact: true }).click();
        await expect.poll(() => patches.length).toBe(1);
        expect(patches[0]).toEqual({
            dueDate: todayIso,
            method: 'Przelew ręczny',
        });
        await expect(date).toBeEnabled();
        await date.click();
        await page
            .getByRole('button', { name: 'Wyczyść', exact: true })
            .click();
        await row.getByRole('button', { name: 'Zapisz', exact: true }).click();
        await expect.poll(() => patches.length).toBe(2);
        expect(patches[1]).toEqual({ dueDate: null, method: 'Przelew ręczny' });
    });
}

test('BUG-04 preserves a payment draft after failure and clears it after retry', async ({
    context,
    page,
    baseURL,
}) => {
    test.setTimeout(60_000);
    const dueDateIso = new Intl.DateTimeFormat('sv-SE', {
        timeZone: 'Europe/Warsaw',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
    }).format(new Date());

    await authenticateMockUser(context, baseURL!, 'MANAGER');

    await page.route(`**/api/students/${studentUserId}`, (route) =>
        route.fulfill({
            json: {
                success: true,
                data: {
                    id: 'student-profile-1',
                    userId: studentUserId,
                    schoolId,
                    firstName: 'Anna',
                    lastName: 'Kowalska',
                    email: 'anna@example.com',
                    avatarUrl: null,
                    pkkNumber: null,
                    notes: null,
                    courses: [],
                },
            },
        }),
    );

    await page.route(`**/api/students/${studentUserId}/payments`, (route) =>
        route.fulfill({
            json: {
                success: true,
                data: {
                    payments: [existingPayment],
                    paymentPlans: [
                        {
                            id: paymentPlanId,
                            courseId: 'course-1',
                            courseName: 'Kurs B',
                            currency: 'PLN',
                        },
                    ],
                    summary,
                },
            },
        }),
    );

    await page.route(
        `**/api/students/${studentUserId}/payments/existing-payment/mark-paid`,
        (route) =>
            route.fulfill({
                json: {
                    success: true,
                    data: {
                        payments: [{ ...existingPayment, status: 'PAID' }],
                        paymentPlans: [
                            {
                                id: paymentPlanId,
                                courseId: 'course-1',
                                courseName: 'Kurs B',
                                currency: 'PLN',
                            },
                        ],
                        summary,
                    },
                },
            }),
    );

    let postCount = 0;
    let signalFirstPost: (() => void) | undefined;
    let releaseFirstPost: (() => void) | undefined;
    const firstPostStarted = new Promise<void>((resolve) => {
        signalFirstPost = resolve;
    });

    await page.route(
        `**/api/students/${studentUserId}/payments`,
        async (route) => {
            if (route.request().method() !== 'POST') {
                await route.fallback();

                return;
            }

            expect(route.request().postDataJSON()).toEqual({
                paymentPlanId,
                amount: '150.50',
                dueDate: dueDateIso,
                method: 'transfer',
            });
            postCount++;

            if (postCount === 1) {
                signalFirstPost?.();
                await new Promise<void>((resolve) => {
                    releaseFirstPost = resolve;
                });
                await route.fulfill({
                    status: 500,
                    json: { success: false, error: 'Save failed' },
                });

                return;
            }

            await route.fulfill({
                json: {
                    success: true,
                    data: {
                        payments: [
                            {
                                ...existingPayment,
                                id: 'new-payment',
                                amount: '150.50',
                                dueDate: dueDateIso,
                                method: 'transfer',
                            },
                            existingPayment,
                        ],
                        paymentPlans: [
                            {
                                id: paymentPlanId,
                                courseId: 'course-1',
                                courseName: 'Kurs B',
                                currency: 'PLN',
                            },
                        ],
                        summary,
                    },
                },
            });
        },
    );

    await page.goto(
        `/menedzer/kursanci/${studentUserId}?schoolId=stale&tab=payments#details`,
    );
    await page.locator('html[data-app-ready="true"]').waitFor();
    await expect(page).toHaveURL(
        (url) =>
            !url.searchParams.has('schoolId') &&
            url.searchParams.get('tab') === 'payments' &&
            url.hash === '#details',
    );
    await expect(
        page.getByRole('heading', { name: 'Anna Kowalska' }),
    ).toBeVisible({ timeout: 30_000 });
    await page.getByRole('tab', { name: 'Płatności' }).click();

    const form = page
        .locator('form')
        .filter({ has: page.getByRole('button', { name: 'Dodaj' }) });
    const amount = form.getByPlaceholder('Kwota');
    const dueDate = form.getByLabel('Termin płatności');
    const method = form.getByRole('combobox', { name: 'Metoda płatności' });
    const plan = form.getByRole('combobox', { name: 'Plan płatności' });

    await amount.fill('150,50');
    await dueDate.click();
    await page.getByRole('button', { name: 'Dzisiaj' }).click();
    const dueDateLabel = await dueDate.innerText();

    expect(dueDateLabel).not.toBe('Termin płatności');
    await method.click();
    await page.getByRole('option', { name: 'Przelew' }).click();
    await form.getByRole('button', { name: 'Dodaj' }).click();

    await firstPostStarted;
    await expect(form.getByRole('button', { name: 'Dodaj' })).toBeDisabled();
    await expect(amount).toHaveValue('150,50');
    await expect(dueDate).toHaveText(dueDateLabel);
    await expect(method).toContainText('Przelew');
    releaseFirstPost?.();

    await expect(
        page.getByText('Nie udało się dodać płatności.'),
    ).toBeVisible();
    await expect(amount).toHaveValue('150,50');
    await expect(dueDate).toHaveText(dueDateLabel);
    await expect(method).toContainText('Przelew');
    await expect(plan).toContainText('Kurs B');

    await page.getByRole('button', { name: 'Opłacona' }).click();
    await expect(page.getByRole('button', { name: 'Cofnij' })).toBeVisible();
    await expect(amount).toHaveValue('150,50');
    await expect(dueDate).toHaveText(dueDateLabel);
    await expect(method).toContainText('Przelew');

    await form.getByRole('button', { name: 'Dodaj' }).click();

    await expect(amount).toHaveValue('');
    await expect(dueDate).toHaveText('Termin płatności');
    await expect(method).toContainText('Metoda');
    await expect(plan).toContainText('Kurs B');
    expect(postCount).toBe(2);
});

test('T01 example keeps a draft when no save is connected', async ({
    context,
    page,
    baseURL,
}) => {
    test.setTimeout(60_000);
    await authenticateMockUser(context, baseURL!, 'MANAGER');
    await page.goto('/system-projektowy?section=patterns');
    await page.locator('html[data-app-ready="true"]').waitFor();
    await page
        .getByRole('tablist', { name: 'Wybierz wzorzec ekranu' })
        .getByRole('tab', { name: 'Profil kursanta' })
        .click();
    await page.getByRole('tab', { name: 'Płatności' }).click();

    const form = page
        .locator('form')
        .filter({ has: page.getByRole('button', { name: 'Dodaj' }) });
    const amount = form.getByPlaceholder('Kwota');

    await amount.fill('120');
    await form.getByRole('button', { name: 'Dodaj' }).click();
    await expect(amount).toHaveValue('120');
});

test('OSK-12 przypisanie zaległej raty aktualizuje bilans kursanta', async ({
    context,
    page,
    baseURL,
}) => {
    await authenticateMockUser(context, baseURL!, 'MANAGER');
    let assigned = false;
    let fullLoads = 0;
    let summaryLoads = 0;
    const response = () => ({
        success: true,
        data: {
            payments: [
                {
                    ...existingPayment,
                    amount: '300.00',
                    dueDate: '2020-01-01',
                    unassigned: !assigned,
                },
            ],
            paymentPlans: [],
            summary: {
                ...summary,
                unpaidAmount: assigned ? '300.00' : '0.00',
                overdueAmount: assigned ? '300.00' : '0.00',
                overdueCount: assigned ? 1 : 0,
                schoolOverdue: assigned
                    ? [{ amount: '300.00', currency: 'PLN' }]
                    : null,
            },
        },
    });

    await page.route(`**/api/students/${studentUserId}`, (route) =>
        route.fulfill({
            json: {
                success: true,
                data: {
                    id: 'student-profile-1',
                    userId: studentUserId,
                    schoolId,
                    firstName: 'Anna',
                    lastName: 'Kowalska',
                    email: 'anna@example.com',
                    courses: [],
                },
            },
        }),
    );
    await page.route(
        `**/api/students/${studentUserId}/payments?view=summary`,
        (route) => {
            summaryLoads++;

            return route.fulfill({
                json: {
                    success: true,
                    data: { summary: response().data.summary },
                },
            });
        },
    );
    await page.route(`**/api/students/${studentUserId}/payments`, (route) => {
        fullLoads++;

        return route.fulfill({ json: response() });
    });
    await page.route(
        `**/api/students/${studentUserId}/payments/existing-payment`,
        (route) => {
            expect(route.request().method()).toBe('PATCH');
            expect(route.request().postDataJSON()).toEqual({
                assignToStudent: true,
            });
            assigned = true;

            return route.fulfill({ json: response() });
        },
    );
    await page.goto(`/menedzer/kursanci/${studentUserId}`);
    const header = page.getByRole('region', { name: 'Bilans kursanta' });

    await expect(header).toContainText(
        'Brak danych o indywidualnej zaległości',
    );
    expect(summaryLoads).toBe(1);
    expect(fullLoads).toBe(0);
    await page.getByRole('tab', { name: 'Płatności' }).click();
    const assign = page.getByRole('button', {
        name: 'Przypisz do: Anna Kowalska',
    });

    await assign.click();
    await expect(assign).toHaveCount(0);
    await page.getByRole('tab', { name: 'Lekcje' }).click();
    await page.getByRole('tab', { name: 'Płatności' }).click();
    expect(fullLoads).toBe(1);
    await expect(header).toContainText(/300(?:[,.]00)?\s*zł/);
});
