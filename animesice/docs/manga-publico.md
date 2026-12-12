# Fluxo público de mangás

O catálogo consome `GET /mangas` e mantém busca, gênero, idioma, status, ordenação e página na query string. Capas em caminho relativo são convertidas para a origem da API antes da renderização; URLs absolutas retornadas pelo backend são preservadas.

Detalhes consultam `GET /mangas/:slug`, ordenam/exibem os capítulos conforme o servidor e codificam slug e ID nas rotas. Favoritos e acompanhamento usam `GET /me/mangas` e `PATCH /me/mangas/:slug` quando há sessão. Para visitantes, o estado inteiro usa exclusivamente `localStorage[animesice:manga:guest]` no formato `MangaEntry[]`.

Progresso por conta é responsabilidade do leitor (`PUT /me/mangas/:slug/progress`); a tela de detalhe permite marcar como lido enviando a última página do capítulo. O visitante grava o mesmo progresso localmente, incluindo `completed` e `updatedAt`. A biblioteca ordena pelo histórico mais recente e oferece continuar/reler. Estado convidado não é migrado automaticamente ao entrar, evitando mesclar sem consentimento biblioteca local e conta.

Obras externas, como Bleach, aparecem numa seção independente com links oficiais; nunca são modeladas como entradas internas nem recebem progresso sincronizado.
