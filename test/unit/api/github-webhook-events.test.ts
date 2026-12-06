import { describe, it, expect } from 'vitest';
import {
    getEventBranchName,
    handleDelete,
    handlePullRequest,
    handlePush,
} from '../../../server/api/github/webhook/events';

type Call = { method: string; args: unknown[] };
type TodoRow = {
    id: number;
    github_repo: string | null;
    parent_id?: number | null;
    list?: { github_repo: string | null } | null;
    /** Defaults to the branch every webhook in these tests is for; ancestors set it to null. */
    github_branch_name?: string | null;
};

const REPO = 'proggreg/tickup';
const BRANCH = 'feature/close-on-merge';

/**
 * A fake Supabase client over an in-memory Todos table. Reads filter by `github_branch_name`
 * (`eq`) or by `id` (`in`); writes resolve with no error. Every query chain is recorded.
 */
function mockSupabase(rows: TodoRow[] = [{ id: 1, github_repo: REPO }]) {
    const table = rows.map((row) => ({ github_branch_name: BRANCH, ...row }));
    const queries: Call[][] = [];
    const client = {
        from(...args: unknown[]) {
            const calls: Call[] = [{ method: 'from', args }];
            queries.push(calls);
            const builder: Record<string, unknown> = {};
            for (const method of ['update', 'in', 'eq', 'select']) {
                builder[method] = (...methodArgs: unknown[]) => {
                    calls.push({ method, args: methodArgs });
                    return builder;
                };
            }
            builder.then = (resolve: (value: unknown) => void) => {
                if (calls.some((c) => c.method === 'update')) return resolve({ error: null });

                let data = table;
                for (const [column, value] of argsOf(calls, 'eq') as [string, unknown][]) {
                    data = data.filter((row) => row[column as keyof typeof row] === value);
                }
                for (const [column, values] of argsOf(calls, 'in') as [string, unknown[]][]) {
                    if (column === 'id') data = data.filter((row) => values.includes(row.id));
                }
                resolve({ data, error: null });
            };
            return builder;
        },
    };
    const writes = () => queries.filter((q) => q.some((c) => c.method === 'update'));
    return { client, queries, writes };
}

const argsOf = (calls: Call[], method: string) =>
    calls.filter((c) => c.method === method).map((c) => c.args);

const userIds = ['user-1'];

function pullRequestPayload(action: string, merged: boolean, headRef = BRANCH) {
    return {
        action,
        // pull_request payloads have no top-level `ref`
        repository: { full_name: REPO },
        pull_request: {
            merged,
            html_url: 'https://github.com/proggreg/tickup/pull/1',
            head: { ref: headRef },
        },
    };
}

describe('getEventBranchName', () => {
    it('reads the branch of a pull_request event from pull_request.head.ref', () => {
        expect(getEventBranchName('pull_request', pullRequestPayload('closed', true))).toBe(
            'feature/close-on-merge',
        );
    });

    it('keeps slashes in branch names from push refs', () => {
        expect(getEventBranchName('push', { ref: 'refs/heads/feature/close-on-merge' })).toBe(
            'feature/close-on-merge',
        );
    });

    it('ignores tag pushes', () => {
        expect(getEventBranchName('push', { ref: 'refs/tags/v1.0.0' })).toBeUndefined();
    });

    it('reads deleted branch names and ignores deleted tags', () => {
        expect(getEventBranchName('delete', { ref: 'feature/x', ref_type: 'branch' })).toBe(
            'feature/x',
        );
        expect(getEventBranchName('delete', { ref: 'v1.0.0', ref_type: 'tag' })).toBeUndefined();
    });

    it('returns undefined for unknown events or missing data', () => {
        expect(getEventBranchName('issues', { ref: 'refs/heads/main' })).toBeUndefined();
        expect(getEventBranchName('pull_request', {})).toBeUndefined();
        expect(getEventBranchName('push', null)).toBeUndefined();
    });
});

describe('handlePullRequest', () => {
    it('closes the todo linked to the branch when the PR is merged', async () => {
        const { client, queries, writes } = mockSupabase();

        await handlePullRequest(client, pullRequestPayload('closed', true) as never, userIds);

        const [lookup] = queries;
        expect(argsOf(lookup!, 'in')).toEqual([['user_id', userIds]]);
        expect(argsOf(lookup!, 'eq')).toEqual([['github_branch_name', 'feature/close-on-merge']]);
        expect(writes()).toHaveLength(1);
        expect(argsOf(writes()[0]!, 'update')).toEqual([[{ status: 'Closed' }]]);
        expect(argsOf(writes()[0]!, 'in')).toEqual([['id', [1]]]);
    });

    it('leaves the status alone when the PR is closed without merging', async () => {
        const { client, writes } = mockSupabase();

        await handlePullRequest(client, pullRequestPayload('closed', false) as never, userIds);

        expect(writes()).toEqual([]);
    });

    it('does not close the todo for non-closing actions on a merged PR', async () => {
        const { client, writes } = mockSupabase();

        await handlePullRequest(client, pullRequestPayload('edited', true) as never, userIds);

        expect(writes()).toEqual([]);
    });

    it('stores the PR link when the PR is opened', async () => {
        const { client, writes } = mockSupabase();

        await handlePullRequest(client, pullRequestPayload('opened', false) as never, userIds);

        expect(writes()).toHaveLength(1);
        expect(argsOf(writes()[0]!, 'update')).toEqual([
            [{ github_pr_link: 'https://github.com/proggreg/tickup/pull/1' }],
        ]);
    });
});

describe('repository matching', () => {
    const merge = async (rows: TodoRow[]) => {
        const mock = mockSupabase(rows);
        await handlePullRequest(mock.client, pullRequestPayload('closed', true) as never, userIds);
        return mock.writes().flatMap((q) => argsOf(q, 'in'));
    };

    it('only updates todos whose repo is the webhook repo', async () => {
        const updated = await merge([
            { id: 1, github_repo: REPO },
            { id: 2, github_repo: 'someone-else/tickup' },
            { id: 3, github_repo: 'proggreg/other-repo' },
        ]);

        expect(updated).toEqual([['id', [1]]]);
    });

    it('accepts a repo saved as just its name, in any case', async () => {
        const updated = await merge([
            { id: 1, github_repo: 'tickup' },
            { id: 2, github_repo: 'ProgGreg/TickUp' },
        ]);

        expect(updated).toEqual([['id', [1, 2]]]);
    });

    it("falls back to the list's repo when the todo has none", async () => {
        const updated = await merge([
            { id: 1, github_repo: null, list: { github_repo: 'tickup' } },
            { id: 2, github_repo: null, list: { github_repo: 'proggreg/other-repo' } },
        ]);

        expect(updated).toEqual([['id', [1]]]);
    });

    it("falls back to the parent's list repo for a subtask with no list", async () => {
        const updated = await merge([
            { id: 1, github_repo: null, parent_id: 10 },
            { id: 10, github_repo: null, list: { github_repo: REPO }, github_branch_name: null },
        ]);

        expect(updated).toEqual([['id', [1]]]);
    });

    it('walks up nested subtasks to the nearest ancestor with a repo', async () => {
        const updated = await merge([
            { id: 1, github_repo: null, parent_id: 10 },
            { id: 2, github_repo: null, parent_id: 11 },
            { id: 10, github_repo: null, parent_id: 20, github_branch_name: null },
            { id: 11, github_repo: null, parent_id: 21, github_branch_name: null },
            {
                id: 20,
                github_repo: null,
                list: { github_repo: 'tickup' },
                github_branch_name: null,
            },
            {
                id: 21,
                github_repo: null,
                list: { github_repo: 'proggreg/other-repo' },
                github_branch_name: null,
            },
        ]);

        expect(updated).toEqual([['id', [1]]]);
    });

    it("uses an ancestor's own repo before a further ancestor's list", async () => {
        const updated = await merge([
            { id: 1, github_repo: null, parent_id: 10 },
            { id: 10, github_repo: 'proggreg/other-repo', parent_id: 20, github_branch_name: null },
            { id: 20, github_repo: null, list: { github_repo: REPO }, github_branch_name: null },
        ]);

        expect(updated).toEqual([]);
    });

    it("prefers the todo's own repo over its list's", async () => {
        const updated = await merge([
            { id: 1, github_repo: 'proggreg/other-repo', list: { github_repo: REPO } },
        ]);

        expect(updated).toEqual([]);
    });

    it('does not update todos with no repo anywhere in their chain', async () => {
        const updated = await merge([
            { id: 1, github_repo: null, parent_id: 10 },
            { id: 10, github_repo: null, parent_id: null, github_branch_name: null },
        ]);

        expect(updated).toEqual([]);
    });

    it('stops on a cycle in the parent chain', async () => {
        const updated = await merge([
            { id: 1, github_repo: null, parent_id: 10 },
            { id: 10, github_repo: null, parent_id: 1, github_branch_name: null },
        ]);

        expect(updated).toEqual([]);
    });
});

describe('pull requests from forks', () => {
    const FORK = 'someone-else/tickup';
    const forkPayload = {
        action: 'closed',
        repository: { full_name: REPO },
        pull_request: {
            merged: true,
            html_url: 'https://github.com/proggreg/tickup/pull/2',
            head: { ref: BRANCH, repo: { full_name: FORK } },
        },
    };

    it("matches the fork's branch, not a same-named branch in the base repo", async () => {
        const mock = mockSupabase([
            { id: 1, github_repo: REPO },
            { id: 2, github_repo: FORK },
        ]);

        await handlePullRequest(mock.client, forkPayload as never, userIds);

        expect(mock.writes().flatMap((q) => argsOf(q, 'in'))).toEqual([['id', [2]]]);
    });

    it('falls back to the base repo when the head repo is missing', async () => {
        const mock = mockSupabase([{ id: 1, github_repo: REPO }]);
        const payload = {
            ...forkPayload,
            pull_request: { ...forkPayload.pull_request, head: { ref: BRANCH, repo: null } },
        };

        await handlePullRequest(mock.client, payload as never, userIds);

        expect(mock.writes().flatMap((q) => argsOf(q, 'in'))).toEqual([['id', [1]]]);
    });
});

describe('handlePush and handleDelete', () => {
    it('sets the todo to In Progress on push', async () => {
        const { client, queries, writes } = mockSupabase();

        await handlePush(client, userIds, REPO, BRANCH);

        expect(argsOf(queries[0]!, 'eq')).toEqual([['github_branch_name', BRANCH]]);
        expect(argsOf(writes()[0]!, 'update')).toEqual([[{ status: 'In Progress' }]]);
    });

    it('closes the todo when its branch is deleted', async () => {
        const { client, queries, writes } = mockSupabase();

        await handleDelete(client, userIds, REPO, BRANCH);

        expect(argsOf(queries[0]!, 'eq')).toEqual([['github_branch_name', BRANCH]]);
        expect(argsOf(writes()[0]!, 'update')).toEqual([[{ status: 'Closed' }]]);
    });
});
