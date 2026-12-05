// server/middleware/supabase.ts
import { mcpSupabaseClient } from '../mcp/utils/auth';

// Only API routes read event.context.supabase. Skipping pages, assets and /mcp
// avoids token lookups on unrelated requests and lets the MCP handler return its
// own 401 (with WWW-Authenticate) for a bad personal access token.
export default defineEventHandler(async (event) => {
    if (!getRequestURL(event).pathname.startsWith('/api/')) return;
    event.context.supabase = await mcpSupabaseClient(event);
});
