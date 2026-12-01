<script setup lang="ts">
import { appPaths } from '~~/shared/routing/appPaths';
import InstructorMonthlyReportView from '~/components/instructor/monthly-report/InstructorMonthlyReportView.vue';

definePageMeta({ layout: 'app-shell', middleware: ['manager'] });
usePageMeta({ title: () => 'Rozliczenie miesiąca' });
const route = useRoute();
const instructorId = computed(() => String(route.params.id));
</script>

<template>
    <InstructorMonthlyReportView
        :key="instructorId"
        :instructor-id="instructorId"
        :back-to="appPaths.managerInstructor(instructorId)"
        back-label="Profil instruktora"
    />
</template>
