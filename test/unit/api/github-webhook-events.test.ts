import { describe, it, expect } from 'vitest';
import {
    getEventBranchName,
    handleDelete,
    handlePullRequest,
    handlePush,
} from '../../../server/api/github/webhook/events';

type Call = { method: string; args: unknown[] };
type Candidate = {
    id: number;
    github_repo: string | null;
    list?: { github_repo: string | null } | null;
    parent?: { list?: { github_repo: string | null } | null } | null;
};

const REPO = 'proggreg/tickup';

/**
 * Records every Supabase query chain. Queries that read (`select`) resolve to `candidates`,
 * the todos linked to the branch; queries that write resolve with no error.
 */
function mockSupabase(candidates: Candidate[] = [{ id: 1, github_repo: REPO }]) {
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
                const isWrite = calls.some((c) => c.method === 'update');
                resolve(isWrite ? { error: null } : { data: candidates, error: null });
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

function pullRequestPayload(action: string, merged: boolean, headRef = 'feature/close-on-merge') {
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
    const merge = (candidates: Candidate[]) => {
        const mock = mockSupabase(candidates);
        return handlePullRequest(
            mock.client,
            pullRequestPayload('closed', true) as never,
            userIds,
        ).then(() => mock.writes().flatMap((q) => argsOf(q, 'in')));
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
            { id: 1, github_repo: null, list: null, parent: { list: { github_repo: REPO } } },
        ]);

        expect(updated).toEqual([['id', [1]]]);
    });

    it("prefers the todo's own repo over its list's", async () => {
        const updated = await merge([
            { id: 1, github_repo: 'proggreg/other-repo', list: { github_repo: REPO } },
        ]);

        expect(updated).toEqual([]);
    });

    it('does not update todos with no repo anywhere', async () => {
        const updated = await merge([{ id: 1, github_repo: null, list: null, parent: null }]);

        expect(updated).toEqual([]);
    });
});

describe('handlePush and handleDelete', () => {
    it('sets the todo to In Progress on push', async () => {
        const { client, queries, writes } = mockSupabase();

        await handlePush(client, userIds, REPO, 'feature/x');

        expect(argsOf(queries[0]!, 'eq')).toEqual([['github_branch_name', 'feature/x']]);
        expect(argsOf(writes()[0]!, 'update')).toEqual([[{ status: 'In Progress' }]]);
    });

    it('closes the todo when its branch is deleted', async () => {
        const { client, queries, writes } = mockSupabase();

        await handleDelete(client, userIds, REPO, 'feature/x');

        expect(argsOf(queries[0]!, 'eq')).toEqual([['github_branch_name', 'feature/x']]);
        expect(argsOf(writes()[0]!, 'update')).toEqual([[{ status: 'Closed' }]]);
    });
});
