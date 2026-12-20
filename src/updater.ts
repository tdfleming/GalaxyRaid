// Desktop (Tauri) auto-update: checks the GitHub release feed once per launch
// and, when the player agrees, downloads, installs and relaunches. In the
// browser build this is inert: isTauri() is false and the plugins never load.
import { useCallback, useEffect, useRef, useState } from 'react'
import { isTauri } from '@tauri-apps/api/core'
import type { Update } from '@tauri-apps/plugin-updater'

export type UpdateState =
  | { kind: 'none' }
  | { kind: 'available'; version: string }
  | { kind: 'downloading'; percent: number | null }
  | { kind: 'error'; message: string }

export function useDesktopUpdate() {
  const [state, setState] = useState<UpdateState>({ kind: 'none' })
  const update = useRef<Update | null>(null)

  useEffect(() => {
    if (!isTauri()) return
    let cancelled = false
    import('@tauri-apps/plugin-updater')
      .then(({ check }) => check())
      .then((u) => {
        if (cancelled || !u) return
        update.current = u
        setState({ kind: 'available', version: u.version })
      })
      // offline, or the feed is unreachable: stay quiet and try next launch
      .catch((e) => console.warn('update check failed', e))
    return () => {
      cancelled = true
    }
  }, [])

  const install = useCallback(async () => {
    const u = update.current
    if (!u) return
    let total = 0
    let done = 0
    setState({ kind: 'downloading', percent: null })
    try {
      await u.downloadAndInstall((ev) => {
        if (ev.event === 'Started') total = ev.data.contentLength ?? 0
        else if (ev.event === 'Progress') {
          done += ev.data.chunkLength
          if (total > 0) setState({ kind: 'downloading', percent: Math.min(100, Math.round((done / total) * 100)) })
        }
      })
      const { relaunch } = await import('@tauri-apps/plugin-process')
      await relaunch()
    } catch (e) {
      setState({ kind: 'error', message: e instanceof Error ? e.message : String(e) })
    }
  }, [])

  const dismiss = useCallback(() => setState({ kind: 'none' }), [])

  return { state, install, dismiss }
}
