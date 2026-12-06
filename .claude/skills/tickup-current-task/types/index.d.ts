export type CurrentTask = {
  id: number
  name: string
  status: string | null
  branch: string | null
  parentId: number | null
  listName: string | null
  /** How the task was found: the git branch, or a tickup tool call. */
  source: 'branch' | 'tool'
}

declare module 'claude-code' {
  interface PluginState {
    'tickup-current-task': {
      task: Shaped<CurrentTask | null>
      branch: string | null
      isHidden: boolean
    }
  }
}
