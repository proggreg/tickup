<script setup lang="ts">
const { modelValue, testid } = defineProps<{
    modelValue: string | null | undefined;
    testid: string;
}>();
const emit = defineEmits<{ 'update:modelValue': [value: string | null] }>();

const { options, loadUsedTypes, rememberType } = useTaskTypes();

const open = ref(false);
const newType = ref('');
const current = computed(() => findTaskType(modelValue));

watch(open, (isOpen) => {
    if (isOpen) loadUsedTypes();
    else newType.value = '';
});

function select(value: string | null) {
    emit('update:modelValue', value);
    open.value = false;
}

async function create() {
    const value = normaliseTaskType(newType.value);
    if (!value) return;
    // Wait for the user's custom types so an existing one is matched, not duplicated.
    await loadUsedTypes();
    // Typing the name of an existing type selects it instead of making a duplicate.
    const existing = options.value.find((t) => t.value.toLowerCase() === value.toLowerCase());
    if (!existing) rememberType(value);
    select(existing?.value ?? value);
}
</script>

<template>
    <v-menu v-model="open" :close-on-content-click="false">
        <template #activator="{ props }">
            <v-btn
                v-bind="props"
                :prepend-icon="current?.icon ?? 'mdi-tag-outline'"
                :color="current?.color ?? 'grey'"
                size="small"
                variant="text"
                density="compact"
                class="text-none"
                :data-testid="testid"
                :aria-label="`Type: ${current?.label ?? 'None'}`"
            >
                {{ current?.label ?? 'None' }}
            </v-btn>
        </template>
        <v-card min-width="220">
            <v-list density="compact">
                <v-list-item
                    v-for="t in options"
                    :key="t.value"
                    :active="current?.value === t.value"
                    :data-testid="`${testid}-option`"
                    :data-type="t.value"
                    @click="select(t.value)"
                >
                    <template #prepend>
                        <v-icon :color="t.color">
                            {{ t.icon }}
                        </v-icon>
                    </template>
                    <v-list-item-title>{{ t.label }}</v-list-item-title>
                </v-list-item>
                <v-list-item :data-testid="`${testid}-none`" @click="select(null)">
                    <template #prepend>
                        <v-icon color="grey" icon="mdi-close" />
                    </template>
                    <v-list-item-title>None</v-list-item-title>
                </v-list-item>
            </v-list>
            <v-divider />
            <div class="pa-2">
                <v-text-field
                    v-model="newType"
                    placeholder="Create a type"
                    :maxlength="MAX_TASK_TYPE_LENGTH"
                    prepend-inner-icon="mdi-plus"
                    hide-details
                    :data-testid="`${testid}-new`"
                    @keydown.enter.prevent="create"
                />
            </div>
        </v-card>
    </v-menu>
</template>
