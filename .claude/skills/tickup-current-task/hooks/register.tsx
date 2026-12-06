import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register, ToolCallResult } from 'claude-code'

import type { CurrentTask } from '../types'

const task = atom({ plugin: 'tickup-current-task', key: 'task' } as const, null, { shape: 'task-1' })
const branch = atom({ plugin: 'tickup-current-task', key: 'branch' } as const, null)
const isHidden = atom({ plugin: 'tickup-current-task', key: 'isHidden' } as const, false)

const PANE = 'tickup-current-task'
const PANE_TITLE = 'Tickup task'

// mcp__<server>__<tool>, for any server whose name mentions tickup.
const TICKUP_TOOL = /^mcp__(.*tickup.*)__(get_todo|update_todo|create_todo)$/i
// Tried in order until one answers; a server seen in a tickup tool call goes first.
const SERVERS = ['Tickup_Prod', 'tickup']

type Todo = {
  id?: number
  name?: string
  status?: string | null
  githubBranchName?: string | null
  parentId?: number | null
  list?: { name?: string | null } | null
}

const isInProgress = (status: unknown) =>
  typeof status === 'string' && /progress/i.test(status)

/** Pulls the text out of whatever an MCP result looks like. */
function textOf(value: unknown): string {
  if (typeof value === 'string') return value
  if (Array.isArray(value)) return value.map(textOf).join('')
  if (value && typeof value === 'object') {
    const v = value as Record<string, unknown>
    if (typeof v.text === 'string') return v.text
    if ('content' in v) return textOf(v.content)
    if ('result' in v) return textOf(v.result)
  }
  return ''
}

/** The first todo in an MCP result (a todo, an array of todos, or { data }). */
function todoOf(value: unknown): Todo | null {
  let parsed: unknown = value
  const text = textOf(value)
  if (text) {
    try {
      parsed = JSON.parse(text)
    } catch {
      return null
    }
  }
  if (Array.isArray(parsed)) parsed = parsed[0]
  if (parsed && typeof parsed === 'object' && 'data' in parsed) {
    parsed = (parsed as { data: unknown }).data
    if (Array.isArray(parsed)) parsed = parsed[0]
  }
  if (!parsed || typeof parsed !== 'object') return null
  const todo = parsed as Todo
  return typeof todo.id === 'number' && typeof todo.name === 'string' ? todo : null
}

function toTask(todo: Todo, source: CurrentTask['source']): CurrentTask {
  return {
    id: todo.id as number,
    name: todo.name as string,
    status: todo.status ?? null,
    branch: todo.githubBranchName ?? null,
    parentId: todo.parentId ?? null,
    listName: todo.list?.name ?? null,
    source,
  }
}

function statusLine(current: CurrentTask | null) {
  if (!current) return undefined
  const name = current.name.length > 50 ? `${current.name.slice(0, 49)}…` : current.name
  return `tickup #${current.id}: ${name}`
}

// What the last $.ui.open of the pane answered: whether a surface draws it.
let pane: { isPlaced: boolean; reason?: string } | null = null

async function openPane($: EngineInterface) {
  try {
    const opened = await $.ui.open({ id: PANE, title: PANE_TITLE })
    pane = { isPlaced: opened.isPlaced, reason: (opened as { reason?: string }).reason }
  } catch (error) {
    pane = { isPlaced: false, reason: String(error) }
  }
}

// The server name that last answered; a tickup tool call sets it too.
let server: string | null = null

async function getTodo($: EngineInterface, args: Record<string, unknown>) {
  const tried = server ? [server, ...SERVERS.filter(s => s !== server)] : SERVERS
  for (const name of tried) {
    try {
      const result = await $.mcp.call(name, 'get_todo', args)
      if (result.isError) continue
      server = name
      return todoOf(result.structuredContent ?? result.content)
    } catch {
      // Not connected under this name: try the next.
    }
  }
  return null
}

async function setTask($: EngineInterface, next: CurrentTask | null) {
  const before = await read($, task)
  await update($, task, () => next)
  $.ui.status(statusLine(next))
  // A newly found task brings the pane up if the person closed it.
  if (next && next.id !== before?.id) void openPane($)
}

/** Looks up the todo linked to the checked-out git branch. */
async function refreshFromBranch($: EngineInterface) {
  const git = await $.process.run(['git', 'branch', '--show-current'])
  const name = git.exitCode === 0 ? git.stdout.trim() : ''
  await update($, branch, () => name || null)
  if (!name) return null
  const todo = await getTodo($, { githubBranchName: name })
  if (todo) await setTask($, toTask(todo, 'branch'))
  return todo
}

type ToolEvent = { tool: string; [arg: string]: unknown }

/** Follows a finished tool call: branch switches and tickup todo calls. */
async function follow($: EngineInterface, e: ToolEvent, ran: ToolCallResult) {
  // A branch switch may change the task.
  if (e.tool === 'Bash') {
    const command = String((e as { command?: unknown }).command ?? '')
    if (/\bgit\s+(checkout|switch)\b/.test(command)) {
      void refreshFromBranch($).catch(() => undefined)
    }
    return
  }

  const match = TICKUP_TOOL.exec(e.tool)
  if (!match || 'deny' in ran || (ran as { isError?: boolean }).isError) return
  server = server ?? match[1] ?? null
  const [, , action] = match
  const current = await read($, task)
  const args = e as Record<string, unknown>

  if (action === 'update_todo') {
    const id = Number(args.id)
    if (isInProgress(args.status)) {
      // Claimed: the result may hold the todo, else look it up.
      const todo = todoOf(ran.result) ?? (await getTodo($, { id: String(id) }))
      if (todo) await setTask($, toTask(todo, 'tool'))
    } else if (current && current.id === id && typeof args.status === 'string') {
      await setTask($, { ...current, status: args.status })
    }
  } else {
    const todo = todoOf(ran.result)
    if (todo && isInProgress(todo.status)) await setTask($, toTask(todo, 'tool'))
    else if (todo && current && todo.id === current.id) {
      await setTask($, { ...toTask(todo, current.source) })
    }
  }
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'tickup-task',
      description: 'Show or refresh the tickup task being worked on (args: hide | show)',
    })
    await $.tool.register({
      name: 'current_task',
      description:
        'The tickup task currently being worked on, as this session tracks it: id, name, status, branch, parent, list, and how it was found. Returns null when none is known.',
      isReadOnly: true,
      isConcurrencySafe: true,
      isDeferred: false,
    })
    $.ui.status(statusLine(await read($, task)))
    void openPane($)
    void refreshFromBranch($).catch(() => undefined)

    return next(e)
  })

  // An app that connects after the session started gets the pane too.
  on('session.attach', async ($, e, next) => {
    const attached = await next(e)
    void openPane($)

    return attached
  })

  on('command.run', { command: 'tickup-task' }, async ($, e) => {
    const arg = String((e as { args?: unknown }).args ?? '').trim()
    if (arg === 'hide' || arg === 'show') {
      await update($, isHidden, () => arg === 'hide')
      return { text: `Tickup task band ${arg === 'hide' ? 'hidden' : 'shown'}.` }
    }
    await refreshFromBranch($).catch(() => null)
    await openPane($)
    const current = await read($, task)
    if (!current) {
      const name = await read($, branch)
      return {
        text: name
          ? `No tickup task is linked to branch ${name}.`
          : 'No tickup task found (not on a git branch).',
      }
    }
    return {
      text: `Working on tickup #${current.id}: ${current.name} [${current.status ?? 'no status'}]`,
    }
  })

  on('tool.call', async ($, e, next) => {
    const ran = await next(e)
    await follow($, e as ToolEvent, ran).catch(() => undefined)

    return ran
  })

  on('tool.call', { tool: 'mcp__tickup-current-task__current_task' }, async $ => ({
    // A tool's result is text for the model, not an object.
    result: JSON.stringify({
      task: await read($, task),
      branch: await read($, branch),
      isBandHidden: await read($, isHidden),
      pane,
      surfaces: await $.session.surfaces(),
    }),
  }))

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const { Box, Button, Text } = $.ui.resolve(e)
    const current = await read($, task)
    const branchName = await read($, branch)

    if (!current) {
      return (
        <Box flexDirection="column">
          <Text dimColor>No tickup task found.</Text>
          <Text dimColor>
            {branchName ? `Branch ${branchName} has no linked task.` : 'Not on a git branch.'}
          </Text>
          <Button key="refresh" label="Refresh" onPress={() => refreshFromBranch($).catch(() => null)} />
        </Box>
      )
    }

    const done = /closed|done|complete/i.test(current.status ?? '')
    if (e.props.placement === 'widget') {
      return (
        <Box flexDirection="column">
          <Text bold color={done ? 'green' : 'cyan'}>#{current.id}</Text>
          <Text maxLines={2}>{current.name}</Text>
        </Box>
      )
    }

    return (
      <Box flexDirection="column" gap={1}>
        <Box flexDirection="column">
          <Text bold color={done ? 'green' : 'cyan'}>tickup #{current.id}</Text>
          <Text bold>{current.name}</Text>
        </Box>
        <Box flexDirection="column">
          <Text>Status: {current.status ?? 'no status'}</Text>
          {current.parentId ? <Text>Parent: #{current.parentId}</Text> : null}
          {current.listName ? <Text>List: {current.listName}</Text> : null}
          {current.branch ? <Text>Branch: {current.branch}</Text> : null}
          <Text dimColor>
            Found from {current.source === 'branch' ? `git branch ${current.branch ?? ''}` : 'a tickup tool call'}
          </Text>
        </Box>
        <Button key="refresh" label="Refresh" onPress={() => refreshFromBranch($).catch(() => null)} />
      </Box>
    )
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const current = await read($, task)
    if (e.props.hasSurvey || !current || (await read($, isHidden))) return next(e)

    const { Box, Button, Text } = $.ui.resolve(e)
    const done = /closed|done|complete/i.test(current.status ?? '')

    return (
      <Box>
        <Text color={done ? 'green' : 'cyan'} bold>
          tickup #{current.id}{' '}
        </Text>
        <Text>{current.name} </Text>
        <Text dimColor>
          [{current.status ?? 'no status'}]
          {current.listName ? ` · ${current.listName}` : ''}
          {current.parentId ? ` · parent #${current.parentId}` : ''}{' '}
        </Text>
        <Button key="refresh" label="Refresh" onPress={() => refreshFromBranch($).catch(() => null)} />
        <Button key="hide" label="Hide" onPress={() => update($, isHidden, () => true)} />
      </Box>
    )
  })
}
