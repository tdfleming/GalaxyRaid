import { ENEMY_INFO, PALETTE, POWERUP_INFO, SHIP, type EnemyKind, type PowerKind } from './sprites'
import { AudioEngine } from './audio'

export const VIEW_W = 720
export const VIEW_H = 960

export type Phase = 'menu' | 'playing' | 'paused' | 'gameover'

export interface HudState {
  score: number
  hi: number
  lives: number
  wave: number
}

export interface GameOverInfo {
  score: number
  hi: number
  newRecord: boolean
  wave: number
}

export interface EngineCallbacks {
  onHud: (h: HudState) => void
  onPhase: (p: Phase, info?: GameOverInfo) => void
  onMute: (muted: boolean) => void
}

interface Vec {
  x: number
  y: number
}

interface Enemy {
  kind: EnemyKind
  row: number
  col: number
  x: number
  y: number
  py: number
  state: 'pending' | 'enter' | 'form' | 'dive'
  pendingT: number
  t: number
  dur: number
  p0: Vec
  c1: Vec
  c2: Vec
  p1: Vec
  hp: number
  flash: number
  fireMarks: number[]
  firedIdx: number
  dead: boolean
}

interface Bullet {
  x: number
  y: number
  vx: number
  vy: number
  friendly: boolean
  color: string
  half?: boolean // one bolt of a bounce pair: counts as half a shot against the cap
  bounces?: number // wall reflections left (bounce bolts only)
}

interface Capsule {
  kind: PowerKind
  x: number
  y: number
}

interface Particle {
  x: number
  y: number
  vx: number
  vy: number
  life: number
  max: number
  color: string
  size: number
}

interface Popup {
  x: number
  y: number
  text: string
  life: number
  color: string
}

interface Star {
  x: number
  y: number
  z: number
  ph: number
}

interface Banner {
  text: string
  sub: string
  t: number
  dur: number
}

const CELL_W = 64
const CELL_H = 56
const FORM_TOP = 130
const FORM_CX = VIEW_W / 2
const PLAYER_Y = VIEW_H - 130
const PLAYER_SPEED = 440
const BULLET_SPEED = 800
const HI_KEY = 'galaxy-raid-hi'

// powerups
const DROP_CHANCE = 0.1 // per scored kill; doubled for kills made on the dive
const CAPSULE_FALL = 150
const POWER_DUR: Record<PowerKind, number> = { shield: 8, rapid: 10, bounce: 10 }
const POWER_COLOR = Object.fromEntries(POWERUP_INFO.map((i) => [i.key, i.color])) as Record<PowerKind, string>
const POWER_KINDS = POWERUP_INFO.map((i) => i.key)
const BOUNCE_ANGLE = (30 * Math.PI) / 180 // steep enough to reach a wall from mid-screen
const MAX_BOUNCES = 3

const makePlayer = (alive: boolean, invuln: number) => ({
  x: VIEW_W / 2,
  alive,
  invuln,
  respawnT: 0,
  cooldown: 0,
  shield: 0,
  rapid: 0,
  bounce: 0,
})

const ENEMY_SIZE: Record<EnemyKind, { hw: number; hh: number; px: number; color: string }> = {
  bee: { hw: 22, hh: 15, px: 4, color: '#ffd23f' },
  moth: { hw: 22, hh: 15, px: 4, color: '#c05cff' },
  boss: { hw: 27, hh: 18, px: 5, color: '#3dff7c' },
}

const bez = (a: number, b: number, c: number, d: number, t: number) => {
  const u = 1 - t
  return u * u * u * a + 3 * u * u * t * b + 3 * u * t * t * c + t * t * t * d
}
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))
const rnd = (lo: number, hi: number) => lo + Math.random() * (hi - lo)

function makeSprite(pattern: string[], px: number, flash: boolean): HTMLCanvasElement {
  const rows = pattern.length
  const cols = pattern[0].length
  const cv = document.createElement('canvas')
  cv.width = cols * px
  cv.height = rows * px
  const c = cv.getContext('2d')!
  for (let r = 0; r < rows; r++) {
    for (let col = 0; col < cols; col++) {
      const ch = pattern[r][col]
      if (ch === '.') continue
      c.fillStyle = flash ? '#ffffff' : PALETTE[ch] ?? '#ffffff'
      c.fillRect(col * px, r * px, px, px)
    }
  }
  return cv
}

export class GalaxyEngine {
  private canvas: HTMLCanvasElement
  private ctx: CanvasRenderingContext2D
  private cbs: EngineCallbacks
  readonly audio = new AudioEngine()

  phase: Phase = 'menu'
  private mode: 'attract' | 'play' = 'attract'

  private raf = 0
  private lastTs = 0
  private time = 0

  private keys = new Set<string>()
  private pointerX: number | null = null
  private pointerFire = false

  private player = makePlayer(false, 0)
  private bullets: Bullet[] = []
  private capsules: Capsule[] = []
  private enemies: Enemy[] = []
  private particles: Particle[] = []
  private popups: Popup[] = []
  private stars: Star[] = []

  private score = 0
  private hi = 0
  private lives = 3
  private wave = 1
  private nextLifeAt = 15000

  private shake = 0
  private redFlash = 0
  private banner: Banner | null = null
  private diveTimer = 2
  private sniperTimer = 6
  private clearing = false
  private clearTimer = 0
  private overTimer = -1

  private spr: Record<EnemyKind, HTMLCanvasElement[]> = { bee: [], moth: [], boss: [] }
  private sprFlash: Record<EnemyKind, HTMLCanvasElement[]> = { bee: [], moth: [], boss: [] }
  private shipSpr: HTMLCanvasElement
  private capSpr = {} as Record<PowerKind, HTMLCanvasElement>
  private bg: HTMLCanvasElement

  private onKeyDown = (e: KeyboardEvent) => this.keyDown(e)
  private onKeyUp = (e: KeyboardEvent) => this.keys.delete(e.code)
  private onBlur = () => {
    this.keys.clear()
    this.pointerFire = false
    this.pointerX = null
  }
  private onVisibility = () => {
    if (document.visibilityState === 'hidden' && this.phase === 'playing') this.togglePause()
  }

  constructor(canvas: HTMLCanvasElement, cbs: EngineCallbacks) {
    this.canvas = canvas
    this.cbs = cbs
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    canvas.width = VIEW_W * dpr
    canvas.height = VIEW_H * dpr
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('no 2d context')
    this.ctx = ctx
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

    try {
      this.hi = Number(localStorage.getItem(HI_KEY) || 0) || 0
    } catch {
      this.hi = 0
    }

    // Pre-render sprites (2 flap frames + white flash silhouette each)
    for (const info of ENEMY_INFO) {
      const px = ENEMY_SIZE[info.key].px
      this.spr[info.key] = info.frames.map((f) => makeSprite(f, px, false))
      this.sprFlash[info.key] = info.frames.map((f) => makeSprite(f, px, true))
    }
    this.shipSpr = makeSprite(SHIP, 4, false)
    for (const info of POWERUP_INFO) this.capSpr[info.key] = makeSprite(info.sprite, 3, false)
    this.bg = this.makeBackground()

    for (let i = 0; i < 120; i++) {
      this.stars.push({ x: rnd(0, VIEW_W), y: rnd(0, VIEW_H), z: 1 + Math.floor(rnd(0, 3)), ph: rnd(0, 9) })
    }

    window.addEventListener('keydown', this.onKeyDown)
    window.addEventListener('keyup', this.onKeyUp)
    window.addEventListener('blur', this.onBlur)
    document.addEventListener('visibilitychange', this.onVisibility)

    this.spawnWave(1) // attract-mode formation behind the menu
    this.emitHud()
    this.raf = requestAnimationFrame((t) => this.loop(t))
  }

  destroy() {
    cancelAnimationFrame(this.raf)
    window.removeEventListener('keydown', this.onKeyDown)
    window.removeEventListener('keyup', this.onKeyUp)
    window.removeEventListener('blur', this.onBlur)
    document.removeEventListener('visibilitychange', this.onVisibility)
  }

  // ------------------------------------------------------------- public API
  bindPointer(el: HTMLElement) {
    const toX = (e: PointerEvent) => {
      const r = el.getBoundingClientRect()
      return ((e.clientX - r.left) / r.width) * VIEW_W
    }
    el.addEventListener('pointerdown', (e) => {
      this.audio.unlock()
      this.pointerX = toX(e)
      this.pointerFire = true
    })
    el.addEventListener('pointermove', (e) => {
      if (this.pointerFire) this.pointerX = toX(e)
    })
    const release = () => {
      this.pointerFire = false
      this.pointerX = null
    }
    el.addEventListener('pointerup', release)
    el.addEventListener('pointercancel', release)
    el.addEventListener('pointerleave', release)
  }

  startGame() {
    this.audio.unlock()
    this.audio.ui()
    this.score = 0
    this.lives = 3
    this.wave = 1
    this.nextLifeAt = 15000
    this.bullets = []
    this.capsules = []
    this.popups = []
    this.clearing = false
    this.overTimer = -1
    this.redFlash = 0
    this.player = makePlayer(true, 2.2)
    this.mode = 'play'
    this.phase = 'playing'
    this.spawnWave(1)
    this.emitHud()
    this.cbs.onPhase('playing')
  }

  togglePause() {
    if (this.phase === 'playing') {
      this.phase = 'paused'
      this.audio.ui()
      this.cbs.onPhase('paused')
    } else if (this.phase === 'paused') {
      this.phase = 'playing'
      this.audio.ui()
      this.cbs.onPhase('playing')
    }
  }

  toMenu() {
    this.saveHi()
    this.phase = 'menu'
    this.mode = 'attract'
    this.bullets = []
    this.capsules = []
    this.popups = []
    this.banner = null
    this.player.alive = false
    this.score = 0
    this.lives = 3
    this.wave = 1
    this.clearing = false
    this.overTimer = -1
    this.spawnWave(1)
    this.emitHud()
    this.cbs.onPhase('menu')
  }

  private saveHi(): boolean {
    if (this.score <= this.hi) return false
    this.hi = this.score
    try {
      localStorage.setItem(HI_KEY, String(this.hi))
    } catch {
      /* noop */
    }
    return true
  }

  setMuted(m: boolean) {
    this.audio.setMuted(m)
    this.cbs.onMute(m)
  }

  // ------------------------------------------------------------------ input
  private keyDown(e: KeyboardEvent) {
    if (['Space', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault()
    this.keys.add(e.code)
    this.audio.unlock()
    if (e.metaKey || e.ctrlKey || e.altKey) return // leave browser shortcuts (Cmd+P, Cmd+M…) alone
    if (e.code === 'Enter' && !e.repeat) {
      if (this.phase === 'menu' || this.phase === 'gameover') {
        e.preventDefault()
        this.startGame()
      } else if (this.phase === 'paused') {
        e.preventDefault()
        this.togglePause()
      }
    }
    if (e.code === 'KeyP' || e.code === 'Escape') {
      e.preventDefault()
      if (!e.repeat && (this.phase === 'playing' || this.phase === 'paused')) this.togglePause()
    }
    if (e.code === 'KeyM') {
      e.preventDefault()
      if (!e.repeat) this.setMuted(!this.audio.muted)
    }
  }

  // ------------------------------------------------------------------- loop
  private loop(ts: number) {
    const dt = clamp((ts - this.lastTs) / 1000, 0, 0.033)
    this.lastTs = ts
    if (this.phase !== 'paused') this.update(dt)
    this.draw()
    this.raf = requestAnimationFrame((t) => this.loop(t))
  }

  private update(dt: number) {
    this.time += dt
    this.shake = Math.max(0, this.shake - dt * 34)
    this.redFlash = Math.max(0, this.redFlash - dt * 1.6)

    for (const s of this.stars) {
      s.y += s.z * 24 * dt
      if (s.y > VIEW_H + 4) {
        s.y = -4
        s.x = rnd(0, VIEW_W)
      }
    }

    this.particles = this.particles.filter((p) => {
      p.life -= dt
      p.x += p.vx * dt
      p.y += p.vy * dt
      p.vx *= 1 - 2.4 * dt
      p.vy *= 1 - 2.4 * dt
      return p.life > 0
    })
    this.popups = this.popups.filter((p) => {
      p.life -= dt
      p.y -= 34 * dt
      return p.life > 0
    })
    if (this.banner) {
      this.banner.t += dt
      if (this.banner.t > this.banner.dur) this.banner = null
    }

    if (this.phase === 'gameover') return
    if (this.phase === 'menu') {
      this.updateEnemies(dt)
      return
    }
    if (this.phase !== 'playing') return

    this.updatePlayer(dt)
    this.updateEnemies(dt)
    this.updateBullets(dt)
    this.updateCapsules(dt)
    this.collide(dt)

    // wave cleared?
    if (this.enemies.length === 0 && this.overTimer < 0) {
      if (!this.clearing) {
        this.clearing = true
        this.clearTimer = 1.7
        const bonus = 500 * this.wave
        this.score += bonus
        this.banner = { text: `WAVE ${this.wave} CLEAR`, sub: `SECTOR BONUS +${bonus}`, t: 0, dur: 1.7 }
        this.audio.extend()
        this.emitHud()
      } else {
        this.clearTimer -= dt
        if (this.clearTimer <= 0) {
          this.clearing = false
          this.wave++
          this.spawnWave(this.wave)
          this.emitHud()
        }
      }
    }

    // extra life
    if (this.overTimer < 0 && this.score >= this.nextLifeAt) {
      this.nextLifeAt += 15000
      if (this.lives < 6) {
        this.lives++
        this.popups.push({ x: this.player.x, y: PLAYER_Y - 60, text: 'EXTEND!', life: 1.4, color: '#3dff7c' })
        this.audio.extend()
        this.emitHud()
      }
    }

    // death -> game over countdown
    if (!this.player.alive && this.lives <= 0 && this.overTimer >= 0) {
      this.overTimer -= dt
      if (this.overTimer <= 0) {
        this.phase = 'gameover'
        const newRecord = this.saveHi()
        this.emitHud()
        this.audio.gameOver()
        this.cbs.onPhase('gameover', { score: this.score, hi: this.hi, newRecord, wave: this.wave })
      }
    }
  }

  // ----------------------------------------------------------------- player
  private updatePlayer(dt: number) {
    const p = this.player
    if (!p.alive) {
      if (this.lives > 0) {
        p.respawnT -= dt
        if (p.respawnT <= 0) {
          p.alive = true
          p.invuln = 2.4
          p.cooldown = 0
          p.x = VIEW_W / 2
        }
      }
      return
    }
    p.invuln = Math.max(0, p.invuln - dt)
    p.cooldown -= dt
    for (const k of POWER_KINDS) {
      if (p[k] <= 0) continue
      p[k] -= dt
      if (p[k] <= 0) {
        p[k] = 0
        this.audio.powerDown()
      }
    }

    let dir = 0
    if (this.keys.has('ArrowLeft') || this.keys.has('KeyA')) dir -= 1
    if (this.keys.has('ArrowRight') || this.keys.has('KeyD')) dir += 1
    p.x += dir * PLAYER_SPEED * dt
    if (this.pointerX !== null && this.pointerFire) {
      const d = this.pointerX - p.x
      p.x += clamp(d, -560 * dt, 560 * dt)
    }
    p.x = clamp(p.x, 36, VIEW_W - 36)

    const firing = this.keys.has('Space') || this.pointerFire
    // a bounce pair counts as one shot; rapid fire doubles both the rate and the on-screen cap
    const mine = this.bullets.reduce((n, b) => n + (b.friendly ? (b.half ? 0.5 : 1) : 0), 0)
    const rapid = p.rapid > 0
    if (firing && p.cooldown <= 0 && mine < (rapid ? 4 : 2)) {
      p.cooldown = rapid ? 0.08 : 0.16
      if (p.bounce > 0) {
        for (const side of [-1, 1]) {
          this.bullets.push({
            x: p.x,
            y: PLAYER_Y - 26,
            vx: side * Math.sin(BOUNCE_ANGLE) * BULLET_SPEED,
            vy: -Math.cos(BOUNCE_ANGLE) * BULLET_SPEED,
            friendly: true,
            color: POWER_COLOR.bounce,
            half: true,
            bounces: MAX_BOUNCES,
          })
        }
      } else {
        this.bullets.push({ x: p.x, y: PLAYER_Y - 26, vx: 0, vy: -BULLET_SPEED, friendly: true, color: '#ffffff' })
      }
      this.audio.shoot()
      this.burst(p.x, PLAYER_Y - 30, 3, '#3fe8ff', 60)
    }
  }

  // ---------------------------------------------------------------- enemies
  private slot(row: number, col: number): Vec {
    return {
      x: FORM_CX + (col - 3.5) * CELL_W + Math.sin(this.time * 0.85) * 44,
      y: FORM_TOP + row * CELL_H + Math.sin(this.time * 2.1 + col * 0.7) * 5,
    }
  }

  private spawnWave(n: number) {
    this.enemies = []
    const all = [0, 1, 2, 3, 4, 5, 6, 7]
    const rows: { kind: EnemyKind; cols: number[] }[] = [
      { kind: 'boss', cols: [2, 3, 4, 5] },
      { kind: 'moth', cols: all },
      { kind: 'moth', cols: all },
      { kind: 'bee', cols: all },
      { kind: 'bee', cols: all },
    ]
    rows.forEach((row, r) => {
      row.cols.forEach((col, i) => {
        const left = (i + r) % 2 === 0
        this.enemies.push({
          kind: row.kind,
          row: r,
          col,
          x: left ? -60 : VIEW_W + 60,
          y: -80,
          py: -80,
          state: 'pending',
          pendingT: 0.35 + r * 0.4 + i * 0.085 + rnd(0, 0.05),
          t: 0,
          dur: 1,
          p0: { x: 0, y: 0 },
          c1: { x: 0, y: 0 },
          c2: { x: 0, y: 0 },
          p1: { x: 0, y: 0 },
          hp: row.kind === 'boss' ? 2 : 1,
          flash: 0,
          fireMarks: [0.26, 0.52, 0.78],
          firedIdx: 0,
          dead: false,
        })
      })
    })
    this.diveTimer = 2.4
    this.sniperTimer = 5
    if (this.mode === 'play') {
      this.banner = { text: `WAVE ${n}`, sub: 'HOSTILES INBOUND', t: 0, dur: 1.6 }
      this.audio.waveStart()
    }
  }

  private beginEnter(e: Enemy, quick = false) {
    const s = this.slot(e.row, e.col)
    e.state = 'enter'
    e.t = 0
    if (quick) {
      e.dur = 0.55
      e.p0 = { x: e.x, y: -70 }
      e.c1 = { x: e.x, y: VIEW_H * 0.1 }
      e.c2 = { x: s.x, y: s.y - 170 }
      e.p1 = s
    } else {
      e.dur = this.mode === 'play' ? clamp(1.85 - this.wave * 0.06, 1.15, 1.85) : 2.3
      const left = e.col % 2 === 0
      e.p0 = { x: left ? -60 : VIEW_W + 60, y: -80 }
      e.c1 = { x: left ? VIEW_W * 0.92 : VIEW_W * 0.08, y: VIEW_H * 0.06 }
      e.c2 = { x: left ? VIEW_W * 0.8 : VIEW_W * 0.2, y: VIEW_H * 0.6 }
      e.p1 = s
    }
  }

  private startDive(e: Enemy) {
    const tx = this.player.x + rnd(-130, 130)
    e.state = 'dive'
    e.t = 0
    e.firedIdx = 0
    e.dur = clamp(1.95 - this.wave * 0.08, 1.15, 1.95)
    e.p0 = { x: e.x, y: e.y }
    e.c1 = { x: clamp(e.x + rnd(-170, 170), 40, VIEW_W - 40), y: e.y + 220 }
    e.c2 = { x: clamp(this.player.x + rnd(-70, 70), 40, VIEW_W - 40), y: VIEW_H * 0.58 }
    e.p1 = { x: clamp(tx, 30, VIEW_W - 30), y: VIEW_H + 70 }
    this.audio.dive()
  }

  private updateEnemies(dt: number) {
    const play = this.mode === 'play' && this.phase === 'playing'

    // schedule dives
    if (play) {
      this.diveTimer -= dt
      if (this.diveTimer <= 0) {
        const interval = clamp(1.75 - this.wave * 0.15, 0.55, 1.75)
        this.diveTimer = interval * rnd(0.7, 1.3)
        const maxDivers = Math.min(1 + Math.floor(this.wave / 2), 4)
        const divers = this.enemies.filter((e) => e.state === 'dive').length
        const candidates = this.enemies.filter((e) => e.state === 'form')
        if (divers < maxDivers && candidates.length > 0) {
          this.startDive(candidates[Math.floor(Math.random() * candidates.length)])
        }
      }
      if (this.wave >= 2) {
        this.sniperTimer -= dt
        if (this.sniperTimer <= 0) {
          this.sniperTimer = clamp(6.5 - this.wave * 0.4, 2.4, 6.5)
          const bosses = this.enemies.filter((e) => e.kind === 'boss' && e.state === 'form')
          const b = bosses[Math.floor(Math.random() * bosses.length)]
          if (b && this.player.alive) {
            b.flash = 0.1
            this.fireAimed(b.x, b.y + 14, 0.12, '#7dff9b')
            this.fireAimed(b.x, b.y + 14, 0.12, '#7dff9b')
          }
        }
      }
    }

    for (const e of this.enemies) {
      e.flash = Math.max(0, e.flash - dt)
      e.py = e.y
      switch (e.state) {
        case 'pending':
          e.pendingT -= dt
          if (e.pendingT <= 0) this.beginEnter(e)
          break
        case 'enter': {
          e.t += dt / e.dur
          const t = Math.min(1, e.t)
          e.x = bez(e.p0.x, e.c1.x, e.c2.x, e.p1.x, t)
          e.y = bez(e.p0.y, e.c1.y, e.c2.y, e.p1.y, t)
          if (e.t >= 1) e.state = 'form'
          break
        }
        case 'form': {
          const s = this.slot(e.row, e.col)
          const k = Math.min(1, dt * 7)
          e.x += (s.x - e.x) * k
          e.y += (s.y - e.y) * k
          break
        }
        case 'dive': {
          e.t += dt / e.dur
          const t = Math.min(1, e.t)
          e.x = bez(e.p0.x, e.c1.x, e.c2.x, e.p1.x, t)
          e.y = bez(e.p0.y, e.c1.y, e.c2.y, e.p1.y, t)
          while (e.firedIdx < e.fireMarks.length && t >= e.fireMarks[e.firedIdx]) {
            e.firedIdx++
            if (play && this.player.alive) this.fireAimed(e.x, e.y + 14, 0.16, ENEMY_SIZE[e.kind].color)
          }
          if (e.t >= 1) {
            // dive finished below the screen: wrap to the top and re-enter the slot
            e.x = this.slot(e.row, e.col).x
            e.y = -70
            e.py = e.y
            this.beginEnter(e, true)
          }
          break
        }
      }
    }
    this.enemies = this.enemies.filter((e) => !e.dead)
  }

  private fireAimed(x: number, y: number, spread: number, color: string) {
    if (this.bullets.length > 60) return
    const speed = Math.min(250 + this.wave * 26, 440)
    const raw = Math.atan2(PLAYER_Y - y, this.player.x - x) + rnd(-spread, spread)
    const ang = clamp(raw, 0.35, Math.PI - 0.35)
    this.bullets.push({ x, y, vx: Math.cos(ang) * speed, vy: Math.sin(ang) * speed, friendly: false, color })
    this.audio.enemyShoot()
  }

  // ---------------------------------------------------------------- bullets
  private updateBullets(dt: number) {
    for (const b of this.bullets) {
      b.x += b.vx * dt
      b.y += b.vy * dt
      if (b.bounces && ((b.x < 6 && b.vx < 0) || (b.x > VIEW_W - 6 && b.vx > 0))) {
        b.vx = -b.vx
        b.x = clamp(b.x, 6, VIEW_W - 6)
        b.bounces--
        this.burst(b.x, b.y, 4, b.color, 110)
      }
    }
    this.bullets = this.bullets.filter((b) => b.y > -40 && b.y < VIEW_H + 50 && b.x > -40 && b.x < VIEW_W + 40)
  }

  // ---------------------------------------------------------------- powerups
  private updateCapsules(dt: number) {
    const p = this.player
    this.capsules = this.capsules.filter((c) => {
      c.y += CAPSULE_FALL * dt
      if (p.alive && Math.abs(c.x - p.x) < 34 && Math.abs(c.y - PLAYER_Y) < 28) {
        this.collect(c.kind)
        return false
      }
      return c.y < VIEW_H + 30
    })
  }

  private collect(kind: PowerKind) {
    const p = this.player
    const info = POWERUP_INFO.find((i) => i.key === kind)!
    p[kind] = POWER_DUR[kind]
    this.popups.push({ x: p.x, y: PLAYER_Y - 50, text: info.name, life: 1.2, color: info.color })
    this.burst(p.x, PLAYER_Y, 14, info.color, 200)
    this.ring(p.x, PLAYER_Y, info.color)
    this.audio.powerup()
  }

  // -------------------------------------------------------------- collisions
  private collide(dt: number) {
    const p = this.player
    for (const b of this.bullets) {
      if (b.friendly) {
        for (const e of this.enemies) {
          if (e.dead || e.state === 'pending') continue
          const s = ENEMY_SIZE[e.kind]
          // sweep: bullet's vertical span this frame vs enemy's vertical span this frame
          const b0 = b.y - b.vy * dt
          const bLo = Math.min(b.y, b0)
          const bHi = Math.max(b.y, b0)
          const eLo = Math.min(e.y, e.py) - s.hh
          const eHi = Math.max(e.y, e.py) + s.hh
          if (Math.abs(b.x - e.x) < s.hw && bHi > eLo && bLo < eHi) {
            const hx = b.x
            const hy = b.y
            b.y = -9999
            e.hp--
            e.flash = 0.13
            if (e.hp <= 0) this.killEnemy(e, true)
            else {
              this.audio.hit()
              this.burst(hx, hy, 5, ENEMY_SIZE[e.kind].color, 130)
            }
            break
          }
        }
      }
    }

    if (p.alive && p.shield > 0) {
      // shield: enemy bullets fizzle on the barrier and ramming divers are destroyed (and scored)
      for (const b of this.bullets) {
        if (b.friendly) continue
        if (Math.abs(b.x - p.x) < 32 && Math.abs(b.y - PLAYER_Y) < 30) {
          this.burst(b.x, b.y, 5, POWER_COLOR.shield, 140)
          this.audio.deflect()
          b.y = 99999
        }
      }
      for (const e of this.enemies) {
        if (e.dead || e.state !== 'dive') continue
        const s = ENEMY_SIZE[e.kind]
        if (Math.abs(e.x - p.x) < s.hw + 26 && Math.abs(e.y - PLAYER_Y) < s.hh + 24) this.killEnemy(e, true)
      }
    } else if (p.alive && p.invuln <= 0) {
      for (const b of this.bullets) {
        if (b.friendly) continue
        if (Math.abs(b.x - p.x) < 18 && Math.abs(b.y - PLAYER_Y) < 14) {
          b.y = 99999
          this.killPlayer()
          break
        }
      }
      if (p.alive) {
        for (const e of this.enemies) {
          if (e.dead || e.state !== 'dive') continue
          const s = ENEMY_SIZE[e.kind]
          if (Math.abs(e.x - p.x) < s.hw + 16 && Math.abs(e.y - PLAYER_Y) < s.hh + 12) {
            this.killEnemy(e, false)
            this.killPlayer()
            break
          }
        }
      }
    }

    this.bullets = this.bullets.filter((b) => b.y > -5000 && b.y < 50000)
    this.enemies = this.enemies.filter((e) => !e.dead)
  }

  private killEnemy(e: Enemy, scored: boolean) {
    e.dead = true
    const s = ENEMY_SIZE[e.kind]
    this.burst(e.x, e.y, 18, s.color, 240)
    this.burst(e.x, e.y, 8, '#ffffff', 150)
    this.ring(e.x, e.y, s.color)
    this.audio.explode()
    this.shake = Math.max(this.shake, e.kind === 'boss' ? 9 : 5)
    if (scored) {
      const base = ENEMY_INFO.find((i) => i.key === e.kind)!.points
      const pts = base * (e.state === 'dive' ? 2 : 1)
      this.score += pts
      this.popups.push({
        x: e.x,
        y: e.y,
        text: `+${pts}`,
        life: 0.9,
        color: e.state === 'dive' ? '#ffd23f' : '#9fd8ff',
      })
      // one capsule at a time
      if (this.capsules.length === 0 && Math.random() < DROP_CHANCE * (e.state === 'dive' ? 2 : 1)) {
        const kind = POWER_KINDS[Math.floor(Math.random() * POWER_KINDS.length)]
        this.capsules.push({ kind, x: clamp(e.x, 30, VIEW_W - 30), y: e.y })
      }
      this.emitHud()
    }
  }

  private killPlayer() {
    const p = this.player
    p.alive = false
    p.respawnT = 1.25
    p.shield = p.rapid = p.bounce = 0 // powerups are lost with the ship
    this.burst(p.x, PLAYER_Y, 26, '#ffffff', 300)
    this.burst(p.x, PLAYER_Y, 16, '#ff3b5c', 240)
    this.burst(p.x, PLAYER_Y, 12, '#3fe8ff', 200)
    this.ring(p.x, PLAYER_Y, '#ff3b5c')
    this.audio.bigExplode()
    this.shake = 20
    this.redFlash = 0.55
    this.lives--
    if (this.lives <= 0) this.overTimer = 1.5
    this.emitHud()
  }

  // --------------------------------------------------------------- particles
  private burst(x: number, y: number, n: number, color: string, speed: number) {
    if (this.particles.length > 420) return
    for (let i = 0; i < n; i++) {
      const a = rnd(0, Math.PI * 2)
      const v = rnd(speed * 0.25, speed)
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        life: rnd(0.3, 0.75),
        max: 0.75,
        color,
        size: rnd(2, 4.5),
      })
    }
  }

  private ring(x: number, y: number, color: string) {
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * 190,
        vy: Math.sin(a) * 190,
        life: 0.35,
        max: 0.35,
        color,
        size: 3,
      })
    }
  }

  // --------------------------------------------------------------------- hud
  private emitHud() {
    this.cbs.onHud({ score: this.score, hi: Math.max(this.hi, this.score), lives: this.lives, wave: this.wave })
  }

  // -------------------------------------------------------------------- draw
  private makeBackground(): HTMLCanvasElement {
    const cv = document.createElement('canvas')
    cv.width = VIEW_W
    cv.height = VIEW_H
    const c = cv.getContext('2d')!
    c.fillStyle = '#05061a'
    c.fillRect(0, 0, VIEW_W, VIEW_H)
    const g1 = c.createRadialGradient(VIEW_W * 0.2, VIEW_H * 0.08, 40, VIEW_W * 0.2, VIEW_H * 0.08, 560)
    g1.addColorStop(0, 'rgba(47,74,200,0.22)')
    g1.addColorStop(1, 'rgba(47,74,200,0)')
    c.fillStyle = g1
    c.fillRect(0, 0, VIEW_W, VIEW_H)
    const g2 = c.createRadialGradient(VIEW_W * 0.86, VIEW_H * 0.3, 30, VIEW_W * 0.86, VIEW_H * 0.3, 480)
    g2.addColorStop(0, 'rgba(150,60,220,0.13)')
    g2.addColorStop(1, 'rgba(150,60,220,0)')
    c.fillStyle = g2
    c.fillRect(0, 0, VIEW_W, VIEW_H)
    const g3 = c.createRadialGradient(VIEW_W * 0.5, VIEW_H * 1.02, 60, VIEW_W * 0.5, VIEW_H * 1.02, 560)
    g3.addColorStop(0, 'rgba(28,170,200,0.1)')
    g3.addColorStop(1, 'rgba(28,170,200,0)')
    c.fillStyle = g3
    c.fillRect(0, 0, VIEW_W, VIEW_H)
    return cv
  }

  private draw() {
    const c = this.ctx
    c.setTransform(Math.min(2, window.devicePixelRatio || 1), 0, 0, Math.min(2, window.devicePixelRatio || 1), 0, 0)
    c.drawImage(this.bg, 0, 0)

    if (this.shake > 0) {
      c.translate(rnd(-this.shake, this.shake) * 0.6, rnd(-this.shake, this.shake) * 0.6)
    }

    // stars
    for (const s of this.stars) {
      const tw = 0.3 + s.z * 0.16 + Math.sin(this.time * 3 + s.ph) * 0.14
      c.globalAlpha = clamp(tw, 0.08, 1)
      c.fillStyle = s.z === 3 ? '#cfeaff' : s.z === 2 ? '#8fb8ff' : '#5a6db0'
      c.fillRect(s.x, s.y, s.z * 0.9 + 0.4, s.z * 0.9 + 0.4)
    }
    c.globalAlpha = 1

    // enemies
    const frame = Math.floor(this.time * 4) % 2
    for (const e of this.enemies) {
      if (e.state === 'pending') continue
      const spr = this.spr[e.kind][frame]
      c.drawImage(spr, e.x - spr.width / 2, e.y - spr.height / 2)
      if (e.flash > 0) {
        const fl = this.sprFlash[e.kind][frame]
        c.globalAlpha = clamp(e.flash / 0.13, 0, 1) * 0.9
        c.drawImage(fl, e.x - fl.width / 2, e.y - fl.height / 2)
        c.globalAlpha = 1
      }
    }

    // powerup capsules
    for (const cap of this.capsules) {
      const spr = this.capSpr[cap.kind]
      const bob = Math.sin(this.time * 6 + cap.y * 0.02) * 2
      c.fillStyle = 'rgba(5,6,26,0.85)'
      c.fillRect(cap.x - spr.width / 2 + 2, cap.y - spr.height / 2 + 2, spr.width - 4, spr.height - 4)
      c.shadowColor = POWER_COLOR[cap.kind]
      c.shadowBlur = 12 + bob * 2
      c.drawImage(spr, cap.x - spr.width / 2, cap.y - spr.height / 2)
      c.shadowBlur = 0
    }

    // player
    const p = this.player
    if (this.mode === 'play' && p.alive) {
      const blinkOn = p.invuln <= 0 || Math.floor(this.time * 14) % 2 === 0
      if (blinkOn) {
        // engine flame
        const fl = 8 + Math.random() * 10
        c.fillStyle = '#3fe8ff'
        c.beginPath()
        c.moveTo(p.x - 6, PLAYER_Y + 14)
        c.lineTo(p.x, PLAYER_Y + 14 + fl)
        c.lineTo(p.x + 6, PLAYER_Y + 14)
        c.closePath()
        c.fill()
        c.fillStyle = 'rgba(255,138,42,0.85)'
        c.beginPath()
        c.moveTo(p.x - 3, PLAYER_Y + 14)
        c.lineTo(p.x, PLAYER_Y + 14 + fl * 0.55)
        c.lineTo(p.x + 3, PLAYER_Y + 14)
        c.closePath()
        c.fill()
        c.drawImage(this.shipSpr, p.x - this.shipSpr.width / 2, PLAYER_Y - this.shipSpr.height / 2)
        if (p.invuln > 0) {
          c.strokeStyle = `rgba(63,232,255,${0.35 + 0.25 * Math.sin(this.time * 12)})`
          c.lineWidth = 2
          c.beginPath()
          c.arc(p.x, PLAYER_Y, 32, 0, Math.PI * 2)
          c.stroke()
        }
      }
      // shield barrier: solid until its last 2 seconds, then blinking
      if (p.shield > 2 || (p.shield > 0 && Math.floor(this.time * 10) % 2 === 0)) {
        c.strokeStyle = POWER_COLOR.shield
        c.fillStyle = 'rgba(63,232,255,0.1)'
        c.lineWidth = 3
        c.beginPath()
        c.arc(p.x, PLAYER_Y, 36 + Math.sin(this.time * 9) * 1.5, 0, Math.PI * 2)
        c.fill()
        c.stroke()
      }
      // remaining-time bars under the ship, one per active powerup
      let row = 0
      for (const k of POWER_KINDS) {
        if (p[k] <= 0) continue
        const y = PLAYER_Y + 38 + row++ * 6
        c.fillStyle = 'rgba(255,255,255,0.14)'
        c.fillRect(p.x - 22, y, 44, 3)
        c.fillStyle = POWER_COLOR[k]
        c.fillRect(p.x - 22, y, 44 * clamp(p[k] / POWER_DUR[k], 0, 1), 3)
      }
    }

    // bullets (additive)
    c.globalCompositeOperation = 'lighter'
    for (const b of this.bullets) {
      if (b.friendly && b.half) {
        c.fillStyle = 'rgba(61,255,124,0.4)'
        c.fillRect(b.x - 5, b.y - 5, 10, 10)
        c.fillStyle = '#eaffef'
        c.fillRect(b.x - 2.5, b.y - 2.5, 5, 5)
      } else if (b.friendly) {
        c.fillStyle = 'rgba(63,232,255,0.35)'
        c.fillRect(b.x - 4, b.y - 12, 8, 24)
        c.fillStyle = '#ffffff'
        c.fillRect(b.x - 1.5, b.y - 11, 3, 20)
      } else {
        c.fillStyle = b.color
        c.globalAlpha = 0.4
        c.fillRect(b.x - 4, b.y - 8, 8, 16)
        c.globalAlpha = 1
        c.fillRect(b.x - 2, b.y - 6, 4, 12)
      }
    }
    for (const pt of this.particles) {
      c.globalAlpha = clamp(pt.life / pt.max, 0, 1)
      c.fillStyle = pt.color
      c.fillRect(pt.x - pt.size / 2, pt.y - pt.size / 2, pt.size, pt.size)
    }
    c.globalAlpha = 1
    c.globalCompositeOperation = 'source-over'

    // score popups
    c.textAlign = 'center'
    c.font = '11px "Press Start 2P"'
    for (const p2 of this.popups) {
      c.globalAlpha = clamp(p2.life / 0.4, 0, 1)
      c.fillStyle = p2.color
      c.fillText(p2.text, p2.x, p2.y)
    }
    c.globalAlpha = 1

    // wave banner
    if (this.banner) {
      const bn = this.banner
      const pr = bn.t / bn.dur
      const alpha = pr < 0.12 ? pr / 0.12 : pr > 0.82 ? (1 - pr) / 0.18 : 1
      const scale = 1 + (1 - Math.min(1, bn.t * 5)) * 0.7
      c.save()
      c.translate(VIEW_W / 2, VIEW_H * 0.4)
      c.scale(scale, scale)
      c.globalAlpha = clamp(alpha, 0, 1)
      c.font = '30px "Press Start 2P"'
      c.shadowColor = '#3fe8ff'
      c.shadowBlur = 26
      c.fillStyle = '#eaffff'
      c.fillText(bn.text, 0, 0)
      c.shadowBlur = 0
      c.font = '12px "Press Start 2P"'
      c.fillStyle = '#ffd23f'
      c.fillText(bn.sub, 0, 34)
      c.restore()
    }

    // damage flash
    if (this.redFlash > 0) {
      c.fillStyle = `rgba(255,45,80,${this.redFlash * 0.3})`
      c.fillRect(-20, -20, VIEW_W + 40, VIEW_H + 40)
    }
  }
}
