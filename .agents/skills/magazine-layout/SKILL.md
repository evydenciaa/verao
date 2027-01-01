---
name: magazine-layout
description: Diagramar e repaginar os dois PDFs verticais Verão SC com perfis, fontes e links clicáveis.
---

# Revistas para celular

Leia as listas de edição e a ordem das imagens. Use `pnpm guide build:pdf --edition geral` e a variante `parques`. Inspecione todas as páginas renderizadas, sumário, marcadores, fotos e fontes de cada edição. Verifique se os preços e os horários ficaram fora das imagens e dos textos. Separe trechos longos ou componha uma página adicional em vez de reduzir a legibilidade. Confira que mudanças exclusivas da web não alteraram os PDFs.

## Capas por destino

Execute `pnpm guide build:pdf --edition geral --perfil agua-show-park` para uma prévia individual. Troque para `parques` somente para parque aquático. `pnpm guide prepare` gera os dois principais e todas as variações. Confira o título, o corte da foto, a cidade, o botão de acesso direto, a primeira linha do índice, a primeira matéria e o destino dos links. Abra as revistas em `guias/destaques/<id>/`. O perfil em destaque aparece uma única vez. Se estivesse fora da seleção original, ele acrescenta uma matéria à sua própria versão. Preserve a ordem da edição principal. Use a marca em `packages/design-system/verao-sc.svg`. As escolhas de capa e de enquadramento ficam em `packages/media/direction.ts` e só se aplicam a fotos elegíveis para a edição. Verifique o contraste com o texto, a posição de rostos e a legibilidade da chamada em cada recorte. Para fotos de pessoas em planos largos, confira a opção de altura reduzida no gerador. Use as cores originais das fotos em sRGB. A capa personalizada apresenta aquele local, sem atribuir prêmio, visita, parceria ou posição de ranking. O material de estudo permanece privado.

## Índice regional

Confira se a navegação por Regiões funciona também nas capas de apresentação e nas páginas de continuação. A lista do especial contém apenas os parques selecionados. Compare os destinos de cada roteiro com a seleção da revista geral, inclusive depois de retirar uma unidade. Confira a distribuição equilibrada do sumário, os números de página recalculados e os links para a mesma região em `/roteiros/`. Em uma região nova ou ampliada, revise os títulos com cidades longas e as quebras de página.

## Edição 4 e seguintes

A direção das sequências fotográficas e das capas de apresentação está em `apps/magazine/art.ts`. A função `portrait` mantém a escolha padrão para os demais destinos. O build calcula a altura das fotos internas antes de dividir o texto. Quando o rosto fica próximo do topo, inclua a foto entre as capas com mais espaço para a marca e confira a prova. Evite encobrir o assunto com o selo de contagem. Confira se cada matéria volta à sua página do sumário e se o link Próximo leva à matéria correta. O índice regional dos parques continua em novas páginas conforme a quantidade de destinos.

O comando `pnpm guide integrar <id> --public` inclui uma unidade nova, gera as capas elegíveis e prepara a revisão no computador. Para reprocessar apenas a prova depois de alterações no modelo, use `pnpm guide prepare --public`. A assinatura do conteúdo e a verificação do PDF e da miniatura permitem reutilizar os arquivos inalterados. Abra primeiro as duas revistas e depois inspecione as versões personalizadas em `perfis.html`.

## Abertura dos parques e página Em família

Confira se as três frases de `quick` aparecem inteiras na abertura. O guia prático seguinte deve complementar essas escolhas. Com pelo menos quatro tópicos e cinco fotos elegíveis, a página Em família usa os dois primeiros tópicos e a quinta e sexta fotos da sequência editorial. Revise as imagens juntas e confira o salto para `#familia`. Quando o segundo tópico usar um MP4, teste a abertura de `#dica-2` com o conteúdo expandido no perfil. Mantenha preços e horários somente na ficha online.
