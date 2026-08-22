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
