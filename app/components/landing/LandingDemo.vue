<script setup lang="ts">
import {
    School,
    UserRound,
    Car,
    CalendarDays,
    ChevronDown,
    Check,
} from '@lucide/vue';
const roles = [
    {
        label: 'Szkoła',
        icon: School,
        title: 'Grafik szkoły',
        detail: 'Szkoła udostępnia godzinę jazdy u Anny.',
    },
    {
        label: 'Kursant',
        icon: UserRound,
        title: 'Rezerwacja jazdy',
        detail: 'Jan wybiera wolny termin u Anny.',
    },
    {
        label: 'Instruktor',
        icon: Car,
        title: 'Plan instruktora',
        detail: 'Anna widzi nową jazdę z Janem w swoim planie.',
    },
] as const;
const selectedRole = ref(0);
const confirmed = ref(false);
</script>
<template>
    <section id="prezentacja" aria-labelledby="demo-title">
        <h2 id="demo-title">Od wolnej godziny do zaplanowanej jazdy</h2>
        <div class="steps">
            <template v-for="(role, index) in roles" :key="role.label">
                <button
                    type="button"
                    class="role"
                    :aria-expanded="selectedRole === index"
                    :aria-controls="'step-' + index"
                    @click="selectedRole = index"
                >
                    <component :is="role.icon" />{{ role.label
                    }}<ChevronDown class="indicator" />
                </button>
                <div
                    v-show="selectedRole === index"
                    :id="'step-' + index"
                    class="preview"
                >
                    <h3>{{ role.title }}</h3>
                    <p>{{ role.detail }}</p>
                    <div class="date">
                        <CalendarDays /> Wtorek, 10 czerwca · Anna Kowalska
                    </div>
                    <div
                        v-for="time in [
                            '09:00–10:00',
                            '10:00–11:00',
                            '11:00–12:00',
                        ]"
                        :key="time"
                        class="slot"
                        :class="{ highlight: time === '10:00–11:00' }"
                    >
                        {{ time }}
                        <span v-if="time !== '10:00–11:00'"><Car /> Jazda</span>
                        <span v-else-if="index === 0"
                            ><CalendarDays /> Wolny termin</span
                        >
                        <span v-else-if="index === 2"
                            ><Car /> Jazda · Jan Nowak</span
                        >
                        <UiButton
                            v-else-if="!confirmed"
                            class="book"
                            type="button"
                            @click="confirmed = true"
                            >Wybierz termin</UiButton
                        >
                        <span v-else role="status"
                            ><Check /> Zarezerwowano</span
                        >
                    </div>
                </div>
            </template>
        </div>
    </section>
</template>
<style scoped>
section {
    max-width: 1230px;
    width: 96%;
    margin: auto;
    border-radius: 1.6rem;
    padding: clamp(2rem, 3.2vw, 3rem) 4%;
    background: linear-gradient(
        120deg,
        var(--wash),
        color-mix(in srgb, var(--color-primary-100) 65%, var(--paper))
    );
}
.steps {
    display: grid;
    grid-template-columns: 25% 1fr;
    column-gap: 8%;
    row-gap: 1rem;
    align-items: center;
    grid-template-rows: 1fr auto 1fr;
}
.role,
.preview,
.date,
.slot,
.slot span {
    border-radius: 0.6rem;
    background: var(--paper);
    border: 1px solid var(--line);
}
.role,
.date,
.slot,
.slot span {
    display: flex;
    align-items: center;
    gap: 0.7em;
}
.role {
    font-size: clamp(1.05rem, 2vw, 1.5rem);
    font-weight: 850;
    padding: 0.85em 1em;
    cursor: pointer;
}
.role:first-child {
    align-self: end;
}
.role:nth-of-type(3) {
    align-self: start;
}
.role:hover {
    border-color: var(--blue);
}
.role[aria-expanded='true'],
.book {
    background: var(--blue);
    color: var(--paper);
}
.indicator {
    display: none;
}
.preview {
    grid-area: 1/2/4/3;
    position: relative;
    padding: 1.6em 2em;
    font-size: clamp(1rem, 1.5vw, 1.2rem);
    border-radius: 1rem;
    box-shadow: 0 10px 24px var(--color-primary-100);
}
.preview:before {
    content: '';
    position: absolute;
    left: -6%;
    height: 80%;
    border-left: 1px solid var(--line);
}
h3 {
    font-size: 1.65em;
    font-weight: 900;
    letter-spacing: -0.035em;
}
.date {
    margin: 1em 0 0.55em;
    padding: 0.6em;
}
.slot {
    padding: 0.32em 0.6em;
    margin-top: 0.25em;
    font-weight: 700;
}
.slot span,
.book {
    flex: 1;
    padding: 0.35em 0.6em;
}
.slot span {
    background: var(--color-secondary-100);
    border: 0;
}
.highlight,
.highlight span {
    color: var(--color-primary-700);
    border-color: var(--blue);
    background: var(--wash);
}
.highlight span {
    background: var(--color-primary-100);
}
svg {
    width: 1.2em;
    flex: none;
}
@media (max-width: 800px) {
    .steps {
        display: flex;
        flex-direction: column;
        align-items: stretch;
        gap: 0.6rem;
    }
    .role {
        width: 100%;
    }
    .indicator {
        display: block;
        margin-left: auto;
    }
    .role[aria-expanded='true'] .indicator {
        transform: rotate(180deg);
    }
    .preview {
        padding: 1em 0.65em;
        font-size: clamp(0.8rem, 3.7vw, 1rem);
    }
    .preview:before {
        display: none;
    }
    .slot {
        gap: 0.4em;
    }
    .slot span {
        gap: 0.35em;
    }
    .book {
        font-size: inherit;
        min-height: 44px;
    }
}
</style>
