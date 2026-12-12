# Administração de mangás

A interface administrativa fica em `/admin/mangas` e consome o contrato descrito em `../animesice-back/docs/manga-api.md` pelas rotas `/admin/mangas`. O guard administrativo existente permanece responsável por exigir sessão e papel ADMIN/SUPERADMIN.

## Fluxo de operação

1. Selecione um título para editar ou escolha “Novo mangá”. Slug é imutável após criação.
2. Informe títulos alternativos em campo multilinha, além de créditos, URL da fonte e licença do título; gêneros são opcionais. esses dados documentam proveniência e são exigidos pela API.
3. Selecione arquivos de página. A interface organiza a lista pelo nome do arquivo em ordem numérica (1, 2, …, 10), mostra a ordem e prévia da primeira imagem antes de enviar. A prévia local é limitada a JPEG, PNG e WebP e sua URL temporária é revogada ao trocar os arquivos ou desmontar a tela.
4. O idioma é informado por capítulo; os idiomas exibidos no título derivam dos capítulos. O número, idioma e slug definem a identidade estável do capítulo. Reimportar a mesma combinação reconcilia o capítulo e substitui o conjunto completo de páginas na API.
5. Disponibilidade de títulos e capítulos pode ser alterada sem apagar metadados.

A API valida assinatura e formato das imagens, dimensões, limites de payload, proveniência, autenticação e atomicidade. A interface apresenta mensagens de sucesso/erro em região acessível; o servidor é autoridade para aceitação e persistência. A ordenação pelo nome pressupõe nomes sequenciais claros, por exemplo `001.jpg`, `002.jpg`. Não há envio parcial ou retomada: falha requer novo envio completo.

## Watchtower de mangás

O painel mostra o estado da configuração automática, permite pausar/retomar e definir intervalo inteiro entre 15 e 1440 minutos. A execução manual está disponível mesmo quando a rotina está pausada; não pode ser iniciada enquanto outra execução estiver ativa ou quando o ambiente bloquear a operação. O resultado da última execução informa importados, ignorados e falhas. Se a configuração não puder ser carregada, o painel apresenta a indisponibilidade e mantém acessíveis os formulários de títulos e capítulos.
