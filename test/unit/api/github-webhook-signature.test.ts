import { createHmac } from 'node:crypto';
import { describe, it, expect } from 'vitest';
import { verifyGithubSignature } from '../../../server/utils/githubWebhookSignature';
import { processGithubWebhook } from '../../../server/api/github/webhook/events';

const SECRET = 'test-webhook-secret';
const sign = (body: string, secret = SECRET) =>
    `sha256=${createHmac('sha256', secret).update(body).digest('hex')}`;

describe('verifyGithubSignature', () => {
    const body = JSON.stringify({ ref: 'refs/heads/main' });

    it('accepts a signature made with the secret', () => {
        expect(verifyGithubSignature(SECRET, body, sign(body))).toBe(true);
    });

    it('rejects a missing signature', () => {
        expect(verifyGithubSignature(SECRET, body, undefined)).toBe(false);
        expect(verifyGithubSignature(SECRET, body, null)).toBe(false);
        expect(verifyGithubSignature(SECRET, body, '')).toBe(false);
    });

    it('rejects a signature made with another secret', () => {
        expect(verifyGithubSignature(SECRET, body, sign(body, 'wrong-secret'))).toBe(false);
    });

    it('rejects a signature for a different body', () => {
        expect(verifyGithubSignature(SECRET, `${body} `, sign(body))).toBe(false);
    });

    it('rejects malformed signatures without throwing', () => {
        expect(verifyGithubSignature(SECRET, body, 'sha256=abc')).toBe(false);
        expect(verifyGithubSignature(SECRET, body, sign(body).replace('sha256=', 'sha1='))).toBe(
            false,
        );
        expect(verifyGithubSignature(SECRET, body, 'not-a-signature')).toBe(false);
    });

    it('rejects everything when no secret is configured', () => {
        expect(verifyGithubSignature(undefined, body, sign(body, ''))).toBe(false);
        expect(verifyGithubSignature('', body, sign(body, ''))).toBe(false);
    });
});

/** A Supabase client that records whether it was used at all. */
function trackingSupabase() {
    const tables: string[] = [];
    const builder: Record<string, unknown> = {};
    for (const method of ['select', 'update', 'in', 'eq']) builder[method] = () => builder;
    builder.then = (resolve: (value: unknown) => void) =>
        resolve({ data: [{ id: 'user-1', github_webhook_subscriptions: null }], error: null });
    return {
        tables,
        client: {
            from(table: string) {
                tables.push(table);
                return builder;
            },
        },
    };
}

describe('processGithubWebhook', () => {
    const payload = JSON.stringify({
        ref: 'refs/heads/feature/x',
        repository: { full_name: 'proggreg/tickup' },
    });
    const request = (overrides: Partial<Parameters<typeof processGithubWebhook>[0]> = {}) => {
        const supabase = trackingSupabase();
        const result = processGithubWebhook({
            secret: SECRET,
            rawBody: payload,
            signature: sign(payload),
            githubEvent: 'push',
            userId: 'user-1',
            getSupabase: async () => supabase.client,
            ...overrides,
        });
        return { result, supabase };
    };

    it('processes a correctly signed event', async () => {
        const { result, supabase } = request();

        await expect(result).resolves.toMatchObject({ status: 'success' });
        expect(supabase.tables).toContain('Todos');
    });

    it('rejects an unsigned event with 401 and makes no database calls', async () => {
        const { result, supabase } = request({ signature: undefined });

        await expect(result).rejects.toMatchObject({ statusCode: 401 });
        expect(supabase.tables).toEqual([]);
    });

    it('rejects a forged signature with 401 and makes no database calls', async () => {
        const { result, supabase } = request({ signature: sign(payload, 'attacker-secret') });

        await expect(result).rejects.toMatchObject({ statusCode: 401 });
        expect(supabase.tables).toEqual([]);
    });

    it('rejects every event with 500 when no secret is configured', async () => {
        const { result, supabase } = request({ secret: undefined, signature: sign(payload, '') });

        await expect(result).rejects.toMatchObject({ statusCode: 500 });
        expect(supabase.tables).toEqual([]);
    });

    it('rejects a signed but unparseable body with 400', async () => {
        const rawBody = 'not json';
        const { result, supabase } = request({ rawBody, signature: sign(rawBody) });

        await expect(result).rejects.toMatchObject({ statusCode: 400 });
        expect(supabase.tables).toEqual([]);
    });
});
