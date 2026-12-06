import { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * Whether a GitHub webhook delivery was signed with our webhook secret.
 * GitHub sends `X-Hub-Signature-256: sha256=<hex HMAC-SHA256 of the raw body>`.
 * Returns false when no secret is configured, so an unconfigured server accepts nothing.
 */
export function verifyGithubSignature(
    secret: string | undefined,
    rawBody: string,
    signature: string | null | undefined,
): boolean {
    if (!secret || !signature?.startsWith('sha256=')) return false;

    const expected = Buffer.from(
        `sha256=${createHmac('sha256', secret).update(rawBody).digest('hex')}`,
    );
    const received = Buffer.from(signature);

    // timingSafeEqual throws on different lengths; a length mismatch is simply a bad signature.
    return expected.length === received.length && timingSafeEqual(expected, received);
}
