---
name: magazine-layout
description: Diagramar e repaginar os dois PDFs verticais Verão SC com perfis, fontes e links clicáveis.
---

# Revistas para celular

Leia as listas de edição e a ordem das imagens. Use `pnpm guide build:pdf --edition geral` e a variante `parques`. Inspecione todas as páginas renderizadas, sumário, marcadores, fotos e fontes de cada edição. Verifique se os preços e os horários ficaram fora das imagens e dos textos. Separe trechos longos ou componha uma página adicional em vez de reduzir a legibilidade. Confira que mudanças exclusivas da web não alteraram os PDFs.

## Capas por destino

Execute `pnpm guide build:pdf --edition geral --perfil agua-show-park` para uma prévia individual. Troque para `parques` somente para parque aquático. `pnpm guide prepare` gera os dois principais e todas as variações. Confira o título, o corte da foto, a cidade, o botão de acesso direto, a primeira linha do índice, a primeira matéria e o destino dos links. Abra as revistas em `guias/destaques/<id>/`. O perfil em destaque aparece uma única vez. Se estivesse fora da seleção original, ele acrescenta uma matéria à sua própria versão. Preserve a ordem da edição principal. Use a marca em `packages/design-system/verao-sc.svg`. As escolhas de capa e de enquadramento ficam em `packages/media/direction.ts` e só se aplicam a fotos elegíveis para a edição. Verifique o contraste com o texto, a posição de rostos e a legibilidade da chamada em cada recorte. Para fotos de pessoas em planos largos, confira a opção de altura reduzida no gerador. Use as cores originais das fotos em sRGB. A capa personalizada apresenta aquele local, sem atribuir prêmio, visita, parceria ou posição de ranking. O material de estudo permanece privado.
