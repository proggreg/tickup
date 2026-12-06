<script setup lang="ts">
const props = withDefaults(
    defineProps<{
        title: string;
        icon: string;
        /** Theme colour name, e.g. 'error', 'primary', 'success'. */
        color?: string;
        /** Hidden when 0. */
        count?: number;
        /** Darken the accent towards the text colour (used for primary). */
        deep?: boolean;
    }>(),
    { color: 'primary', count: 0, deep: false },
);

const accent = computed(() =>
    props.deep
        ? `color-mix(in srgb, rgb(var(--v-theme-${props.color})) 78%, rgb(var(--v-theme-on-surface)))`
        : `rgb(var(--v-theme-${props.color}))`,
);
</script>

<template>
    <section
        class="col-card"
        :style="{ '--col-accent': accent }"
        :aria-label="title"
    >
        <div class="col-header">
            <div class="icon-tile-sm">
                <v-icon :size="16">
                    {{ icon }}
                </v-icon>
            </div>
            <h2 class="col-title">
                {{ title }}
            </h2>
            <span
                v-if="count"
                class="count-pill"
                data-testid="column-count"
            >
                {{ count }}
            </span>
        </div>
        <v-divider />
        <slot name="top" />
        <div class="col-body">
            <slot />
        </div>
    </section>
</template>

<style scoped>
.col-card {
    flex: 1 1 300px;
    min-width: 0;
    background: rgb(var(--v-theme-surface));
    border: 1px solid rgba(var(--v-theme-secondary), 0.16);
    border-radius: 18px;
    box-shadow:
        0 1px 2px rgba(var(--v-theme-on-surface), 0.04),
        0 8px 28px rgba(var(--v-theme-on-surface), 0.06);
    display: flex;
    flex-direction: column;
    overflow: hidden;
    scroll-margin-top: 16px;
}

.col-header {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 15px 18px 13px;
}

.icon-tile-sm {
    width: 28px;
    height: 28px;
    border-radius: 8px;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    color: var(--col-accent);
    background: color-mix(in srgb, var(--col-accent) 10%, rgb(var(--v-theme-surface)));
}

.col-title {
    margin: 0;
    font-family: 'Manrope', sans-serif;
    font-weight: 700;
    font-size: 15.5px;
    color: rgb(var(--v-theme-on-surface));
}

.count-pill {
    margin-left: auto;
    font-size: 12px;
    font-weight: 700;
    padding: 2px 9px;
    border-radius: 10px;
    color: var(--col-accent);
    background: color-mix(in srgb, var(--col-accent) 10%, rgb(var(--v-theme-surface)));
}

.col-body {
    flex: 1;
    overflow-y: auto;
    padding: 8px;
    max-height: 430px;
}
</style>
