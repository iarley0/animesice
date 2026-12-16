# Prompt — reconstruir a landing page da AnimesIce do zero

Você é responsável por criar uma nova landing page de alto nível para a AnimesIce. **A implementação anterior foi apagada intencionalmente. Não investigue como ela era.** Trate isso como um projeto novo dentro de um produto existente.

## Limite de contexto — obrigatório

- Não leia `git log`, diffs antigos, branches, backups, screenshots, caches de design, nem tente recuperar ou reconstruir a landing page removida.
- Não procure a página anterior por nome de componente, estilos, brief ou conteúdo em outros lugares. Não use a implementação anterior como referência visual, estrutural ou de copy.
- Você pode estudar a identidade atual da AnimesIce em arquivos globais e páginas/componentes que não sejam da antiga landing, além de consultar contratos, rotas e funcionalidades reais do produto. Use esse material para conhecer a marca e o produto, não para reconstituir a página apagada.
- Faça uma direção visual original. Não peça ao usuário para escolher uma direção: use sua autonomia e entregue uma solução completa.

## Objetivo

Criar em `/` uma experiência de apresentação da AnimesIce que transforme visitantes em pessoas com vontade de descobrir e assistir animes no site. Precisa parecer uma experiência premium, autoral e memorável — com direção visual e acabamento comparáveis a trabalhos de destaque em galerias como Awwwards, sem imitar um site específico nem cair em um template genérico.

A página precisa comunicar rapidamente o que é a AnimesIce, mostrar por que vale explorar o catálogo e conduzir a pessoa, com uma narrativa visual coesa, até ações reais do produto. Deve ser dinâmica sem depender de movimento gratuito: composição, conteúdo, interações e transições precisam funcionar juntos como um percurso integrado.

## Identidade e produto

1. Antes de implementar, leia as instruções locais (`AGENTS.md` e orientações pertinentes), confira o estado atual do repositório e entenda o App Router, a identidade global, os tokens, as fontes, os componentes e as dependências já instaladas. Leia a documentação da versão de Next instalada em `node_modules/next/dist/docs/` antes de escrever código.
2. Preserve a identidade reconhecível da AnimesIce — marca, linguagem, cores e tipografia existentes —, mas não herde o layout nem a direção artística da landing removida. Use liberdade artística total dentro da identidade da marca.
3. Confirme rotas e funcionalidades reais na implementação antes de criar links, afirmações ou promessas. Não invente números de catálogo, títulos em destaque, benefícios, disponibilidade, recursos ou conteúdo. Reaproveite APIs e componentes existentes quando isso for correto e mantiver a experiência coesa.
4. Use a stack e as dependências já instaladas; não adicione pacote se CSS, APIs nativas ou ferramentas existentes resolverem o problema.
5. Se a direção escolhida precisar de imagem original, use o gerador de imagem do Codex **`$imagegen`**. Não substitua imagem necessária por placeholder, imagem externa aleatória ou ilustração improvisada em CSS. Se decidir que não precisa de imagem gerada, construa uma direção visual forte com os recursos legítimos do projeto.

## Design engineering e motion

Use como referência as skills de design engineering e motion do repositório https://github.com/emilkowalski/skills. Leia as instruções aplicáveis, especialmente `emil-design-eng`, `choreograph` e `animate`; aplique o julgamento, não copie exemplos cegamente.

- Dê à página um conceito visual único, uma hierarquia editorial clara e momentos memoráveis. Evite o kit previsível de hero com gradiente, cards uniformes e elementos flutuantes decorativos.
- Motion deve explicar, conectar ou reforçar o conteúdo. Planeje o que se move, o que permanece estático e como cada seção conduz à próxima. Use a ferramenta mais leve compatível com o projeto e favoreça `transform`/`opacity`.
- A experiência não pode depender de scroll-jacking, cursor customizado, autoplay com som, hover para revelar conteúdo essencial ou animação para tornar a página utilizável.
- Movimento precisa respeitar `prefers-reduced-motion`; dispositivos de toque não podem depender de hover. Evite movimento contínuo sem propósito e preserve desempenho em mobile.

## Acessibilidade e percurso

- Use HTML semântico, landmarks, ordem de leitura lógica e níveis de títulos corretos.
- Garanta navegação completa por teclado, foco visível, links e botões com nomes acessíveis, controles operáveis sem mouse e contraste adequado.
- Inclua link “Pular para o conteúdo” e dê aos links de navegação/âncoras destinos reais. Ao navegar por âncora, não esconda o título sob cabeçalho fixo e permita localizar o destino pelo teclado/leitor de tela.
- Conecte as partes da página: navegação clara, âncoras ou ações que façam sentido, CTAs consistentes e transições que ajudem a entender o próximo passo. A navegação deve continuar rápida e previsível, não virar um obstáculo cenográfico.
- Teste larguras mobile e desktop; conteúdo e ações precisam permanecer utilizáveis em ambas.

## Escopo de implementação

- Recrie a rota `/` na estrutura apropriada do App Router. O diretório `app/(marketing)/` foi removido; crie somente os arquivos necessários à nova solução.
- Preserve rotas e funcionalidades do restante do site. Não faça refatorações fora do escopo.
- Atualize metadados e imagem Open Graph da página se a nova direção exigir; preserve os metadados globais corretos.
- Atualize testes que realmente precisem refletir a nova landing, sem consultar artefatos visuais da implementação anterior nem enfraquecer cobertura para fazê-los passar.

## Critérios de aceite

- `/` renderiza uma landing completa, original e integrada à identidade atual da AnimesIce.
- A primeira dobra explica a proposta e oferece um próximo passo convincente para explorar/assistir; as seções seguintes aprofundam o produto e mantêm uma jornada clara até ações reais.
- A página não parece estática ou genérica; layout, conteúdo e motion têm intenção e composição próprias.
- Navegação por teclado, foco, semântica, responsividade e movimento reduzido foram verificados.
- Não há conteúdo factual inventado, links quebrados, dependências desnecessárias, erros de console relevantes ou regressões nas outras rotas.
- Execute e relate `bun run typecheck`, `bun run lint`, `bun run build` e `git diff --check`, além de testes focados pertinentes. Inicie a aplicação e inspecione a página renderizada em desktop e mobile; faça uma última passada visual e corrija os problemas encontrados.
- Ao concluir, resuma arquivos e decisões, comandos e resultados de validação, e qualquer limitação que permaneça.

**Diretriz final:** use toda a capacidade do modelo e seu julgamento de design — “120%” como ambição de qualidade, não como licença para complicar. Faça escolhas fortes, mantenha a implementação enxuta e entregue a página pronta, não apenas um conceito.