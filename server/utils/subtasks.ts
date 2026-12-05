import type { SupabaseClient } from '@supabase/supabase-js';

type Row = { id?: string | number | null; parent_id?: string | number | null } & Record<
    string,
    any
>;

type Nested<T> = T & { subtasks: Nested<T>[] };

const MAX_DEPTH = 10;

/**
 * Group subtasks under their parent tasks.
 *
 * Returns only top-level tasks; each one has a `subtasks` array holding its
 * children (recursively). A subtask whose parent is not in `todos` has nothing
 * to be grouped under, so it is kept at the top level rather than dropped.
 * Input order is kept at every level.
 */
export function nestSubtasks<T extends Row>(todos: T[]): Nested<T>[] {
    const byId = new Map<string, Nested<T>>();
    for (const todo of todos) {
        byId.set(String(todo.id), { ...todo, subtasks: [] });
    }

    const roots: Nested<T>[] = [];
    for (const todo of todos) {
        const node = byId.get(String(todo.id))!;
        const parentKey = todo.parent_id == null ? null : String(todo.parent_id);
        const parent = parentKey !== null ? byId.get(parentKey) : undefined;
        if (parent && !isDescendant(parent, node, byId)) {
            parent.subtasks.push(node);
        } else {
            roots.push(node);
        }
    }
    return roots;
}

// Guards against a parent_id cycle, which would otherwise leave the tasks in it unreachable.
function isDescendant<T extends Row>(
    candidate: Nested<T>,
    ancestor: Nested<T>,
    byId: Map<string, Nested<T>>,
): boolean {
    let current: Row | undefined = candidate;
    for (let i = 0; current && i <= byId.size; i++) {
        if (String(current.id) === String(ancestor.id)) return true;
        current = current.parent_id == null ? undefined : byId.get(String(current.parent_id));
    }
    return false;
}

/**
 * Fetch a list's tasks plus every subtask beneath them, wherever the subtask
 * itself is stored (subtasks made in the task panel have no list_id).
 */
export async function fetchListTodosWithSubtasks(supabase: SupabaseClient, listId: string) {
    const { data: listTodos, error } = await supabase
        .from('Todos')
        .select('*')
        .eq('list_id', listId)
        .order('order', { ascending: true });
    if (error) return { data: null, error };

    const all: Row[] = [...(listTodos ?? [])];
    const seen = new Set(all.map((t) => String(t.id)));
    let parentIds = [...seen];

    for (let depth = 0; parentIds.length && depth < MAX_DEPTH; depth++) {
        const { data: children, error: childError } = await supabase
            .from('Todos')
            .select('*')
            .in('parent_id', parentIds)
            .order('created_at', { ascending: true });
        if (childError) return { data: null, error: childError };

        const fresh = (children ?? []).filter((c: Row) => !seen.has(String(c.id)));
        fresh.forEach((c: Row) => seen.add(String(c.id)));
        all.push(...fresh);
        parentIds = fresh.map((c: Row) => String(c.id));
    }

    return { data: nestSubtasks(all), error: null };
}
