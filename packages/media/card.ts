// O Astro e os cartões acrescentados pelo navegador usam o mesmo recorte e as mesmas larguras.
export const cardWidths = [480, 720, 840]
export const cardSizes = '(max-width:650px) calc(100vw - 32px), 390px'
export const cardSet = (prefix: string) =>
  cardWidths.map((w) => prefix + w + '.webp ' + w + 'w').join(', ')
