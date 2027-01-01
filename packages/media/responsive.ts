import { media, type Photo } from '../schemas/catalog.ts'
import { position } from './direction.ts'
export type Shape = 'square' | 'landscape'
export const widths = [144, 240, 480, 720, 960, 1440]
export const focus = (p: Photo) =>
  position(p)
    .split(' ')
    .map((x) => parseInt(x, 10))
export const leadPath = (p: Photo, shape: Shape) =>
  '/fotos/' + p.hash.slice(0, 18) + '-lead2-' + shape + '-' + focus(p).join('-') + '.webp'
export const sourcesFor = (p: Photo, shape?: Shape) =>
  widths
    .map(
      (w) =>
        (shape && w === 720 ? leadPath(p, shape) : media(p, w)) +
        ' ' +
        (shape && w === 720 ? 672 : w) +
        'w',
    )
    .join(', ')
