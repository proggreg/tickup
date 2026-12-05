<script setup lang="ts">
interface McpToken {
    id: number;
    name: string;
    prefix: string;
    createdAt: string;
    lastUsedAt: string | null;
    expiresAt: string | null;
}

const { notify } = useNotification();

const tokens = ref<McpToken[]>([]);
const loading = ref(false);
const creating = ref(false);
const newName = ref('');
const newExpiry = ref<number | null>(90);
const createdToken = ref<string | null>(null);

const expiryOptions = [
    { title: '30 days', value: 30 },
    { title: '90 days', value: 90 },
    { title: '1 year', value: 365 },
    { title: 'No expiry', value: null },
];

const mcpConfigSnippet = computed(
    () => `"Authorization": "Bearer \${TICKUP_MCP_TOKEN}"`,
);

function formatDate(value: string | null) {
    return value ? new Date(value).toLocaleDateString() : 'Never';
}

async function loadTokens() {
    loading.value = true;
    try {
        tokens.value = await $fetch<McpToken[]>('/api/settings/tokens');
    }
    catch {
        notify('Failed to load access tokens');
    }
    finally {
        loading.value = false;
    }
}

async function createToken() {
    if (!newName.value.trim()) return;
    creating.value = true;
    try {
        const result = await $fetch<McpToken & { token: string }>('/api/settings/tokens', {
            method: 'POST',
            body: { name: newName.value, expiresInDays: newExpiry.value },
        });
        createdToken.value = result.token;
        newName.value = '';
        await loadTokens();
    }
    catch {
        notify('Failed to create access token');
    }
    finally {
        creating.value = false;
    }
}

async function copyToken() {
    if (!createdToken.value) return;
    await navigator.clipboard.writeText(createdToken.value);
    notify('Token copied');
}

async function revokeToken(token: McpToken) {
    try {
        await $fetch(`/api/settings/tokens/${token.id}`, { method: 'DELETE' });
        tokens.value = tokens.value.filter(t => t.id !== token.id);
        notify(`Revoked "${token.name}"`);
    }
    catch {
        notify('Failed to revoke access token');
    }
}

onMounted(loadTokens);
</script>

<template>
    <v-card
        variant="outlined"
        class="pa-4"
    >
        <p class="text-body-2 text-medium-emphasis mb-4">
            Personal access tokens let MCP clients that can't sign in through a browser, such as
            Claude Code cloud sessions, use the Tickup MCP server. Store a token as
            <code>TICKUP_MCP_TOKEN</code> and send it as <code>{{ mcpConfigSnippet }}</code>.
        </p>

        <v-row dense>
            <v-col
                cols="12"
                md="6"
            >
                <v-text-field
                    v-model="newName"
                    data-testid="token-name-input"
                    label="Token name"
                    placeholder="e.g. Claude cloud sessions"
                    maxlength="100"
                    @keyup.enter="createToken"
                />
            </v-col>
            <v-col
                cols="12"
                md="3"
            >
                <v-select
                    v-model="newExpiry"
                    :items="expiryOptions"
                    label="Expires"
                    variant="outlined"
                    density="compact"
                />
            </v-col>
            <v-col
                cols="12"
                md="3"
            >
                <v-btn
                    data-testid="create-token-button"
                    color="primary"
                    variant="flat"
                    block
                    :loading="creating"
                    :disabled="!newName.trim()"
                    @click="createToken"
                >
                    Create token
                </v-btn>
            </v-col>
        </v-row>

        <v-alert
            v-if="createdToken"
            type="success"
            variant="tonal"
            closable
            class="mb-4"
            title="Copy your new token now"
            @click:close="createdToken = null"
        >
            <p class="text-body-2 mb-2">
                It won't be shown again.
            </p>
            <v-text-field
                :model-value="createdToken"
                data-testid="created-token"
                readonly
                hide-details
                append-inner-icon="mdi-content-copy"
                @click:append-inner="copyToken"
            />
        </v-alert>

        <v-progress-linear
            v-if="loading"
            indeterminate
        />

        <v-list
            v-else-if="tokens.length"
            density="compact"
        >
            <v-list-item
                v-for="token in tokens"
                :key="token.id"
                :title="token.name"
                prepend-icon="mdi-key-outline"
            >
                <v-list-item-subtitle>
                    {{ token.prefix }}… · Created {{ formatDate(token.createdAt) }} · Last used
                    {{ formatDate(token.lastUsedAt) }} · Expires
                    {{ formatDate(token.expiresAt) }}
                </v-list-item-subtitle>
                <template #append>
                    <v-btn
                        color="error"
                        size="small"
                        :data-testid="`revoke-token-${token.id}`"
                        @click="revokeToken(token)"
                    >
                        Revoke
                    </v-btn>
                </template>
            </v-list-item>
        </v-list>

        <p
            v-else
            class="text-body-2 text-medium-emphasis"
        >
            No active tokens.
        </p>
    </v-card>
</template>
