# tickup-current-task

A Claude Code mod that shows the tickup task currently being worked on.

## How it finds the task

- **Git branch**: at session start, after `git checkout` / `git switch`, and on Refresh, it looks up the todo whose `githubBranchName` is the checked-out branch (tickup MCP `get_todo`).
- **Tickup tool calls**: an `update_todo` that sets a status containing "progress" makes that todo current; a `get_todo` / `create_todo` that returns an In Progress todo does too. Later status changes to the current todo update it.

It talks to the tickup MCP server already connected to the session (`Tickup_Prod`, else `tickup`, or whichever tickup server the last tool call used).

## Where it shows

- **Pane** "Tickup task": name, status, parent, list, branch, with a Refresh button (a compact glance when shown as a widget).
- **Band** above the prompt, with Refresh and Hide buttons.
- **Status line**: `tickup #<id>: <name>`.
- **`/tickup-task`**: refresh and report the task; `/tickup-task hide` / `show` toggles the band.
- **`current_task` tool**: lets Claude report the tracked task (`mcp__tickup-current-task__current_task`).

These need a surface that draws mod UI (the terminal, or the desktop app). A cloud session viewed in the Claude app may attach none; the task is still tracked and `current_task` reports it.

## Install

It lives in `.claude/skills/tickup-current-task`, so Claude Code sessions in this repository pick it up. To install it elsewhere, at the prompt of a terminal session:

```
/plugin install tickup-current-task --marketplace proggreg/tickup
```

or from a shell: `claude plugin install tickup-current-task --marketplace proggreg/tickup`.

## Develop

```
claude plugin validate .claude/skills/tickup-current-task
claude plugin test .claude/skills/tickup-current-task
```
