# Operação editorial

## Da URL até a prévia

## Pesquisa a partir de um Instagram

Use `pnpm guide add "https://www.instagram.com/aguashowpark/" --id agua-show-park`. O agente limpa parâmetros, tenta abrir a bio pública, expande a lista de links e registra candidatos. Para URLs que a captura ou o navegador mostram, use `pnpm guide bio agua-show-park "https://www.aguashowpark.com.br/" "https://wa.me/554833692354" --faltam 0`. O comando `bio` relembra as páginas salvas. `refresh` refaz as consultas. Confira a [skill de cadastro](../.agents/skills/destination-intake/SKILL.md) antes de promover links. O histórico de descoberta é privado.

- `bio.json` contém a bio pública, o caminho até o site, as páginas que apontam de volta ao perfil e os itens a conferir. Um agregador é uma fonte intermediária. Para uma confirmação de outra fonte pública, use `agregadores.json` no diretório privado da unidade, com a URL do agregador como chave e um objeto com checked, method e anchors, cada link contendo name e url. A leitura atual do agregador prevalece.
- `canais-conferidos.json` registra canais revisados fora do HTML principal. Use uma lista de objetos com url, source, label e checked. O CRM separa os canais candidatos das conversas. Um link para Messenger precisa de confirmação antes do uso.
- `pnpm guide perfis` monta o painel privado da última prova em `~/.verao-sc/reviews/<id>/perfis.html`, ao lado da pasta site. Ajuste `PORT` ao mesmo valor da prévia. As capas e os arquivos ficam acessíveis em disco. A ficha interativa usa o servidor local. O painel e o inventário nunca são enviados para a hospedagem.

## Guias de apresentação

`pnpm guide build:pdf --edition geral --perfil agua-show-park` gera uma variação sem trocar a seleção principal. O comando `prepare` gera o pacote inteiro. As revistas principais e as individuais usam o mesmo HTML de impressão em Chromium, com navegação, marcadores e repaginação. Uma alteração editorial no miolo atualiza as variantes relevantes no próximo preparo. Confira também a data de validade dos fatos no site e os direitos por canal.

Os downloads personalizados estão em `/guias/destaques/<id>/verao-sc.pdf` e, para os parques, `/guias/destaques/<id>/parques-aquaticos.pdf`. A ficha tem URL canônica `/<id>/` e o acesso anterior `/destinos/<id>/` continua funcionando. Os perfis fora da seleção ganham uma matéria extra apenas na versão própria. A tiragem personalizada não modifica os selos de credibilidade.

Cada ação parte da raiz com Node 24. Os exemplos a seguir usam o Zacarias, cuja ficha fica em [content/destinations/zacarias](../content/destinations/zacarias/index.json). As fontes brutas não entram nos arquivos publicados.

```sh
pnpm guide add https://www.parqueaquaticozacarias.com.br/ https://www.instagram.com/parqueazacarias/ https://www.facebook.com/parqueazacarias/
pnpm guide discover zacarias
pnpm guide inventory zacarias
pnpm guide media zacarias
pnpm guide verify zacarias
pnpm guide editorial zacarias
pnpm guide check-videos
```

O agente pode usar `pnpm guide prepare <links>` no lugar da entrada separada. Links do mesmo local são reunidos. Quando houver fonte nova, divergência ou conteúdo insuficiente, a CLI grava uma tarefa privada. O Codex ou Antigravity lê os dados e faz a interpretação editorial durante a sessão. A geração não chama serviço de IA pago. Para conhecer outra unidade, faça uma segunda entrada. Identifique explicitamente uma unidade existente com `--id <id>` quando a URL nova não puder ser associada.

Os arquivos privados ficam em `~/.verao-sc/destinations/<id>/`. O parâmetro de ambiente `VERAO_PRIVATE` permite outro diretório fora do Git. O arquivo `inventory.json` relaciona os trechos, fontes, links e candidatos de mídia. Os registros de coleta mantêm datas e versões anteriores quando a fonte muda. Use `pnpm guide refresh --all` para comparar o catálogo completo, ou `refresh <id> --browser` para uma página que exija JavaScript. Verifique os dados decisivos na página real. Ao encontrar bloqueio, use fontes disponíveis e registre a lacuna. Uma falha isolada não apaga a pesquisa anterior.

### Preparar nova ficha

Crie `draft.json` na pasta privada da unidade usando o [schema](../packages/schemas/catalog.ts). O título e o relato de divulgação devem ser redação original. Aponte os campos `sources` e `site` para as fontes efetivamente conferidas, com a URL cadastrada como principal. Guarde um mapa com fonte, data e validade por campo sensível em `evidence.json`. Mantenha preço e horário só em `service`. Comprove a modalidade, datas e exceções. Se estiverem incertos, informe como consultar a bilheteria. A página omite dados vencidos e preserva a orientação de consulta.

Para organizar fotos use `pnpm guide photo <id> <url-do-inventário> "Legenda da cena" "Crédito do titular"`. A seleção fica em `selection.json`. Omita o campo `photos` no rascunho para importar a seleção nessa ordem. A primeira é a abertura da web, a segunda pode abrir o especial. Compare enquadramento, ponto de interesse, diversidade e direitos. A pontuação automática em `media.json` é auxiliar. A foto original permanece privada. Para falhas de rede, selecione outra foto verificável ou empregue o tratamento tipográfico. Não atribua o material do local ao Estúdio.

```sh
pnpm guide import <id> geral parques
pnpm guide prepare
```

O comando inclui a unidade no site. Passe `geral` para entrar na revista geral e `parques` para entrar no especial. O especial aceita apenas parques aquáticos. As listas em `content/editions` determinam a ordem. Uma inclusão nova incrementa a respectiva versão. Para alterações em matérias já incluídas, ajuste o número e a data da revista afetada. Para inserir texto exclusivo de comparação, use `perfis.json`. Um destino sem fontes suficientes fica no material de pesquisa até a conferência.

### Direitos e selos

O estado `review` permite apenas prova interna. `withdrawn` exclui a peça. Para `web`, `pdf` ou `both`, anote no arquivo privado `evidence.json` a comprovação do respectivo canal em `media[hash]` com `proof`, `channel` e `until` em formato AAAA-MM-DD. Registre a referência ao documento de autorização, o titular e eventuais restrições. Licença vencida pede revisão. Guarde os comprovantes fora do Git e confira se o uso abrange os recortes, a distribuição e a prévia compartilhada.

O selo de pesquisa indica consulta editorial. Cada selo adicional requer registro próprio na chave do selo com `proof`. As chaves são `verificado`, `visita`, `autoral`, `avaliacao` e `parceiro`. O fato de conhecer uma unidade não valida as demais. Não publique nomes ou idades de menores como metadados de visita.

### Mídia e vídeos

Quando o editor autorizar expressamente a divulgação de uma seleção por conta própria, registre essa decisão por hash no mesmo arquivo privado, com `basis` igual a `editorial`, `source` idêntica à origem da ficha, referência da decisão em `proof`, canais e data de reavaliação em `until`. Marque separadamente se existe documento do titular. A decisão de Anderson não comprova uma licença de terceiros. Esse registro vale só para o conteúdo e a origem especificados. Sem ele, imagens em análise ficam na prova local. A retirada da peça por `withdrawn` sempre prevalece.

O site oferece incorporação do YouTube sob demanda com link de saída. Os PDFs apontam ao vídeo. Confirme título, autoria e relação com a unidade. Links de redes sociais são pistas para pesquisa nos canais públicos ou nos ambientes autorizados. Não contorne restrições de plataforma. Para material próprio ou licenciado, coloque no arquivo privado `video-rights.json` as chaves `file` com caminho absoluto, `permission` verdadeira, `proof` e `until`. Use `pnpm guide video <id>` para amostragem de cenas e extração de voz com FFmpeg. Com `WHISPER_BIN` e `WHISPER_MODEL` locais, o comando também produz legendas de trabalho. Revise falas e minutagem. Não publique transcrições ou trilhas de terceiros.

### Provas e distribuição

```sh
pnpm guide build:pdf --edition geral
pnpm guide build:pdf --edition parques
pnpm guide build:web
pnpm guide prepare
pnpm guide preview
```

A prova de referência tem páginas de 360 × 640 CSS px. O gerador calcula os atalhos do sumário novamente após inserir uma continuação. Conferir texto em todas as fotos e ler as páginas no tamanho de destino. HTML e arquivos auxiliares ficam em `.cache/books/`. A impressão padrão usa Chromium com marcadores e PDF estruturado. A opção `PRINT_ENGINE=vivliostyle` permite comparar o layout das duas edições principais, sem garantia de marcadores. Uma revisão local preserva os arquivos e as capturas por tamanho. Consulte o [manual da VPS](../infra/contabo.md) quando houver pedido de publicação.

### Marketing e parcerias

`pnpm guide contacts <id>` retorna canais, estado de marketing, histórico e permutas. As sugestões em `pendingReview` podem incluir prestadores ou outras filiais. Valide cada canal e confirme o destinatário antes de enviar. Nenhum comando faz disparos. Registre um evento com `pnpm guide contacts <id> --record '<JSON>'`, passando `channel`, `state`, observação e próximo passo. Estados disponíveis incluem rascunho, enviado, automática, resposta, encaminhado, sem retorno, marketing confirmado, permuta e recusado. Para permutas, inclua contrapartida, prazos, entregas e direitos de mídia.

Mantenha uma cópia privada com controle de acesso da pasta de operação e do histórico aprovado. Para testar a restauração, aponte `VERAO_PRIVATE` para uma cópia externa, compare o manifesto da revisão e abra a prévia. Uma conversa comercial jamais muda uma recomendação automaticamente.

### Atualização de uma edição publicada

Após integrar os destinos com `--public`, mantenha o mesmo ID ao revisar, simular e enviar. O [manual da Contabo](../infra/contabo.md) explica os estados e como restaurar uma das duas edições anteriores. Confira o que a VPS realmente tem com `pnpm guide origin --details` e compare com `pnpm guide publish <id> --dry-run`. Se uma sessão cair, repita o comando de publicação autorizado com o mesmo ID. Só a validação HTTPS concluída libera a limpeza. Os registros ficam em `~/.verao-sc/reviews/<id>/`.

A impressão calcula uma chave separada por revista. Ela inclui o HTML final, recortes, fotos, fontes, navegador e gerador. Confira a elegibilidade das mídias a cada execução. Uma alteração exclusiva de serviço no site deve preservar o PDF. Uma alteração de capa pode atingir uma só revista. Uma nova matéria pode atualizar todo o miolo e todas as variantes que a recebem. A auditoria lê também os arquivos preservados.

No celular, o Início apresenta seis destaques por faixa e acesso a todos. Explorar e categorias começam com até 12 resultados, têm páginas estáticas no sitemap e oferecem “Mostrar mais”. O carregamento automático funciona por aproximação da próxima página. A pesquisa e o mapa usam todos os resultados elegíveis. Navegar até uma ficha e voltar deve restaurar o cartão, os favoritos e os filtros. Execute `pnpm auditar:mobile` na prova final e registre emulação, versão e condições da medição. Execute também `node --import tsx tests/profile-mobile.mjs`, `node --import tsx tests/profile-actions.mjs` e `node --import tsx tests/phone.mjs`.

Para fechar o relatório de uma publicação incremental, execute `node --import tsx tests/quality-summary.mjs`, `node --import tsx tests/mobile-report.mjs <id-anterior>` e `node --import tsx tests/release-report.mjs <id>` sobre as medições finais. O relatório `publicacao.html` permanece na pasta privada da revisão. A comparação usa a medição da edição anterior ou, quando necessário, um arquivo `referencia.json` com execuções equivalentes.
