<script setup lang="ts">
import { appPaths } from '~~/shared/routing/appPaths';
import InstructorMonthlyReportView from '~/components/instructor/monthly-report/InstructorMonthlyReportView.vue';

definePageMeta({ layout: 'app-shell', middleware: ['instructor'] });
usePageMeta({ title: () => 'Rozliczenie miesiąca' });
</script>

<template>
    <InstructorMonthlyReportView
        instructor-id="me"
        :back-to="appPaths.myLessons()"
        back-label="Moje lekcje"
    />
</template>
