<script setup lang="ts">
import { appPaths } from '~~/shared/routing/appPaths';
import { ArrowUpRight, Pencil, Trash2 } from '@lucide/vue';
import AppUserIdentity from '~/components/app/AppUserIdentity.vue';
import ManagerCourseCategoryBadge from './ManagerCourseCategoryBadge.vue';
import {
    formatCourseKindLabel,
    type CourseListItem,
} from '~/types/courses/course';
import {
    formatInstructorCell,
    getCourseInstructorInitials,
} from '~/utils/courses/managerCoursesList';
defineProps<{ courses: CourseListItem[]; activeSchoolId: string }>();
const emit = defineEmits<{ requestDelete: [course: CourseListItem] }>();
</script>
<template>
    <table class="hidden w-full table-fixed text-left text-sm @3xl:table">
        <caption class="sr-only">
            Kursy: kategoria, typ, liczba godzin i instruktor.
        </caption>
        <thead
            class="border-border bg-muted/30 text-muted-foreground border-b text-xs"
        >
            <tr>
                <th scope="col" class="w-[26%] px-5 py-3 font-medium">Kurs</th>
                <th scope="col" class="w-[10%] px-3 py-3 font-medium">
                    Kategoria
                </th>
                <th scope="col" class="w-[17%] px-3 py-3 font-medium">Typ</th>
                <th scope="col" class="w-[8%] px-3 py-3 text-right font-medium">
                    Godziny
                </th>
                <th scope="col" class="w-[27%] px-3 py-3 font-medium">
                    Instruktor
                </th>
                <th scope="col" class="w-[12%] py-3 pr-5 pl-1 text-right">
                    <span class="sr-only">Akcje</span>
                </th>
            </tr>
        </thead>
        <tbody class="divide-border divide-y">
            <tr
                v-for="course in courses"
                :key="course.id"
                class="hover:bg-muted/30 focus-within:bg-muted/30 transition-colors"
            >
                <th scope="row" class="px-5 py-4 text-left font-normal">
                    <NuxtLink
                        :to="{
                            path: appPaths.managerCourse(course.id),
                        }"
                        class="text-foreground hover:text-primary dark:hover:text-primary-300 focus-visible:ring-ring block rounded-sm font-semibold wrap-anywhere underline-offset-4 outline-none hover:underline focus-visible:ring-2"
                        >{{ course.name }}</NuxtLink
                    >
                </th>
                <td class="px-3 py-4">
                    <ManagerCourseCategoryBadge
                        :category="course.category"
                        :course-type="course.courseType"
                    />
                </td>
                <td class="px-3 py-4">
                    <StatusBadge
                        :label="formatCourseKindLabel(course.type)"
                        :tone="
                            course.type === 'PRACTICAL'
                                ? 'info'
                                : course.type === 'THEORY_GROUP'
                                  ? 'warning'
                                  : 'success'
                        "
                        subtle
                    />
                </td>
                <td class="px-3 py-4 text-right font-medium tabular-nums">
                    {{ course.totalHours }}
                    <span class="text-muted-foreground font-normal">h</span>
                </td>
                <td class="px-3 py-3">
                    <AppUserIdentity
                        v-if="course.instructor"
                        :avatar-src="course.instructor.avatarUrl"
                        :initials="getCourseInstructorInitials(course)"
                        subtitle="Instruktor OSK"
                        :avatar-size="36"
                    >
                        <template #name>
                            <NuxtLink
                                v-if="course.instructor.profileId"
                                :to="{
                                    path: appPaths.managerInstructor(
                                        course.instructor.profileId,
                                    ),
                                }"
                                target="_blank"
                                rel="noopener noreferrer"
                                class="text-foreground hover:text-primary dark:hover:text-primary-300 focus-visible:ring-ring block rounded-sm font-semibold wrap-anywhere underline-offset-4 outline-none hover:underline focus-visible:ring-2"
                                :aria-label="`Otwórz szczegóły instruktora ${course.instructor.name}`"
                                >{{ course.instructor.name }}</NuxtLink
                            >
                            <span v-else>{{ course.instructor.name }}</span>
                        </template>
                    </AppUserIdentity>
                    <span
                        v-else
                        class="text-muted-foreground text-sm wrap-anywhere"
                        >{{ formatInstructorCell(course) }}</span
                    >
                </td>
                <td class="py-4 pr-5 pl-1">
                    <div class="flex items-center justify-end">
                        <UiTooltip
                            ><UiTooltipTrigger as-child>
                                <UiButton
                                    as-child
                                    variant="ghost"
                                    size="icon"
                                    class="size-9"
                                >
                                    <NuxtLink
                                        :to="
                                            appPaths.managerCourseEdit(
                                                course.id,
                                            )
                                        "
                                        :aria-label="`Edytuj kurs: ${course.name}`"
                                    >
                                        <Pencil
                                            class="size-4"
                                            aria-hidden="true"
                                        />
                                    </NuxtLink>
                                </UiButton> </UiTooltipTrigger
                            ><UiTooltipContent
                                >Edytuj kurs</UiTooltipContent
                            ></UiTooltip
                        >
                        <UiTooltip
                            ><UiTooltipTrigger as-child>
                                <UiButton
                                    as-child
                                    variant="ghost"
                                    size="icon"
                                    class="size-9"
                                >
                                    <NuxtLink
                                        :to="{
                                            path: appPaths.managerCourse(
                                                course.id,
                                            ),
                                        }"
                                        :aria-label="`Szczegóły kursu: ${course.name}`"
                                        ><ArrowUpRight
                                            class="size-4"
                                            aria-hidden="true"
                                    /></NuxtLink>
                                </UiButton> </UiTooltipTrigger
                            ><UiTooltipContent
                                >Szczegóły kursu</UiTooltipContent
                            ></UiTooltip
                        >
                        <UiTooltip
                            ><UiTooltipTrigger as-child>
                                <UiButton
                                    variant="ghost"
                                    size="icon"
                                    class="text-destructive hover:text-destructive size-9"
                                    :aria-label="`Usuń kurs: ${course.name}`"
                                    @click="emit('requestDelete', course)"
                                >
                                    <Trash2 class="size-4" aria-hidden="true" />
                                </UiButton> </UiTooltipTrigger
                            ><UiTooltipContent
                                >Usuń kurs</UiTooltipContent
                            ></UiTooltip
                        >
                    </div>
                </td>
            </tr>
        </tbody>
    </table>
</template>
