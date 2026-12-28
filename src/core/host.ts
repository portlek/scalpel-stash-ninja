/** Parts of Scalpel's settings bridge (`window.api`) the published SDK does not type. */

/** An entry of Settings → Macros. */
export interface Macro {
  action: string
  hotkey: string
  [k: string]: unknown
}

export interface HostSettings {
  /** The keys of the item filter and of Price Check. */
  hotkey?: string
  priceCheckHotkey?: string
  appMacros?: Macro[]
  chatCommands?: { hotkey?: string }[]
  activeProfile?: { cheatSheets?: { globalHotkey?: string; categories?: { hotkey?: string }[] } }
  developerMode?: boolean
}

export interface HostApi {
  getSettings(): Promise<HostSettings>
  setSetting(key: string, value: unknown): Promise<void>
  onSettingUpdated?(cb: (key: string, value: unknown) => void): () => void
}

export function hostApi(): Partial<HostApi> {
  return (window as unknown as { api?: Partial<HostApi> }).api ?? {}
}

/** Scalpel's Settings → Developer → Developer mode. */
export async function developerMode(): Promise<boolean> {
  try {
    return (await hostApi().getSettings?.())?.developerMode === true
  } catch {
    return false
  }
}
