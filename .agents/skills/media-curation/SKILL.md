---
name: media-curation
description: Selecionar fotos reais por unidade do Verão SC e conferir canais de vídeo, créditos e autorização.
---

# Curadoria de fotos e vídeo

Consulte `inventory.json` privado. Abra as imagens do site e dos perfis acessíveis para confirmar autoria, recorte e local. Exclua logotipos, outras unidades, promoções datadas e repetições. Não gere imagens por IA. Siga [o fluxo de mídia](../../../docs/operacao.md). Use `pnpm guide media <id>` para avaliar as selecionadas. Para o YouTube, guarde o ID e confira o título. Um link continua disponível se a incorporação falhar. Transcreva apenas material autorizado.

No inventário, confira os registros com `thumbnail` e aponte cada miniatura à imagem maior oferecida pela galeria. A coleta considera links de ampliação, data-full, atributos de zoom, srcset e picture. Compare as cenas antes de trocar o arquivo, principalmente em marcas com várias filiais. Confira a dimensão em pixels e o corte vertical. Ao substituir a imagem, atualize origem, chave e hash. Reavalie os direitos e o enquadramento para o novo arquivo. Não reutilize automaticamente a permissão de outro hash.
