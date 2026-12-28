# Table and Board views: subtasks inside their parent

**Task:** [#14898](https://tickup.gregfield.dev/todo/14898). Follows [#460](https://tickup.gregfield.dev/todo/460), which covers the List view.
**Problem:** Someone looking at a list as a table or board sees subtasks as separate
rows and cards, so one project fills several groups and nothing shows what belongs to it.
**Mockup:** [mockup.html](mockup.html). The status circles work, so both rules can be tried.

**Status:** option 1, families stay together, chosen on 2026-12-28.

## Design

Both views group by status, and a subtask's status often differs from its parent's.
Families stay together anyway: a subtask is shown inside its parent, with its own status
circle, and group counts count parents.

- **Table:** an arrow before the status circle and a count after the name. Expanding
  adds indented rows underneath.
- **Board:** the count on the card becomes a button that opens a checklist in the card.

What is expanded is shared between List, Table and Board.

## Options considered

1. **Families stay together (chosen).** One rule in all three views. A started
   project is one row or card. The cost: a started subtask of an Open task is not listed
   under In Progress, and subtasks can't be dragged between columns.
2. **Status decides.** A subtask leaves its parent when their statuses differ, and is
   labelled "in Move house". Every group is exact and every card can be dragged. But once
   a project is In Progress, all its Open subtasks scatter again, which is the problem
   being solved.
3. **Keep everything separate, add the parent's name.** Smallest change. Shows what
   belongs together, but the views stay just as long.

## Behaviour

| Situation | What happens |
|---|---|
| First visit | Collapsed. |
| Press the arrow or count | Subtasks show or hide. The task does not open. |
| Press a subtask | Opens that subtask. |
| Press a subtask's status circle | Status menu, in both views. On the board this replaces dragging. |
| Subtask changes status | It stays where it is. Its circle and the parent's count update. |
| Parent changes status, or its card is dragged | The whole family moves. Subtask statuses do not change. |
| Parent is closed with open subtasks | The open ones move out to their own status group, labelled "in Move house", so open work is never hidden. |
| Parent is reopened | They move back under it. |
| Parent is deleted | Its subtasks go too. The database already deletes them. |
| Group and column counts | Count what is listed directly: parents, plus subtasks that have moved out. |
| Sorting in the table | Applies to parents, and to subtasks within each parent. |
| Subtask of a subtask | Table: has its own arrow, and the indent stops growing after two levels. Board: listed in the same checklist, one step in. |
| Long names | Truncate. Counts, dates and circles do not. |
| No subtasks in the list | No arrow column. Looks as it does today. |
| Phone | Same design. The table already hides due dates; an expanded board card shows them. |

At 375px, names two levels down in the table keep about 200px.

## Components

- **`app/utils/taskTree.ts` (new, shared with #460):** the same nesting rule. Nodes also
  carry the parent's name for the "in ..." label.
- **`app/composables/useExpandedTasks.ts` (new):** the expanded ids, saved under
  `list-expanded-<listId>`. #460 kept this in `List/Simple.vue`; three views now need it.
- **`app/components/Todo/StatusMenu.vue` (new):** the circle and menu now inside
  `List/TableGroup.vue`. Prop `task`; emits `select: [status: string]`. It colours the
  circle by the task's own status, because a subtask can differ from its group.
- **`app/components/List/Table.vue`:** groups top-level nodes and sorts each level.
- **`app/components/List/TableGroup.vue`:** takes nodes in place of `todos`. The first
  column grows from 40 to 72px when the list has subtasks. A subtask's circle sits in the
  name cell, which indents it without extra columns. Its own arrow uses `ms-n10`.
- **`app/components/Board/Column.vue`:** cards come from top-level nodes. The existing
  count, which reads `todo.subtasks` and so never appears here, becomes a small text
  `v-btn` that opens the checklist in a `v-expand-transition`.

New CSS: the 72px column width, which Vuetify has no prop for on a plain table, and
`min-width: 0` on `.lane`, without which a long subtask name stretches the column.
Table rows appear without animation, because table rows can't use the transition.

## Data

`GET /api/list/:id` already returns subtasks with `parentId`. Gaps:

1. **Subtasks added in the app have no list**, so they are not loaded, as in #460. Its
   design suggested giving them their parent's list. Note that #11319 plans for subtasks
   without a list to stay that way, so the two need one answer. See the open question.
2. **Deleting a parent leaves its subtasks on screen.** `deleteTodo` removes only the
   parent from the store, so its subtasks would jump to the top level until a reload. It
   must remove descendants too.
3. **Copies go stale** when a subtask changes in the side panel or task page, as in #460.

## Accessibility

- Arrow and count are buttons with `aria-expanded` and a label such as "Show subtasks of
  Move house, 1 of 3 done". Enter and Space work.
- Status circles are labelled "Status: Open. Change status of Book the van".
- The board checklist is a `role="group"` labelled "Subtasks of Move house". Table rows
  can't be grouped that way, so subtask rows need hidden text: "Subtask of Move house".
- In dark mode, counts and closed card titles use the `secondary` colour, which is black
  on black. Change them to `medium-emphasis` in the lines this design touches.

## Tests

- `test/unit/task-tree.test.ts` (new, shared with #460): mixed statuses stay nested, open
  subtask of a closed parent moves out with the parent's name, and back on reopening.
- `test/nuxt/list-table.test.ts`: collapsed at first, toggle does not open the task, count
  excludes nested tasks, sorting within a parent, subtask circle uses its own status.
- `test/nuxt/board-column.test.ts`: no card for a nested subtask, count opens the
  checklist, status menu saves the subtask, moved-out card shows its parent.
- `test/nuxt/lists-subtasks.test.ts` (new, shared with #460): deleting a parent removes its
  subtasks from the store.
- `e2e/lists/subtasks-in-table-and-board.spec.ts` (new): expand in List, still expanded in
  Table and Board. Drag a parent card and its subtasks follow.

## Out of scope

- Dragging subtasks, or dropping a card on another to make it a subtask.
- The progress bar in #8596. Its "3/8" count is covered here and in #460.
- **Existing fault:** tasks with no status are missing from Table and Board, because
  neither has a group for them. Tasks made through the MCP can have no status.

## Open question

**Should subtasks take their parent's list?** Recommended: yes, and update #11319 to
   match. Otherwise most subtasks appear in none of the three views.
