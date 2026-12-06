import { describe, it, expect } from 'vitest';
import {
    getEventBranchName,
    handleDelete,
    handlePullRequest,
    handlePush,
} from '../../../server/api/github/webhook/events';

type Call = { method: string; args: unknown[] };

/** Records the Supabase query chain so tests can assert on what was written. */
function mockSupabase() {
    const calls: Call[] = [];
    const builder: Record<string, unknown> = {};
    for (const method of ['from', 'update', 'in', 'eq', 'select']) {
        builder[method] = (...args: unknown[]) => {
            calls.push({ method, args });
            return builder;
        };
    }
    // Awaiting the chain resolves like a Supabase response.
    builder.then = (resolve: (value: unknown) => void) => resolve({ data: [], error: null });
    return { client: builder, calls };
}

const argsOf = (calls: Call[], method: string) =>
    calls.filter((c) => c.method === method).map((c) => c.args);

const userIds = ['user-1'];

function pullRequestPayload(action: string, merged: boolean, headRef = 'feature/close-on-merge') {
    return {
        action,
        // pull_request payloads have no top-level `ref`
        repository: { full_name: 'proggreg/tickup' },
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
        const { client, calls } = mockSupabase();

        await handlePullRequest(client, pullRequestPayload('closed', true) as never, userIds);

        expect(argsOf(calls, 'update')).toEqual([[{ status: 'Closed' }]]);
        expect(argsOf(calls, 'in')).toEqual([['user_id', userIds]]);
        expect(argsOf(calls, 'eq')).toEqual([['github_branch_name', 'feature/close-on-merge']]);
    });

    it('leaves the status alone when the PR is closed without merging', async () => {
        const { client, calls } = mockSupabase();

        await handlePullRequest(client, pullRequestPayload('closed', false) as never, userIds);

        expect(calls).toEqual([]);
    });

    it('does not close the todo for non-closing actions on a merged PR', async () => {
        const { client, calls } = mockSupabase();

        await handlePullRequest(client, pullRequestPayload('edited', true) as never, userIds);

        expect(argsOf(calls, 'update')).not.toContainEqual([{ status: 'Closed' }]);
    });

    it('stores the PR link when the PR is opened', async () => {
        const { client, calls } = mockSupabase();

        await handlePullRequest(client, pullRequestPayload('opened', false) as never, userIds);

        expect(argsOf(calls, 'update')).toEqual([
            [{ github_pr_link: 'https://github.com/proggreg/tickup/pull/1' }],
        ]);
        expect(argsOf(calls, 'eq')).toEqual([['github_branch_name', 'feature/close-on-merge']]);
    });
});

describe('handlePush and handleDelete', () => {
    it('sets the todo to In Progress on push', async () => {
        const { client, calls } = mockSupabase();

        await handlePush(client, userIds, 'feature/x');

        expect(argsOf(calls, 'update')).toEqual([[{ status: 'In Progress' }]]);
        expect(argsOf(calls, 'eq')).toEqual([['github_branch_name', 'feature/x']]);
    });

    it('closes the todo when its branch is deleted', async () => {
        const { client, calls } = mockSupabase();

        await handleDelete(client, userIds, 'feature/x');

        expect(argsOf(calls, 'update')).toEqual([[{ status: 'Closed' }]]);
        expect(argsOf(calls, 'eq')).toEqual([['github_branch_name', 'feature/x']]);
    });
});
