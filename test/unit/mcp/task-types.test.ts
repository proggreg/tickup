import { describe, expect } from 'vitest';
import { mcpTest } from '../fixtures/mcp';

function parseToolContent(result: unknown): unknown {
    const items = (result as Record<string, unknown>).content as Record<string, unknown>[];
    return JSON.parse(items[0].text as string);
}

function firstItem(result: unknown): Record<string, unknown> {
    const parsed = parseToolContent(result);
    return Array.isArray(parsed) ? parsed[0] : (parsed as Record<string, unknown>);
}

describe('task types in MCP tools', () => {
    mcpTest('create_todo stores a type, built-ins in lowercase', async ({ client }) => {
        const bug = firstItem(
            await client.callTool({
                name: 'create_todo',
                arguments: { name: 'A bug', type: 'Bug' },
            }),
        );
        expect(bug.type).toBe('bug');

        const spike = firstItem(
            await client.callTool({
                name: 'create_todo',
                arguments: { name: 'A spike', type: '  Spike  ' },
            }),
        );
        expect(spike.type).toBe('Spike');
    });

    mcpTest('update_todo sets and clears a type', async ({ client }) => {
        const todo = firstItem(
            await client.callTool({ name: 'create_todo', arguments: { name: 'Typed later' } }),
        );
        expect(todo.type).toBeNull();

        const set = firstItem(
            await client.callTool({
                name: 'update_todo',
                arguments: { id: String(todo.id), type: 'FEATURE' },
            }),
        );
        expect(set.type).toBe('feature');

        const cleared = firstItem(
            await client.callTool({
                name: 'update_todo',
                arguments: { id: String(todo.id), type: null },
            }),
        );
        expect(cleared.type).toBeNull();

        await client.callTool({
            name: 'update_todo',
            arguments: { id: String(todo.id), type: 'bug' },
        });
        const clearedWithBlank = firstItem(
            await client.callTool({
                name: 'update_todo',
                arguments: { id: String(todo.id), type: '' },
            }),
        );
        expect(clearedWithBlank.type).toBeNull();
    });

    mcpTest('get_task_types lists built-in and used custom types', async ({ client }) => {
        await client.callTool({
            name: 'create_todo',
            arguments: { name: 'Research task', type: 'Research' },
        });

        const types = parseToolContent(
            await client.callTool({ name: 'get_task_types', arguments: {} }),
        ) as { value: string; label: string; builtIn: boolean }[];

        expect(types.slice(0, 4).map((t) => t.value)).toEqual(['bug', 'feature', 'task', 'chore']);
        expect(types.slice(0, 4).every((t) => t.builtIn)).toBe(true);
        expect(types).toContainEqual({ value: 'Research', label: 'Research', builtIn: false });
    });

    mcpTest('search_todos filters by type', async ({ client }) => {
        await client.callTool({
            name: 'create_todo',
            arguments: { name: 'Filter bug', type: 'bug' },
        });
        await client.callTool({
            name: 'create_todo',
            arguments: { name: 'Filter feature', type: 'feature' },
        });
        await client.callTool({ name: 'create_todo', arguments: { name: 'Filter untyped' } });

        const bugs = parseToolContent(
            await client.callTool({
                name: 'search_todos',
                arguments: { query: 'Filter', type: 'Bug' },
            }),
        ) as { name: string; type: string }[];

        expect(bugs.map((t) => t.name)).toEqual(['Filter bug']);

        const all = parseToolContent(
            await client.callTool({ name: 'search_todos', arguments: { query: 'Filter' } }),
        ) as unknown[];
        expect(all).toHaveLength(3);
    });

    mcpTest('search_todos matches a type name literally', async ({ client }) => {
        await client.callTool({
            name: 'create_todo',
            arguments: { name: 'Literal one', type: 'a_b' },
        });
        await client.callTool({
            name: 'create_todo',
            arguments: { name: 'Literal two', type: 'axb' },
        });
        await client.callTool({
            name: 'create_todo',
            arguments: { name: 'Literal three', type: 'a*' },
        });

        const underscore = parseToolContent(
            await client.callTool({
                name: 'search_todos',
                arguments: { query: 'Literal', type: 'a_b' },
            }),
        ) as { name: string }[];
        expect(underscore.map((t) => t.name)).toEqual(['Literal one']);

        const star = parseToolContent(
            await client.callTool({
                name: 'search_todos',
                arguments: { query: 'Literal', type: 'a*' },
            }),
        ) as { name: string }[];
        expect(star.map((t) => t.name)).toEqual(['Literal three']);
    });
});
