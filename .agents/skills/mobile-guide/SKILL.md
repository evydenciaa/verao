---
name: mobile-guide
description: Construir e verificar as telas, navegação, galeria, filtros, favoritos, rotas e downloads do Verão SC.
---

# Guia no celular

Preserve cores e tipos de `packages/design-tokens/` e os componentes compartilhados. Rode `pnpm guide build:web`. Teste 320, 360, 390 e 430 px e navegação por teclado. Confirme a posição na volta, o estado dos corações por unidade e os links. Adie mapa, vídeo e PDF até a ação do usuário. Verifique o leitor na ausência de mídia e dados vencidos. Teste `/<id>/` e a compatibilidade com `/destinos/<id>/`. Na ficha confira o deslize, a faixa de miniaturas, a ampliação, o vídeo, os atalhos para serviços e a seção `#revistas`. Use as capas daquela unidade. A navegação dos guias principais permanece em `/guias/`. Teste o compartilhamento com suporte a arquivo e a alternativa de link, sem enviar a terceiros.

Na prova com fotos, use `node --import tsx tests/phone.mjs` e confira também a página `/sobre/`. O vídeo deve aparecer ao deslizar sem carregar conteúdo de terceiros antes do toque. Verifique o nome do local e a URL curta nas sugestões de mensagem do WhatsApp. Preserve os contatos comerciais sem mensagem no cadastro.

## Roteiros e busca

Ao inserir uma cidade, cadastre o ponto aproximado em `content/categories/map.json` e escolha uma região editorial em `packages/schemas/routes.ts`. Confira a foto de abertura, os nomes citados e o sentido da combinação de passeios. Evite prometer tempos de deslocamento. Para cidades novas use o endereço do fornecedor no GPS da ficha. O mapa de municípios não indica a entrada do estabelecimento.

Teste o link direto `/roteiros/#vale`, o compartilhamento de uma região e a persistência dos favoritos no perfil. Combine cidade e estilo na busca e remova apenas um dos filtros. Verifique se o atalho fixo deixa visível o primeiro título de cada seção. As verificações estão em `tests/phone.mjs` e `tests/editorial.test.ts`.

## Busca, capas e prévias sociais

Ao criar uma ficha, teste nome sem acentos, apelidos, um erro de digitação e uma combinação de cidade e atração. Use os nomes e atrações do cadastro. Adicione apelidos verificados em `apps/web/src/components/Search.astro` se necessário. Confira as sugestões com toque e teclado, inclusive quando há filtros selecionados e ao fechar o painel sem aplicar.

A primeira foto liberada para a web compõe o cartão da ficha. Se necessário, ajuste a prioridade dos arquivos e o destaque inicial em `packages/media/web-covers.ts`. Confira o recorte do rosto e da atração em tela estreita e em 1200 × 630. Preserve a escolha de fotos das revistas. O gerador de `packages/media/social.ts` cria as imagens com marca, nome e cidade, renova a URL quando a imagem muda e exporta os favicons.

Use `pnpm guide prepare --public` na conferência pública. A auditoria confere o JPEG de até 599.999 bytes, suas dimensões reais e a URL canônica no HTML. Abra uma imagem da pasta `site/social/` na prova. Confira a imagem pública da página e a resposta HTTP depois da publicação. Não envie mensagens para testar prévias.

No vídeo, teste a reprodução após o toque, tela cheia, fechamento e a alternativa de abrir no YouTube. O teste de interface que intercepta a rede não demonstra reprodução. Confira também o avanço do vídeo em uma sessão com rede.

Referências oficiais de [Open Graph e imagens](https://developers.facebook.com/documentation/sharing/webmasters/images), [prévias do WhatsApp](https://developers.facebook.com/documentation/business-messaging/whatsapp/link-previews) e [player do YouTube](https://developers.google.com/youtube/player_parameters).

## Auditoria de novas páginas

Rode `node --import tsx tests/page-audit.mjs` depois da compilação. O relatório `.review/quality/pages.json` contém larguras de tela, falhas de mídia, respostas HTTP e o tamanho das transferências iniciais. As páginas principais entram na análise de acessibilidade. Use `node --import tsx tests/mobile-quality.mjs` para medir a mediana de três execuções móveis por rota. Preserve as versões de capa em proporção quadrada na home e panorâmica em Roteiros. Mantenha o mesmo conjunto de fontes responsivas no preload e na imagem. Confira os arquivos de compartilhamento e download no bloco `#revistas` de cada unidade.
