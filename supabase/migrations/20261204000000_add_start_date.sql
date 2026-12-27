-- When work on a task begins. Nullable, like due_date.
-- Versioned before 20261205000000 (mcp_tokens, on an unmerged branch) so that
-- `supabase db push` can still apply that one afterwards.
ALTER TABLE "public"."Todos" ADD COLUMN start_date timestamptz;
