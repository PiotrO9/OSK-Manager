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
                {
                    ...existingPayment,
                    amount: '12,50',
                    currency: '',
                    dueDate: '2026-10-31',
                    method: 'cash',
                },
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
        const amountLabel = /^12,50\s*zł$/;

        await expect(row.getByText(amountLabel)).toBeVisible();
        const listedPayment =
            width < 640
                ? page.getByRole('article').filter({
                      has: page.getByRole('heading', {
                          name: 'Kurs B',
                          exact: true,
                      }),
                  })
                : page.getByRole('row').filter({ hasText: 'Kurs B' });

        await expect(listedPayment.getByText(amountLabel)).toBeVisible();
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

test('a linked payment is highlighted and saving it preserves another payment draft', async ({
    context,
    page,
    baseURL,
}) => {
    await authenticateMockUser(context, baseURL!, 'MANAGER');
    await page.setViewportSize({ width: 390, height: 700 });
    const payments = Array.from({ length: 8 }, (_, index) => ({
        ...existingPayment,
        id: `row-${index}`,
        method: 'cash',
        dueDate: '2026-10-31',
    }));
    const payload = {
        payments,
        summary,
        paymentPlans: [
            {
                id: paymentPlanId,
                courseId: 'course-1',
                courseName: 'Kurs B',
                currency: 'PLN',
            },
        ],
    };
    const writes: Array<{ id: string; method: string }> = [];

    await page.route(`**/api/students/${studentUserId}`, (route) =>
        route.fulfill({
            json: {
                success: true,
                data: {
                    id: 'profile',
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
        `**/api/students/${studentUserId}/payments/*`,
        async (route) => {
            const id = new URL(route.request().url()).pathname
                .split('/')
                .pop()!;
            const patch = route.request().postDataJSON();
            const payment = payments.find((row) => row.id === id);

            expect(route.request().method()).toBe('PATCH');
            expect(payment).toBeDefined();
            writes.push({ id, method: patch.method });
            Object.assign(payment!, patch);
            await route.fulfill({ json: { success: true, data: payload } });
        },
    );
    await page.goto(
        `/menedzer/kursanci/${studentUserId}?tab=payments&paymentId=row-7`,
    );
    const first = page.locator('#payment-row-0');
    const linked = page.locator('#payment-row-7');
    const method = { name: 'Metoda płatności', exact: true };
    const save = { name: 'Zapisz', exact: true };

    await expect(linked).toBeInViewport();
    await expect(linked).toHaveClass(/ring-2/);
    await expect(first).not.toHaveClass(/ring-2/);
    await first.getByRole('textbox', method).fill('draft first');
    await linked.getByRole('textbox', method).fill('draft linked');
    await linked.getByRole('button', save).click();
    await expect.poll(() => writes.length).toBe(1);
    await expect(first.getByRole('button', save)).toBeEnabled();
    await expect(first.getByRole('textbox', method)).toHaveValue('draft first');
    await first.getByRole('button', save).click();
    await expect
        .poll(() => writes)
        .toEqual([
            { id: 'row-7', method: 'draft linked' },
            { id: 'row-0', method: 'draft first' },
        ]);
});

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

test('two tabs distinguish an already paid installment and show the same balance', async ({
    context,
    page,
    baseURL,
}) => {
    await authenticateMockUser(context, baseURL!, 'MANAGER');
    const other = await context.newPage();

    await other.setViewportSize({ width: 414, height: 900 });
    let paid = false;
    const payload = () => ({
        payments: [{ ...existingPayment, status: paid ? 'PAID' : 'UNPAID' }],
        paymentPlans: [],
        summary: paid
            ? { ...summary, paidAmount: '100.00', unpaidAmount: '0.00' }
            : summary,
    });
    const path = `**/api/students/${studentUserId}`;

    await context.route(path, (route) =>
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
    await context.route(`${path}/payments`, (route) =>
        route.fulfill({ json: { success: true, data: payload() } }),
    );
    await context.route(
        `${path}/payments/existing-payment/mark-paid`,
        (route) => {
            const alreadyPaid = paid;

            paid = true;

            return route.fulfill({
                json: { success: true, data: { ...payload(), alreadyPaid } },
            });
        },
    );
    const tabs = [page, other];

    await Promise.all(
        tabs.map(async (tab) => {
            await tab.goto(`/menedzer/kursanci/${studentUserId}?tab=payments`);
            await expect(
                tab.getByRole('button', { name: 'Opłacona' }),
            ).toBeVisible();
        }),
    );

    for (const [index, tab] of tabs.entries()) {
        await tab.getByRole('button', { name: 'Opłacona' }).click();
        await expect(
            tab
                .getByText(
                    index
                        ? 'Rata była już opłacona'
                        : 'Oznaczono ratę jako opłaconą',
                    { exact: true },
                )
                .first(),
        ).toBeVisible();
        await expect(tab.getByRole('button', { name: 'Cofnij' })).toBeVisible();
        await expect(
            tab.getByText('Do zapłaty', { exact: true }).locator('..'),
        ).toHaveText(/^Do zapłaty\s*0\s*zł$/);
        await tab.reload();
        await expect(tab.getByRole('button', { name: 'Cofnij' })).toBeVisible();
        await expect(
            tab.getByText('Do zapłaty', { exact: true }).locator('..'),
        ).toHaveText(/^Do zapłaty\s*0\s*zł$/);
    }
});

for (const width of [390, 1366]) {
    test(`OSK-100 validates payment amounts before POST at ${width}`, async ({
        context,
        page,
        baseURL,
    }) => {
        await page.setViewportSize({ width, height: 900 });
        await authenticateMockUser(context, baseURL!, 'MANAGER');
        const path = `**/api/students/${studentUserId}`;
        const posted: string[] = [];

        await page.route(path, (route) =>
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
        await page.route(`${path}/payments`, (route) => {
            if (route.request().method() === 'POST')
                posted.push(route.request().postDataJSON().amount);

            return route.fulfill({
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
            });
        });
        await page.goto(`/menedzer/kursanci/${studentUserId}?tab=payments`);
        const amount = page.getByPlaceholder('Kwota', { exact: true });
        const form = page.locator('form').filter({ has: amount });
        const submit = form.getByRole('button', { name: 'Dodaj' });
        const dueDate = form.getByLabel('Termin płatności');
        const method = form.getByRole('combobox', {
            name: 'Metoda płatności',
        });

        await dueDate.click();
        await page.getByRole('button', { name: 'Dzisiaj' }).click();
        const date = await dueDate.innerText();

        await method.click();
        await page.getByRole('option', { name: 'Przelew' }).click();

        for (const input of ['', '0', '-9', '1,0,1', 'abc', '0.001']) {
            await amount.fill(input);
            await amount.blur();
            await expect(amount).toHaveAttribute('aria-invalid', 'true');
            await amount.press('Enter');
            await expect(amount).toHaveAttribute('aria-invalid', 'true');
            await expect(amount).toHaveAccessibleDescription(/kwot/i);
            await expect(submit).toBeDisabled();
            await submit.click({ force: true });
            expect(posted).toEqual([]);
        }

        await amount.fill('0,01');
        await expect(form.getByRole('alert')).toHaveCount(0);
        await expect(dueDate).toHaveText(date);
        await expect(method).toContainText('Przelew');
        await expect(
            form.getByRole('combobox', { name: 'Plan płatności' }),
        ).toContainText('Kurs B');

        for (const value of ['0,01', '125,45', '1.10', '125']) {
            await amount.fill(value);
            await submit.click();
            await expect(amount).toHaveValue('');
            await expect(form.getByRole('alert')).toHaveCount(0);
        }

        expect(posted).toEqual(['0.01', '125.45', '1.10', '125']);
    });
}
