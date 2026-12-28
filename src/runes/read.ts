/** Reads the reward rows of the Runeshape Combinations list. */

import { crop, resize, type Rgba } from '../core/image'
import type { Ocr } from '../core/ocr'
import { applyCurve, undoGain } from '../core/tone'
import { parseReward, type Reward } from './parse'
import { ocrPrep } from './prep'
import { findList, type List, type Row } from './rows'

export interface Reading {
  row: Row
  /** The raw OCR text, for the log. */
  text: string
  /** Null when no name could be read. */
  reward: Reward | null
}

/** OCR reads this font best on lines about this tall (px)... */
const TARGET_ROW_H = 64
/** ...and gets another digit or none of an unclear one at this height. */
const RETRY_ROW_H = 96

/** The text part of a row, ready for OCR. */
export function rowCrop(img: Rgba, row: Row, height = TARGET_ROW_H): Rgba {
  const pad = Math.round(img.height * 0.008)
  const x0 = Math.max(row.x0, row.textX0 - pad)
  const x1 = row.x1 - Math.round(img.height * 0.004)
  // The text line with a margin, inside the plate.
  const y0 = Math.max(row.y0, row.textY0 - pad)
  const y1 = Math.min(row.y1, row.textY1 + pad)
  const part = ocrPrep(crop(img, { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }))
  const k = Math.min((3 * height) / TARGET_ROW_H, Math.max(1, height / part.height))
  return k > 1.05 ? resize(part, Math.round(part.width * k), Math.round(part.height * k)) : part
}

/** What every reward row of `list` says, top to bottom. `got` is told of each as
 *  soon as it is read. */
export async function readRewards(frame: Rgba, ocr: Ocr, { rows, gain }: List = findList(frame), got?: (r: Reading) => void): Promise<Reading[]> {
  // A gain takes the thin edges of the letters to white with the plate: in the
  // game's own colours they are whole again.
  const back = undoGain(gain)
  const img = gain === 1 ? frame : applyCurve(frame, [back, back, back])
  const read = async (row: Row): Promise<Reading> => {
    const text = (await ocr(rowCrop(img, row))).trim()
    const reward = parseReward(text)
    if (!reward || reward.clear) return { row, text, reward }
    // Only the stack size is in doubt: other pictures of the line may show it.
    for (const again of [rowCrop(img, row, RETRY_ROW_H), ...(gain === 1 ? [] : [rowCrop(frame, row)])]) {
      const second = parseReward(await ocr(again))
      if (second?.clear) return { row, text, reward: { ...reward, stack: second.stack, clear: true } }
    }
    // In the game's own colours a slip is known for the digit it stands for;
    // in a brighter picture it may be any, and a wrong price is worse than none.
    return { row, text, reward: gain > 1 ? null : reward }
  }
  return Promise.all(
    rows.map(async (row) => {
      const reading = await read(row)
      got?.(reading)
      return reading
    }),
  )
}
