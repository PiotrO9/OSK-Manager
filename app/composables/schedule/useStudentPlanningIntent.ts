import { appPaths } from '~~/shared/routing/appPaths';
import type { StudentCourseBookingTarget } from '~/types/lessons/lessonBooking';

export interface PlanningIntent extends StudentCourseBookingTarget {
    schoolId: string;
    studentProfileId: string;
    studentName: string;
    courseName: string;
    category: string;
}

export function useStudentPlanningIntent() {
    const intent = useState<PlanningIntent | null>(
        'student-planning-intent',
        () => null,
    );
    const returning = useState<PlanningIntent | null>(
        'student-planning-return',
        () => null,
    );

    async function startPlanning(target: PlanningIntent) {
        returning.value = null;
        intent.value = target;

        try {
            const failure = await navigateTo(appPaths.managerSchedule());

            if (failure) intent.value = null;
        } catch (error) {
            intent.value = null;
            throw error;
        }
    }

    async function finishPlanning() {
        const target = intent.value;

        if (!target) return;

        returning.value = target;
        await navigateTo(appPaths.managerStudent(target.studentUserId));
    }

    function takeReturningCourse(studentUserId: string) {
        const target = returning.value;

        returning.value = null;

        return target?.studentUserId === studentUserId ? target.courseId : null;
    }

    return { intent, startPlanning, finishPlanning, takeReturningCourse };
}
