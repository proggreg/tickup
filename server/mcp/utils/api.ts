import { mcpUserId } from './auth';

type ApiOptions = Parameters<typeof $fetch>[1];

export async function callApi<T = unknown>(path: string, options?: ApiOptions): Promise<T> {
    const event = useEvent();
    await mcpUserId(event);
    const cookie = event.headers.get('cookie') ?? '';
    // A personal access token is exchanged for a Supabase JWT in the MCP middleware;
    // forward that JWT so downstream API routes see a normal user session.
    const bearer = event.context.bearerToken as string | undefined;
    const headers = {
        cookie,
        ...event.req.headers,
        ...(bearer ? { authorization: `Bearer ${bearer}` } : {}),
    };
    return (await $fetch(path, { ...options, headers } as unknown as ApiOptions)) as T;
}
