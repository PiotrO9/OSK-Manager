<script setup lang="ts">
import {
    CalendarDays,
    ChevronLeft,
    ChevronRight,
    ChevronDown,
    Car,
    UserRound,
    Check,
    Menu,
} from '@lucide/vue';
</script>
<template>
    <div
        class="scene"
        role="img"
        aria-label="Przykładowy grafik szkoły AutoStart. Kursant rezerwuje wolny termin u Anny we wtorek od 10:00 do 11:00."
    >
        <div class="grid-view">
            <div class="toolbar">
                <span
                    ><ChevronLeft /><CalendarDays /> Wtorek, 10 czerwca
                    <ChevronRight /></span
                ><span>OSK AutoStart <ChevronDown /></span>
            </div>
            <table>
                <thead>
                    <tr>
                        <th>Godzina</th>
                        <th><UserRound /> Anna</th>
                        <th><UserRound /> Michał</th>
                    </tr>
                </thead>
                <tbody>
                    <tr v-for="hour in [8, 9, 10, 11, 12, 13]" :key="hour">
                        <td>
                            {{ String(hour).padStart(2, '0') }}:00–{{
                                String(hour + 1).padStart(2, '0')
                            }}:00
                        </td>
                        <td>
                            <span v-if="hour === 10" class="free"
                                ><CalendarDays /> Wolny termin</span
                            ><span v-else-if="hour === 8 || hour === 11"
                                ><Car /> Jazda</span
                            >
                        </td>
                        <td>
                            <span v-if="hour === 9 || hour === 12"
                                ><Car /> Jazda</span
                            >
                        </td>
                    </tr>
                </tbody>
            </table>
        </div>
        <div class="phone">
            <div>
                <img src="/favicon.svg" alt="" /> OSK Manager
                <Menu style="margin-left: auto" />
            </div>
            <strong><Check /> Jazda<br />zarezerwowana</strong>
            <p><CalendarDays /> Wtorek · 10:00–11:00</p>
            <p><UserRound /> Anna Kowalska</p>
        </div>
    </div>
</template>
<style scoped>
.scene {
    position: relative;
    container-type: inline-size;
    aspect-ratio: 1.42;
    line-height: 1.2;
    font-weight: 650;
}
.scene:before,
.scene:after {
    content: '';
    position: absolute;
    inset: 5% -1% 0 -7%;
    border-radius: 50%;
    transform: skewY(-16deg);
    background: linear-gradient(
        115deg,
        transparent 5%,
        var(--color-primary-100),
        var(--wash)
    );
    z-index: -2;
}
.scene:after {
    background: none;
    inset: 12% 5% 7% 0;
    border: 0.6cqw dashed var(--paper);
    z-index: -1;
}
.grid-view,
.phone {
    position: absolute;
    background: linear-gradient(120deg, var(--paper), var(--wash));
    border: 1px solid var(--line);
    border-radius: 2.6cqw;
    padding: 2.3cqw;
    box-shadow: 0 2cqw 4cqw
        color-mix(in srgb, var(--color-primary-800) 18%, transparent);
    font-size: 2.55cqw;
}
.grid-view {
    width: 96%;
    top: 3%;
}
.toolbar,
.toolbar span,
td span,
.phone div,
.phone p,
strong {
    display: flex;
    align-items: center;
    gap: 1.6cqw;
}
.toolbar {
    justify-content: space-between;
    margin-bottom: 2cqw;
}
.toolbar span,
td span {
    border: 1px solid var(--line);
    border-radius: 1cqw;
    padding: 1.2cqw;
}
table {
    width: 100%;
    text-align: left;
    border-collapse: collapse;
}
th,
td {
    border: 1px solid var(--line);
    padding: 0.45cqw;
    width: 38%;
    height: 6cqw;
}
th,
td:first-child {
    padding-left: 1.3cqw;
}
td:first-child {
    white-space: nowrap;
    width: 24%;
    padding-right: 1cqw;
}
td span {
    background: var(--color-primary-100);
    border: 0;
    padding: 0.85cqw 2cqw;
}
.free {
    outline: 1px solid var(--blue);
    background: var(--wash);
    color: var(--color-primary-700);
    font-weight: 850;
}
svg,
img {
    width: 3.3cqw;
    height: 3.3cqw;
    display: inline;
    vertical-align: middle;
}
.phone {
    bottom: 0;
    right: 0;
    width: 44%;
    font-size: 3cqw;
    background: var(--paper);
    padding: 3cqw;
}
.phone div {
    font-weight: 900;
    font-size: 2.3cqw;
    border-bottom: 1px solid var(--line);
    padding-bottom: 2cqw;
}
strong {
    font-weight: 900;
    font-size: 3.65cqw;
    line-height: 1.04;
    margin: 2.6cqw 0;
}
strong svg {
    width: 8cqw;
    height: 8cqw;
    padding: 1.4cqw;
    color: var(--color-success-700);
    background: var(--color-success-100);
    border-radius: 50%;
}
.phone p {
    margin-top: 2cqw;
}
</style>
