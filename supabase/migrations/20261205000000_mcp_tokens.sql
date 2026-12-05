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
    revoked_at timestamptz,
    CONSTRAINT mcp_tokens_name_length CHECK (char_length(name) BETWEEN 1 AND 100),
    CONSTRAINT mcp_tokens_expiry_after_creation CHECK (expires_at IS NULL OR expires_at > created_at)
);

CREATE INDEX IF NOT EXISTS mcp_tokens_user_id_idx ON "public"."mcp_tokens" (user_id);

ALTER TABLE "public"."mcp_tokens" ENABLE ROW LEVEL SECURITY;

-- Users can only read their own tokens. Creating and revoking go through the
-- API routes, which authenticate the user and then write with the service role.
-- There are deliberately no INSERT/UPDATE/DELETE policies: otherwise any user
-- JWT (e.g. a stolen 1-hour token) could insert a permanent token with a chosen
-- hash, or un-revoke one, directly through PostgREST.
CREATE POLICY "mcp_tokens_select_own" ON "public"."mcp_tokens"
    FOR SELECT USING (auth.uid() = user_id);

REVOKE INSERT, UPDATE, DELETE ON "public"."mcp_tokens" FROM anon, authenticated;
