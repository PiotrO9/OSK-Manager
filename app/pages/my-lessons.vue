<script setup lang="ts">
import { appPaths } from '~~/shared/routing/appPaths';
import { Plus, Star } from '@lucide/vue';
import InstructorPracticeNoteDialog from '~/components/instructor/InstructorPracticeNoteDialog.vue';
import StudentLessonRatingsDialog from '~/components/student/lesson-ratings/StudentLessonRatingsDialog.vue';

definePageMeta({
    layout: 'app-shell',
    middleware: ['student-or-instructor'],
});

usePageMeta({
    title: () => 'Moje lekcje',
    description: () => 'Terminarz zaplanowanych lekcji i wydarzen.',
});

const myLessons = useMyLessonsPage();
</script>

<template>
    <div class="flex flex-col gap-6">
        <PageHeader
            title="Moje lekcje"
            :description="myLessons.pageDescription.value"
        >
            <template #actions>
                <div
                    class="flex w-full flex-wrap items-center gap-2 sm:w-auto sm:justify-end"
                >
                    <UiButton
                        v-if="myLessons.isInstructor.value"
                        variant="outline"
                        as-child
                    >
                        <NuxtLink :to="appPaths.myMonthlyReport()"
                            >Rozliczenie miesiąca</NuxtLink
                        >
                    </UiButton>
                    <UiButton
                        v-if="myLessons.isStudent.value"
                        type="button"
                        variant="outline"
                        class="h-10"
                        @click="myLessons.openRatingsDialog()"
                    >
                        <Star class="size-4" aria-hidden="true" />
                        Pokaż oceny
                    </UiButton>
                    <UiButton
                        v-if="myLessons.isStudent.value"
                        as-child
                        class="h-10 shadow-sm shadow-sky-200/60"
                    >
                        <NuxtLink :to="appPaths.bookLesson()">
                            <Plus class="size-4" aria-hidden="true" />
                            Dodaj jazdę
                        </NuxtLink>
                    </UiButton>
                </div>
            </template>
        </PageHeader>

        <MyLessonsSchedulePanel
            v-model:schedule-view="myLessons.scheduleView.value"
            v-model:week-start="myLessons.weekStart.value"
            :now="myLessons.now.value"
            :cancelling-lesson-id="myLessons.cancellingLessonId.value"
            :error-message="myLessons.errorMessage.value"
            :is-loading="myLessons.isLoading.value"
            :is-student="myLessons.isStudent.value"
            :items="myLessons.items.value"
            :saving-event-id="myLessons.savingEventId.value"
            @lesson-selected="myLessons.handleRatingLessonSelected"
            @lesson-details-requested="myLessons.handleLessonDetailsRequested"
            @next-week="myLessons.handleNextWeek"
            @previous-week="myLessons.handlePrevWeek"
            @today="myLessons.handleToday"
            @request-cancel-lesson="myLessons.handleCancelLessonRequested"
            @event-status-change="myLessons.handleEventStatusChange"
        />

        <StudentLessonRatingsDialog
            v-if="myLessons.isStudent.value"
            v-model:open="myLessons.isRatingsDialogOpen.value"
            :items="myLessons.items.value"
            :selected-lesson-id="myLessons.selectedRatingLessonId.value"
            :is-refreshing="myLessons.isRatingRefreshing.value"
            :is-submitting="myLessons.isRatingSubmitting.value"
            :error-message="myLessons.ratingErrorMessage.value"
            @select="myLessons.handleRatingLessonSelected"
            @submit="myLessons.handleRatingSubmit"
        />

        <StudentCancelLessonDialog
            v-model:open="myLessons.isCancelDialogOpen.value"
            :can-confirm="myLessons.canConfirmCancellation.value"
            :deadline-message="myLessons.pendingCancellationMessage.value"
            :is-cancelling="myLessons.isCancelling.value"
            :pending-cancel-lesson-label="
                myLessons.pendingCancelLessonLabel.value
            "
            @cancel="myLessons.clearPendingCancelLesson"
            @confirm="myLessons.handleConfirmCancelLesson"
        />
        <InstructorPracticeNoteDialog
            v-if="
                myLessons.isInstructor.value &&
                myLessons.selectedLessonDetails.value
            "
            :lesson="myLessons.selectedLessonDetails.value"
            @close="myLessons.closeLessonDetails"
        />
        <StudentLessonDetailsDialog
            v-if="myLessons.isStudent.value"
            :now="myLessons.now.value"
            :lesson="myLessons.selectedLessonDetails.value"
            @close="myLessons.closeLessonDetails"
            @cancel="myLessons.handleLessonDetailsCancelRequested"
            @rate="myLessons.handleLessonDetailsRateRequested"
        />
    </div>
</template>
