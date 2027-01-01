# Verão SC

**O guia da família no verão de Santa Catarina**

Site para celular e duas revistas verticais, mantidos pelo Estúdio Evydência. A primeira edição tem 14 locais, 10 matérias no guia geral e 5 no especial. Os quatro endereços do WoW Park têm fichas individuais na web.

A segunda prova traz 18 destinos, 14 matérias gerais, 9 no especial e 27 PDFs de apresentação. Cada ficha, por exemplo `/agua-show-park/`, abre os seus PDFs em `#revistas`. Os dois guias principais permanecem em `/guias/`. Consulte o [manual editorial](docs/operacao.md) e a [preparação da VPS com Caddy](infra/contabo.md).

A edição 3 reúne **25 destinos em 15 cidades**. São 21 matérias na revista geral, nove parques no especial e 34 versões de apresentação. Em [Roteiros](https://veraosc.com.br/roteiros/) há cinco regiões com sugestões de passeios, favoritos e compartilhamento. Nas revistas, a opção Regiões leva ao índice geográfico. A seleção de cada região está em [routes.ts](packages/schemas/routes.ts) e os pontos aproximados do mapa estão em [map.json](content/categories/map.json).

## Abrir no computador

No Windows com a versão do Node instalada pelo NVM, use o PowerShell na raiz do projeto.

```powershell
$env:Path = "$env:NVM_HOME\v24.20.0;$env:Path"
pnpm install --frozen-lockfile
pnpm guide doctor
.\Iniciar-Guia.ps1 -Preparar
```

O script prepara uma prova e serve o conteúdo em [127.0.0.1](http://127.0.0.1:4321/). Para reabrir a última prova, execute o mesmo script sem `-Preparar`. Em outros sistemas, use Node 24, pnpm e Chrome ou instale Chromium com `pnpm exec playwright install chromium`. Rode `pnpm guide prepare` e depois `pnpm guide preview`. O domínio é [veraosc.com.br](https://veraosc.com.br/).

O material de pesquisa e as fotos reais da prévia ficam em `~/.verao-sc/`. Os arquivos da versão de trabalho em `dist/` são substituídos a cada geração. A cópia estável de cada revisão fica em `~/.verao-sc/reviews/<id>/site/`. Os guias nessa pasta são `guias/verao-sc.pdf` e `guias/parques-aquaticos.pdf`. Os links permanentes nos PDFs usam o domínio de produção.

Em outra máquina, procure primeiro o acervo autorizado ou restaure a cópia privada do Estúdio. A geração local pode consultar a URL pública da foto para validar seu resumo digital. Se o arquivo remoto mudar ou a origem bloquear o acesso, a tarefa pede nova curadoria. O modo `pnpm guide prepare --public` usa só mídias com permissão por canal. As imagens de estudo não são distribuídas no Git.

## Conferir a prévia e a hospedagem

Depois de gerar uma prova com fotos, rode `node --import tsx tests/phone.mjs` para testar o carrossel, o vídeo e o compartilhamento simulado. Execute `node --import tsx tests/mobile-quality.mjs --axe` para a inspeção de acessibilidade. A página `/sobre/` usa a apresentação do Estúdio e uma frase opcional só da prova local, lida de `~/.verao-sc/sobre-local.json`, campo `familia`.

Use `pnpm guide hosting` para consultar DNS e HTTPS. O comando `pnpm guide origin` lê qual versão está ativa na VPS, usando a chave exclusiva deste computador. Os dois comandos são de consulta. Veja os detalhes de publicação e reversão no [manual do Caddy](infra/contabo.md).

## Para quem mantém o guia

| Local | Responsabilidade |
| --- | --- |
| [AGENTS.md](AGENTS.md) e [.agents/skills](.agents/skills) | Instruções de trabalho para Codex e Antigravity |
| [content](content) | Sementes oficiais, uma ficha por endereço e ordem das seleções |
| [apps/web](apps/web) | Astro, filtros locais, fotos, vídeos, mapa e downloads |
| [apps/magazine](apps/magazine) | HTML paginado, Vivliostyle, capa, índices e navegação |
| [packages](packages) | CLI, validação, identidade visual, curadoria e revisão |
| [Operação editorial](docs/operacao.md) | Pesquisa, cadastro, provas, contatos e permissões |
| [Manual da VPS](infra/contabo.md) | Implantação sob comando, aprovação e reversão |

## Conferir mudanças

```sh
pnpm check
pnpm test
pnpm guide prepare
pnpm guide audit
node --import tsx tests/mobile-quality.mjs
```

Os testes de interface rodam em Chrome com telas simuladas. A auditoria verifica a navegação e os PDFs, inclusive as anotações no arquivo final. O último comando executa axe e três medições móveis locais por rota com Lighthouse. A velocidade em campo e o comportamento de aplicativos externos precisam de medições próprias.

A compilação é local. A hospedagem serve somente arquivos estáticos. Nenhuma automação de contato ou de publicação é disparada pelo Git.
