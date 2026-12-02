<script setup lang="ts">
import type { HTMLAttributes } from 'vue';
import { PanelLeft } from '@lucide/vue';
import { cn } from '@/lib/utils';
import { Button } from '@/components/shadcn/button';
import { useSidebar } from './utils';

const props = defineProps<{
    class?: HTMLAttributes['class'];
}>();

const { isMobile, open, openMobile, toggleSidebar } = useSidebar();
</script>

<template>
    <Button
        data-sidebar="trigger"
        data-slot="sidebar-trigger"
        variant="ghost"
        size="icon"
        :class="cn('h-7 w-7', props.class)"
        :aria-expanded="isMobile ? openMobile : open"
        @click="toggleSidebar"
    >
        <PanelLeft />
        <span class="sr-only">Otwórz lub zamknij panel boczny</span>
    </Button>
</template>
