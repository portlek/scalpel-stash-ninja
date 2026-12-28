/** The bundled item pictures (src/data/icons.json, built by scripts/build-icons.ts). */

/** An item as poe.ninja prices it: exchange items by name alone, uniques per
 *  base type. */
export interface ItemRef {
  name: string
  base?: string
}

export interface IconFile {
  leagues: string[]
  /** ISO time of the build. */
  builtAt: string
  /** Side of the stored pictures in px. */
  size: number
  groups: {
    /** Every item drawn with this picture, usually one. Never uniques and
     *  exchange items together. */
    items: ItemRef[]
    /** Size in cells. */
    w: number
    h: number
    sig: string
  }[]
}

export const isUnique = (g: { items: readonly ItemRef[] }) => g.items.some((i) => i.base !== undefined)
