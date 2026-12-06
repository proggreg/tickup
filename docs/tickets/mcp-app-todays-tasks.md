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
  // name auto-derived from the filename: 'todays-tasks' (app names MUST be kebab-case)
  title: "Today's tasks",               // set explicitly; the auto title is "Todays Tasks.Tool"
  description: "Show the user's tasks due today and any overdue tasks as an interactive checklist.",
  inputSchema: {
    timezone: z.string().optional().describe('IANA timezone of the user, e.g. Europe/London. Defaults to UTC.'),
    includeOverdue: z.boolean().optional().describe('Include overdue tasks (default true)'),
    completeTodoId: z.number().optional().describe('Close this todo, then return the refreshed list'),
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
- Checkbox: the row fades out and is removed straight away, then `callTool('todays-tasks', { timezone, completeTodoId: id })`. The handler closes the todo (`status: 'Closed'`) and returns the refreshed payload, which replaces `data`. A `null` result means the call failed, so the row comes back with an error. Completed tasks are never rendered. See the spike findings for why this doesn't go through `update_todo`.
- Footer actions: "Refresh" (`callTool('todays-tasks', { timezone })`) and "Plan my day" (`sendPrompt('Help me plan my day around these tasks')`).
- Theme: follow `hostContext.theme` (light/dark). Use `hostContext` timezone/locale when it is available.
- Empty state: "All done for today 🎉".
- **Styling exception:** the iframe is a standalone single-file bundle, and the Vuetify plugin is not registered there. We will use scoped plain CSS in this one file, which goes against the CLAUDE.md "no custom CSS" rule. Record this in CLAUDE.md so it isn't flagged in review.
- CSP: the defaults are fine. Data is inlined and tool calls go through the host bridge, so no extra origins are needed.

## Spike findings (#7782)

Verified against a running dev server (toolkit 0.16.0):

1. **`vue` must be a direct dependency.** The toolkit bundles each app with its own Vite build, and pnpm doesn't hoist `vue`, so the build failed (`Rollup failed to resolve import "vue"`) and Nuxt wouldn't start. Fixed by `pnpm add vue@3.5.22`, the version Nuxt already uses.
2. **Apps are not on `/mcp` by default.** The toolkit attaches apps to a named `apps` handler, and `/mcp` only serves unattached tools (`defaultHandlerStrategy: 'orphans'`). `/mcp/apps` fell through to the Nuxt page router and got the Supabase login redirect. Fixed with `mcp.defaultHandlerStrategy: 'all'` (the project has no other named handlers). The app is now on `/mcp` behind the existing auth middleware.
3. **Auth works.** `tools/list`, `tools/call` and `resources/read ui://mcp-app/todays-tasks` all return 401 without a session and 200 with one.
4. **The protocol shape is as expected.** The tool carries `_meta.ui.resourceUri = ui://mcp-app/todays-tasks` (plus the `openai/*` keys). `tools/call` returns `structuredContent` and an embedded `text/html;profile=mcp-app` resource (about 95 KB) with a CSP meta tag and the data inlined.
5. **App names must be kebab-case** (`/^[a-z0-9][a-z0-9-]{0,63}$/`). The tool is `todays-tasks`, not `show_todays_tasks`. Set `title` explicitly; the auto-derived one is `"Todays Tasks.Tool"`.
6. **`callTool` behaviour:** it only replaces `data` when the result has `structuredContent`. Plain-text results (like `update_todo`'s) and errors both come back as `null`, so the widget can't tell success from failure through `update_todo`. Decision: completion goes through the app's own tool via `completeTodoId`. It returns the fresh payload in one round trip, and `null` reliably means failure.
7. **No hot reload for apps.** Apps are built once at dev-server start; restart `pnpm dev` after editing `app/mcp/*.vue`.
8. **Local testing without Supabase:** the middleware only checks that an `sb-*-auth-token` cookie exists, so a dummy cookie plus placeholder `SUPABASE_URL`/`SUPABASE_KEY` is enough to exercise an echo app.

## Implementation steps

1. ~~**Spike**~~ ✅ done; see the spike findings.
2. **Timezone fix (test-first):** add `dayRangeInTimeZone` with unit tests. Cover Europe/London BST midnight and Pacific/Auckland, which is the regression the existing comment in `dayRange.ts` describes.
3. **Payload builder:** `getTodaysTasksPayload` and the shared types.
4. **App handler:** wire it to the payload builder.
5. **UI:** list rendering, complete toggle, open link, refresh, plan prompt, theme, empty and loading states.
6. **Optional:** add a `timezone` input to `get_todos` as well, so plain-text answers agree with the widget.
7. **Docs:** CLAUDE.md, covering the `app/mcp/` folder, the styling exception and the timezone input.
8. **Review:** run `code-improvement-advisor` on the branch, then open a PR against the parent task's branch (as CLAUDE.md requires).

## Tests

Following the project convention (each MCP tool has a paired test task and branch: `write-a-test-for-the-'todays-tasks'-mcp-tool`):

`test/unit/mcp/todays-tasks.test.ts` (uses the `mcpTest` fixture):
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
- `completeTodoId`: the todo is closed in the DB and missing from the returned payload; another user's todo id → `isError`
- regression (spike): `todays-tasks` is listed on the default `/mcp` route, not only `/mcp/apps`
- `dayRangeInTimeZone` unit tests

## Decisions

1. **Subtasks:** not shown. Only top-level todos (`parent_id is null`).
2. **Completed tasks:** hidden. Ticking a task removes its row.
3. **"Plan my day":** stays a `sendPrompt` button; it won't become a reusable MCP prompt.
4. **Quick-add:** not in scope.
