import type { EmitterWebhookEvent } from '@octokit/webhooks';

type PullRequestEvent = EmitterWebhookEvent<'pull_request'>['payload'];

// The service-role client is typed loosely here so the handlers can be unit tested with a mock.
type SupabaseClient = any;

/**
 * Returns the branch a GitHub webhook event is about, or undefined if it isn't about a branch.
 * Each event carries the branch in a different place:
 * - push: `ref` is the full ref, e.g. `refs/heads/feature/x`
 * - pull_request: no top-level `ref`; the branch is `pull_request.head.ref`
 * - delete: `ref` is the bare name, and `ref_type` says whether it was a branch or a tag
 */
export function getEventBranchName(githubEvent: string, body: unknown): string | undefined {
    if (!body || typeof body !== 'object') return undefined;
    const payload = body as {
        ref?: unknown;
        ref_type?: unknown;
        pull_request?: { head?: { ref?: unknown } };
    };

    let branchName: unknown;
    if (githubEvent === 'push') {
        const ref = typeof payload.ref === 'string' ? payload.ref : '';
        branchName = ref.startsWith('refs/heads/') ? ref.slice('refs/heads/'.length) : undefined;
    } else if (githubEvent === 'pull_request') {
        branchName = payload.pull_request?.head?.ref;
    } else if (githubEvent === 'delete') {
        branchName = payload.ref_type === 'branch' ? payload.ref : undefined;
    }

    return typeof branchName === 'string' && branchName ? branchName : undefined;
}

async function updateTodosForBranch(
    supabase: SupabaseClient,
    subscribedUserIds: string[],
    branchName: string,
    update: Record<string, unknown>,
    context: string,
) {
    const { error } = await supabase
        .from('Todos')
        .update(update)
        .in('user_id', subscribedUserIds)
        .eq('github_branch_name', branchName);

    if (error) {
        console.error(`Error updating todo for ${context}:`, error);
    }
}

export async function handlePush(
    supabase: SupabaseClient,
    subscribedUserIds: string[],
    branchName: string,
) {
    await updateTodosForBranch(
        supabase,
        subscribedUserIds,
        branchName,
        { status: 'In Progress' },
        'push event',
    );
}

export async function handlePullRequest(
    supabase: SupabaseClient,
    body: PullRequestEvent,
    subscribedUserIds: string[],
) {
    const pr = body.pull_request;
    const branchName = pr?.head?.ref;
    if (!branchName) return;

    if (body.action === 'opened') {
        await updateTodosForBranch(
            supabase,
            subscribedUserIds,
            branchName,
            { github_pr_link: pr.html_url },
            'pull request opened event',
        );
    }

    if (body.action === 'closed' && pr.merged) {
        await updateTodosForBranch(
            supabase,
            subscribedUserIds,
            branchName,
            { status: 'Closed' },
            'pull request merged event',
        );
    }
}

export async function handleDelete(
    supabase: SupabaseClient,
    subscribedUserIds: string[],
    branchName: string,
) {
    await updateTodosForBranch(
        supabase,
        subscribedUserIds,
        branchName,
        { status: 'Closed' },
        'delete event',
    );
}
