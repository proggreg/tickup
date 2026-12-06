import { defineEventHandler, getHeader, getQuery, readRawBody } from 'h3';
import { serverSupabaseServiceRole } from '#supabase/server';
import type { Database } from '~~/types/database.types';
import { processGithubWebhook } from './events';

export default defineEventHandler(async (event) => {
    const { userId } = getQuery(event);

    return await processGithubWebhook({
        secret: useRuntimeConfig(event).private.github.webhookSecret,
        rawBody: (await readRawBody(event, 'utf8')) ?? '',
        signature: getHeader(event, 'x-hub-signature-256'),
        githubEvent: getHeader(event, 'x-github-event'),
        userId,
        getSupabase: () => serverSupabaseServiceRole<Database>(event),
    });
});
