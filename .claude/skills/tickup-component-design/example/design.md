# List view: expandable subtasks

**Task:** [#460 Make subtasks expandable in lists menu](https://tickup.gregfield.dev/todo/460)
**Problem:** Someone scanning a list can't tell tasks from subtasks, because the list
view shows both as identical rows, and the subtasks make the list long.
**Mockup:** [mockup.html](mockup.html)

"Lists menu" here means the rows of the list page (`List/Simple.vue`), not
`List/Menu.vue`, which is the Rename/Delete menu.

## Design

A task with subtasks gets a small arrow before its checkbox and a count such as 1/3
after its name. Subtasks are hidden until the arrow is pressed, then appear indented
underneath as normal rows that can be ticked and opened. The app remembers what was
expanded in each list. A list without subtasks looks exactly as it does today.

## Options considered

- **A. Arrow before the checkbox (chosen).** Matches the group arrows in the Table
  view, and the indent lines subtasks up under the parent's name.
- **B. Count button after the name.** Saves 36px, but puts a third thing with an arrow
  beside the due date and the hover arrow, and its position moves with the icons.
- **C. Open the full subtask panel inside the row.** Brings add, sort and rename, but
  makes the list longer, which is the problem. The side panel already does this.

## Behaviour

| Situation | What happens |
|---|---|
| First visit | Everything is collapsed. |
| Press the arrow | Subtasks slide open or shut. The task itself does not open. |
| Press anywhere else on the row | Opens the task, as now. |
| Return to the list | Expanded tasks are still expanded (per list, in this browser). |
| No task in the card has subtasks | No arrow column, so no indent. |
| Closed subtask, open parent | Stays under its parent, faded, and counts as done. It does not appear under Completed. |
| Open subtask, closed parent | Shown at the top level of the open card, so open work is never hidden. |
| Parent is not in this list | Shown at the top level. |
| Subtask of a subtask | Nests again. The indent stops growing after two levels. |
| Sort changed | Applies to top-level tasks, and to subtasks within each parent. |
| Long name | The name truncates. Count, icons and date do not. |
| Phone | Same design. The hover arrow at the end of the row is removed, giving the name 30px back. |
| Open count in the page header | Counts top-level tasks only. The header counts subtasks today and the side nav does not, so the two disagree. |

At 375px a top-level name has about 105 to 119px, and one two levels down with its own
subtasks about 59px. That depth should be rare, and the arrow and count still work.

## Components

- **`app/utils/taskTree.ts` (new):** `taskTree(tasks, isClosed)` returns
  `{ task, children }[]` for the top level, following the nesting rules above. It is
  pure, so the rules can be unit tested. It must keep input order, because sorting
  happens in the store, and must not lose tasks if parents form a loop.
- **`app/components/List/TreeRow.vue` (new):** props `node`, `depth`, `gutter`,
  `expanded: string[]`; emits `toggle: [id: string]`. Renders a `ListRow`, then its
  children in a `v-expand-transition`.
- **`app/components/List/Row.vue`:** gains optional `prepend` and `meta` slots, and
  `d-none d-sm-inline-flex` on the hover arrow. `Calendar/DayTasks.vue` also uses this
  component. It passes no slots, so only the phone arrow changes there.
- **`app/components/List/Simple.vue`:** builds both cards from `taskTree`, using
  `isTodoClosed` in place of the comparison with "Closed". Holds the expanded ids and
  saves them under `list-expanded-<listId>`, the way `List/Table.vue` does.
- **`app/pages/list/[id]/index.vue`:** `openCount` skips tasks nested under a parent.

The arrow is `v-btn` with `mdi-menu-right` / `mdi-menu-down`, `variant="text"`,
`size="32"`, `class="my-n2 ms-n2"`. The count is `text-caption text-medium-emphasis`.
The only inline styles are the 30px indent (checkbox plus gap) and the 32px spacer,
which match no Vuetify spacing step.

## Data

`GET /api/list/:id` already returns subtasks with their `parentId`, so nesting needs
no API change. Two gaps do need work:

1. **Most new subtasks never reach the list.** `addSubtask` in `app/stores/lists.ts`
   sends no `listId`, so the row is saved without a list and the list page never loads
   it. Without a fix, adding a subtask in the app shows no arrow on its parent. See the
   open question.
2. **The list's copies go stale.** `addSubtask` and `deleteSubtask` only update
   `currentTodo.subtasks`, and ticking a subtask in the side panel changes that copy
   only. `getCurrentList` does not refetch the same list, so counts would stay wrong.
   These actions must update `currentList.todos` too, as `setLoadedDates` does for dates.

## Accessibility

- The arrow is a real button with `aria-expanded`, `aria-controls` and a label such as
  "Show subtasks of Renew passport". Tab reaches it, Enter and Space work.
- Subtasks sit in a `role="group"` labelled "Subtasks of Renew passport".
- The count reads as "1 of 3 subtasks done".
- The arrow is 32 by 32px, above the 24px minimum, and rows stay 44px high.
- Known fault to fix alongside: the selected row has no highlight in dark mode, because
  `primary-container` is missing from the dark theme. `background: white` on the cards
  in `List/Simple.vue` also needs to become the theme surface colour.

## Tests

- `test/unit/task-tree.test.ts` (new): nesting, order kept, closed subtask under open
  parent, open subtask of closed parent, missing parent, nested levels, loops.
- `test/nuxt/list-simple.test.ts` (new): collapsed at first, arrow toggles without
  opening the task, state restored per list, no gutter without subtasks, count text.
- `test/nuxt/lists-subtasks.test.ts` (new): adding, ticking and deleting a subtask
  updates the open list.
- `e2e/todos/subtasks/expand-in-list.spec.ts` (new): add a subtask in the panel, see the
  arrow, expand it, reload, still expanded. Run at desktop and phone widths.

## Out of scope

- Table and Board views, which still show subtasks as separate rows and cards.
- Adding, reordering or dragging subtasks in the list.
- "Expand all". Worth adding only if people ask.

## Open questions

1. **Should a new subtask join its parent's list?** Recommended: yes. Set `listId` from
   the parent when creating one, in the app and in the MCP `create_todo` tool, and fill
   it in for existing subtasks with a migration. The cost is that more subtasks appear
   as separate items in Table and Board until those views handle nesting.
