<script setup lang="ts">
// SPIKE (#7782): minimal echo app to verify MCP Apps wiring. Replaced in #7785/#7786.
import { z } from 'zod';

defineMcpApp({
    title: 'Today\'s tasks',
    description: 'SPIKE: echo app for Today\'s tasks.',
    inputSchema: {
        timezone: z.string().optional().describe('IANA timezone, e.g. Europe/London'),
    },
    handler: async ({ timezone }) => ({
        structuredContent: { timezone: timezone ?? 'UTC', echoedAt: new Date().toISOString() },
    }),
});

const { data, loading, hostContext } = useMcpApp<{ timezone: string; echoedAt: string }>();
</script>

<template>
    <main>
        <p v-if="loading">
            Loading…
        </p>
        <pre v-else>{{ data }}</pre>
        <small>theme: {{ hostContext?.theme ?? 'unknown' }}</small>
    </main>
</template>
