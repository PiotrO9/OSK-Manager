import { expect, test } from '@playwright/test';
import { authenticateMockUser } from '../../support/mockAuth';

const instructorId = '123e4567-e89b-12d3-a456-426614174001';
const eventId = '123e4567-e89b-12d3-a456-426614174099';
const times = {
    startTime: '2026-12-07T08:00:00Z',
    endTime: '2026-12-07T09:00:00Z',
};
const envelope = (data: unknown) => ({ json: { success: true, data } });

test.beforeEach(async ({ page, context, baseURL }) => {
    await authenticateMockUser(context, baseURL!, 'MANAGER');
    await page.route(`**/api/instructors/${instructorId}`, (route) =>
        route.fulfill(
            envelope({
                id: instructorId,
                schoolId: 'school',
                firstName: 'Anna',
                lastName: 'Nowak',
            }),
        ),
    );
});
test('uses the calendar fallback for an unnamed student and initials for the instructor', async ({
    page,
}) => {
    await page.route('**/api/schedule?*', (route) =>
        route.fulfill(
            envelope({
                items: [
                    {
                        ...times,
                        id: 'lesson',
                        kind: 'lesson',
                        type: 'PRACTICE',
                        status: 'SCHEDULED',
                        student: {
                            id: 'student',
                            firstName: ' ',
                            lastName: '',
                        },
                        instructor: {
                            id: instructorId,
                            firstName: ' anna ',
                            lastName: ' nowak ',
                        },
                    },
                ],
            }),
        ),
    );
    await page.goto(
        `/menedzer/instruktorzy/${instructorId}/terminarz?week=2026-12-07`,
    );
    await page.locator('html[data-app-ready=true]').waitFor();
    await page.getByRole('tab', { name: 'Lista', exact: true }).click();
    const table = page.getByRole('table');

    await expect(table.getByText('AN', { exact: true })).toBeVisible();
    await expect(table.getByText('?', { exact: true })).toBeVisible();
});
test('uses K for a theory participant without a name', async ({ page }) => {
    const courseId = 'course';
    const student = {
        id: 'student',
        userId: 'user',
        firstName: '',
        lastName: ' ',
        email: 'student@example.test',
    };

    await page.route(`**/api/events/${eventId}`, (route) =>
        route.fulfill(
            envelope({
                event: {
                    ...times,
                    id: eventId,
                    instructorId,
                    type: 'THEORY',
                    status: 'ACTIVE',
                    courseId,
                    capacity: 5,
                    studentUserIds: [],
                    students: [],
                },
            }),
        ),
    );
    await page.route(`**/api/events/${eventId}/students`, (route) =>
        route.fulfill(envelope([])),
    );
    await page.route(`**/api/events/${eventId}/eligible-students*`, (route) =>
        route.fulfill(
            envelope({
                courseId,
                capacity: { limit: 5, remaining: 5, used: 0 },
                students: [student],
            }),
        ),
    );
    await page.goto(`/menedzer/wydarzenia/${eventId}/edytuj`);
    const list = page.getByRole('list', {
        name: 'Kursanci kursu — zaznacz uczestników wydarzenia',
    });

    await expect(list.getByText('K', { exact: true })).toBeVisible();
});
