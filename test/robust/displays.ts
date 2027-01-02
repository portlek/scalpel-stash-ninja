/** What displays and captures do to a picture besides its colours (SHIFTS). */
import sharp from 'sharp'
import type { Rgba } from '../../src/core/image'
import { asSharp } from '../support'

const rgba = (data: Buffer, width: number, height: number): Rgba => ({ width, height, data: new Uint8ClampedArray(data) })

export async function resized(img: Rgba, height: number, kernel: 'lanczos3' | 'mitchell' | 'linear'): Promise<Rgba> {
  const width = Math.round((img.width * height) / img.height)
  return rgba(await asSharp(img).resize({ width, height, kernel: kernel as never, fit: 'fill' }).raw().toBuffer(), width, height)
}

/** `img` moved by part of a px, each px a mix of two, as some captures are. */
export function between(img: Rgba, by: number): Rgba {
  const data = img.data.slice()
  for (let o = 0; o < data.length - 4; o++) data[o] = img.data[o] * (1 - by) + img.data[o + 4] * by
  return { ...img, data }
}

export const jpeg = async (img: Rgba, quality: number) => {
  const file = await asSharp(img).removeAlpha().jpeg({ quality }).toBuffer()
  return rgba(await sharp(file).ensureAlpha().raw().toBuffer(), img.width, img.height)
}
