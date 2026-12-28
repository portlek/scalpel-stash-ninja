/**
 * Says what the plugin is busy with from the press of the hotkey until the
 * prices are drawn. It sits at the top middle of the screen: a capture may
 * include it, and none of the windows is read there.
 */

import { COLOR, el, TOAST } from './draw'

export interface Status {
  show(text: string): void
  hide(): void
  remove(): void
}

export function mountStatus(container: HTMLElement): Status {
  const box = el(
    `position:absolute;left:50%;top:1.2%;transform:translateX(-50%);display:none;align-items:center;gap:10px;white-space:nowrap;pointer-events:none;color:${COLOR.rich};${TOAST}`,
  )
  box.setAttribute('role', 'status')
  const spinner = el(`width:13px;height:13px;border-radius:50%;border:2px solid rgba(255,211,107,0.25);border-top-color:${COLOR.rich}`)
  const label = el('')
  box.append(spinner, label)
  container.append(box)
  let spin: Animation | null = null
  return {
    show(text) {
      label.textContent = text
      box.style.display = 'flex'
      // Runs on the compositor, so it keeps turning while a reading is busy.
      spin ??= spinner.animate([{ transform: 'rotate(0deg)' }, { transform: 'rotate(360deg)' }], { duration: 700, iterations: Infinity })
    },
    hide() {
      box.style.display = 'none'
      spin?.cancel()
      spin = null
    },
    remove: () => box.remove(),
  }
}

/** Resolves once what was changed is on screen: a reading keeps the page busy.
 *  A hidden page is not painted, so it does not wait for that for long. */
export const painted = () =>
  new Promise<void>((r) => {
    requestAnimationFrame(() => requestAnimationFrame(() => r()))
    setTimeout(r, 100)
  })
