const DARK_TEXT = '#1b1f23';
const LIGHT_TEXT = '#ffffff';

function luminance(hex: string): number | null {
    const match = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim());
    if (!match) return null;
    const digits =
        match[1]!.length === 3
            ? match[1]!
                  .split('')
                  .map((c) => c + c)
                  .join('')
            : match[1]!;
    const [r, g, b] = [0, 2, 4].map((i) => {
        const c = parseInt(digits.slice(i, i + 2), 16) / 255;
        return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

/**
 * The text colour (white or near-black) with the higher contrast on a solid
 * background of `hex`. Status colours are user-chosen, so a pill can't assume
 * white text reads on it. Non-hex input falls back to white.
 */
export function readableTextOn(hex: string): string {
    const l = luminance(hex);
    if (l === null) return LIGHT_TEXT;
    const darkL = luminance(DARK_TEXT)!;
    const onWhite = 1.05 / (l + 0.05);
    const onDark = (l + 0.05) / (darkL + 0.05);
    return onDark > onWhite ? DARK_TEXT : LIGHT_TEXT;
}

/** MDI icon for a status: a ring that fills as work progresses. */
export function statusIcon(statusName: string | null | undefined): string {
    const name = (statusName ?? '').trim().toLowerCase();
    if (name === 'closed' || name === 'done') return 'mdi-check-circle';
    if (name.includes('progress') || name.includes('review')) return 'mdi-circle-half-full';
    return 'mdi-circle-outline';
}
