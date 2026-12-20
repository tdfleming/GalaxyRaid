# GALAXY RAID

> A fixed-shooter arcade game in the spirit of **Galaga** — hold the line against five ranks of flapping, diving hostiles.

```
 ▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄
 █   CREDIT 01 · FREE PLAY                 █
 █          G A L A X Y   R A I D          █
 █       ◄ ► MOVE · SPACE FIRE · P PAUSE   █
 ▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀
```

GALAXY RAID is a single-player, canvas-rendered fixed shooter. Your interceptor is locked to the bottom of the screen; an armada sweeps in from the top, locks into formation, and launches curved dive attacks. Shoot the formation for base points, or wait for a dive and shoot the diver for double. Clear the wave, bank a sector bonus, and face a harder one. Three ships to start; earn more by scoring.

Built with **React 18 + TypeScript + Vite + Tailwind CSS v4**. No game libraries — the engine, sprites, particles, and audio are all hand-rolled. It runs in the browser and ships as a desktop app for macOS and Windows (via [Tauri](https://tauri.app)).

---

## Play

### Desktop app

Download the latest installer from the [Releases page](https://github.com/tdfleming/GalaxyRaid/releases/latest):

| Platform | File |
|---|---|
| macOS (Apple Silicon and Intel) | `Galaxy.Raid_<version>_universal.dmg` |
| Windows | `Galaxy.Raid_<version>_x64-setup.exe` (or the `.msi`) |

The builds are not code-signed yet, so the first launch shows a warning:

- **macOS:** if it says the app "can't be opened", right-click it and choose **Open**, or allow it under **System Settings → Privacy & Security**.
- **Windows:** if SmartScreen warns about an unknown publisher, click **More info → Run anyway**.

Once installed, the app checks for a newer release each time it starts and offers it on the menu screen (**UPDATE NOW** / **LATER**); it downloads, installs and restarts itself. Version 0.1.0 predates the updater, so update from it by downloading the new installer once.

### From source

```bash
npm install
npm run dev        # local dev server
```

Then open the printed URL and press **Enter** (or click **START MISSION**). To run it in a desktop window instead, use `npm run desktop:dev` (needs a Rust toolchain).

### Controls

| Input | Action |
|---|---|
| `←` `→` or `A` `D` | Move the interceptor |
| `Space` | Fire (hold to auto-fire) |
| `P` / `Esc` | Pause / resume |
| `M` | Toggle sound |
| `Enter` | Start / retry / resume from menu |
| **Touch** | Drag to fly · holding fires continuously |

---

## The Swarm

Three enemy classes share one formation (4 HORNETs up front, then two ranks of MANTIS, then two ranks of STINGER — 36 hostiles total):

| Sprite | Class | Points | Notes |
|---|---|---|---|
| 🟡 | **STINGER** (bee) | 50 | Yellow scout, 1 hit |
| 🟣 | **MANTIS** (moth) | 80 | Magenta raider, 1 hit |
| 🟢 | **HORNET** (boss) | 150 | Green heavy — takes **2 hits**, flashes white on the first |

**Diving pays double.** A kill scored while an enemy is mid-dive is worth ×2 (shown in gold). The game rewards patience and nerve: letting a diver get close before cutting it down is the high-score path.

### Enemy behavior

Every enemy runs through a small state machine — `pending → enter → form → dive` (a finished dive wraps back to `enter`):

1. **enter** — flies a cubic bezier path in from off-screen (alternating sides per rank), staggered so the wave cascades into place.
2. **form** — eases into its grid slot. The whole formation sways gently side to side and breathes vertically.
3. **dive** — periodically, a formed enemy breaks off on a bezier curve aimed *at the player's current position*, firing three aimed shots at set points along the path (more simultaneous divers as waves progress).
4. **wrap-around** — after sweeping past the bottom, it reappears above the top of the screen and re-enters its slot (it never flies back up through the playfield).

From **wave 2**, a random HORNET also snaps a twin sniper burst directly at you every few seconds.

---

## Rules & Scoring

- **Two shots on screen, max.** Classic Galaga rule — you can only have two of your own bullets live at once, so timing matters more than spray.
- **Powerups.** A scored kill has a 10% chance (20% on a dive kill) to drop a capsule; one capsule falls at a time and you collect it by flying into it. Different powerups run together, collecting one you already have resets its timer, and all are lost with the ship. Timer bars under the ship show what is active.
  - **SHIELD** (cyan, 8 s) — enemy bullets fizzle on the barrier, and divers that ram you are destroyed and scored.
  - **RAPID** (orange, 10 s) — fire cooldown halves and the on-screen shot cap rises from two to four.
  - **BOUNCE** (green, 10 s) — each shot becomes a pair of bolts angled 30° left and right that reflect off the side walls (up to 3 times). A pair counts as one shot against the cap.
- **Player bullets:** white bolts, 800 px/s. **Enemy bullets** speed up each wave (250 → 440 px/s).
- **Wave clear bonus:** `+500 × wave number`, with a `WAVE n CLEAR` banner.
- **EXTEND!** — gain an extra life for every **15,000 points** (up to 6 lives on screen).
- **3 lives** to start. Getting hit costs a ship, triggers a big explosion, screen shake, and a red flash, then you respawn center-screen after a brief delay with ~2.4 s of invulnerability (blinking).
- **Collision with a diver** destroys both of you.
- **High score** persists in `localStorage` (key `galaxy-raid-hi`) and is shown on the menu.

---

## How it's built

The game runs as a fixed **720 × 960** (3:4 portrait) virtual viewport, scaled to fit the window at up to 2× device-pixel-ratio for crispness. A single `requestAnimationFrame` loop clamps `dt` and drives update → draw; pausing freezes the update but keeps rendering (so the CRT effect and backdrop stay alive behind the pause screen).

```
src/
├── main.tsx            # React bootstrap
├── App.tsx             # Cabinet chrome, HUD, menu/pause/game-over overlays
├── index.css           # Tailwind v4 theme, fonts, CRT/scanline effects
└── game/
    ├── engine.ts       # GalaxyEngine — the whole simulation & renderer
    ├── sprites.ts      # Pixel-art patterns (shared by canvas + DOM menus)
    └── audio.ts        # WebAudio synth — every SFX generated, no assets

src-tauri/              # Tauri desktop wrapper (config, icons, minimal Rust entry point)
app-icon.svg            # Source art for the app icons
.github/workflows/
└── release.yml         # Builds macOS/Windows installers when a v* tag is pushed
```

### `src/game/engine.ts` — the engine

- **Sprites are pixel grids.** `sprites.ts` defines each craft as an array of strings mapped through a 7-color palette. At startup the engine pre-renders every sprite (2 flap frames + a white "flash" silhouette) to offscreen canvases, so drawing is just cheap `drawImage` blits.
- **Motion is bezier-driven.** Entry sweeps and dives are cubic bezier curves evaluated per frame (`bez()`), which gives the signature Galaga swoop without any physics integration.
- **Feedback everywhere.** Every kill spawns a colored particle burst + expanding shockwave ring + floating `+score` popup; boss kills and player deaths kick the **screen shake**; deaths also flash a red vignette. Particle and bullet counts are capped (420 / 60) so it stays smooth.
- **Attract mode.** Behind the menu, a real wave of enemies flies the same formation logic, so the title screen is never a static image.
- **State machine.** `menu → playing ⇄ paused → gameover`, with a short game-over countdown after the last ship is lost.

### `src/game/audio.ts` — synthesized sound

All audio is generated with the WebAudio API (oscillators + filtered noise) — no audio files. Laser zaps, enemy fire, hits, two explosion tiers, the dive swoosh, the wave-start arpeggio, the EXTEND fanfare, the powerup pickup chime and expiry tone, the shield deflect, and the game-over descent. The context is unlocked on first user gesture and honors the mute toggle.

### `src/App.tsx` — the cabinet

The play field is wrapped in an arcade-cabinet bezel with corner brackets, a **scanline overlay**, and a CRT **vignette**. The HUD (score / hi-score / wave / life icons) and all screens are DOM, so they're sharp and accessible; the engine talks to React through three callbacks (`onHud`, `onPhase`, `onMute`). Enemy art on the menu reuses the same pixel grids rendered as inline SVG via the `PixelSprite` component — one source of truth for the art.

### Design

- **Type:** Press Start 2P (display / HUD numerals) + Chakra Petch (body / descriptions), self-hosted through `@fontsource` packages (imported in `src/main.tsx`) so the game and desktop app work fully offline.
- **Palette:** deep space blue-black `#05061a` base with solar yellow `#ffd23f`, alert red `#ff3b5c`, spore magenta `#c05cff`, bio green `#3dff7c`, and photon cyan `#3fe8ff`.
- Fully responsive and touch-playable; the cabinet letterboxes itself to the viewport height.

---

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Start the Vite dev server |
| `npm run build` | Production build to `dist/` |
| `npm run typecheck` | TypeScript check only (`tsc --noEmit`) |
| `npm run desktop:dev` | Run the game in a desktop window (Tauri) with hot reload |
| `npm run desktop:build` | Build the desktop app and installer for the current OS (without updater signing) |

### Desktop builds and releases

The game ships as a desktop app through [Tauri](https://tauri.app), which wraps the web build in the system webview (WebView2 on Windows, WebKit on macOS). The Tauri project is in `src-tauri/`, and the desktop scripts need a Rust toolchain.

To publish a release, bump `version` in `package.json`, commit, and push a matching tag (`git tag v0.2.0 && git push origin v0.2.0`). The `release` GitHub Actions workflow then builds a universal macOS `.dmg` and Windows `.msi`/`.exe` installers and attaches them to a **draft** release for you to review and publish. Keep every asset when you publish: the `.app.tar.gz`, `.sig` files and `latest.json` are what installed apps download to update themselves. The builds are not code-signed, so macOS Gatekeeper and Windows SmartScreen show warnings on first launch.

The first release, [v0.1.0](https://github.com/tdfleming/GalaxyRaid/releases/tag/v0.1.0), was published on 2026-12-20.

**In-app updates** use Tauri's updater plugin (`src/updater.ts` and the `UpdateBanner` in `src/App.tsx`). On launch the desktop app fetches `latest.json` from the latest published GitHub release; a draft is invisible to it until you publish. Updates must be signed:

- The public key is `plugins.updater.pubkey` in `src-tauri/tauri.conf.json`.
- The private key and its password are the repository secrets `TAURI_SIGNING_PRIVATE_KEY` and `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`, which the release workflow uses. Keep a backup of the key file: without it, installed copies can never be updated again.
- `npm run desktop:build` merges `src-tauri/tauri.local.conf.json` to skip the signed updater artifacts, so local builds don't need the key.

The app icon is generated from `app-icon.svg` with `npx tauri icon app-icon.svg`.

---

## Tuning

All the feel lives in a handful of constants at the top of `src/game/engine.ts`:

- `PLAYER_SPEED` / `BULLET_SPEED` — ship handling and shot velocity
- `nextLifeAt` (15000) — points per EXTEND
- dive interval & max simultaneous divers (`1.75 − wave × 0.15`, divers cap at 4)
- enemy bullet speed ramp (`250 + wave × 26`, capped at 440)
- formation geometry (`CELL_W`, `CELL_H`, `FORM_TOP`) and sway amplitude
- powerups: `DROP_CHANCE`, `CAPSULE_FALL`, `POWER_DUR`, `BOUNCE_ANGLE`, `MAX_BOUNCES`

Adjust those to make the swarm gentler or crueler.
