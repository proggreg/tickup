import { serverSupabaseServiceRole } from '#supabase/server';
import type { Database } from '~/types/database.types';
import { generateMcpToken } from '../../../utils/mcpTokens';
import { requireBrowserUser } from '../../../utils/requireBrowserUser';

const MAX_NAME_LENGTH = 100;
const MAX_EXPIRY_DAYS = 365;

export default defineEventHandler(async (event) => {
    const user = await requireBrowserUser(event);

    const body = await readBody<{ name?: unknown; expiresInDays?: unknown }>(event);
    const name = typeof body?.name === 'string' ? body.name.trim() : '';
    if (!name || name.length > MAX_NAME_LENGTH) {
        throw createError({
            statusCode: 400,
            message: `name is required (max ${MAX_NAME_LENGTH} characters)`,
        });
    }

    let expiresAt: string | null = null;
    if (body?.expiresInDays !== undefined && body.expiresInDays !== null) {
        const days = Number(body.expiresInDays);
        if (!Number.isInteger(days) || days < 1 || days > MAX_EXPIRY_DAYS) {
            throw createError({
                statusCode: 400,
                message: `expiresInDays must be an integer between 1 and ${MAX_EXPIRY_DAYS}`,
            });
        }
        expiresAt = new Date(Date.now() + days * 86_400_000).toISOString();
    }

    const { token, hash, prefix } = generateMcpToken();
    // Writes use the service role: RLS deliberately has no INSERT policy (see migration).
    const supabase = serverSupabaseServiceRole<Database>(event);
    const { data, error } = await supabase
        .from('mcp_tokens')
        .insert({ user_id: user.sub, name, token_hash: hash, prefix, expires_at: expiresAt })
        .select('id, name, prefix, created_at, expires_at')
        .single();

    if (error || !data) {
        throw createError({ statusCode: 500, message: 'Failed to create token' });
    }

    // The plaintext token is returned only here; it is never stored or shown again.
    return {
        id: data.id,
        name: data.name,
        prefix: data.prefix,
        createdAt: data.created_at,
        expiresAt: data.expires_at,
        token,
    };
});
