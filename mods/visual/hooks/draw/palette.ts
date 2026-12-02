// [SP_VIS_02_21] The colour checks of a series palette, as the host's `dataviz` skill makes them (host 2.1.334,
// `scripts/validate_palette.js`): the OKLCH lightness band and chroma floor of each colour, and the ΔE of
// neighbours under protanopia, deuteranopia and normal vision. Written from the published formulas the skill
// rests on (Ottosson's OKLab, 2020; Machado, Oliveira, Fernandes, 2009), not from its code (C_VIS 1.2). Pure.

import { THEME_CHROMA_MIN, THEME_CVD_MIN, THEME_L_DARK, THEME_L_LIGHT, THEME_NORMAL_MIN } from '../constants'
import { clip, type VisError } from '../errors'

/** The mode a palette is drawn in. */
export type PaletteMode = 'light' | 'dark'

/** A colour in OKLab: lightness `L` (0..1) and the axes `a`, `b`. */
export type Lab = { L: number; a: number; b: number }

type Rgb = readonly [number, number, number]
type Matrix = readonly [Rgb, Rgb, Rgb]

/** Linear RGB → LMS, before the cube root (Ottosson, 2020). */
const TO_LMS: Matrix = [
  [0.4122214708, 0.5363325363, 0.0514459929],
  [0.2119034982, 0.6806995451, 0.1073969566],
  [0.0883024619, 0.2817188376, 0.6299787005],
]

/** The cube roots of LMS → OKLab (Ottosson, 2020). */
const TO_LAB: Matrix = [
  [0.2104542553, 0.793617785, -0.0040720468],
  [1.9779984951, -2.428592205, 0.4505937099],
  [0.0259040371, 0.7827717662, -0.808675766],
]

/** Protanopia and deuteranopia at severity 1.0, over linear RGB (Machado, Oliveira, Fernandes, 2009). */
const PROTAN: Matrix = [
  [0.152286, 1.052583, -0.204868],
  [0.114503, 0.786281, 0.099216],
  [-0.003882, -0.048116, 1.051998],
]
const DEUTAN: Matrix = [
  [0.367322, 0.860646, -0.227968],
  [0.280085, 0.672501, 0.047413],
  [-0.01182, 0.04294, 0.968881],
]

function times(m: Matrix, v: Rgb): Rgb {
  return [0, 1, 2].map(r => m[r]![0] * v[0] + m[r]![1] * v[1] + m[r]![2] * v[2]) as unknown as Rgb
}

/** `#rrggbb` → linear sRGB, each channel 0..1. */
export function linearRgb(hex: string): Rgb {
  return [0, 1, 2].map(k => {
    const c = parseInt(hex.slice(1 + 2 * k, 3 + 2 * k), 16) / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }) as unknown as Rgb
}

/** Linear sRGB → OKLab. */
export function oklab(rgb: Rgb): Lab {
  const [l, m, s] = times(TO_LMS, rgb).map(Math.cbrt) as unknown as Rgb
  const [L, a, b] = times(TO_LAB, [l, m, s])
  return { L, a, b }
}

/** OKLCH lightness and chroma of a `#rrggbb` colour. */
export function oklch(hex: string): { L: number; C: number } {
  const { L, a, b } = oklab(linearRgb(hex))
  return { L, C: Math.hypot(a, b) }
}

/** A colour as a viewer with protanopia or deuteranopia sees it, in OKLab: each channel kept within 0..1. */
export function simulated(hex: string, kind: 'protan' | 'deutan'): Lab {
  const seen = times(kind === 'protan' ? PROTAN : DEUTAN, linearRgb(hex)).map(c => Math.min(1, Math.max(0, c))) as unknown as Rgb
  return oklab(seen)
}

/** ΔE: 100 × the Euclidean distance in OKLab. */
export function deltaE(x: Lab, y: Lab): number {
  return 100 * Math.hypot(x.L - y.L, x.a - y.a, x.b - y.b)
}

/** The smaller ΔE of two colours under protanopia and deuteranopia, and which gave it (equal: protan). */
export function cvdDelta(x: string, y: string): { delta: number; kind: 'protan' | 'deutan' } {
  const protan = deltaE(simulated(x, 'protan'), simulated(y, 'protan'))
  const deutan = deltaE(simulated(x, 'deutan'), simulated(y, 'deutan'))
  return deutan < protan ? { delta: deutan, kind: 'deutan' } : { delta: protan, kind: 'protan' }
}

function warning(code: string, mode: PaletteMode, slot: number, message: string): VisError {
  return { source: 'theme', code, severity: 'warning', statement: null, component: null, path: `/palette/${mode}/${slot}`, message: clip(message), hint: null }
}

/**
 * [SP_VIS_02_21] The warnings of one palette (lower-case `#rrggbb` colours) in the order of the table: the lightness
 * band and the chroma floor by colour, then the neighbours `i, i + 1` (no last-to-first pair) under colour blindness
 * and under normal vision; a neighbour warning sits on the second slot. Comparisons use unrounded values.
 */
export function checkPalette(colors: readonly string[], mode: PaletteMode): VisError[] {
  const out: VisError[] = []
  const [low, high] = mode === 'light' ? THEME_L_LIGHT : THEME_L_DARK
  const tones = colors.map(oklch)
  tones.forEach(({ L }, i) => {
    if (L < low || L > high) {
      out.push(warning('theme-lightness', mode, i, `${colors[i]} has lightness ${L.toFixed(3)}; the ${mode} band is ${low.toFixed(2)}–${high.toFixed(2)}`))
    }
  })
  tones.forEach(({ C }, i) => {
    if (C < THEME_CHROMA_MIN) out.push(warning('theme-chroma', mode, i, `${colors[i]} has chroma ${C.toFixed(3)}; below ${THEME_CHROMA_MIN.toFixed(2)} it reads as gray`))
  })
  for (let i = 0; i + 1 < colors.length; i++) {
    const { delta, kind } = cvdDelta(colors[i]!, colors[i + 1]!)
    if (delta < THEME_CVD_MIN) {
      out.push(warning('theme-cvd', mode, i + 1, `${colors[i]} and ${colors[i + 1]} differ by ΔE ${delta.toFixed(1)} under ${kind}; neighbours need ${THEME_CVD_MIN}`))
    }
  }
  const labs = colors.map(c => oklab(linearRgb(c)))
  for (let i = 0; i + 1 < colors.length; i++) {
    const delta = deltaE(labs[i]!, labs[i + 1]!)
    if (delta < THEME_NORMAL_MIN) {
      out.push(warning('theme-normal', mode, i + 1, `${colors[i]} and ${colors[i + 1]} differ by ΔE ${delta.toFixed(1)}; neighbours need ${THEME_NORMAL_MIN}`))
    }
  }
  return out
}
