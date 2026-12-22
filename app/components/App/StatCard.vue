<script setup lang="ts">
const props = withDefaults(
    defineProps<{
        value: number | string;
        label: string;
        icon: string;
        /** Theme colour name, e.g. 'error', 'primary', 'success', 'secondary'. */
        color?: string;
        /** Darken the accent towards the text colour (used for the primary card). */
        deep?: boolean;
        /** Makes the whole card a link, e.g. '/search' or { hash: '#overdue' }. */
        to?: string | { hash: string };
    }>(),
    { color: 'primary', deep: false },
);

const accent = computed(() =>
    props.deep
        ? `color-mix(in srgb, rgb(var(--v-theme-${props.color})) 78%, rgb(var(--v-theme-on-surface)))`
        : `rgb(var(--v-theme-${props.color}))`,
);

const NuxtLink = resolveComponent('NuxtLink');
</script>

<template>
    <component
        :is="to ? NuxtLink : 'div'"
        :to="to"
        class="stat-card"
        :class="{ 'stat-card--link': to }"
        data-testid="stat-card"
        :style="{ '--stat-accent': accent }"
    >
        <div class="stat-bar" />
        <div class="icon-tile">
            <v-icon :size="22">
                {{ icon }}
            </v-icon>
        </div>
        <div>
            <div
                class="stat-value"
                data-testid="stat-value"
            >
                {{ value }}
            </div>
            <div class="stat-label">
                {{ label }}
            </div>
        </div>
    </component>
</template>

<style scoped>
.stat-card {
    flex: 1;
    background: rgb(var(--v-theme-surface));
    border: 1px solid rgba(var(--v-theme-secondary), 0.16);
    border-radius: 16px;
    box-shadow:
        0 1px 2px rgba(var(--v-theme-on-surface), 0.04),
        0 8px 28px rgba(var(--v-theme-on-surface), 0.06);
    padding: 18px 20px;
    display: flex;
    align-items: center;
    gap: 14px;
    position: relative;
    overflow: hidden;
}

.stat-card--link {
    text-decoration: none;
    transition:
        transform 0.12s,
        box-shadow 0.12s;
}

.stat-card--link:hover {
    transform: translateY(-1px);
    box-shadow:
        0 1px 2px rgba(var(--v-theme-on-surface), 0.06),
        0 12px 32px rgba(var(--v-theme-on-surface), 0.1);
}

.stat-card--link:focus-visible {
    outline: 2px solid rgb(var(--v-theme-primary));
    outline-offset: 2px;
}

.stat-bar {
    position: absolute;
    left: 0;
    top: 0;
    bottom: 0;
    width: 4px;
    background: var(--stat-accent);
}

.icon-tile {
    width: 46px;
    height: 46px;
    border-radius: 12px;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    color: var(--stat-accent);
    background: color-mix(in srgb, var(--stat-accent) 10%, rgb(var(--v-theme-surface)));
    border: 1px solid color-mix(in srgb, var(--stat-accent) 20%, rgb(var(--v-theme-surface)));
}

.stat-value {
    font-family: 'Manrope', sans-serif;
    font-weight: 800;
    font-size: 32px;
    line-height: 1;
    color: rgb(var(--v-theme-on-surface));
    letter-spacing: -0.02em;
}

.stat-label {
    font-size: 12.5px;
    font-weight: 600;
    color: rgb(var(--v-theme-secondary));
    margin-top: 2px;
}
</style>
