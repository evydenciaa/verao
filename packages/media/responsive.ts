import { media, type Photo } from '../schemas/catalog.ts'
import { webPosition as position } from './web-covers.ts'
import { cardSet, cardWidths } from './card.ts'
export type Shape = 'square' | 'landscape' | 'profile' | 'card'
export const widths = [144, 240, 480, 720, 960, 1440]
export const focus = (p: Photo) =>
  position(p)
    .split(' ')
    .map((x) => parseInt(x, 10))
export const leadWidths = (shape: Shape) => shape === 'profile' ? [480, 840] : cardWidths
export const leadPrefix = (p: Photo, shape: Shape) =>
  '/fotos/' +
  p.hash.slice(0, 18) +
  '-lead2-' +
  shape +
  '-' +
  focus(p).join('-') +
  '-'
export const leadPath = (p: Photo, shape: Shape, width: number) =>
  leadPrefix(p, shape) + width + '.webp'
export const sourcesFor = (p: Photo, shape?: Shape) =>
  shape === 'card' ? cardSet(leadPrefix(p, shape)) :
  (shape ? leadWidths(shape) : widths)
    .map((w) => (shape ? leadPath(p, shape, w) : media(p, w)) + ' ' + w + 'w').join(', ')
