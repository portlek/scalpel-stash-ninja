/** The item last read at the Well of Souls. Its tooltip can cover a choice: with
 *  the cursor off it the choices are seen, and this tells what they are for. */

import type { Item } from './mods'

/** Not for longer: another item may lie there by then. */
const KEPT_MS = 90_000

export class Memory {
  private kept: { item: Item; until: number } | null = null

  constructor(private readonly now: () => number = Date.now) {}

  set(item: Item): void {
    this.kept = { item, until: this.now() + KEPT_MS }
  }

  get(): Item | null {
    return this.kept && this.now() < this.kept.until ? this.kept.item : null
  }
}
