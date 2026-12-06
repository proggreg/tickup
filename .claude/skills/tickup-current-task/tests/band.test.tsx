import { expect, test } from 'claude-code/testing'

const BAND = {
  plugin: 'tickup-current-task',
  component: 'AbovePrompt',
  props: {
    hasSurvey: false,
    isCollapsed: false,
    isWorking: false,
    maxRows: 3,
    bodyColumns: 100,
    scroll: { offset: 0, bodyRows: 3 },
    view: {},
  },
} as const

const TODO = {
  id: 42,
  name: 'Write a test for the get_todo MCP tool',
  status: 'In Progress',
  githubBranchName: 'feature-x',
  parentId: 2108,
  list: { name: 'Tickup' },
}

test('shows the todo linked to the current git branch', async ($, on) => {
  const asked: unknown[] = []
  on('command.register', () => ({ value: { command: 'tickup-task' } }))
  on('process.run', () => ({ value: { exitCode: 0, stdout: 'feature-x\n', stderr: '', isStdoutTruncated: false, isStderrTruncated: false } }))
  on('mcp.call', (_, e) => {
    asked.push(e)
    return { value: { content: [{ type: 'text', text: JSON.stringify(TODO) }], isError: false } }
  })
  on('session.start', (_, e) => ({ cwd: e.cwd }))

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.command.run({ command: 'tickup-task', args: '' } as Parameters<typeof $.command.run>[0])

  expect(JSON.stringify(asked)).toContain('feature-x')
  for (const surface of ['terminal', 'desktop', 'vscode', 'mobile'] as const) {
    const ui = await $.ui.mount({ ...BAND, surface })
    expect((await ui.find({ type: 'Text', text: /#42/ }))?.text).toContain('tickup #42')
    expect(await ui.find({ type: 'Text', text: /get_todo MCP tool/ })).toBeDefined()
    await ui.unmount()
  }
})

test('an update_todo that claims a task makes it current', async ($, on) => {
  on('mcp.call', () => ({
    value: {
      content: [{ type: 'text', text: JSON.stringify({ ...TODO, id: 7, name: 'Claimed one' }) }],
      isError: false,
    },
  }))
  on('tool.call', () => ({ result: 'Todo updated' }))

  await $.tool.call({ tool: 'mcp__Tickup_Prod__update_todo', id: '7', status: 'In Progress' })

  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  expect(await ui.find({ type: 'Text', text: /Claimed one/ })).toBeDefined()
  await ui.unmount()
})

test('nothing shows with no task', async $ => {
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  expect(await ui.find({ type: 'Text', text: /tickup/ })).toBeUndefined()
  await ui.unmount()
})

test('current_task reports the tracked task', async ($, on) => {
  on('mcp.call', () => ({
    value: { content: [{ type: 'text', text: JSON.stringify(TODO) }], isError: false },
  }))
  // The engine answers get_todo the way an MCP server does: text content.
  on('tool.call', () => ({ result: [{ type: 'text', text: JSON.stringify(TODO) }] }))
  on('session.surfaces', () => ({ value: ['mobile'] }))
  on('ui.status', () => ({ value: undefined }))

  await $.tool.call({ tool: 'mcp__Tickup_Prod__get_todo', id: '42' })
  const ran = await $.tool.call({ tool: 'mcp__tickup-current-task__current_task' })

  expect(typeof ran.result).toBe('string')
  expect(JSON.parse(String(ran.result)).task.id).toBe(42)
})

const PANE = {
  plugin: 'tickup-current-task',
  component: 'Pane',
  requestId: 'tickup-current-task',
  props: {
    title: 'Tickup task',
    isFocused: false,
    bodyColumns: 40,
    placement: 'dock',
    scroll: { offset: 0, bodyRows: 20 },
    view: {},
  },
} as const

test('the pane shows the task on every surface, and as a widget', async ($, on) => {
  on('mcp.call', () => ({
    value: { content: [{ type: 'text', text: JSON.stringify(TODO) }], isError: false },
  }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('tool.call', () => ({ result: [{ type: 'text', text: JSON.stringify(TODO) }] }))
  await $.tool.call({ tool: 'mcp__Tickup_Prod__get_todo', id: '42' })

  for (const surface of ['terminal', 'desktop', 'vscode', 'mobile'] as const) {
    const ui = await $.ui.mount({ ...PANE, surface })
    expect(await ui.find({ type: 'Text', text: /get_todo MCP tool/ })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: /Status: In Progress/ })).toBeDefined()
    await ui.unmount()
  }
  const widget = await $.ui.mount({ ...PANE, surface: 'desktop', props: { ...PANE.props, placement: 'widget' } })
  expect(await widget.find({ type: 'Text', text: /#42/ })).toBeDefined()
  await widget.unmount()
})

test('the pane says when no task is found', async $ => {
  const ui = await $.ui.mount({ ...PANE, surface: 'mobile' })
  expect(await ui.find({ type: 'Text', text: /No tickup task found/ })).toBeDefined()
  await ui.unmount()
})

test('a surface that attaches later gets the pane', async ($, on) => {
  const opened: unknown[] = []
  on('ui.open', (_, e) => {
    opened.push(e)
    return { value: { isPlaced: true } }
  })
  on('session.attach', (_, e) => ({ clientId: e.clientId }))

  await $.session.attach({ surface: 'mobile', clientId: 'mobile:default' } as Parameters<typeof $.session.attach>[0])

  expect(JSON.stringify(opened)).toContain('tickup-current-task')
})
