import { media, type Photo } from '../schemas/catalog.ts'
import { webPosition as position } from './web-covers.ts'
export type Shape = 'square' | 'landscape' | 'profile'
export const widths = [144, 240, 480, 720, 960, 1440]
export const focus = (p: Photo) =>
  position(p)
    .split(' ')
    .map((x) => parseInt(x, 10))
export const leadPath = (p: Photo, shape: Shape, width = 672) =>
  '/fotos/' +
  p.hash.slice(0, 18) +
  '-lead2-' +
  shape +
  '-' +
  focus(p).join('-') +
  (width === 672 ? '' : '-' + width) +
  '.webp'
export const sourcesFor = (p: Photo, shape?: Shape) =>
  shape === 'profile'
    ? [480, 840].map((w) => leadPath(p, shape, w) + ' ' + w + 'w').join(', ')
    : widths
        .map(
          (w) =>
            (shape && w === 720 ? leadPath(p, shape) : media(p, w)) +
            ' ' +
            (shape && w === 720 ? 672 : w) +
            'w',
        )
        .join(', ')
