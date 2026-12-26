<script setup lang="ts">
import { FileText, Check, ChevronLeft, ChevronRight } from '@lucide/vue';
const features = [
    {
        label: 'Kartoteka kursanta',
        title: 'Sprawdź, ile jazd zostało',
        copy: 'Miej pod ręką postęp kursu i zaplanuj kolejne jazdy.',
    },
    {
        label: 'Zmiana terminu',
        title: 'Znajdź nowy termin',
        copy: 'Szybko przełóż jazdę i dopasuj grafik.',
    },
    {
        label: 'Flota szkoły',
        title: 'Dopilnuj ważności OC',
        copy: 'Kontroluj terminy OC i badań technicznych pojazdów.',
    },
];
</script>
<template>
    <section>
        <h2>Twój dzień poza grafikiem</h2>
        <div class="features">
            <article v-for="(feature, index) in features" :key="feature.label">
                <div class="sample" aria-hidden="true">
                    <b><ChevronLeft />{{ feature.label }}<ChevronRight /></b>
                    <template v-if="index === 0">
                        <p>Jan Nowak · Kurs kat. B</p>
                        <div class="gauge">
                            <strong>28 h</strong>do zaplanowania
                        </div>
                    </template>
                    <template v-else-if="index === 1">
                        <p>Czerwiec 2025</p>
                        <div class="week">
                            <span
                                v-for="(day, i) in [
                                    'Pn',
                                    'Wt',
                                    'Śr',
                                    'Cz',
                                    'Pt',
                                    'So',
                                    'Nd',
                                ]"
                                :key="day"
                                >{{ day }}<em>{{ 9 + i }}</em></span
                            >
                        </div>
                        <div class="times">
                            <span>10:00–11:00</span><span>11:00–12:00</span>
                        </div>
                    </template>
                    <template v-else>
                        <div
                            v-for="doc in [
                                { name: 'OC', date: '15.09.2025' },
                                {
                                    name: 'Badanie techniczne',
                                    date: '20.10.2025',
                                },
                            ]"
                            :key="doc.name"
                            class="document"
                        >
                            <FileText />
                            <div>
                                <strong>{{ doc.name }}</strong
                                >Ważne do {{ doc.date }}
                            </div>
                            <Check />
                        </div>
                    </template>
                </div>
                <h3>{{ feature.title }}</h3>
                <p>{{ feature.copy }}</p>
            </article>
        </div>
    </section>
</template>
<style scoped>
section {
    width: min(94%, 1200px);
    margin: clamp(2rem, 4vw, 4rem) auto;
}
.features {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 1.6%;
}
article,
.sample,
.document,
.times span {
    border: 1px solid var(--line);
    border-radius: 0.8rem;
}
article {
    padding: 1.2em;
    font-size: clamp(1rem, 1.65vw, 1.28rem);
    container-type: inline-size;
}
.sample {
    height: 74cqw;
    font-size: 5cqw;
    background: linear-gradient(var(--paper), var(--wash));
    padding: 3cqw;
    text-align: center;
    font-weight: 650;
}
b,
.document,
.week,
.times {
    display: flex;
    align-items: center;
    justify-content: space-between;
}
b {
    padding-bottom: 2cqw;
    border-bottom: 1px solid var(--line);
    font-weight: 850;
}
svg {
    width: 7cqw;
    height: 7cqw;
}
.sample p,
.week {
    margin-top: 4cqw;
}
.gauge {
    width: 72cqw;
    height: 36cqw;
    margin: 6cqw auto 0;
    padding-top: 12cqw;
    border-radius: 36cqw 36cqw 0 0;
    background:
        radial-gradient(
            circle at center bottom,
            var(--wash) 57%,
            transparent 58%
        ),
        conic-gradient(
            from 270deg at center bottom,
            var(--blue) 0 46.67%,
            var(--line) 46.67%
        );
}
strong {
    display: block;
    font-weight: 900;
}
.gauge strong {
    font-size: 11cqw;
    line-height: 1.1;
}
em {
    display: block;
    font-style: normal;
    padding: 1.5cqw;
    border-radius: 2cqw;
}
.week span:nth-child(2) em {
    background: var(--blue);
    color: var(--paper);
}
.times {
    margin-top: 4cqw;
}
.times span {
    padding: 1.8cqw;
    font-size: 4.7cqw;
    width: 49%;
    border-radius: 2cqw;
}
.times span:first-child {
    color: var(--color-primary-700);
    border-color: var(--blue);
}
.document {
    padding: 3cqw;
    margin-top: 3cqw;
    text-align: left;
    background: var(--paper);
    font-size: 4.6cqw;
    gap: 3cqw;
}
.document svg:last-child {
    margin-left: auto;
    background: var(--color-success-100);
    color: var(--color-success-700);
    border-radius: 50%;
    padding: 1cqw;
}
h3 {
    font-weight: 900;
    font-size: 1.33em;
    letter-spacing: -0.04em;
    margin: 0.55em 0 0.2em;
}
@media (max-width: 800px) {
    .features {
        grid-template-columns: 100%;
        gap: 1rem;
        max-width: 400px;
        margin: auto;
    }
    article {
        font-size: 1.12rem;
    }
}
</style>
