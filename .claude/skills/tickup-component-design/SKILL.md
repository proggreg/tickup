---
name: tickup-component-design
description: Design how a tickup UI component looks and behaves before it is built, covering placement, states, interaction, phone, dark mode and accessibility. Compares options in a live mockup that uses the app's real Vuetify theme, then writes a design a developer can build from. Use whenever the user wants to design, redesign, mock up or rethink a tickup component, row, menu, card, panel, dialog or control, asks "how should X look" or "where should this button go", or hands over a tickup UI task that has no design yet (such as "Make subtasks expandable in lists menu"), even if they only say "design this task". Not for planning a feature across database, API and UI (use tickup-feature-plan), auditing finished pages (use design-review) or creating a brand or design system (use design-consultation).
argument-hint: "[component or tickup task id]"
---

# Tickup component design

Turn a UI request into a design someone can build without asking what happens when.
The deliverable is two files in `docs/design/<task-id>-<slug>/`:

- `mockup.html`: the options and every state, in real Vuetify with the app's theme
- `design.md`: the decisions, using the template in step 5

Do not change app code while using this skill. Building comes after the user has
picked a direction.

A finished example is in `example/` (task #460, "Make subtasks expandable in lists
menu"). Read `example/design.md` before your first design to see the expected depth.

## 1. Find out what is really being asked

Read the task with the tickup MCP (`get_todo`, or `search_todos` by name) and its
parent, which often holds the reason. If the MCP is unavailable, say so and work
from the user's words.

Then match the request to a component by the problem it describes, not by its name.
In #460, "lists menu" sounds like `List/Menu.vue`, but that is the Rename/Delete
menu. The description ("lists can be very long") is about the rows in
`List/Simple.vue`. If two readings are still plausible, ask.

Write one sentence: who is stuck, on which screen, and what gets better.

## 2. Read what exists

The code settles most design questions, and mistakes here cost the most later.

1. **The component and everything that uses it.** Search for its auto-import name
   (`List/Row.vue` is `<ListRow>`). A shared component changes on every screen that
   uses it, so new behaviour should be opt-in through a slot or prop.
2. **The nearest precedent.** Reuse the app's answer before inventing one:

   | Need | Follow |
   |---|---|
   | Expand or collapse, remembered per list | `List/Table.vue` with `List/TableGroup.vue` |
   | Pick from a few values | `Priority/Menu.vue`, `TaskType/Menu.vue` |
   | Menu on desktop, bottom sheet on phones | `List/Sort.vue` |
   | Right-click or "more" actions | `App/ContextMenu.vue` |
   | Card with a title, count and body | `HomePage/Column.vue` |
   | Number at a glance | `App/StatCard.vue` |
   | Nothing to show | `App/EmptyState.vue` |

3. **The data.** Follow it from `server/api/` through `app/stores/lists.ts` to the
   component. Ask whether everything the design shows is actually loaded, and
   whether it stays right after an edit. A todo can exist as separate copies in
   `currentList`, `currentTodo.subtasks`, `todaysTodos` and others, and changing one
   does not change the rest. A design that relies on missing data is not finished.
4. **Look and feel.** `config/vuetify.ts` is the source of truth for colours and
   defaults. The user's "Tickup Design System" canvas (find it with
   `list_artifacts`, if available) shows type sizes, radii and shadows. Where they
   disagree, the config wins.

## 3. Compare options

Sketch two or three options that differ in structure (where the control sits, what
opens, what is hidden), not in colour or spacing. Judge each against:

- the problem sentence from step 1
- the existing precedent: the same action should look the same everywhere
- the narrowest case: a 375px phone, a long name, every optional icon showing
- what it does to people who do not need the feature

Choose one and say why the others lost. Ask the user only about choices that change
what gets built and that the code cannot answer. Give each a recommended answer.

## 4. Mock it up

From the repo root:

```bash
node .claude/skills/tickup-component-design/scripts/new-mockup.mjs docs/design/<task-id>-<slug>/mockup.html "<title>"
```

This copies the theme, component defaults and Vuetify version from the app. Fill it in:

- Start from the real component's template and scoped CSS, so the mockup shows the
  change and not a lookalike.
- Add one entry to `states` per option, then one per state of the chosen option.
- Use believable task names, including a long one.

It needs Vue templates in the browser, so write closing tags in full (`<v-icon></v-icon>`).
It also needs a network connection for the CDN files.

### States to cover

Go through the list and skip on purpose, not by accident: default, hover and focus,
selected, empty, one item, many items, long text, closed task, overdue task, loading
or still saving (a new task has no `id` yet), failed save.

### Look at it

Open it with `/browse` or the browser pane (serve the folder if `file://` is blocked)
and take screenshots. Reading the markup is not enough: in the example, two dark mode
faults and a wrapping date only showed up in the screenshots.

1. Desktop, about 1000px wide
2. Phone, 375px wide: measure how much width the task name has left
3. Dark, with `?theme=dark`
4. Keyboard: Tab to the control, use Enter and Space, check that focus is visible

Fix what you find, then show the user the mockup and your recommendation.

## 5. Write the design

```markdown
# <Component>: <what changes>

**Task:** <link>
**Problem:** <the sentence from step 1>
**Mockup:** mockup.html

## Design
<The chosen option in a few sentences, as the user experiences it.>

## Options considered
<One line each: what it was and why it lost.>

## Behaviour
| Situation | What happens |
|---|---|
<Every state from step 4, and every rule that is not obvious from the mockup.>

## Components
<Each new or changed file: props, slots, emits, and the Vuetify components used.
Say who else uses a changed component and why they are unaffected.>

## Data
<Where each value comes from, what is missing today, what must stay in sync.>

## Accessibility
<Element, accessible name, ARIA state, keyboard, target size.>

## Tests
<Behaviour to prove, and the file it goes in.>

## Out of scope

## Open questions
<Each with a recommended answer. Remove once answered.>
```

Check that every path named exists or is marked new, and that each rule in Behaviour
has a test.

## 6. Hand over

Once the user agrees, offer to add the design to the task. This edits their real task
list, so wait for a yes. Keep the existing description and append the Design, Behaviour
and Components sections, since whoever builds it may only see the task text.
`https://tickup.gregfield.dev/todo/<id>` links to a task.

Then point to the next step: `/tickup-feature-plan <id>` if the design needs API or
database work or more than one pull request. Otherwise it can be built directly.

## House rules

- **Vuetify first.** Use props, slots and utility classes (`pa-4`, `ga-3`,
  `text-body-2`). Older components have a lot of scoped CSS; do not take that as
  permission. If a design needs custom CSS, name it in the design and say which prop
  fell short.
- **Colours come from the theme**: `color="primary"`, `text-error`,
  `rgb(var(--v-theme-surface))`. `test/unit/no-hardcoded-redesign-colours.test.ts`
  fails on the redesign hex values. Status colours are the user's own, from
  `useSettingsStore().statuses`.
- **Type:** Manrope 700/800 for titles and numbers, Inter for the rest.
- **Closed means `isTodoClosed(status)`** from `useTodoStatus`, which also accepts
  "Done". Status names are customisable, so do not design around the word "Closed".
- **Icon-only buttons** need an `aria-label` that names the task they act on.

### Traps

| Trap | Instead |
|---|---|
| `text-secondary` is black on black in dark mode | `text-medium-emphasis` |
| `primary-container` is not defined in the dark theme, so the fill disappears | Add it to the theme, or do not rely on the fill alone |
| `background: white` in older components breaks dark mode | `rgb(var(--v-theme-surface))` |
| `v-sheet` defaults to 300px wide with padding and a shadow | Set `width`, or use a `v-card` or `div` |
| `v-btn` defaults to `plain`, which looks faded | `variant="text"` for icon buttons |
| A 32px button makes a list row taller | Add `my-n2` |
| The phone *layout* follows the device, but `useDisplay()` follows the width | Check a narrow desktop window as well |
| Hover-only controls do not exist on touch | Keep them visible, or give phones another way |
