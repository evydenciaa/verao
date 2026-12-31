# Publicação estática na Contabo

O projeto pode ser preparado sem acesso ao servidor. A publicação exige o domínio sob controle do Estúdio, conexão HTTPS, acesso SSH já configurado e conhecimento da hospedagem existente. A configuração abaixo é uma referência. Ainda não foi aplicada a nenhuma VPS.

## Preparar o ambiente

- Conferir o apontamento de `veraosc.com.br`, o certificado e o servidor web já instalado. Preservar os demais domínios e processos.
- Reservar `/srv/verao-sc/releases` para as versões do site. O usuário de implantação precisa de permissão de gravação nessa pasta e de atualização do link `/srv/verao-sc/current`. O servidor web usa esse link como raiz de leitura.
- Configurar o virtual host para servir somente a raiz pública. Ver [trecho de Nginx](nginx.inc). A configuração de TLS cabe ao serviço ativo na máquina. Não publicar o repositório nem a pasta de trabalho.
- Configurar localmente `VERAO_SSH` com o usuário e o nome do host, por exemplo `deploy@host`. Usar chaves configuradas fora do Git. No servidor, conferir SSH, suporte a links simbólicos, `mv -T` e `sha256sum`. No computador, conferir SSH, SCP e curl.

## Preparar, conferir e publicar

1. Execute `pnpm guide prepare --public`. O resultado exclui imagens marcadas para análise interna. Confira a seleção e a prova tipográfica em caso de fotos ainda pendentes. Para uma edição fotográfica, registre as permissões antes de gerar a versão pública.
2. Anote o ID retornado, os tamanhos e as pendências. Revise com `pnpm guide preview <id>`. Faça a inspeção final das revistas nessa pasta e confronte o domínio e os arquivos de download.
3. Somente após a aprovação de Anderson para esse ID, use `pnpm guide approve <id> APROVAR-<id>`. O registro local não substitui o consentimento e não transfere arquivos.
4. Com a publicação autorizada, execute `pnpm guide publish <id>`. O processo verifica a revisão local, cria uma pasta de destino inédita, envia por SCP, confere os arquivos por SHA-256 e substitui o link ativo. Confere a página inicial e as duas revistas por HTTPS. Se a verificação falhar, tenta restabelecer o destino anterior.
5. Para restaurar uma versão já enviada e aprovada, use `pnpm guide rollback <id-anterior>`. Antes de restaurar, confira a validade das permissões de uso e a revisão armazenada no servidor. A revogação de direitos tem precedência sobre a restauração. Se a prova anterior não for mais publicável, prepare uma revisão corrigida e apresente novo aceite.

Faça primeiro um ensaio em hospedagem de teste, com o domínio e as verificações adaptados para esse ambiente. Não exponha as fotos da prova local para testar o servidor.
