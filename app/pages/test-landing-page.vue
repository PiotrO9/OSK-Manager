<script setup lang="ts">
import { ArrowRight } from '@lucide/vue';
import { appPaths } from '~~/shared/routing/appPaths';
import LandingSchedule from '~/components/landing/LandingSchedule.vue';
import LandingDemo from '~/components/landing/LandingDemo.vue';
import LandingFeatures from '~/components/landing/LandingFeatures.vue';

definePageMeta({ layout: false });
useHead({ htmlAttrs: { lang: 'pl' } });
usePageMeta({
    title: () => 'Program dla szkół jazdy',
    description: () =>
        'Udostępniaj terminy kursantom i planuj pracę instruktorów w OSK Manager.',
});
useSeoMeta({ robots: 'noindex, nofollow' });
</script>

<template>
    <div class="landing" lang="pl">
        <header>
            <nav class="bar" aria-label="Nawigacja strony">
                <span class="brand"
                    ><img src="/favicon.svg" width="36" height="36" alt="" />
                    OSK Manager</span
                >
                <a class="how" href="#prezentacja">Jak to działa</a>
                <NuxtLink class="login" :to="appPaths.login()"
                    >Zaloguj się</NuxtLink
                >
            </nav>
        </header>
        <main>
            <section class="hero">
                <div class="copy">
                    <p class="intro">Program dla szkół jazdy</p>
                    <h1>
                        Mniej telefonów.
                        <span
                            >Więcej czasu<br />
                            na jazdę.</span
                        >
                    </h1>
                    <p>
                        Kursant wybiera wolny termin, instruktor widzi jazdę w
                        swoim planie, a Ty masz cały grafik pod kontrolą.
                    </p>
                    <a class="cta" href="#prezentacja"
                        >Zobacz, jak działa OSK Manager
                        <ArrowRight aria-hidden="true"
                    /></a>
                </div>
                <LandingSchedule />
            </section>
            <LandingDemo />
            <LandingFeatures />
        </main>
        <footer class="bar">
            <span class="brand"
                ><img src="/favicon.svg" width="32" height="32" alt="" /> OSK
                Manager</span
            >
            <NuxtLink class="login" :to="appPaths.login()"
                >Zaloguj się</NuxtLink
            >
        </footer>
    </div>
</template>

<style scoped>
.landing {
    --blue: var(--color-primary-600);
    --paper: var(--palette-light-text);
    --line: color-mix(
        in srgb,
        var(--color-primary-300) 38%,
        var(--color-secondary-200)
    );
    --wash: var(--color-primary-50);
    --ink: color-mix(
        in srgb,
        var(--palette-dark-text) 52%,
        var(--color-primary-950)
    );
    color-scheme: light;
    color: var(--ink);
    background: var(--paper);
    font:
        500 1rem/1.35 Satoshi,
        sans-serif;
}
header {
    border-bottom: 1px solid var(--line);
}
footer {
    border-top: 1px solid var(--line);
}
.bar,
.hero {
    width: min(92%, 1180px);
    margin: auto;
    display: flex;
    align-items: center;
    justify-content: space-between;
}
.bar {
    padding-block: 1rem;
    font-weight: 750;
    font-size: 1.15rem;
}
.brand,
.login,
.cta {
    display: inline-flex;
    align-items: center;
    gap: 0.65rem;
}
.brand {
    font-size: clamp(1.2rem, 2.7vw, 2rem);
    font-weight: 900;
    letter-spacing: -0.045em;
}
.how {
    margin-right: 6%;
}
.how:hover {
    color: var(--blue);
}
.login {
    color: var(--color-primary-700);
    border: 1.5px solid var(--blue);
    border-radius: 0.6rem;
    padding: 0.54em 1.15em;
}
.login:hover {
    background: var(--wash);
}
.hero {
    display: grid;
    grid-template-columns: 43% 55%;
    padding-block: clamp(3rem, 5vw, 5rem);
    isolation: isolate;
}
.copy {
    font-size: clamp(1.1rem, 2.05vw, 1.58rem);
    text-wrap: pretty;
}
.intro {
    border-left: 4px solid var(--blue);
    line-height: 1.05;
    padding-left: 0.65em;
    font-weight: 750;
}
h1 {
    font-size: clamp(2rem, 5.04vw, 4.05rem);
    font-weight: 900;
    letter-spacing: -0.052em;
    line-height: 1.06;
    margin: 0.47em 0;
}
h1 span {
    display: block;
    color: var(--blue);
}
.cta {
    margin-top: 1.6em;
    background: var(--blue);
    color: var(--paper);
    padding: 0.8em 1.1em;
    border-radius: 0.7rem;
    font-size: clamp(1rem, 1.88vw, 1.35rem);
    font-weight: 800;
    gap: 1em;
}
.cta:hover {
    background: var(--color-primary-700);
}
.landing :deep(h2) {
    font-size: clamp(1.85rem, 4vw, 3.2rem);
    font-weight: 900;
    line-height: 1.1;
    letter-spacing: -0.045em;
    text-align: center;
    text-wrap: balance;
    margin-bottom: 0.8em;
}
.landing :deep(a:focus-visible),
.landing :deep(button:focus-visible) {
    outline: 3px solid var(--color-primary-800);
    outline-offset: 4px;
}
@media (max-width: 800px) {
    .bar {
        font-size: 0.95rem;
    }
    .brand img {
        width: 1.65rem;
    }
    .brand {
        gap: 0.4rem;
    }
    .how {
        display: none;
    }
    .hero {
        grid-template-columns: 100%;
        width: min(90%, 560px);
        gap: 2rem;
        padding-block: 2.5rem;
    }
    h1 {
        font-size: clamp(2rem, 10.6vw, 3.7rem);
    }
    .cta {
        width: 100%;
        justify-content: space-between;
        gap: 0.3em;
        padding-inline: 0.85em;
    }
    .login {
        padding: 0.65em 0.8em;
    }
}
</style>
