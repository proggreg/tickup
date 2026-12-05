-- Personal access tokens for MCP clients that can't complete the OAuth flow
-- (e.g. Claude Code cloud sessions). Only a SHA-256 hash of each token is stored.
CREATE TABLE IF NOT EXISTS "public"."mcp_tokens" (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
    name text NOT NULL,
    token_hash text NOT NULL UNIQUE,
    prefix text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    last_used_at timestamptz,
    expires_at timestamptz,
    revoked_at timestamptz
);

CREATE INDEX IF NOT EXISTS mcp_tokens_user_id_idx ON "public"."mcp_tokens" (user_id);

ALTER TABLE "public"."mcp_tokens" ENABLE ROW LEVEL SECURITY;

-- Users can see, create and revoke only their own tokens.
-- Token lookup by hash during MCP auth uses the service role, which bypasses RLS.
CREATE POLICY "mcp_tokens_select_own" ON "public"."mcp_tokens"
    FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "mcp_tokens_insert_own" ON "public"."mcp_tokens"
    FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "mcp_tokens_update_own" ON "public"."mcp_tokens"
    FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
