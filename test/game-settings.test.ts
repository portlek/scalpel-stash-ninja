import { expect, it } from 'vitest'
import { displaySettings } from '../src/game-settings'

it('takes the display settings and nothing else', () => {
  const ini = '[LOGIN]\r\naccount=someone\r\nhdr=secret\r\n[DISPLAY]\r\nresolution_width=2560\r\nresolution_height=1440\r\nhdr=true\r\nhdr_peak=1000\r\nscene_brightness=1.2\r\nadapter_uid=0000-1\r\nupscale=DLSS\r\n[UI]\r\nhdr=1\r\n'
  expect(displaySettings(ini)).toEqual(['resolution_width=2560', 'resolution_height=1440', 'hdr=true', 'hdr_peak=1000', 'scene_brightness=1.2', 'upscale=DLSS'])
  expect(displaySettings('')).toEqual([])
})
