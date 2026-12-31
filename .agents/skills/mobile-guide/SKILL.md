---
name: mobile-guide
description: Construir e verificar as telas, navegação, galeria, filtros, favoritos, rotas e downloads do Verão SC.
---

# Guia no celular

Preserve cores e tipos de `packages/design-tokens/` e os componentes compartilhados. Rode `pnpm guide build:web`. Teste 320, 360, 390 e 430 px e navegação por teclado. Confirme a posição na volta, o estado dos corações por unidade e os links. Adie mapa, vídeo e PDF até a ação do usuário. Verifique o leitor na ausência de mídia e dados vencidos. Teste `/<id>/` e a compatibilidade com `/destinos/<id>/`. Na ficha confira o deslize, a faixa de miniaturas, a ampliação, o vídeo, os atalhos para serviços e a seção `#revistas`. Use as capas daquela unidade. A navegação dos guias principais permanece em `/guias/`. Teste o compartilhamento com suporte a arquivo e a alternativa de link, sem enviar a terceiros.

Na prova com fotos, use `node --import tsx tests/phone.mjs` e confira também a página `/sobre/`. O vídeo deve aparecer ao deslizar sem carregar conteúdo de terceiros antes do toque. Verifique o nome do local e a URL curta nas sugestões de mensagem do WhatsApp. Preserve os contatos comerciais sem mensagem no cadastro.
