import type { EmitterWebhookEvent } from '@octokit/webhooks';
import { createError } from 'h3';
import { verifyGithubSignature } from '../../../utils/githubWebhookSignature';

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
const REPO_COLUMNS = 'id, github_repo, parent_id, list:Lists!Todos_list_id_fkey(github_repo)';

/** Guards against very deep or cyclic parent chains. */
const MAX_ANCESTOR_DEPTH = 20;

type RepoTodo = {
    id: number;
    github_repo: string | null;
    parent_id?: number | null;
    list?: { github_repo: string | null } | null;
};

/** The repo saved on the todo itself, else its list's default repo. */
function ownRepo(todo: RepoTodo): string | null {
    return todo.github_repo || todo.list?.github_repo || null;
}

/**
 * Works out the repo each todo's branch is in: the todo's own repo, else its list's default repo,
 * else the same for the nearest ancestor that has one. Subtasks usually have no list of their
 * own, so nested subtasks rely on this. Ancestors are fetched one level at a time, in batches.
 */
export async function resolveTodoRepos(
    supabase: SupabaseClient,
    subscribedUserIds: string[],
    todos: RepoTodo[],
): Promise<Map<number, string | null>> {
    const known = new Map<number, RepoTodo>(todos.map((todo) => [todo.id, todo]));
    const repos = new Map<number, string | null>();
    // For each unresolved todo: the ancestor being looked at, and the ancestors already seen.
    let pending = todos.map((todo) => ({ id: todo.id, node: todo, seen: new Set([todo.id]) }));

    for (let depth = 0; pending.length && depth <= MAX_ANCESTOR_DEPTH; depth++) {
        const missing = new Set<number>();
        const next: typeof pending = [];

        for (const item of pending) {
            const repo = ownRepo(item.node);
            const parentId = item.node.parent_id;
            if (repo || !parentId || item.seen.has(parentId)) {
                repos.set(item.id, repo);
                continue;
            }
            if (!known.has(parentId)) missing.add(parentId);
            next.push(item);
        }

        if (missing.size) {
            const { data, error } = await supabase
                .from('Todos')
                .select(REPO_COLUMNS)
                .in('user_id', subscribedUserIds)
                .in('id', [...missing]);
            if (error) {
                console.error('Error looking up parent todos:', error);
                break;
            }
            for (const todo of (data ?? []) as RepoTodo[]) known.set(todo.id, todo);
        }

        pending = [];
        for (const item of next) {
            const parent = known.get(item.node.parent_id!);
            if (!parent) {
                repos.set(item.id, null);
                continue;
            }
            item.seen.add(parent.id);
            pending.push({ ...item, node: parent });
        }
    }

    for (const item of pending) repos.set(item.id, null);
    return repos;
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
        .select(REPO_COLUMNS)
        .in('user_id', subscribedUserIds)
        .eq('github_branch_name', branchName);

    if (lookupError) {
        console.error(`Error finding todos for ${context}:`, lookupError);
        return;
    }

    const repos = await resolveTodoRepos(
        supabase,
        subscribedUserIds,
        (candidates ?? []) as RepoTodo[],
    );
    const todoIds = [...repos]
        .filter(([, repo]) => isSameRepo(repo, repoFullName))
        .map(([id]) => id);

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
    // The branch lives in the PR's head repo, which is a fork's repo for PRs from forks.
    const repoFullName = pr?.head?.repo?.full_name ?? body.repository?.full_name;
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

type WebhookRequest = {
    /** The configured webhook secret; every request is rejected when it is missing. */
    secret: string | undefined;
    /** The request body exactly as received: the signature covers these bytes. */
    rawBody: string;
    /** The `X-Hub-Signature-256` header. */
    signature: string | null | undefined;
    /** The `X-GitHub-Event` header. */
    githubEvent: string | null | undefined;
    /** The `userId` query parameter the webhook URL was registered with. */
    userId: unknown;
    /** Called only once the request is verified, so unverified requests never reach the DB. */
    getSupabase: () => SupabaseClient | Promise<SupabaseClient>;
};

/**
 * Verifies a GitHub webhook delivery and applies it to the subscribed user's todos.
 * Throws 500 if no secret is configured, 401 for a missing or wrong signature, and 400 for a
 * body that isn't JSON. Other problems return a status object, as GitHub only needs a 2xx.
 */
export async function processGithubWebhook(request: WebhookRequest) {
    if (!request.secret) {
        console.error('GitHub webhook rejected: GITHUB_WEBHOOK_SECRET is not configured');
        throw createError({ statusCode: 500, message: 'Webhook secret is not configured' });
    }

    if (!verifyGithubSignature(request.secret, request.rawBody, request.signature)) {
        throw createError({ statusCode: 401, message: 'Invalid webhook signature' });
    }

    let body: unknown;
    try {
        body = JSON.parse(request.rawBody);
    } catch {
        throw createError({ statusCode: 400, message: 'Webhook body is not valid JSON' });
    }

    const { userId, githubEvent } = request;
    if (typeof userId !== 'string') {
        return { status: 'error', message: 'Missing required query parameter: userId' };
    }

    const branchName = githubEvent ? getEventBranchName(githubEvent, body) : undefined;
    const repoFullName = (body as { repository?: { full_name?: string } })?.repository?.full_name;

    if (!githubEvent || !branchName || !repoFullName) {
        return { status: 'ignored', message: 'Missing required webhook metadata' };
    }

    const supabase = await request.getSupabase();
    const { data: users, error: usersError } = await supabase
        .from('Users')
        .select('id, github_webhook_subscriptions')
        .eq('id', userId);

    if (usersError || !users?.length) {
        return { status: 'ignored', message: 'No matching users for installation' };
    }

    const subscribedUserIds = (users as { id: string; github_webhook_subscriptions: unknown }[])
        .filter((user) => {
            const subscriptions = user.github_webhook_subscriptions;
            return !Array.isArray(subscriptions) || subscriptions.includes(repoFullName);
        })
        .map((user) => user.id);

    if (!subscribedUserIds.length) {
        return { status: 'ignored', message: 'No users subscribed to this repository' };
    }

    if (githubEvent === 'push') {
        await handlePush(supabase, subscribedUserIds, repoFullName, branchName);
        return { status: 'success', message: 'Push webhook processed' };
    }

    if (githubEvent === 'pull_request') {
        await handlePullRequest(supabase, body as PullRequestEvent, subscribedUserIds);
        return { status: 'success', message: 'Pull Request webhook processed' };
    }

    if (githubEvent === 'delete') {
        await handleDelete(supabase, subscribedUserIds, repoFullName, branchName);
        return { status: 'success', message: 'Delete webhook processed' };
    }

    return { status: 'ignored', message: `Unhandled GitHub event: ${githubEvent}` };
}
