---
name: media-curation
description: Selecionar fotos reais por unidade do Verão SC e conferir canais de vídeo, créditos e autorização.
---

# Curadoria de fotos e vídeo

Consulte `inventory.json` privado. Abra as imagens do site e dos perfis acessíveis para confirmar autoria, recorte e local. Exclua logotipos, outras unidades, promoções datadas e repetições. Não gere imagens por IA. Siga [o fluxo de mídia](../../../docs/operacao.md). Use `pnpm guide media <id>` para avaliar as selecionadas. Para o YouTube, guarde o ID e confira o título. Um link continua disponível se a incorporação falhar. Transcreva apenas material autorizado.

No inventário, confira os registros com `thumbnail` e aponte cada miniatura à imagem maior oferecida pela galeria. A coleta considera links de ampliação, data-full, atributos de zoom, srcset e picture. Compare as cenas antes de trocar o arquivo, principalmente em marcas com várias filiais. Confira a dimensão em pixels e o corte vertical. Ao substituir a imagem, atualize origem, chave e hash. Reavalie os direitos e o enquadramento para o novo arquivo. Não reutilize automaticamente a permissão de outro hash.

## Vídeos por atração

Use `video` e `videoAuthor` para a apresentação no YouTube. Em cada item de `details`, use `video` para o ID do YouTube e `author` para identificar o canal quando for diferente. Para um arquivo MP4 público estável oferecido pelo destino, use apenas `clip` com HTTPS. Confirme que a cena corresponde ao assunto. Evite endereços temporários de stories e vídeos de filiais diferentes. Se a autoria ou a unidade estiverem incertas, deixe o material na pesquisa.

Rode `pnpm guide check-videos <id>`. A rotina confere metadados do YouTube e a resposta dos arquivos MP4. Teste reprodução por toque, fechamento e retorno ao vídeo principal. Nenhuma requisição de vídeo deve ocorrer antes do primeiro toque.
