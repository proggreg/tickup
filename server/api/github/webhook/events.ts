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

/** Todo columns needed to work out which repo a todo's branch belongs to. */
const CANDIDATE_COLUMNS =
    'id, github_repo, list:Lists!Todos_list_id_fkey(github_repo), ' +
    'parent:Todos!todos_parent_id_fkey(list:Lists!Todos_list_id_fkey(github_repo))';

type RepoRef = { github_repo: string | null } | null | undefined;
type CandidateTodo = {
    id: number;
    github_repo: string | null;
    list?: RepoRef;
    parent?: { list?: RepoRef } | null;
};

/**
 * The repo a todo's branch is in: the todo's own repo, else its list's default repo, else (for
 * subtasks, which usually have no list) the parent's list repo.
 */
export function getTodoRepo(todo: CandidateTodo): string | null {
    return todo.github_repo || todo.list?.github_repo || todo.parent?.list?.github_repo || null;
}

/**
 * Whether a saved repo refers to the webhook's repo. Repos are saved either as `owner/repo` or
 * just `repo`, and GitHub names are case-insensitive.
 */
export function isSameRepo(savedRepo: string | null, repoFullName: string): boolean {
    if (!savedRepo) return false;
    const saved = savedRepo.trim().toLowerCase();
    const fullName = repoFullName.toLowerCase();
    return saved.includes('/') ? saved === fullName : saved === fullName.split('/').pop();
}

async function updateTodosForBranch(
    supabase: SupabaseClient,
    subscribedUserIds: string[],
    repoFullName: string,
    branchName: string,
    update: Record<string, unknown>,
    context: string,
) {
    const { data: candidates, error: lookupError } = await supabase
        .from('Todos')
        .select(CANDIDATE_COLUMNS)
        .in('user_id', subscribedUserIds)
        .eq('github_branch_name', branchName);

    if (lookupError) {
        console.error(`Error finding todos for ${context}:`, lookupError);
        return;
    }

    const todoIds = ((candidates ?? []) as CandidateTodo[])
        .filter((todo) => isSameRepo(getTodoRepo(todo), repoFullName))
        .map((todo) => todo.id);

    if (!todoIds.length) return;

    const { error } = await supabase.from('Todos').update(update).in('id', todoIds);

    if (error) {
        console.error(`Error updating todo for ${context}:`, error);
    }
}

export async function handlePush(
    supabase: SupabaseClient,
    subscribedUserIds: string[],
    repoFullName: string,
    branchName: string,
) {
    await updateTodosForBranch(
        supabase,
        subscribedUserIds,
        repoFullName,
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
    const repoFullName = body.repository?.full_name;
    if (!branchName || !repoFullName) return;

    if (body.action === 'opened') {
        await updateTodosForBranch(
            supabase,
            subscribedUserIds,
            repoFullName,
            branchName,
            { github_pr_link: pr.html_url },
            'pull request opened event',
        );
    }

    if (body.action === 'closed' && pr.merged) {
        await updateTodosForBranch(
            supabase,
            subscribedUserIds,
            repoFullName,
            branchName,
            { status: 'Closed' },
            'pull request merged event',
        );
    }
}

export async function handleDelete(
    supabase: SupabaseClient,
    subscribedUserIds: string[],
    repoFullName: string,
    branchName: string,
) {
    await updateTodosForBranch(
        supabase,
        subscribedUserIds,
        repoFullName,
        branchName,
        { status: 'Closed' },
        'delete event',
    );
}
