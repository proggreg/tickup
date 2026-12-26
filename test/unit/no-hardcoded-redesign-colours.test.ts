import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// The redesign palette lives in config/vuetify.ts. Components must use theme
// colours (rgb(var(--v-theme-…)), color="primary") instead of these hexes.
const REDESIGN_HEXES = /#(005ac2|004eaa|dce8ff|506076|2a3439|ba1b24|2f8a5e|f7f9fb|f0f4f7)\b/i;
const DIRS = ['app/components', 'app/pages', 'app/layouts'];

function vueFiles(dir: string): string[] {
    return readdirSync(dir).flatMap((name) => {
        const path = join(dir, name);
        if (statSync(path).isDirectory()) return vueFiles(path);
        return path.endsWith('.vue') ? [path] : [];
    });
}

describe('redesign colours', () => {
    it('are not hardcoded in components, pages or layouts', () => {
        const offenders = DIRS.flatMap(vueFiles).flatMap((file) =>
            readFileSync(file, 'utf8')
                .split('\n')
                .map((line, i) => ({ file, line: i + 1, text: line.trim() }))
                .filter(({ text }) => REDESIGN_HEXES.test(text)),
        );
        expect(offenders).toEqual([]);
    });
});
