# Comparativo de Desempenho: Next.js vs RustJX

## Ambiente e metodologia

As medições compararam a baseline em **Next.js `16.4.6`** (checkout isolado do commit `8b9727c9c0f19e89db498305b08a5942832ab46f`) contra a aplicação final migrada em **RustJX `0.3.0`** no mesmo hardware e com o mesmo backend mock (`e2e/mock-backend.js`):

- **Hardware**: Linux `x86_64`, Ryzen 7 5700G (8 núcleos / 16 threads)
- **Tooling / Browsers**: Node `24.22.2`, Bun `1.4.5`, `rustc 1.100.1`, Playwright `1.62.1`, Chromium headless `151.0.7922.34`
- **Script reproduzível**: [`scripts/frontend-bench.mjs`](../../scripts/frontend-bench.mjs)
  - **Cold start**: mede do `spawn` do processo até o fim da primeira resposta HTTP `200` com conteúdo válido em `/inicio`, além do RSS inicial.
  - **Navegador (Web Vitals e hidratação)**: contexto novo por amostra, `animesice:splash-seen=1`, `reducedMotion: "reduce"`, recursos externos bloqueados, `1366×768` (desktop) e `390×844` (mobile), 3 amostras em `/inicio`, `/buscar?q=e2e` e `/mangas/manga-qa-demo` e 1 amostra em `/`.
  - **Interação (`inputMs`)**: abertura/foco do campo de busca do cabeçalho e digitação de `"ani"` (`Event Timing API`, duração >= 16 ms; métrica de laboratório, não substitui INP de campo).
  - **Carga HTTP**: cliente keep-alive alternando `/inicio`, `/buscar?q=e2e` e `/mangas/manga-qa-demo`, validando HTTP `200` e conteúdo esperado por resposta (`1` cliente / `5s`, `8` clientes / `15s` e `8` clientes / `60s`).

> **Como reproduzir localmente:** consulte o roteiro de execução isolada registrado com o benchmark (build de produção em ambas as versões e execução com `MOCK_BACKEND_PORT=3101 E2E_APP_PORT=3100`).

---

## Resumo executivo

1. **Throughput sob concorrência (`8` clientes / `60s`)**: **2.80× mais requisições por segundo** (`577.36 RPS` vs `206.10 RPS`), **latência p50 73.5% menor** (`12.46 ms` vs `46.97 ms`) e **0 falhas** em `34.650` requisições.
2. **Consumo de memória sob carga**: pico de **`368.03 MiB`** de RSS no soak de 60s contra **`593.41 MiB`** no Next.js (**`-38.0%`**).
3. **Payload JavaScript entregue ao navegador**: entre **`614.8 KB` e `679.7 KB`** brutos (`250.1 KB` a `276.7 KB` comprimidos), redução de **até `31.6%` bruto (`14.4%`–`18.6%` na rede)** em relação aos `845.4 KB`–`993.6 KB` do Next.js.
4. **CLS e Hidratação**: CLS **`0.0000`** em 7 das 8 visões e **`0.0002`** em `/inicio` desktop (paridade exata com Next.js), com `reactCommit` entre **`151 ms` e `188 ms`** e `0` erros/overflows.
5. **Tradeoffs identificados**:
   - **Cold start & RSS inicial**: RustJX leva **`911.1 ms`** até responder o primeiro HTML (com **`168.7 MiB`** de RSS inicial) contra **`437.9 ms`** (`116.0 MiB`) no Next.js, porque inicializa antecipadamente `min(cores, 8) = 8` snapshots V8 isolados antes de aceitar conexões (em compensação, a primeira resposta TTFB já responde em **`26.9 ms`** vs `267.7 ms`).
   - **Vazão 1 cliente (`1c/5s`)**: em concorrência `1`, RustJX faz **`105.13 RPS`** (`p50 8.85 ms`) contra **`138.97 RPS`** (`p50 7.57 ms`) no Next.js, pois cada rota dinâmica sem cache (`/buscar`, `/mangas/{slug}`) executa `renderToString` síncrono em V8 + fetch ao backend por requisição; sob paralelismo (`>= 8` clientes), os 8 workers V8 escalam juntos para **`577.4 RPS`**, enquanto o processo único do Next.js satura em `~206 RPS`.

---

## Cold start

| Métrica | Next.js (`node .next/standalone/server.js`) | RustJX (`./target/release/animesice`) | Diferença |
|---|---|---|---|
| Tempo do processo até corpo HTTP (`startToBodyMs`) | `437.89 ms` | `911.14 ms` | `+473.25 ms` (init de 8 snapshots V8) |
| Primeira requisição TTFB | `267.70 ms` | **`26.88 ms`** | **`-90.0%`** |
| RSS após primeira resposta | `115.98 MiB` | `168.65 MiB` | `+52.67 MiB` |
| HTML inicial (`/inicio`) | `141.1 KB` | **`67.4 KB`** | **`-52.2%`** |

---

## Web Vitals, Hidratação e Bundles no Chromium (medianas)

### Desktop (`1366×768`)

| Rota | Engine | TTFB | FCP | LCP | CLS | `inputMs` | `reactCommit` | JS reqs | JS bruto | JS comprimido |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `/inicio` | Next.js | **`8.6 ms`** | **`136 ms`** | **`168 ms`** | `0.0002` | **`16 ms`** | **`184.8 ms`** | `27` | `993.6 KB` | `323.3 KB` |
| `/inicio` | RustJX | `24.9 ms` | `156 ms` | `192 ms` | `0.0002` | `24 ms` | `188.2 ms` | `59` | **`679.7 KB`** (`-31.6%`) | **`276.7 KB`** (`-14.4%`) |
| `/buscar?q=e2e` | Next.js | `14.6 ms` | **`120 ms`** | **`120 ms`** | `0.0000` | `24 ms` | **`150.7 ms`** | `25` | `980.1 KB` | `317.7 KB` |
| `/buscar?q=e2e` | RustJX | **`12.3 ms`** | `152 ms` | `152 ms` | `0.0000` | `24 ms` | `159.3 ms` | `52` | **`637.3 KB`** (`-35.0%`) | **`258.7 KB`** (`-18.6%`) |
| `/mangas/manga-qa-demo` | Next.js | **`10.4 ms`** | `124 ms` | `148 ms` | `0.0000` | **`16 ms`** | `157.6 ms` | `24` | `962.3 KB` | `312.2 KB` |
| `/mangas/manga-qa-demo` | RustJX | `11.6 ms` | `124 ms` | **`124 ms`** | `0.0000` | `24 ms` | **`155.8 ms`** | `52` | **`640.2 KB`** (`-33.5%`) | **`260.5 KB`** (`-16.6%`) |
| `/` (landing) | Next.js | **`7.6 ms`** | `136 ms` | `200 ms` | `0.0000` | — | `170.0 ms` | `19` | `882.9 KB` | `284.5 KB` |
| `/` (landing) | RustJX | `9.1 ms` | **`132 ms`** | **`196 ms`** | `0.0000` | — | **`159.9 ms`** | `44` | **`614.8 KB`** (`-30.4%`) | **`250.1 KB`** (`-12.1%`) |

### Mobile emulado (`390×844`)

| Rota | Engine | TTFB | FCP | LCP | CLS | `inputMs` | `reactCommit` | JS reqs | JS bruto | JS comprimido |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `/inicio` | Next.js | **`6.2 ms`** | `116 ms` | `152 ms` | `0.0000` | `72 ms` | **`161.2 ms`** | `23` | `955.0 KB` | `310.5 KB` |
| `/inicio` | RustJX | `13.6 ms` | **`100 ms`** | **`100 ms`** | `0.0000` | `72 ms` | `162.9 ms` | `57` | **`660.8 KB`** (`-30.8%`) | **`270.1 KB`** (`-13.0%`) |
| `/buscar?q=e2e` | Next.js | **`10.5 ms`** | `148 ms` | `148 ms` | `0.0000` | `80 ms` | **`161.0 ms`** | `20` | `910.0 KB` | `294.5 KB` |
| `/buscar?q=e2e` | RustJX | `11.4 ms` | `148 ms` | `148 ms` | `0.0000` | `80 ms` | `166.9 ms` | `50` | **`618.5 KB`** (`-32.0%`) | **`252.1 KB`** (`-14.4%`) |
| `/mangas/manga-qa-demo` | Next.js | **`9.3 ms`** | `96 ms` | `128 ms` | `0.0000` | `40 ms` | **`146.2 ms`** | `20` | `923.7 KB` | `299.4 KB` |
| `/mangas/manga-qa-demo` | RustJX | `10.1 ms` | `96 ms` | **`96 ms`** | `0.0000` | `40 ms` | `151.0 ms` | `50` | **`621.4 KB`** (`-32.7%`) | **`253.9 KB`** (`-15.2%`) |
| `/` (landing) | Next.js | **`5.3 ms`** | **`116 ms`** | `176 ms` | `0.0000` | — | **`157.0 ms`** | `16` | `845.4 KB` | `271.9 KB` |
| `/` (landing) | RustJX | `9.7 ms` | `136 ms` | **`152 ms`** | `0.0000` | — | `163.8 ms` | `44` | **`614.8 KB`** (`-27.3%`) | **`250.1 KB`** (`-8.0%`) |

- **Erros no console/exceções**: `0` exceções JS não tratadas e `0` overflows horizontais nas 20 navegações medidas por engine (`httpErrors = []`). Apenas os 2 avisos de CORS pré-existentes do `mock-backend.js` em `/api/donations/modal` e `/api/vip/adblock-config` aparecem em ambas as versões.

---

## Carga HTTP e Estabilidade Prolongada (`60s` soak)

| Cenário | Engine | Req. válidas | Falhas | RPS | Latência p50 | Latência p95 | Latência p99 | TTFB p50 | CPU% | RSS inicial → final | Pico RSS |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---|---|
| `1` cliente / `5s` | Next.js | `695` | `0` | **`138.97`** | **`7.57 ms`** | **`12.23 ms`** | `16.14 ms` | **`6.16 ms`** | `113.58%` | `310.3 → 421.1 MiB` | `421.05 MiB` |
| `1` cliente / `5s` | RustJX | `526` | `0` | `105.13` | `8.85 ms` | `13.17 ms` | **`15.11 ms`** | `8.65 ms` | `121.31%` | `263.2 → 331.9 MiB` | **`376.46 MiB`** |
| `8` clientes / `15s` | Next.js | `2.874` | `0` | `191.29` | `49.27 ms` | `71.04 ms` | `83.38 ms` | `45.73 ms` | `116.08%` | `421.1 → 569.2 MiB` | `569.20 MiB` |
| `8` clientes / `15s` | RustJX | `8.550` | `0` | **`569.61`** | **`12.70 ms`** | **`22.69 ms`** | **`27.17 ms`** | **`12.48 ms`** | `815.84%` | `331.9 → 361.0 MiB` | **`362.31 MiB`** |
| `8` clientes / `60s` | Next.js | `12.371` | `0` | `206.10` | `46.97 ms` | `63.42 ms` | `71.65 ms` | `43.54 ms` | `113.89%` | `569.2 → 592.5 MiB` | `593.41 MiB` |
| `8` clientes / `60s` | RustJX | **`34.650`** | **`0`** | **`577.36`** | **`12.46 ms`** | **`22.49 ms`** | **`27.22 ms`** | **`12.26 ms`** | `824.10%` | `361.0 → 366.6 MiB` | **`368.03 MiB`** |

- **Estabilidade de memória**: no teste prolongado de `60s` com `34.650` requisições, a RSS do RustJX estabilizou em `~366–371 MiB` (`+5.6 MiB` entre o primeiro e o último segundo), sem vazamento ou falhas.

---

## Tempo de Build e Tamanho dos Artefatos

| Medição | Next.js (`8b9727c`) | RustJX (produção) |
|---|---|---|
| Build local (`bun run build`) | `24.50s` (cache vazio `/tmp`, antes da cópia de assets) | **`7.85s`** incremental (`tsc` `1.73s` + `bundle` `0.83s` + `cargo release` `5.30s`) |
| Build limpo em container Docker (multi-stage sem cache) | — | `169.67s` totais (pull + `cargo build --release --locked` limpo `60.2s` + assets `2.8s`) |
| Binário nativo (`target/release/animesice`) | n/d (requer `node` + `.next/standalone` + `node_modules`) | `73.91 MB` (`73,907,920 B` — embute `server.js`, `style.css` `223 KiB`, `head.html`, ICU e V8) |
| Chunks JS (`dist/chunks/`, 224 arquivos ESM) | — | `3.80 MB` (`3,804,049 B`) |
| Diretório `public/` | — | `7.21 MB` (`7,207,922 B`) |
| Total de artefatos em runtime | — | **`84.92 MB`** (`80.99 MiB`), **zero runtime JS** |
| Imagem Docker final (`runner`) | `~366 MB` (`node:22-alpine` observado localmente em tags anteriores) | **`250 MB`** (`debian:bookworm-slim`, sem Node/Bun/Cargo) |

---

## Gargalos identificados e corrigidos durante os benchmarks

1. **CSS tardio e sem minificação (`CLS = 0.2233` na landing `/`)**:
   - Na primeira execução, o RustJX posicionava `<link rel="stylesheet">` ao final de `<head>` (após 40+ `<link rel="modulepreload">` e scripts inline) e `dist/style.css` somava `292 KiB` com CSS duplicado de módulos.
   - **Correção**: deduplicação + minificação CSS em [`scripts/bundle.mjs`](../../scripts/bundle.mjs) (`292 KiB → 223 KiB`) e `hoist_stylesheet_link` em [`server/main.rs`](../../server/main.rs) movendo a folha de estilos logo após `<meta name="viewport">`. **Resultado**: CLS em `/` caiu de **`0.2233` para `0.0000`**.
2. **Atrasos de 40 ms por TCP Nagle + Delayed ACK (`reactCommit` `419–461 ms`, LCP `/inicio` `424 ms`)**:
   - Profiling do waterfall no Chromium revelou stalls múltiplos de `~43 ms` entre `responseStart` e `responseEnd` ao servir dezenas de chunks ESM comprimidos em loopback (`axum::serve` `0.8` não habilita `TCP_NODELAY` por padrão).
   - **Correção**: aplicação de `tcp_stream.set_nodelay(true)` via `axum::serve::ListenerExt::tap_io` em [`server/main.rs`](../../server/main.rs). **Resultado**: `reactCommit` caiu **`59%` (`461 ms → 188 ms` em `/inicio`, `420 ms → 160 ms` em `/`)** e o LCP de `/inicio` desktop caiu de **`424 ms` para `192 ms`** (e no mobile de **`428 ms` para `152 ms`** na landing e **`100 ms`** em `/inicio`).
