---
name: edition-review
description: Preparar e auditar uma revisão local do guia Verão SC antes do aceite editorial.
---

# Conferência da edição

Rode `pnpm check`, `pnpm test` e `pnpm guide prepare`. Consulte a pasta da revisão em `~/.verao-sc/reviews`, as capturas, os dois arquivos, as fontes e as pendências de autorização. Apresente links, revisão, alterações e limitações a Anderson. Para testar somente conteúdo liberado, use `--public` e confira a diferença. Mantenha o servidor local. Preparar a revisão não libera publicação.

Confira as 2 revistas principais e todas as edições de destaque no mesmo ID. Em uma segunda preparação sem alterações, compare os hashes de PDFs e capas. Faça a simulação incremental da prova pública com `pnpm guide publish <id> --dry-run` e relate o volume calculado em relação à revisão ativa. Se a origem estiver indisponível, identifique a limitação da estimativa.
