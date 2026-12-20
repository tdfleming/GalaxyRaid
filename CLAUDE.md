# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

GALAXY RAID: a single-player, canvas-rendered fixed-shooter arcade game in the browser. It uses React 18, TypeScript, Vite 6 and Tailwind CSS v4 (through `@tailwindcss/vite`, with no tailwind config file; the theme lives in `src/index.css`). It uses no game libraries: the engine, sprites, particles and audio are all hand-written. `README.md` documents gameplay, scoring rules and tuning constants in detail.

## Commands

```bash
npm install
npm run dev        # Vite dev server on port 3000 (strictPort, host 0.0.0.0)
npm run build      # production build to dist/
npm run typecheck  # tsc --noEmit (the only static check)
npm run desktop:dev    # Tauri desktop window (needs Rust)
npm run desktop:build  # desktop app + installer for the current OS
```

The project has no test suite and no linter. Verify a change with `npm run typecheck`, then play it in the browser.

Many dependencies in `package.json` (supabase, recharts, dnd-kit, framer-motion, react-router, etc.) are left over from the sandbox template the project started from, and the game uses none of them.

## Architecture

The core rule: **React owns the chrome, and the engine owns the simulation.**

- `src/game/engine.ts`: the `GalaxyEngine` class holds the whole simulation and the canvas renderer. It runs its own `requestAnimationFrame` loop (clamped `dt`, update then draw) and binds its own keyboard and pointer listeners. It renders into a fixed **720×960** virtual viewport (`VIEW_W`/`VIEW_H`) that is scaled to the canvas. Game logic should always use virtual coordinates.
- `src/App.tsx`: builds the engine once in a `useEffect` and tears it down with `destroy()`. The engine reports state to React only through three callbacks, `onHud`, `onPhase` and `onMute` (`EngineCallbacks`). React calls back into the engine through methods such as `startGame()`, `togglePause()`, `toMenu()` and `setMuted()`. The HUD, menu, pause and game-over screens are DOM overlays, not drawn on the canvas. New state that the UI needs to show should go through these callbacks; do not read engine fields from React.
- `src/game/sprites.ts`: pixel art written as string grids mapped through `PALETTE` (`'.'` = empty). This file is the **single source of truth for the art**. The engine pre-renders every sprite to offscreen canvases at startup (2 flap frames plus a white hit-flash silhouette), and `App.tsx` renders the same grids as inline SVG through `PixelSprite`. A change to a sprite therefore changes both.
- `src/game/audio.ts`: every sound effect is synthesized with WebAudio (oscillators and filtered noise), and the project ships no audio assets. The audio context unlocks on the first user gesture.
- `src-tauri/`: the Tauri desktop wrapper. It has no custom Rust code; it loads `dist/` in a native window. Its version comes from `package.json`. Pushing a `v*` tag runs `.github/workflows/release.yml`, which builds signed macOS and Windows installers plus the updater feed (`latest.json`) into a draft GitHub Release; keep all assets when publishing. In-app updates live in `src/updater.ts` (`useDesktopUpdate`, inert outside Tauri via `isTauri()`) and the `UpdateBanner` in `App.tsx`, shown only on the menu and game-over screens. Local `desktop:build` merges `src-tauri/tauri.local.conf.json` to skip updater signing. Fonts are bundled through `@fontsource` packages imported in `src/main.tsx` (no network fonts), so the app works offline.

### Engine internals

- Phase machine: `menu → playing ⇄ paused → gameover`. Behind the menu, an "attract" mode (`mode: 'attract' | 'play'`) runs a real enemy wave with the same logic as live play. Pausing stops `update` but keeps `draw` running.
- Each enemy runs a state machine: `pending → enter → form → dive` (a finished dive wraps back to `enter`). Entry and dive paths are cubic beziers evaluated per frame (`bez()`), with no physics integration. Dives aim at the player's position when the dive starts.
- The enemy kinds are `bee`, `moth` and `boss` (shown in the UI as STINGER, MANTIS and HORNET). A boss takes 2 hits.
- Particle and bullet counts are capped (420 and 60) for performance. The player can have at most 2 bullets on screen at once, a deliberate game rule.
- Powerups (`shield`, `rapid`, `bounce`, listed in `POWERUP_INFO` in `sprites.ts`) drop as falling capsules from scored kills. Active ones are timers on the `player` object, drawn on the canvas (not the React HUD). A bounce shot is a pair of bullets flagged `half`, which count as half a shot each against the on-screen cap.
- The tuning constants (`CELL_W`, `CELL_H`, `FORM_TOP`, `PLAYER_SPEED`, `BULLET_SPEED`, the wave difficulty ramps) sit near the top of `engine.ts` and inside `update`/`updateEnemies`.
- The high score is saved to `localStorage` under the key `galaxy-raid-hi`.
