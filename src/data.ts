/** The bundled data (src/data/), ready to use. */

import { TemplateReader, type TemplateSet } from './core/digits'
import type { IconFile } from './core/icons'
import digitFile from './data/digits.json'
import iconJson from './data/icons.json'
import { loadIcons as loadRitualIcons } from './ritual/identify'
import { loadIcons as loadStashIcons } from './stash/identify'

export const iconFile = iconJson as IconFile
export const digitSet = digitFile as TemplateSet

function once<T>(make: () => T): () => T {
  let made: { value: T } | null = null
  return () => (made ??= { value: make() }).value
}

/** The exchange items, for the stash and the inventory. */
export const stashIcons = once(() => loadStashIcons(iconFile))
/** The exchange items and uniques, for the Ritual window. */
export const ritualIcons = once(() => loadRitualIcons(iconFile))

let templates: { height: number; reader: TemplateReader } | null = null

/** The digit templates, resampled for frames of `height`; kept for the last one asked for. */
export function digitTemplates(height: number): TemplateReader {
  if (templates?.height !== height) templates = { height, reader: new TemplateReader(digitSet, height) }
  return templates.reader
}
