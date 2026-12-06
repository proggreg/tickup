# MCP App: Today's tasks

**Tickup task:** #7781 "Today's tasks" (parent #7780 "MCP apps", Tickup list)
**Goal:** An MCP App (interactive widget) that renders the signed-in user's tasks for today, plus overdue ones, inside MCP-Apps hosts (Claude, ChatGPT, Cursor). Users can tick tasks off and open them in Tickup without leaving the chat.

## Background: what we already have

- `@nuxtjs/mcp-toolkit@0.16.0` is installed. MCP Apps (`defineMcpApp` in `app/mcp/*.vue`) arrived in v0.15, so no upgrade is needed. `app/mcp/` does not exist yet, so the Apps pipeline is currently off.
- `server/mcp/index.ts` handles auth: a Supabase cookie or an OAuth bearer, otherwise a 401 with `WWW-Authenticate`. The app's tool and its `ui://` resource sit behind the same handler, so they get auth for free.
- `get_todos` (`server/mcp/tools/todo/get-todos.ts`) already returns today's and overdue todos through `/api/todos?today=1` / `?overdue=1`.
- `resolveDayRange` (`server/utils/dayRange.ts`) falls back to the **server's** day (UTC) when the caller sends no `start`/`end`. MCP callers never send them, so today `get_todos { today: true }` is wrong for users outside UTC. The app must fix this (see step 2).
- `update_todo` can complete a task (`status`, `completed_date`).
- Todo detail page is `/todo/[id]`.

## Design

### Tool / app definition

File: `app/mcp/todays-tasks.vue`

```ts
defineMcpApp({
  name: 'show_todays_tasks',            // matches snake_case naming of existing tools
  title: "Today's tasks",
  description: "Show the user's tasks due today and any overdue tasks as an interactive checklist.",
  inputSchema: {
    timezone: z.string().optional().describe('IANA timezone of the user, e.g. Europe/London. Defaults to UTC.'),
    includeOverdue: z.boolean().optional().describe('Include overdue tasks (default true)'),
  },
  handler: async (args) => ({ structuredContent: await getTodaysTasksPayload(args) }),
})
```

### Payload (shared type)

Add `shared/types/todays-tasks.ts`. Nuxt auto-imports it on both sides; the global `Todo` in `index.d.ts` can be referenced too.

```ts
interface TodaysTaskItem {
  id: number; name: string; status: string | null; priorityLev: string;
  dueDate: string; completedDate: string | null;
  list: { id: number; name: string } | null;
  url: string;                       // absolute link to /todo/:id
}
interface TodaysTasksPayload {
  date: string;                      // YYYY-MM-DD in the requested timezone
  timezone: string;
  today: TodaysTaskItem[];
  overdue: TodaysTaskItem[];
  counts: { today: number; overdue: number };   // open tasks only
}
```

### Server logic

New `server/mcp/utils/todays-tasks.ts` → `getTodaysTasksPayload({ timezone, includeOverdue })`:
1. Work out `[start, end)` for "today" in the given timezone (helper in `server/utils/dayRange.ts`, e.g. `dayRangeInTimeZone(tz, now)` using `Intl.DateTimeFormat`). Reject an invalid timezone with a clear `createError` 400.
2. Run two Supabase queries through `mcpSupabaseClient`, joining `Lists(id, name)` the same way the `recent` branch of `/api/todos` does: today (`due_date` in range) and overdue (`due_date < start`). Both queries filter on:
   - `parent_id is null`, so **subtasks are never shown** (decided)
   - `status is null or status != 'Closed'`, so **completed tasks are hidden** (decided). The app marks completion with `status: 'Closed'` (see `List/Item.vue`), not `completed_date`.
3. Return items in camelCase (`objectToCamel`), sorted by priority (high → low), then due time.

Querying Supabase directly, rather than calling `/api/todos`, avoids the cookie-forwarding hop and gets us the list join. `/api/todos` stays unchanged.

### UI (Vue SFC rendered in a sandboxed iframe)

- Header: date and "N tasks left".
- **Overdue** section (collapsed when empty, warning colour), then **Today**.
- Each row has a checkbox, the name, a priority dot, a list-name chip and the due time. Clicking the name calls `openLink(item.url)`.
- Checkbox: the row fades out and is removed straight away, then `callTool('update_todo', { id, status: 'Closed' })`. If the update fails, the row comes back with an error. Completed tasks are never rendered. **Caveat:** `callTool` replaces `data` with whatever the called tool returns. Either re-call `show_todays_tasks` straight afterwards, or keep a local copy of the list and only commit the server result once the refresh comes back. Check this in the inspector first.
- Footer actions: "Refresh" (`callTool('show_todays_tasks', …)`) and "Plan my day" (`sendPrompt('Help me plan my day around these tasks')`).
- Theme: follow `hostContext.theme` (light/dark). Use `hostContext` timezone/locale when it is available.
- Empty state: "All done for today 🎉".
- **Styling exception:** the iframe is a standalone single-file bundle, and the Vuetify plugin is not registered there. We will use scoped plain CSS in this one file, which goes against the CLAUDE.md "no custom CSS" rule. Record this in CLAUDE.md so it isn't flagged in review.
- CSP: the defaults are fine. Data is inlined and tool calls go through the host bridge, so no extra origins are needed.

## Implementation steps

1. **Spike (½ day):** create a minimal `app/mcp/todays-tasks.vue` that echoes its input. Run `pnpm dev` and check it in the DevTools MCP Inspector. Confirm that `tools/list` shows `_meta.ui.resourceUri`, that `ui://mcp-app/...` is served through the auth middleware, and how `callTool` handles `data`.
2. **Timezone fix (test-first):** add `dayRangeInTimeZone` with unit tests. Cover Europe/London BST midnight and Pacific/Auckland, which is the regression the existing comment in `dayRange.ts` describes.
3. **Payload builder:** `getTodaysTasksPayload` and the shared types.
4. **App handler:** wire it to the payload builder.
5. **UI:** list rendering, complete toggle, open link, refresh, plan prompt, theme, empty and loading states.
6. **Optional:** add a `timezone` input to `get_todos` as well, so plain-text answers agree with the widget.
7. **Docs:** CLAUDE.md, covering the `app/mcp/` folder, the styling exception and the timezone input.
8. **Review:** run `code-improvement-advisor` on the branch, then open a PR against the parent task's branch (as CLAUDE.md requires).

## Tests

Following the project convention (each MCP tool has a paired test task and branch: `write-a-test-for-the-'show_todays_tasks'-mcp-tool`):

`test/unit/mcp/show-todays-tasks.test.ts` (uses the `mcpTest` fixture):
- the tool appears in `tools/list` with a UI resource URI
- `resources/read` on that URI returns `text/html;profile=mcp-app`
- empty user → `today: []`, `overdue: []`, `counts` all zero
- a todo due today (in the given timezone) lands in `today` with its list name
- a subtask due today is excluded from `today`, `overdue` and `counts`
- a `'Closed'` todo due today is excluded from `today` and `counts`
- an open todo due yesterday lands in `overdue`; a `'Closed'` one does not
- a todo with `null` status is treated as open
- timezone boundary: a todo at 23:30Z appears for `Europe/London` (BST) "tomorrow" but not for `UTC`
- invalid timezone → `isError`
- `dayRangeInTimeZone` unit tests

## Open questions

1. ~~Should subtasks due today be shown?~~ **Decided: no.** Only top-level todos (`parent_id is null`) are shown.
2. ~~Should completed tasks stay visible?~~ **Decided: hide them.** Ticking a task removes its row.
3. Should "Plan my day" stay a `sendPrompt`, or become a proper MCP prompt (`server/mcp/prompts/plan-my-day.ts`)?
4. Later: a quick-add input in the widget that calls `create_todo` with today's due date?
