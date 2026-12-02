<script setup lang="ts">
import { BriefcaseBusiness, CarFront, GraduationCap } from '@lucide/vue';
import type { DemoMockLoginRole } from '~/composables/auth/useLoginPage';

defineProps<{
    disabled: boolean;
    selectedRole?: DemoMockLoginRole;
}>();
const emit = defineEmits<{ select: [role: DemoMockLoginRole] }>();

const demoRoles = [
    {
        role: 'manager',
        label: 'Manager',
        accountLabel: 'managera',
        icon: BriefcaseBusiness,
    },
    {
        role: 'student',
        label: 'Kursant',
        accountLabel: 'kursanta',
        icon: GraduationCap,
    },
    {
        role: 'instructor',
        label: 'Instruktor',
        accountLabel: 'instruktora',
        icon: CarFront,
    },
] as const;
</script>

<template>
    <section
        class="demo-section"
        aria-label="Demo: szybkie uzupełnianie formularza logowania"
    >
        <div class="demo-divider" aria-hidden="true" />
        <div class="demo-heading">
            <h2 class="demo-title">Sprawdź, jak to działa</h2>
            <span class="demo-badge">DEMO</span>
        </div>
        <p class="demo-description">
            Wybierz rolę, a uzupełnimy dane logowania.
        </p>
        <div class="demo-roles">
            <button
                v-for="item in demoRoles"
                :key="item.role"
                class="demo-role"
                type="button"
                :aria-label="`Demo: wstaw dane konta ${item.accountLabel} w formularz`"
                :disabled="disabled"
                :aria-pressed="selectedRole === item.role"
                @click="emit('select', item.role)"
            >
                <component :is="item.icon" :size="19" aria-hidden="true" />
                <span>{{ item.label }}</span>
            </button>
        </div>
    </section>
</template>

<style scoped>
.demo-divider {
    margin: 29px 0 24px;
    height: 1px;
    background: var(--login-border);
}
.demo-heading {
    display: flex;
    align-items: center;
    gap: 9px;
}
.demo-title {
    font-size: 13px;
    font-weight: 800;
}
.demo-badge {
    padding: 3px 6px;
    border: 1px solid var(--login-border);
    border-radius: 4px;
    background: var(--login-soft);
    color: var(--login-muted);
    font-size: 8px;
    font-weight: 800;
    letter-spacing: 0.5px;
}
.demo-description {
    margin-top: 6px;
    color: var(--login-muted);
    font-size: 12px;
    line-height: 1.65;
}
.demo-roles {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 10px;
    margin-top: 16px;
}
.demo-role {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 8px;
    min-height: 75px;
    padding: 12px 4px;
    border: 1px solid var(--login-border);
    border-radius: 8px;
    background: var(--login-surface);
    color: var(--login-muted);
    font-size: 12px;
    font-weight: 700;
    cursor: pointer;
    transition:
        border-color 0.18s,
        background 0.18s,
        color 0.18s;
}
.demo-role:hover {
    border-color: var(--login-accent);
    background: var(--login-accent-soft);
    color: var(--login-accent);
}
.demo-role[aria-pressed='true'] {
    border-color: var(--primary);
    background: var(--accent);
    color: var(--primary);
    box-shadow: inset 0 0 0 1px var(--primary);
}
.demo-role:disabled {
    opacity: 0.5;
    cursor: wait;
}
.demo-role:focus-visible {
    outline: 2px solid var(--login-accent);
    outline-offset: 3px;
}
@media (prefers-reduced-motion: reduce) {
    .demo-role {
        transition: none;
    }
}
</style>
