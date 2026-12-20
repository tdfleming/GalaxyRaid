import { useEffect, useRef, useState, type MouseEvent } from 'react'
import {
  GalaxyEngine,
  type Phase,
  type HudState,
  type GameOverInfo,
} from './game/engine'
import { ENEMY_INFO, POWERUP_INFO, SHIP, PALETTE } from './game/sprites'
import { useDesktopUpdate } from './updater'

/* ------------------------------------------------------------------- input */

// The engine listens for pointerdown natively on the frame; React's synthetic
// stopPropagation runs at the root (above the frame) and is too late, so attach
// a native listener that keeps UI pointer presses from steering/firing the ship.
function useStopPointerDown<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const stop = (e: Event) => e.stopPropagation()
    el.addEventListener('pointerdown', stop)
    return () => el.removeEventListener('pointerdown', stop)
  }, [])
  return ref
}

// Stops a mouse press from focusing the button (keyboard Tab focus still works),
// so a later Enter/Space doesn't re-activate it.
const noFocusOnPress = (e: MouseEvent<HTMLElement>) => e.preventDefault()

/* ------------------------------------------------------------------ sprites */

function PixelSprite({ rows, scale = 3, flip = false }: { rows: string[]; scale?: number; flip?: boolean }) {
  const h = rows.length
  const w = rows[0].length
  return (
    <svg
      width={w * scale}
      height={h * scale}
      viewBox={`0 0 ${w} ${h}`}
      shapeRendering="crispEdges"
      style={flip ? { transform: 'scaleX(-1)' } : undefined}
      aria-hidden
    >
      {rows.map((row, y) =>
        [...row].map((ch, x) =>
          ch === '.' ? null : (
            <rect key={`${x}-${y}`} x={x} y={y} width={1.02} height={1.02} fill={PALETTE[ch]} />
          ),
        ),
      )}
    </svg>
  )
}

const LifeIcon = ({ dim = false }: { dim?: boolean }) => (
  <span style={{ opacity: dim ? 0.18 : 1 }} className="drop-shadow-[0_0_6px_rgba(63,232,255,0.55)]">
    <PixelSprite rows={SHIP} scale={1.5} />
  </span>
)

/* -------------------------------------------------------------------- icons */

const PauseGlyph = () => (
  <svg width="14" height="14" viewBox="0 0 14 14" className="w-[44%] h-[44%]" aria-hidden>
    <rect x="2.5" y="1.5" width="3.4" height="11" fill="currentColor" />
    <rect x="8.1" y="1.5" width="3.4" height="11" fill="currentColor" />
  </svg>
)
const PlayGlyph = () => (
  <svg width="14" height="14" viewBox="0 0 14 14" className="w-[44%] h-[44%]" aria-hidden>
    <path d="M3 1.5 12 7 3 12.5Z" fill="currentColor" />
  </svg>
)
const SoundGlyph = ({ muted }: { muted: boolean }) => (
  <svg width="16" height="16" viewBox="0 0 16 16" className="w-[50%] h-[50%]" aria-hidden>
    <path d="M2 6h3l4-3.4v10.8L5 10H2Z" fill="currentColor" />
    {muted ? (
      <path d="M11 5.5 15 10.5M15 5.5 11 10.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    ) : (
      <path d="M11.5 5.2a4 4 0 0 1 0 5.6M13.4 3.4a6.6 6.6 0 0 1 0 9.2" stroke="currentColor" strokeWidth="1.6" fill="none" strokeLinecap="round" />
    )}
  </svg>
)

/* ------------------------------------------------------------------ overlays */

function Overlay({ children }: { children: React.ReactNode }) {
  const ref = useStopPointerDown<HTMLDivElement>()
  return (
    <div ref={ref} className="absolute inset-0 z-20 overflow-y-auto bg-[rgba(4,6,22,0.86)]">
      <div className="min-h-full flex items-center justify-center py-8 px-4">{children}</div>
    </div>
  )
}

function MenuScreen({ hud, onStart }: { hud: HudState; onStart: () => void }) {
  return (
    <Overlay>
      <div className="overlay-in w-full max-w-md flex flex-col items-center text-center gap-5">
        <div className="font-arcade text-[9px] tracking-[0.25em] text-flare/90">CREDIT 01 · FREE PLAY</div>

        <h1 className="font-arcade title-chromatic text-[42px] sm:text-5xl leading-[1.15]">
          GALAXY
          <br />
          RAID
        </h1>
        <p className="font-body text-sm sm:text-[15px] text-[#8fa5e8] max-w-[38ch] leading-relaxed">
          Five ranks of hostiles are massing beyond the veil. Hold the line, pilot — the sector pays double for
          kills made on the dive.
        </p>

        <div className="flex items-center gap-8 py-1">
          <span className="float-y">
            <PixelSprite rows={ENEMY_INFO[0].frames[0]} scale={3} />
          </span>
          <span className="patrol-x">
            <PixelSprite rows={ENEMY_INFO[1].frames[0]} scale={3} />
          </span>
          <span className="float-y" style={{ animationDelay: '-1.3s' }}>
            <PixelSprite rows={ENEMY_INFO[2].frames[0]} scale={3} />
          </span>
        </div>

        <div className="hud-panel w-full max-w-xs px-5 py-4">
          <div className="font-arcade text-[9px] text-[#7f93d8] mb-3 tracking-widest">BOUNTY TABLE</div>
          {ENEMY_INFO.map((e) => (
            <div key={e.key} className="flex items-center justify-between py-1.5">
              <span className="flex items-center gap-3">
                <PixelSprite rows={e.frames[0]} scale={2} />
                <span className="font-arcade text-[10px] text-[#c6d6ff]">{e.name}</span>
              </span>
              <span className="font-arcade text-[11px] text-flare glow-yellow">{e.points}</span>
            </div>
          ))}
          <div className="mt-2 pt-2 border-t border-[#24327a] font-body text-[11px] text-[#7f93d8]">
            Diving hostiles pay <span className="text-flare font-semibold">×2</span> · Hornets take 2 hits
          </div>
          <div className="mt-2 pt-2 border-t border-[#24327a]">
            <div className="font-arcade text-[9px] text-[#7f93d8] mb-2 tracking-widest">POWERUPS</div>
            {POWERUP_INFO.map((p) => (
              <div key={p.key} className="flex items-center justify-between py-1">
                <span className="flex items-center gap-3">
                  <PixelSprite rows={[...p.sprite]} scale={2} />
                  <span className="font-arcade text-[10px]" style={{ color: p.color }}>
                    {p.name}
                  </span>
                </span>
                <span className="font-body text-[11px] text-[#7f93d8]">{p.desc}</span>
              </div>
            ))}
          </div>
        </div>

        <button onClick={onStart} className="btn-arcade btn-primary text-[12px] px-9 py-4">
          START MISSION
        </button>
        <div className="font-arcade text-[10px] text-photon glow-cyan blink-hard">PRESS ENTER TO LAUNCH</div>

        <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 font-body text-[11px] text-[#7f93d8]">
          <span className="flex items-center gap-1.5">
            <kbd className="key">◄</kbd>
            <kbd className="key">►</kbd> MOVE
          </span>
          <span className="flex items-center gap-1.5">
            <kbd className="key">SPACE</kbd> FIRE
          </span>
          <span className="flex items-center gap-1.5">
            <kbd className="key">P</kbd> PAUSE
          </span>
          <span className="flex items-center gap-1.5">
            <kbd className="key">M</kbd> SOUND
          </span>
        </div>

        {hud.hi > 0 && (
          <div className="font-arcade text-[10px] text-spore">
            HI-SCORE <span className="text-flare">{hud.hi.toString().padStart(6, '0')}</span>
          </div>
        )}
      </div>
    </Overlay>
  )
}

function PauseScreen({ onResume, onQuit }: { onResume: () => void; onQuit: () => void }) {
  return (
    <Overlay>
      <div className="overlay-in flex flex-col items-center text-center gap-6">
        <h2 className="font-arcade text-3xl text-photon glow-cyan stamp-in">PAUSED</h2>
        <p className="font-body text-sm text-[#8fa5e8]">Systems on standby. The swarm waits for no one.</p>
        <div className="flex flex-col gap-3 w-56">
          <button onClick={onResume} className="btn-arcade btn-primary text-[11px] px-6 py-3.5">
            RESUME
          </button>
          <button onClick={onQuit} className="btn-arcade btn-ghost text-[11px] px-6 py-3.5">
            ABANDON RUN
          </button>
        </div>
        <div className="font-arcade text-[9px] text-[#7f93d8] blink-hard">PRESS P TO RESUME</div>
      </div>
    </Overlay>
  )
}

function GameOverScreen({ info, onRetry, onMenu }: { info: GameOverInfo; onRetry: () => void; onMenu: () => void }) {
  return (
    <Overlay>
      <div className="overlay-in flex flex-col items-center text-center gap-5">
        <h2 className="font-arcade text-4xl sm:text-5xl text-alert glow-red stamp-in">GAME OVER</h2>
        {info.newRecord && (
          <div className="font-arcade text-[11px] text-flare glow-yellow blink-hard tracking-widest">
            ★ NEW RECORD ★
          </div>
        )}
        <div className="hud-panel px-8 py-5 flex flex-col gap-3">
          <div>
            <div className="font-arcade text-[9px] text-[#7f93d8] tracking-widest mb-1">FINAL SCORE</div>
            <div className="font-arcade text-2xl text-photon glow-cyan tabular-nums">
              {info.score.toString().padStart(6, '0')}
            </div>
          </div>
          <div className="flex justify-between gap-10 font-arcade text-[10px]">
            <span className="text-[#7f93d8]">
              WAVE <span className="text-spore">{info.wave}</span>
            </span>
            <span className="text-[#7f93d8]">
              BEST <span className="text-flare">{info.hi.toString().padStart(6, '0')}</span>
            </span>
          </div>
        </div>
        <div className="flex flex-col sm:flex-row gap-3">
          <button onClick={onRetry} className="btn-arcade btn-primary text-[11px] px-7 py-3.5">
            RETRY
          </button>
          <button onClick={onMenu} className="btn-arcade btn-ghost text-[11px] px-7 py-3.5">
            HANGAR
          </button>
        </div>
        <div className="font-arcade text-[10px] text-photon glow-cyan blink-hard">PRESS ENTER TO RETRY</div>
      </div>
    </Overlay>
  )
}

/* ----------------------------------------------------------------------- app */

/* ---------------------------------------------------------------- updates */

// Desktop app only: offers a newer release found by the updater. Shown on the
// menu and game-over screens so it never interrupts a run.
function UpdateBanner() {
  const ref = useStopPointerDown<HTMLDivElement>()
  const { state, install, dismiss } = useDesktopUpdate()
  if (state.kind === 'none') return null
  return (
    <div ref={ref} className="absolute inset-x-3 bottom-3 z-30 flex justify-center pointer-events-none">
      <div className="hud-panel overlay-in pointer-events-auto flex flex-wrap items-center justify-center gap-x-4 gap-y-2 px-4 py-3 max-w-md">
        {state.kind === 'available' && (
          <>
            <span className="font-body text-sm text-[#cfe0ff]">
              Update <span className="font-arcade text-[10px] text-photon">v{state.version}</span> is available.
            </span>
            <span className="flex gap-2">
              <button onMouseDown={noFocusOnPress} onClick={install} className="btn-arcade btn-primary text-[9px] px-3 py-2">
                UPDATE NOW
              </button>
              <button onMouseDown={noFocusOnPress} onClick={dismiss} className="btn-arcade btn-ghost text-[9px] px-3 py-2">
                LATER
              </button>
            </span>
          </>
        )}
        {state.kind === 'downloading' && (
          <span className="font-arcade text-[9px] text-photon">
            DOWNLOADING{state.percent !== null ? ` ${state.percent}%` : '…'}
          </span>
        )}
        {state.kind === 'error' && (
          <>
            <span className="font-body text-sm text-alert">Update failed: {state.message}</span>
            <button onMouseDown={noFocusOnPress} onClick={dismiss} className="btn-arcade btn-ghost text-[9px] px-3 py-2">
              CLOSE
            </button>
          </>
        )}
      </div>
    </div>
  )
}

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const frameRef = useRef<HTMLDivElement>(null)
  const engineRef = useRef<GalaxyEngine | null>(null)
  const hudButtonsRef = useStopPointerDown<HTMLDivElement>()

  const [phase, setPhase] = useState<Phase>('menu')
  const [hud, setHud] = useState<HudState>({ score: 0, hi: 0, lives: 3, wave: 1 })
  const [info, setInfo] = useState<GameOverInfo | null>(null)
  const [muted, setMuted] = useState(false)

  useEffect(() => {
    if (!canvasRef.current || !frameRef.current) return
    const engine = new GalaxyEngine(canvasRef.current, {
      onHud: setHud,
      onPhase: (p, i) => {
        setPhase(p)
        if (i) setInfo(i)
      },
      onMute: setMuted,
    })
    engine.bindPointer(frameRef.current)
    engineRef.current = engine
    return () => engine.destroy()
  }, [])

  const eng = () => engineRef.current

  return (
    <div className="space-backdrop h-dvh w-full relative overflow-hidden select-none">
      <div className="h-full flex items-center justify-center p-3 sm:p-5">
        <div
          ref={frameRef}
          className="relative touch-none"
          style={{ width: 'min(100%, calc((100dvh - 2.5rem) * 0.75))', aspectRatio: '3 / 4', containerType: 'size' }}
        >
          {/* cabinet bezel */}
          <div className="absolute -inset-1.5 sm:-inset-2.5 border-2 border-[#24327a] bg-[#070a24] shadow-[0_0_60px_rgba(47,74,200,0.28),inset_0_0_30px_rgba(3,5,18,0.9)]" />
          {(['-top-3.5 -left-3.5 border-t-4 border-l-4', '-top-3.5 -right-3.5 border-t-4 border-r-4', '-bottom-3.5 -left-3.5 border-b-4 border-l-4', '-bottom-3.5 -right-3.5 border-b-4 border-r-4'] as const).map(
            (pos) => (
              <span key={pos} className={`absolute ${pos} w-7 h-7 border-photon/80 z-10 pointer-events-none`} />
            ),
          )}

          <canvas ref={canvasRef} className="absolute inset-0 w-full h-full" style={{ background: '#05061a' }} />
          <div className="crt-overlay absolute inset-0 z-[5]" />
          <div className="crt-vignette absolute inset-0 z-[6]" />

          {/* HUD — top */}
          <div className="absolute top-0 inset-x-0 z-10 flex items-start justify-between gap-2 px-3 pt-3 pointer-events-none">
            <div className="hud-panel px-3 py-2 min-w-[110px]">
              <div className="font-arcade text-[8px] text-photon/70 tracking-widest">SCORE</div>
              <div className="font-arcade text-[13px] sm:text-[15px] text-photon glow-cyan tabular-nums">
                {hud.score.toString().padStart(6, '0')}
              </div>
              <div className="flex gap-1 mt-1.5 min-h-[12px]">
                {Array.from({ length: Math.max(hud.lives, 0) }).map((_, i) => (
                  <LifeIcon key={i} />
                ))}
              </div>
            </div>
            <div className="hud-panel px-3 py-2 text-center">
              <div className="font-arcade text-[8px] text-flare/70 tracking-widest">HI-SCORE</div>
              <div className="font-arcade text-[13px] sm:text-[15px] text-flare glow-yellow tabular-nums">
                {hud.hi.toString().padStart(6, '0')}
              </div>
            </div>
            <div className="hud-panel px-3 py-2 text-right min-w-[86px]">
              <div className="font-arcade text-[8px] text-spore/70 tracking-widest">WAVE</div>
              <div className="font-arcade text-[13px] sm:text-[15px] text-spore tabular-nums" style={{ textShadow: '0 0 12px rgba(192,92,255,0.6)' }}>
                {hud.wave.toString().padStart(2, '0')}
              </div>
            </div>
          </div>

          {/* HUD — bottom */}
          <div
            className="absolute bottom-0 inset-x-0 z-10 flex items-end justify-between gap-2 overflow-hidden"
            style={{ height: '9cqh', paddingInline: 'min(0.75rem, 3cqh)', paddingBottom: '1.25cqh' }}
          >
            <div className="hud-hints min-w-0 flex-1">
            <div className="hidden md:flex items-center gap-4 font-body text-[11px] text-[#7f93d8] pointer-events-none">
              <span className="flex items-center gap-1.5">
                <kbd className="key">◄</kbd>
                <kbd className="key">►</kbd> MOVE
              </span>
              <span className="flex items-center gap-1.5">
                <kbd className="key">SPACE</kbd> FIRE
              </span>
              <span className="flex items-center gap-1.5">
                <kbd className="key">P</kbd> PAUSE
              </span>
            </div>
            <div className="md:hidden font-body text-[10px] text-[#7f93d8] pointer-events-none pb-1.5">
              DRAG TO FLY · HOLD TO FIRE
            </div>
            </div>
            <div ref={hudButtonsRef} className="flex gap-2 shrink-0">
              {(phase === 'playing' || phase === 'paused') && (
                <button
                  onClick={() => eng()?.togglePause()}
                  onMouseDown={noFocusOnPress}
                  aria-label={phase === 'paused' ? 'Resume' : 'Pause'}
                  className="btn-arcade btn-ghost hud-btn flex items-center justify-center text-photon"
                >
                  {phase === 'paused' ? <PlayGlyph /> : <PauseGlyph />}
                </button>
              )}
              <button
                onClick={() => eng()?.setMuted(!muted)}
                onMouseDown={noFocusOnPress}
                aria-label={muted ? 'Unmute' : 'Mute'}
                className={`btn-arcade btn-ghost hud-btn flex items-center justify-center ${muted ? 'text-alert' : 'text-photon'}`}
              >
                <SoundGlyph muted={muted} />
              </button>
            </div>
          </div>

          {/* screens */}
          {phase === 'menu' && <MenuScreen hud={hud} onStart={() => eng()?.startGame()} />}
          {phase === 'paused' && (
            <PauseScreen onResume={() => eng()?.togglePause()} onQuit={() => eng()?.toMenu()} />
          )}
          {phase === 'gameover' && info && (
            <GameOverScreen info={info} onRetry={() => eng()?.startGame()} onMenu={() => eng()?.toMenu()} />
          )}
          {(phase === 'menu' || phase === 'gameover') && <UpdateBanner />}
        </div>
      </div>
    </div>
  )
}
