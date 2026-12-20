// Pixel-art sprite patterns shared by the canvas engine and the DOM menu art.
// Each pattern is a grid of characters mapped through PALETTE. '.' is empty.

export const PALETTE: Record<string, string> = {
  Y: '#ffd23f', // solar yellow
  W: '#ffffff', // hull white
  R: '#ff3b5c', // alert red
  M: '#c05cff', // spore magenta
  G: '#3dff7c', // bio green
  C: '#3fe8ff', // photon cyan
  O: '#ff8a2a', // ember orange
}

// ---- STINGER (bee) — yellow scout, wings flap between two frames ----
export const BEE_A = [
  '..Y......Y..',
  '..YW....WY..',
  '...YYYYYY...',
  '..YRYYYYRY..',
  '.YYYYYYYYYY.',
  '.YYYYYYYYYY.',
  '..YYY..YYY..',
  '..Y..YY..Y..',
]
export const BEE_B = [
  '............',
  '............',
  '...YYYYYY...',
  '..YRYYYYRY..',
  '.YYYYYYYYYY.',
  '.YYYYYYYYYY.',
  '.YWYYYYYYWY.',
  '..YY.YY.YY..',
]

// ---- MANTIS (moth) — magenta raider ----
export const MOTH_A = [
  'M..........M',
  'MMM......MMM',
  '.MMMWWWWMMM.',
  '..MWRMMRWM..',
  '..MMMMMMMM..',
  '...MMMMMM...',
  '..MMM..MMM..',
  '.M...MM...M.',
]
export const MOTH_B = [
  '............',
  'M..........M',
  '.MMWWMMWWMM.',
  '..MWRMMRWM..',
  '..MMMMMMMM..',
  '...MMMMMM...',
  '.M.MMMMMM.M.',
  'MM..M..M..MM',
]

// ---- HORNET (boss) — green heavy, takes two hits ----
export const HORNET_A = [
  '..G..GG..G..',
  '...GGGGGG...',
  '..GGGGGGGG..',
  '.GGWGGGGWGG.',
  '.GGRGGGGRGG.',
  'GGGGGGGGGGGG',
  '.GGG.GG.GGG.',
  '..G...GG...G',
]
export const HORNET_B = [
  '...GGGGGG...',
  '..GGGGGGGG..',
  '.GGWGGGGWGG.',
  '.GGRGGGGRGG.',
  'GGGGGGGGGGGG',
  '.GGGGGGGGGG.',
  'G.GG.GG.GG.G',
  '....G..G....',
]

// ---- Player interceptor ----
export const SHIP = [
  '.....WW.....',
  '.....WW.....',
  '....WWWW....',
  '.W..WWWW..W.',
  '.WWWWWWWWWW.',
  'WRWWWWWWWWWR',
  'WWWWWWWWWWWW',
  '.WW.WWWW.WW.',
]

export const ENEMY_INFO = [
  { key: 'bee', name: 'STINGER', points: 50, frames: [BEE_A, BEE_B] },
  { key: 'moth', name: 'MANTIS', points: 80, frames: [MOTH_A, MOTH_B] },
  { key: 'boss', name: 'HORNET', points: 150, frames: [HORNET_A, HORNET_B] },
] as const

export type EnemyKind = 'bee' | 'moth' | 'boss'

// ---- Powerup capsules — a coloured shell around a white letter ----
export const CAP_SHIELD = [
  '.CCCCCCC.',
  'C.......C',
  'C..WWW..C',
  'C..W....C',
  'C..WWW..C',
  'C....W..C',
  'C..WWW..C',
  'C.......C',
  '.CCCCCCC.',
]
export const CAP_RAPID = [
  '.OOOOOOO.',
  'O.......O',
  'O..WW...O',
  'O..W.W..O',
  'O..WW...O',
  'O..W.W..O',
  'O..W.W..O',
  'O.......O',
  '.OOOOOOO.',
]
export const CAP_BOUNCE = [
  '.GGGGGGG.',
  'G.......G',
  'G..WW...G',
  'G..W.W..G',
  'G..WW...G',
  'G..W.W..G',
  'G..WW...G',
  'G.......G',
  '.GGGGGGG.',
]

export const POWERUP_INFO = [
  { key: 'shield', name: 'SHIELD', desc: '8s barrier', color: '#3fe8ff', sprite: CAP_SHIELD },
  { key: 'rapid', name: 'RAPID', desc: '2× fire rate', color: '#ff8a2a', sprite: CAP_RAPID },
  { key: 'bounce', name: 'BOUNCE', desc: 'wall-bounce shots', color: '#3dff7c', sprite: CAP_BOUNCE },
] as const

export type PowerKind = 'shield' | 'rapid' | 'bounce'
