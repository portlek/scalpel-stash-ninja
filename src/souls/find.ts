/** Whether the Well of Souls shows its choices. */

import type { Rgba } from '../core/image'
import { applyCurve, CLIPPED, linear, undoGain } from '../core/tone'
import { type Choice, choiceLines, locate } from './choices'
import { locateTooltip, type Tooltip } from './tooltip'

export interface Souls {
  /** The frame in the game's own colours. */
  img: Rgba
  choices: Choice[]
  /** How many times brighter the capture is. */
  gain: number
}

/** The game draws the choices in (161, 175, 136). Blue is the last of them that
 *  a brighter picture takes to white. */
const LETTER = [161, 175, 136]
/** A gain within this of 1 is none: the colours pass for the game's own. */
const NEAR = 1.25
/** So much brighter, the letters are all white and tell no gain: what is tried then. */
const BRIGHTER = [6, 10]

function undone(frame: Rgba, gain: number): Souls | null {
  const back = undoGain(gain)
  const img = applyCurve(frame, [back, back, back])
  const choices = locate(img)
  return choices && { img, choices, gain }
}

/** How bright the letters are: a good part of a line's px is the letters' flat inside. */
function letterBlue(img: Rgba, choices: Choice[]): number {
  const counts = new Uint32Array(256)
  let n = 0
  for (const line of choices.flatMap((c) => c.lines)) {
    for (let y = line.y0; y <= line.y1; y++) {
      for (let x = line.x0; x <= line.x1; x++, n++) counts[img.data[(y * img.width + x) * 4 + 2]]++
    }
  }
  let v = 255
  for (let above = counts[v]; above < n * 0.04; above += counts[v]) v--
  return v
}

export function findSouls(frame: Rgba): Souls | null {
  const choices = locate(frame)
  if (!choices) return null
  const blue = letterBlue(frame, choices)
  const gain = linear(blue) / linear(LETTER[2])
  const plain = { img: frame, choices, gain: 1 }
  if (blue >= CLIPPED) return findBrightSouls(frame) ?? plain
  return gain < NEAR && gain > 1 / NEAR ? plain : (undone(frame, Number(gain.toFixed(2))) ?? plain)
}

/** As `findSouls`, in a picture so bright that the letters are white. What is
 *  white may be a letter then, the button's below the choices too. */
export function findBrightSouls(frame: Rgba): Souls | null {
  for (const gain of BRIGHTER) {
    const back = undoGain(gain)
    const img = applyCurve(frame, [back, back, back])
    const inked = { ...img, data: new Uint8ClampedArray(img.data) }
    for (let o = 0; o < frame.data.length; o += 4) {
      if (Math.min(frame.data[o], frame.data[o + 1], frame.data[o + 2]) >= CLIPPED) inked.data.set(LETTER, o)
    }
    const choices = locate(inked, true)
    if (choices) return { img, choices, gain }
  }
  return null
}

/** The Well with the item's tooltip over its choices: what is left of them. */
export interface Covered {
  img: Rgba
  left: Choice[]
  tooltip: Tooltip
  /** About the distance between two choices. */
  pitch: number
}

/** The distance between two choices, as a part of the game's height. */
const PITCH = 0.072

export function findCovered(frame: Rgba): Covered | null {
  const left = choiceLines(frame)
  if (!left?.length || left.length > 6) return null
  const gain = linear(letterBlue(frame, left)) / linear(LETTER[2])
  const back = undoGain(gain)
  const img = gain < NEAR && gain > 1 / NEAR ? frame : applyCurve(frame, [back, back, back])
  const pitch = PITCH * frame.height
  const tooltip = locateTooltip(img, { x: -Infinity, pitch, bottom: frame.height - 1 })
  return tooltip && { img, left, tooltip, pitch }
}
