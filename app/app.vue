<script setup lang="ts">
const config = useRuntimeConfig();
const event = useRequestEvent();
const error = useError();
const {
    show: showNotification,
    message: notificationMessage,
    link: notificationLink,
} = useNotification();

useShortcutKeys();

const showErrorToast = computed(() => !!error.value);
const errorMessage = computed(() => {
    if (!error.value) return '';
    console.error(error.value);

    // Handle Nuxt error object structure
    if (error.value && typeof error.value === 'object') {
        if ('statusMessage' in error.value) {
            return String(error.value.statusMessage);
        }
        if ('message' in error.value) {
            return String(error.value.message);
        }
    }

    return error.value instanceof Error ? error.value.message : String(error.value);
});

function dismissError() {
    clearError();
}

if (
    import.meta.server &&
    config.public.VERCEL_ENV === 'production' &&
    event?.headers.get('host') &&
    !event?.headers.get('host')?.includes('tickup.gregfield.dev')
) {
    navigateTo('https://tickup.gregfield.dev/login', { external: true });
}
</script>

<template>
    <div>
        <NuxtPwaManifest />
        <v-snackbar v-model="showErrorToast" color="error" location="top" timeout="5000">
            {{ errorMessage }}
            <template #actions>
                <v-btn variant="text" @click="dismissError"> Close </v-btn>
            </template>
        </v-snackbar>
        <v-snackbar v-model="showNotification" location="bottom right" timeout="2000">
            {{ notificationMessage }}
            <template v-if="notificationLink" #actions>
                <v-btn variant="text" :to="notificationLink"> View </v-btn>
            </template>
        </v-snackbar>
        <TodoDialog />
        <NuxtLayout :name="useAppLayout()">
            <NuxtPage />
        </NuxtLayout>
    </div>
</template>

<style>
:root {
    /* Aliases of the Vuetify theme (config/vuetify.ts) — change colours there, not here. */
    --color-background: rgb(var(--v-theme-background));
    --color-surface-lowest: rgb(var(--v-theme-surface));
    --color-surface-low: rgb(var(--v-theme-surface-light));
    --color-primary: rgb(var(--v-theme-primary));
    --color-primary-container: rgb(var(--v-theme-primary-container));
    --color-on-primary-container: rgb(var(--v-theme-on-primary-container));
    --color-tertiary: rgb(var(--v-theme-error));
}

* {
    scrollbar-width: none;
}

*::-webkit-scrollbar {
    display: none;
}

.layout-enter-active,
.layout-leave-active {
    transition: all 0.4s;
}

.layout-enter-from,
.layout-leave-to {
    filter: grayscale(1);
}
</style>
