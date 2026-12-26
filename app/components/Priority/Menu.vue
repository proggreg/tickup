<script setup lang="ts">
const {
    modelValue,
    testid,
    itemTestid,
    showLabel = false,
} = defineProps<{
    modelValue: string | null | undefined;
    testid: string;
    itemTestid: (key: PriorityOption['key']) => string;
    /** Show the priority name next to the flag (e.g. as a property chip). */
    showLabel?: boolean;
}>();
const emit = defineEmits<{ 'update:modelValue': [value: string] }>();

const current = computed(() => findPriority(modelValue));
</script>

<template>
    <v-menu>
        <template #activator="{ props }">
            <v-btn
                v-if="showLabel"
                v-bind="props"
                :prepend-icon="current.icon"
                :color="current.key === 'none' ? undefined : current.color"
                size="small"
                variant="text"
                density="compact"
                class="text-none"
                :data-testid="testid"
                :aria-label="`Priority: ${current.label}`"
            >
                {{ current.key === 'none' ? 'Priority' : current.label }}
            </v-btn>
            <v-btn
                v-else
                v-bind="props"
                :icon="current.icon"
                :color="current.color"
                size="small"
                variant="text"
                density="compact"
                :data-testid="testid"
                :aria-label="`Priority: ${current.label}`"
            />
        </template>
        <v-list density="compact">
            <v-list-item
                v-for="p in PRIORITIES"
                :key="p.key"
                :data-testid="itemTestid(p.key)"
                @click="emit('update:modelValue', p.value)"
            >
                <template #prepend>
                    <v-icon :color="p.color">
                        {{ p.icon }}
                    </v-icon>
                </template>
                <v-list-item-title>{{ p.label }}</v-list-item-title>
            </v-list-item>
        </v-list>
    </v-menu>
</template>
