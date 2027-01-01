# [1.104.0](https://github.com/iarley0/animesice/compare/back-v1.103.0...back-v1.104.0) (2027-01-01)


### Features

* **ads:** migração Adsterra -> ExoClick (VAST Pre-Roll + Popunder Desktop) ([#60](https://github.com/iarley0/animesice/issues/60)) ([75ead8b](https://github.com/iarley0/animesice/commit/75ead8b3a70d471f0d555c5d90c949ccdb2f7e66))

# [1.103.0](https://github.com/iarley0/animesice/compare/back-v1.102.0...back-v1.103.0) (2026-12-31)


### Features

* **room:** entrada de convidados sem cadastro obrigatório ([#56](https://github.com/iarley0/animesice/issues/56)) ([c32f11e](https://github.com/iarley0/animesice/commit/c32f11ec46b08d8418563e1225c641b4079f7952))
* **room:** fluxo de 1 clique Assistir com amigos e Open Graph em /sala/[slug] ([#57](https://github.com/iarley0/animesice/issues/57)) ([efdc470](https://github.com/iarley0/animesice/commit/efdc470a57b0a5c56ffd039376f90c1e916a0c91))
* **room:** indicador de salas abertas no anime e reações rápidas no chat ([#58](https://github.com/iarley0/animesice/issues/58)) ([2f6e6d5](https://github.com/iarley0/animesice/commit/2f6e6d515225a0d5bc5594f1e102ac0f75761c64))

# [1.102.0](https://github.com/iarley0/animesice/compare/back-v1.101.0...back-v1.102.0) (2026-12-31)


### Features

* **buscar:** filtros em bottom sheet no mobile, chips removíveis e aplicação imediata no desktop ([#51](https://github.com/iarley0/animesice/issues/51)) ([81909ae](https://github.com/iarley0/animesice/commit/81909aeaa34018539fa7d446100e3951dc4abc4c))

# [1.101.0](https://github.com/iarley0/animesice/compare/back-v1.100.0...back-v1.101.0) (2026-12-31)


### Bug Fixes

* **nav:** acessibilidade do perfil, Entrar em sm e warning de exhaustive-deps ([b422b9d](https://github.com/iarley0/animesice/commit/b422b9d8d63316241a9a3405d167328bb2d103a3))
* **search:** sincronizar options e aria-activedescendant com visibleResults ([de35685](https://github.com/iarley0/animesice/commit/de356858057fc266f37ca553e0fc4d38915d8c3d))


### Features

* **search:** autocomplete instantâneo no Header com Ctrl+K, histórico local e cancelamento ([31b527b](https://github.com/iarley0/animesice/commit/31b527ba3543713250655aac546fbbed35e664bd))

# [1.100.0](https://github.com/iarley0/animesice/compare/back-v1.99.1...back-v1.100.0) (2026-12-30)


### Bug Fixes

* **history:** corrigir race de authLoading, validação de slug e evento pós-sync ([f3ea674](https://github.com/iarley0/animesice/commit/f3ea674cd062e113e4c407eaf65e096f8687545c))


### Features

* **calendar:** fuso horário local (BRT), destaque de Hoje e links internos do catálogo ([3d0bf87](https://github.com/iarley0/animesice/commit/3d0bf87fa9bbf4bece3b466c7a849c12bf4a036e))
* **history:** continuar assistindo local para visitantes sem conta com sincronização no login ([f761022](https://github.com/iarley0/animesice/commit/f761022e05f52b1dd7a750840bb163e310c90465))

## [1.99.1](https://github.com/iarley0/animesice/compare/back-v1.99.0...back-v1.99.1) (2026-12-29)


### Bug Fixes

* **scrape:** guard kairou extraction for mocked pages ([23fb91a](https://github.com/iarley0/animesice/commit/23fb91a7dcd22adb91c84e5fd72941783cb1ea18))
* **scrape:** harden kairou page guards for unit mocks ([5ecdce9](https://github.com/iarley0/animesice/commit/5ecdce94a65c3d9909bbd733822273a58eb7d26c))
* **scrape:** support kairou episode urls and selection ([49ea72c](https://github.com/iarley0/animesice/commit/49ea72ce94e07351968242bd91bd7a445741c4d0))

# [1.99.0](https://github.com/iarley0/animesice/compare/back-v1.98.1...back-v1.99.0) (2026-12-29)


### Bug Fixes

* **episode-grid:** address PR [#42](https://github.com/iarley0/animesice/issues/42) review findings ([fa5b24b](https://github.com/iarley0/animesice/commit/fa5b24bd3bfa6adb0afcb5dbd561df410e658e16))
* **episode-grid:** use accessible band button group ([ec74a08](https://github.com/iarley0/animesice/commit/ec74a08caa75fca3616d4df13999e00f7d93212e))
* **watch-history:** select fields for selectSeasonRecord and mock anime.findMany ([9dface9](https://github.com/iarley0/animesice/commit/9dface97199545523ef6ce297cb5e900b50e02b2))


### Features

* **anime:** extract EpisodeGrid with 50-ep bands, jump, order, and per-anime watch history ([902c4c6](https://github.com/iarley0/animesice/commit/902c4c6b5c8e74b8f020800823cdaa9b630c37ee))

## [1.98.1](https://github.com/iarley0/animesice/compare/back-v1.98.0...back-v1.98.1) (2026-12-28)


### Bug Fixes

* **watch2gether:** fix player controls clipping, mobile fullscreen, and room audit bugs ([6f807b9](https://github.com/iarley0/animesice/commit/6f807b90877be76b972aee0c026c13b2ecee2f0c))
* **watch2gether:** keep player controls above the fold on 720p desktops ([f0dcd96](https://github.com/iarley0/animesice/commit/f0dcd9690c656aa35073b101b9125b448d22c2d1))

# [1.98.0](https://github.com/iarley0/animesice/compare/back-v1.97.0...back-v1.98.0) (2026-12-28)


### Features

* **anime:** personalized watch CTA, consolidated editorial cards, and safe audio switch ([4bedc9f](https://github.com/iarley0/animesice/commit/4bedc9ff4eb97be249b1eaf280125244f0fadfbf))
* **scrape:** add kairou.space scrape source adapter ([de2bb32](https://github.com/iarley0/animesice/commit/de2bb3232dbdde4d392989431d7df17d3d00e550))
* **watchtower:** recognize kairou.space in sourceIdFromEpisodeUrl ([22186fb](https://github.com/iarley0/animesice/commit/22186fb580d1a53852f4ab18742b948739f798fc))

# [1.97.0](https://github.com/iarley0/animesice/compare/back-v1.96.0...back-v1.97.0) (2026-12-27)


### Features

* **streaming:** hide extractor names with generic Player N labels ([2bd146d](https://github.com/iarley0/animesice/commit/2bd146d77bf91999bffb373a586eb7ca37c373e3))

# [1.96.0](https://github.com/iarley0/animesice/compare/back-v1.95.0...back-v1.96.0) (2026-12-27)


### Bug Fixes

* **affiliates:** restore exact schema/API contract and add guard coverage ([41e6483](https://github.com/iarley0/animesice/commit/41e6483cd3c4c952b646435740594ce2a6e858bc))


### Features

* **monetization:** migrate from Monetag to Adsterra and add affiliate system ([4c69d9a](https://github.com/iarley0/animesice/commit/4c69d9a1b7e7a9fc416a08c8942db9dbeb41017c))

# [1.95.0](https://github.com/iarley0/animesice/compare/back-v1.94.0...back-v1.95.0) (2026-12-27)


### Bug Fixes

* **e2e:** support optional role parameter in loginAs helper ([3b6ae46](https://github.com/iarley0/animesice/commit/3b6ae46f046c233c1762ada9d359f724f0e42ea0))
* **moderation:** update controller spec args and validate listReports enum filters ([a0b078e](https://github.com/iarley0/animesice/commit/a0b078ecd969f72f8fc8fa8ff3a6dbcaf810a28a))
* **watch:** address code review findings for player and episode drawer ([65edc8c](https://github.com/iarley0/animesice/commit/65edc8c4ffcbf10dd0db7d022319242b89a843b1))
* **watch:** address PR [#35](https://github.com/iarley0/animesice/issues/35) review findings and expand e2e coverage ([8864ebb](https://github.com/iarley0/animesice/commit/8864ebbde8a00ceabfcc4cbe8b9f7dc58feda384))
* **watch:** capture live video currentTime on Testar próxima fonte click ([dc77ff9](https://github.com/iarley0/animesice/commit/dc77ff9a151bf9f5cbde31771f408d6fe53c3d7e))
* **watch:** disambiguate auto-skip toggle, remove cinema overflow, reset/update watched state ([68fc804](https://github.com/iarley0/animesice/commit/68fc8045e2f6957e746a4cfefc40b4dd7146a134))
* **watch:** disambiguate OP auto-skip aria-label and click backdrop outside player ([f9a0bd5](https://github.com/iarley0/animesice/commit/f9a0bd5913d9a0ce6ce7471b0af5445ed11f4e2c))
* **watch:** guard native player setup on fatal error and scope lights-off z-index ([c4105ef](https://github.com/iarley0/animesice/commit/c4105ef2fbc3ff5967ce62ea95dac965e2a4b819))
* **watch:** harden player controls and episode drawer ([32c90fa](https://github.com/iarley0/animesice/commit/32c90fa612753e9e9fdf6f7c1226dac103d7981a))
* **watch:** resolve QA blockers (prettier, duplicate button, null fallback, e2e chips) ([00c80c8](https://github.com/iarley0/animesice/commit/00c80c8d23e52ce24510de42920f52a0c328ebca))


### Features

* **watch:** add compact episode controls, drawer, cinema/lights-off, and player toggles ([d046eba](https://github.com/iarley0/animesice/commit/d046eba3b7bac4a26f7b810a80e557a37fdbe2fc))
* **watch:** Sprint 1.2 watch reliability and episode issue reporting ([493de23](https://github.com/iarley0/animesice/commit/493de236e9b5cf53850835b2d667562608dbe697))
* **watchtower:** add Episode Reports section using existing moderation API ([d9bc4ed](https://github.com/iarley0/animesice/commit/d9bc4ed09015a8151a549de626850993aa3a8a95))

# [1.94.0](https://github.com/iarley0/animesice/compare/back-v1.93.0...back-v1.94.0) (2026-12-27)


### Bug Fixes

* **donations:** allow configuring prompt delay and cooldown ([fd8271c](https://github.com/iarley0/animesice/commit/fd8271cb0f60b2c79af01e81624ba77240e55b3e))


### Features

* **donations:** replace modal with discreet support prompt ([b38b13e](https://github.com/iarley0/animesice/commit/b38b13edaa1e28f2e10402ded6e4ed1e933c5180))

# [1.93.0](https://github.com/iarley0/animesice/compare/back-v1.92.0...back-v1.93.0) (2026-12-26)


### Bug Fixes

* **settings:** prevent stale public settings cache race ([0708985](https://github.com/iarley0/animesice/commit/0708985c12dba6afdb3208bead3eede96098d5c5))
* **web:** address minor review findings for monetag and navigation ([a0a676a](https://github.com/iarley0/animesice/commit/a0a676ab06e3f674e926f891f19deb15048cd6a3))
* **web:** harden monetag runtime and navigation updates ([cffe1f9](https://github.com/iarley0/animesice/commit/cffe1f9578d412884cff529494a4872f4255dc2e))


### Features

* add Monetag settings and PWA navigation controls ([2c43049](https://github.com/iarley0/animesice/commit/2c4304937016c1c8cb5558b4acb1129c65a1cf81))

# [1.92.0](https://github.com/iarley0/animesice/compare/back-v1.91.0...back-v1.92.0) (2026-12-26)


### Features

* admin manga import archive converter - fix issues and add unit tests ([4574218](https://github.com/iarley0/animesice/commit/457421810495e03c43696fe72c0d68901ee7f21d))
* **admin:** add archive.org template converter to manga imports ([9951d59](https://github.com/iarley0/animesice/commit/9951d599399f960548081e5d6d0f4dece1c27cbb))

# [1.91.0](https://github.com/iarley0/animesice/compare/back-v1.90.2...back-v1.91.0) (2026-12-25)


### Bug Fixes

* **admin:** validate sort/url, sync disabled edit state, add unit tests ([c720048](https://github.com/iarley0/animesice/commit/c7200488c50a98bc3691889f645ca726620c705f))


### Features

* **admin:** add profile backgrounds CRUD page and navigation ([e1201fc](https://github.com/iarley0/animesice/commit/e1201fc873d3e68a7a13cd6235f462acdbb55bdd))

## [1.90.2](https://github.com/iarley0/animesice/compare/back-v1.90.1...back-v1.90.2) (2026-12-25)


### Bug Fixes

* **manga:** omit language on import patch and resolve migration coverUrl ([af73442](https://github.com/iarley0/animesice/commit/af7344257cbf46b222e7b8182615d5a1ee756d23))

## [1.90.1](https://github.com/iarley0/animesice/compare/back-v1.90.0...back-v1.90.1) (2026-12-25)


### Bug Fixes

* **playback:** exclude failed source on null selectedSourceId, probe async=1, remove unused probe helper ([5c27790](https://github.com/iarley0/animesice/commit/5c277904023b5d2437d721e5febbfbb4c54545d0))
* **player:** recover playback via alternate availableSource without refresh=1 ([991950d](https://github.com/iarley0/animesice/commit/991950deaad84194889cd3bc3eabe79d80caee67))
* **player:** remove anonymous refresh=1 on manual retry and stop guessing availableSources[0] ([af639a8](https://github.com/iarley0/animesice/commit/af639a8731379783ef7c40edafef9eccc26f6c4d))
* **pwa:** harden explicit home reset, last-route timestamps, and monetag cooldown ([0e1c725](https://github.com/iarley0/animesice/commit/0e1c725034aa41a695fae974c0f7044db5f41303))
* **pwa:** harden mobile navigation, chunk recovery, and monetag cooldown ([a1df3d2](https://github.com/iarley0/animesice/commit/a1df3d2b86aa31735d1e18ae962eda13f0cba750))
* **streaming:** probe stored videoUrl with forceNetwork outcome before serving ([9685eaf](https://github.com/iarley0/animesice/commit/9685eafda84f7d78fdb36b0edb44e66a509a368b))
* **streaming:** propagate detected sourceId in stream source response ([be8f0ef](https://github.com/iarley0/animesice/commit/be8f0efa7741df2b5022018bb14c834580579304))
* **streaming:** stop skipping liveness probe on async cached source path ([b712fb0](https://github.com/iarley0/animesice/commit/b712fb075c4bf75b6ca4ecf617c4d93f2d8941fa))
* **watchtower:** add inconclusive cooldown to prevent sweep starvation and preserve probe outcome ([03e3e53](https://github.com/iarley0/animesice/commit/03e3e5321c3e3d3aab4b11f1f4557237893102c3))
* **watchtower:** bound sweep network probes and dedupe probe outcome ([d5c12b0](https://github.com/iarley0/animesice/commit/d5c12b07fbabe53069d8202942406eabe11c2ea2))
* **watchtower:** defer videoBroken and unpublish until repair probes are conclusive ([ff96726](https://github.com/iarley0/animesice/commit/ff96726c2c58116f74f7fb935592f0b24cbf74cc))
* **watchtower:** force network liveness probe before marking episode ok or skipping repair ([f05ad82](https://github.com/iarley0/animesice/commit/f05ad821cb98ca9a9ea8a2c19b5e7dc14c258c91))
* **watchtower:** order sweep sample by repairQueuedAt first to prevent starvation ([bf48f5c](https://github.com/iarley0/animesice/commit/bf48f5cc5cecf76f87b3fc401a2f475044637a41))
* **watchtower:** persist inconclusive sweep rotation via repairQueuedAt ([7e3c94b](https://github.com/iarley0/animesice/commit/7e3c94ba22a01ccddf27c51973c5ab4551698029))
* **watchtower:** preserve episode and retry on all-inconclusive extract ([cec678f](https://github.com/iarley0/animesice/commit/cec678f8d25d7762708daff8b1f3532c06c58f24))
* **watchtower:** preserve publication and retry on all-inconclusive repair ([98856b5](https://github.com/iarley0/animesice/commit/98856b5c41563731caa6c0b8e213d31b53ad4993))
* **watchtower:** retry repair job on inconclusive probe for broken episode ([b79e053](https://github.com/iarley0/animesice/commit/b79e053c9b96e743b29ff6a2c60b56dc99a45e4c))
* **watchtower:** validate media payload and keep inconclusive probes non-fatal ([dc90cf8](https://github.com/iarley0/animesice/commit/dc90cf82550923e3a1d70b462b6329818a34b933))

# [1.90.0](https://github.com/iarley0/animesice/compare/back-v1.89.1...back-v1.90.0) (2026-12-25)


### Bug Fixes

* **scrape,watchtower:** fail closed on animesbrasil season/audio and skip retired sources in EpisodeResolution ([0ae1487](https://github.com/iarley0/animesice/commit/0ae14878abc63f138ec7354051934fdeba438132))
* **scrape:** enforce season, audio, redirect, and host boundary checks for animy ([5438aa5](https://github.com/iarley0/animesice/commit/5438aa52a5708482088eaedaef52bcfbb871902e))
* **scrape:** enforce strict hostname boundaries across all sources ([faed4d5](https://github.com/iarley0/animesice/commit/faed4d5a47b4073c97281f42490704aa25696239))
* **scrape:** reject retired urls in resolveSource and tighten meusanimes supports ([8052de5](https://github.com/iarley0/animesice/commit/8052de53e134a66f1d72d190a4ffc675c4a60e18))
* **scrape:** remove topanimes/animy from active rotation and fix animy relative links ([c46ca9f](https://github.com/iarley0/animesice/commit/c46ca9f65ed3b17ff42674af7092758ac683301f))
* **scrape:** update retired topanimes test and pause neotoons active selection ([769f66f](https://github.com/iarley0/animesice/commit/769f66f21c685b69dbe896ad2f2957c88a9b5a51))
* **scrape:** validate episode identity, final url, and balanced json parsing for animy ([df84d61](https://github.com/iarley0/animesice/commit/df84d615186a301ec74efe407edaaa73e1da0bb6))
* **watchtower:** unify active source selection policy and exclude retired sources ([52b774e](https://github.com/iarley0/animesice/commit/52b774e2f4a0d04bc2bc52439630293c2fb1084f))


### Features

* **scrape:** add animy HTTP HLS scrape source adapter ([587233f](https://github.com/iarley0/animesice/commit/587233f27c80b523d8cf011f8236e2fe351f45e0))
* **scrape:** add neotoons and animesbrasil scrape source adapters ([cea12f3](https://github.com/iarley0/animesice/commit/cea12f3df08b8cb43a6785f83bb725e9ffa361b1))

## [1.89.1](https://github.com/iarley0/animesice/compare/back-v1.89.0...back-v1.89.1) (2026-12-25)


### Bug Fixes

* **backend:** restore local GACHA_FOILS to unblock image build ([2a614cd](https://github.com/iarley0/animesice/commit/2a614cd9ccc3905f378e8ffa149d32c2deec2d90))

# [1.89.0](https://github.com/iarley0/animesice/compare/back-v1.88.0...back-v1.89.0) (2026-12-25)


### Bug Fixes

* **audit:** fallback resourceId to req.params.identifier ([b3e1f86](https://github.com/iarley0/animesice/commit/b3e1f861193f0690378b972dc18a792da2598594))
* **ci:** build unified root Dockerfile ([931ca03](https://github.com/iarley0/animesice/commit/931ca0355154a31d24dd0bc16d92e10ead6ce3e0))
* **ci:** bundle frontend before E2E binary build ([715f84e](https://github.com/iarley0/animesice/commit/715f84e21ca66efeb10447473d23143c8aa67c92))
* **community:** harden club room scheduler, campaign href and coverage ([eeb5097](https://github.com/iarley0/animesice/commit/eeb5097f0ac836351c13ac441889cdd54d485a66))
* **docker:** copy animesice binary from root workspace target/release ([bddf1f8](https://github.com/iarley0/animesice/commit/bddf1f89146fda853cc7def66b21f2834442150b))
* **docker:** copy root Cargo.lock and scraper-rust workspace member in web-builder ([701c82d](https://github.com/iarley0/animesice/commit/701c82d3fa170ca0a4de5f1d89a97514f663c27c))
* **manga:** harden Archive.org admin validation and tests ([c3ed4a9](https://github.com/iarley0/animesice/commit/c3ed4a9f1243a0655acf7a30da60afe82bc6a3ff))
* **manga:** reset empty subtitle/sourceLabel on ArchiveComic PATCH ([162ef47](https://github.com/iarley0/animesice/commit/162ef474582977a1b7bf29c888d791c91caca922))
* **monolith:** align workspace paths and Docker runtime ([a45f29a](https://github.com/iarley0/animesice/commit/a45f29a21d74b356003503e4a3d7bf34fb7b93d9))
* **monolith:** update binary and dist/main.js paths for root workspaces ([86d64d9](https://github.com/iarley0/animesice/commit/86d64d98f2498ce50e2e31ac20f47c527f0a8379))
* **release:** use local semantic-release npm plugin ([c98ebd1](https://github.com/iarley0/animesice/commit/c98ebd11cae21d7b17dd0ff61a2a9b2cad862587))
* **scraper-rust:** use non-deprecated rustls aws_lc_rs provider ([7d420dd](https://github.com/iarley0/animesice/commit/7d420dd25ee7a28e5f8abcd98869efb4e5571407))


### Features

* **admin:** show seasonal event readiness ([c597206](https://github.com/iarley0/animesice/commit/c597206b0abf9ede6ba41e698e9268273c910f77))
* **community:** add seasonal events and anime clubs ([d8f8b4c](https://github.com/iarley0/animesice/commit/d8f8b4c769a6a333153bb8faebd534452a411c12))
* **config:** seed seasonal event defaults ([5ec1736](https://github.com/iarley0/animesice/commit/5ec17369b22676704481c4270dff773d1db2ea35))
* **gacha:** add exclusive seasonal card backs ([ca31c9f](https://github.com/iarley0/animesice/commit/ca31c9fa57ea4d4e154e000a0e08c7726ac6089c))
* **manga:** add admin CRUD for Archive.org comics ([71038ca](https://github.com/iarley0/animesice/commit/71038caeadfc10dfc13c7776e120fb07f4150ec2))
* **manga:** integrate archive.org comic via official viewer ([b78fe1b](https://github.com/iarley0/animesice/commit/b78fe1ba7f8c9415ed25f0926ac0f1090ad2acca))

# [1.88.0](https://github.com/iarley0/animesice/compare/back-v1.87.0...back-v1.88.0) (2026-12-24)


### Bug Fixes

* **api:** close PR [#22](https://github.com/iarley0/animesice/issues/22) QA blockers for title fallback, timezone null, listMode auth, MAL paging host, and calendar DST ([59bb8ff](https://github.com/iarley0/animesice/commit/59bb8ffe920d9ed315b3368056aab0afd7382c83))
* **api:** resolve strict indexed access, MAL shapes/pagination, reconciler bounds, and list privacy ([3e85702](https://github.com/iarley0/animesice/commit/3e85702f651a7f88f7cd343ba928f93787ef97ff))
* **api:** strip punctuation in title fallback with deterministic lookup and add Sprint 5A E2E spec ([6c5dd37](https://github.com/iarley0/animesice/commit/6c5dd37aef83d23ed8aad59525fe53145faa38cf))
* **room:** set startedAt on all LIVE transitions and normalize scheduledAt ([fac1fc6](https://github.com/iarley0/animesice/commit/fac1fc628ff9e71aaf98da710f07d5c439293c04))
* **seasons:** align legacy badge contract, home banner contrast and add tests ([e465f57](https://github.com/iarley0/animesice/commit/e465f576a0ad974d47da1054ed8facce2a9b2d41))
* **seasons:** allow User cascade delete with immutable XpLedger trigger ([8c2f36e](https://github.com/iarley0/animesice/commit/8c2f36e1ad37ed02d018768669903a4d57a8dfb7))
* **seasons:** map actual PR [#20](https://github.com/iarley0/animesice/issues/20) cosmeticFrame and cosmeticStyle keys ([334a105](https://github.com/iarley0/animesice/commit/334a105eb3fb3de1861c8f6ac391d1a5b0afe52f))
* **seasons:** mount badges on /me, localize XP rules and add banner gutters ([95fcbc9](https://github.com/iarley0/animesice/commit/95fcbc986032a12c1c10a75b7bafc21472e49f32))
* **seasons:** move W2G XP award to endRoom and fix CI unit gates ([51f89f2](https://github.com/iarley0/animesice/commit/51f89f20998f11f7b6ba89d40ec5014e9ef3b3ca))
* **seasons:** track Room.startedAt for W2G XP and expand unit coverage ([f16a018](https://github.com/iarley0/animesice/commit/f16a0181d27d81dc2930cd89b06135820f67b0b2))
* **server,ui:** remove stale /aleatorio redirect test and polish a11y ([b528d92](https://github.com/iarley0/animesice/commit/b528d9289c926ace2dfdf65a51e6462b2073c5eb))
* **ui,e2e:** stop /aleatorio SSR redirect and fix Sprint 5B Playwright fixtures ([6dd2e4d](https://github.com/iarley0/animesice/commit/6dd2e4d7f33163f752f7c715afdc5458854307c5))
* **ui:** address PR [#23](https://github.com/iarley0/animesice/issues/23) review blockers and add Sprint 5B e2e spec ([87f3451](https://github.com/iarley0/animesice/commit/87f3451676a453ee97f645641b73826134b8ec5a))


### Features

* **api:** add MAL/AniList import, personalized calendar, and random filters (Sprint 5A) ([accd354](https://github.com/iarley0/animesice/commit/accd3547ae8d6e62da4653da3617f6a96d259a34))
* **seasons:** add seasonal highlight, profile badges and XP rules UI (Sprint 4B) ([26e5dd0](https://github.com/iarley0/animesice/commit/26e5dd0393bb230f36dc4c72c14bd54b56bdfe02))
* **seasons:** add W2G session XP, ledger immutability, and concurrency locks ([a063acf](https://github.com/iarley0/animesice/commit/a063acf39a820ff1743f3918a379ce5d080f895f))
* **seasons:** add XP anti-cheat ledger, seasons and legacy badges ([a1da8fc](https://github.com/iarley0/animesice/commit/a1da8fcb968dae1f9276d23476269ab9a471eb8f))
* **seasons:** wire CommunityList, list likes, and approved request XP ([5f718c9](https://github.com/iarley0/animesice/commit/5f718c9eabb64edcf1e2ad6b4a4746e0161067fb))
* **seasons:** wire Rating and AnimeRequestVote callers and verify E2E ([a06c652](https://github.com/iarley0/animesice/commit/a06c65281ddc747c924a8682a43e5c577f98d50e))
* **ui:** add random filters, personal calendar, and MAL/AniList import (Sprint 5B) ([d80da2d](https://github.com/iarley0/animesice/commit/d80da2dd159288e1934df1088c57abfa9099df2b))

# [1.87.0](https://github.com/iarley0/animesice/compare/back-v1.86.0...back-v1.87.0) (2026-12-24)


### Bug Fixes

* **notifications:** keep global type chips, serialize episode dedupe, and restore focus ([3c5be3a](https://github.com/iarley0/animesice/commit/3c5be3ae14f816258922f62c90af508ccc4084c2))
* **notifications:** resolve eslint errors in service and spec ([d8711e5](https://github.com/iarley0/animesice/commit/d8711e54e694d2b4f3dd01be9063dff2deb0396f))


### Features

* **notifications:** add type grouping, safe deep-links, confirmation dialog, and episode dedupe ([582910f](https://github.com/iarley0/animesice/commit/582910fd4f592601061fcca9cf752ef821344a56))

# [1.86.0](https://github.com/iarley0/animesice/compare/back-v1.85.0...back-v1.86.0) (2026-12-24)


### Bug Fixes

* **room:** address PR 17 review findings and add regression tests ([e40ba05](https://github.com/iarley0/animesice/commit/e40ba05aba7ef506369e54a10f22023fcfb18fb8))
* **room:** prevent concurrent queue add/advance races and add tests ([0e46e80](https://github.com/iarley0/animesice/commit/0e46e800a439127539aa643e44d52105916d0cae))
* **room:** resolve TS2532 in spec and cover remaining service error paths ([2f4d17a](https://github.com/iarley0/animesice/commit/2f4d17ab201fb6f6d96101cdfff1652607129043))
* **watch2gether:** ignore stale joinedRoom resumeAtSec when initial resume episode mismatches ([9282442](https://github.com/iarley0/animesice/commit/9282442abb5ba1418f519bb9216ddc1351e393c6))
* **watch2gether:** keep host socket alive on invite revoke and preserve room on queue transitions ([855d83e](https://github.com/iarley0/animesice/commit/855d83ebcd307bd80ce4408dda5d5d0b97c7b8db))


### Features

* **room:** add scheduled rooms, signed invites, host controls, queue items, and history ([07a1af5](https://github.com/iarley0/animesice/commit/07a1af57a6303bca80dfa7140a45aabd48dfd2a7))
* **watch2gether:** add scheduling, invite controls, host management, queue panel, and resume history ([b85946f](https://github.com/iarley0/animesice/commit/b85946fd8479587759c037eddce103574b2296ef))

# [1.85.0](https://github.com/iarley0/animesice/compare/back-v1.84.0...back-v1.85.0) (2026-12-24)


### Bug Fixes

* **community-lists,profile:** resolve PR [#15](https://github.com/iarley0/animesice/issues/15) CI and review findings ([dca70be](https://github.com/iarley0/animesice/commit/dca70be6923beff2530755f7fc88c054c2c9840f))
* **community-lists:** address round 1 QA and review findings ([0dda43e](https://github.com/iarley0/animesice/commit/0dda43eb6ad63e4e24967360b198bfad1e8a4416))
* **community-lists:** resolve PR [#14](https://github.com/iarley0/animesice/issues/14) review findings and polish social UI ([b44f52b](https://github.com/iarley0/animesice/commit/b44f52bfa14eac5ab7f49e5512f6b83f465fb1b8))


### Features

* add new anime scraping sources and watchtower improvements ([a4239c3](https://github.com/iarley0/animesice/commit/a4239c331c41915c1884b8086248c71526e70662))
* **anime:** add typed aliases ([2e2232d](https://github.com/iarley0/animesice/commit/2e2232dc41a50b6591e7e916cdc873c6b0044330))
* **community-lists,profile:** descoberta, idempotencia, mosaico e privacidade do Discord ([ed75fea](https://github.com/iarley0/animesice/commit/ed75fea4eb26732dc299d3dcb059caa32a8d4d36))
* **community-lists:** polish discovery, reorder controls, and profile Discord link ([aad9d5e](https://github.com/iarley0/animesice/commit/aad9d5ef6808afc223cc2bc33b4690d4a8404df4))
* **search,docker:** build catalog-search-napi in Docker and add structured search telemetry ([daeaf5a](https://github.com/iarley0/animesice/commit/daeaf5aee3a8338673f3d89e0be4cc8bee83cfcc))

# [1.84.0](https://github.com/iarley0/animesice/compare/back-v1.83.0...back-v1.84.0) (2026-12-23)


### Features

* reform admin panel flow and expand Rust worker ([72c917d](https://github.com/iarley0/animesice/commit/72c917dac5e81139f07bc1337f45d226a0e97f1a))

# [1.83.0](https://github.com/iarley0/animesice/compare/back-v1.82.1...back-v1.83.0) (2026-12-23)


### Bug Fixes

* **discovery:** align canonical room links, home discovery chips, and submission anchor ([1f4cd9e](https://github.com/iarley0/animesice/commit/1f4cd9e48dbdb1060ea44ea42e32f4e174a6fe66))
* **notifications:** keep read-marking reliable and use canonical deepLinks ([09ab97f](https://github.com/iarley0/animesice/commit/09ab97f58782d54e3f7e813ecf6c7df77dfa0464))


### Features

* **lists:** sync discovery filters with URL, clickable tags, and UserProfilePreview ([622cc4b](https://github.com/iarley0/animesice/commit/622cc4b4255474ee405789216e8e6ef457abae02))
* **watchtower:** add new services and improve watchtower functionality ([6a41f6f](https://github.com/iarley0/animesice/commit/6a41f6f025267465a0e814b76bb3c3b671be05c2))

## [1.82.1](https://github.com/iarley0/animesice/compare/back-v1.82.0...back-v1.82.1) (2026-12-23)


### Bug Fixes

* **docker:** copy catalog-search-napi package into production stage ([cb085d3](https://github.com/iarley0/animesice/commit/cb085d3d241b412e77f857fc1f09f2eb114e700e))

# [1.82.0](https://github.com/iarley0/animesice/compare/back-v1.81.0...back-v1.82.0) (2026-12-23)


### Bug Fixes

* 1 anuncio por pagina com reset na navegacao SPA ([2bd2ff2](https://github.com/iarley0/animesice/commit/2bd2ff2cf49269439f464be8c0fdc802cfea3c81))
* **a11y:** add alt text to user avatars and anime thumbnails ([69edf0a](https://github.com/iarley0/animesice/commit/69edf0a087345d6ef43ce122d1e68e0ac79f7b81))
* accessibility and reliability improvements ([e6ff137](https://github.com/iarley0/animesice/commit/e6ff1372a7f8fd2d2d4f633464c832d02d977823))
* add localhost:3001 to CSP media-src/frame-src in dev mode ([4c34d69](https://github.com/iarley0/animesice/commit/4c34d693b15a6047bd6beb48e69fa85a121a8818))
* address F001-F006 review findings on featured portrait ([20da4bc](https://github.com/iarley0/animesice/commit/20da4bcfda91fef14e8d980fd0e3817b672b8aae))
* **admin,catalog:** resolve alias slugs safely for episodes and scanner fallback ([01768d0](https://github.com/iarley0/animesice/commit/01768d078095aaa02b3a32ce4d5581adc61ca9be))
* **admin:** cria episódio de anime desabilitado via adminGetAnime ([4db5f90](https://github.com/iarley0/animesice/commit/4db5f903b51359bcd499659c638a4e310dfc7799))
* **admin:** desabilitar anime via campo published no painel ([5b7941d](https://github.com/iarley0/animesice/commit/5b7941dd9320eafd4c9f92b5685aa687a882c847))
* **admin:** desabilitar anime via campo published no painel ([982a654](https://github.com/iarley0/animesice/commit/982a6544cea707f1c1b230bb75691f8e87c77af1))
* **admin:** preserve episode seasons and correct catalog navigation ([818a836](https://github.com/iarley0/animesice/commit/818a836638f7e292cd911c37db27144bff2943a0))
* **admin:** reject unsafe internal notification links ([4167568](https://github.com/iarley0/animesice/commit/4167568d480014148bbeec0290c46c30e0fb5ed3))
* **admin:** restore audit records and respect role restrictions ([5c2e1ba](https://github.com/iarley0/animesice/commit/5c2e1bac0d965ff9c6a48179cf1b76839cc8b21d))
* **admin:** role alert nos erros do painel do gacha ([8274908](https://github.com/iarley0/animesice/commit/8274908bdd33067f8f143d7e5964dd43c542c23b))
* **ads:** expose zone script in initial HTML ([4bba553](https://github.com/iarley0/animesice/commit/4bba553a8d5b4d0514e1637eadf7a2cb353c91e1))
* **ads:** inject Monetag sponsor link into Docker build via secret ([b2c458c](https://github.com/iarley0/animesice/commit/b2c458cfa6bf8a0fa2ec0c2704d2d3d5fbe366fb))
* **ads:** limit popunder frequency ([bc14f1d](https://github.com/iarley0/animesice/commit/bc14f1d365ba5f9e4388324f7509256a3015ce5a))
* **ads:** re-enable Monetag MultiTag script ([a28b667](https://github.com/iarley0/animesice/commit/a28b6676f34bc4834db8ba06a6a49bd838b01540))
* **ads:** re-enable Monetag MultiTag script ([00a426b](https://github.com/iarley0/animesice/commit/00a426b88fe8014ea432c3c3de9c52185ab8b355))
* **ads:** read sponsor link from runtime env instead of build-time ([86502af](https://github.com/iarley0/animesice/commit/86502afed9094a4d9c965a6aeeac5b30ace05ffc))
* **ads:** só carrega Monetag para quem não é ad-free ([4a5db82](https://github.com/iarley0/animesice/commit/4a5db82a6542d5269819b949e3d64fb110261591))
* **ads:** swap Monetag tag to zone 11528359 (al5sm.com) ([428328e](https://github.com/iarley0/animesice/commit/428328eb27301524fa1e0b03641cf52dac169877))
* **ads:** swap Monetag tag to zone 11528359 (al5sm.com) ([0d0ff87](https://github.com/iarley0/animesice/commit/0d0ff87f916e05b5bf3eb55d920682dbdf4fa695))
* **ads:** update Monetag sw.js zoneId to 11519348 ([f746456](https://github.com/iarley0/animesice/commit/f746456189c1c1842e4f8a22f8ae19963e2511fb))
* **ads:** use raw <script> tag instead of next/script for AdSense verification ([4c9df8b](https://github.com/iarley0/animesice/commit/4c9df8bfd79de7a102a98123d160844e1a66b1ed))
* ajustes de UI/UX e correcoes em componentes ([0382c29](https://github.com/iarley0/animesice/commit/0382c2948b463c2cd2c1e8cb90d4800648a907cb))
* **anime:** align findRelated and findStats with safe slug resolution ([60f0a94](https://github.com/iarley0/animesice/commit/60f0a94057918047b9d2e45f419e681118fc7d3d))
* **anime:** drop background episode prefetch and honor priority in AdaptiveImage ([759498c](https://github.com/iarley0/animesice/commit/759498c232337ae9cac4fda50e9e571e874b25a5))
* **anime:** skip next-episode fetch when episodeCount is known ([bec6486](https://github.com/iarley0/animesice/commit/bec648610b1053471d36ae21ff0966554de24a1a))
* **anime:** skip next-episode fetch when episodeCount is known ([5ec6310](https://github.com/iarley0/animesice/commit/5ec6310641d9c79d89516af1f19d73fc90b647dd))
* **animes:** use native image in OG response ([247b088](https://github.com/iarley0/animesice/commit/247b0881dea9c4838917d40c2f30a1cc40f4a69f))
* **api:** normalize NEXT_PUBLIC_API_URL com o sufixo /api ([6a59087](https://github.com/iarley0/animesice/commit/6a590870fe667513abf0d6a2330ad0ed87ecf4ee))
* **api:** normalize NEXT_PUBLIC_API_URL com o sufixo /api ([10c459c](https://github.com/iarley0/animesice/commit/10c459c10b1658a729e44de9986bb81b2b4d7f70))
* **api:** refresh-token race (single in-flight queue) ([1373b16](https://github.com/iarley0/animesice/commit/1373b16f6f6e9d1acb99f5b8a8c1a47c17350f0b))
* **api:** refresh-token race (single in-flight queue) ([f7b4d54](https://github.com/iarley0/animesice/commit/f7b4d54b7cb27f8e8229cafc3a23efaea01013e0))
* **auth:** cookie-based session, refreshUser, remove localStorage ([67fca07](https://github.com/iarley0/animesice/commit/67fca071532d8ef1e262869b52c992d86b432a3e))
* **auth:** emite cookie animesice_adfree para suprimir anúncios de VIP ([aed3f0e](https://github.com/iarley0/animesice/commit/aed3f0eb0768f6166a9ebfbbf368df61f62031ce))
* **auth:** make session refresh resilient to transient failures ([97b7702](https://github.com/iarley0/animesice/commit/97b770236a98bbfc4bba1309d48bc15b2c3c53a1))
* **auth:** remove token localStorage, match AuthResponse type ([0a47a0c](https://github.com/iarley0/animesice/commit/0a47a0cb575154a98fd38a88b8317633fc19a80e))
* **auth:** restore httpOnly session via refresh flow ([d5bfa6d](https://github.com/iarley0/animesice/commit/d5bfa6d3386eb7e54259e2baa8632f1ac113ec2a))
* **auth:** send password on email change and honor ?next= after login ([e1c594f](https://github.com/iarley0/animesice/commit/e1c594f4b1d95438390ab44abea7790db9fec73b))
* **avatar:** add cache-busting query param to prevent stale images ([65eac25](https://github.com/iarley0/animesice/commit/65eac2514469d7b69434a7c2e91d10d2ffd0119a))
* **avatar:** resize client-side to 1MB, refactor uploadAvatar to use request() ([66ecea9](https://github.com/iarley0/animesice/commit/66ecea9fe79508a01c49e1536048a0c842ea1590))
* **avatar:** stop appending client-side cache-buster ([00dd15f](https://github.com/iarley0/animesice/commit/00dd15f7b427d3dcf47622d2eb823da2e6163529))
* bloqueia refresh forçado no endpoint público de stream ([268879e](https://github.com/iarley0/animesice/commit/268879e0ff42d1c34e751af81cc0e1b6618d86da))
* cast error.message to Error type for type narrowing compatibility ([0f995a7](https://github.com/iarley0/animesice/commit/0f995a7fff6d9646832d1be9047c1919f9705390))
* **catalog:** enforce audio-safe slug fallback and published public lookups ([0b4a06b](https://github.com/iarley0/animesice/commit/0b4a06b69de48ef9ea3f4e2880987bf0d3884106))
* **catalog:** preserve conflicting reviews and refuse ambiguous slug conflicts ([5bbee93](https://github.com/iarley0/animesice/commit/5bbee9385a7c2980038adc68ecfa8a41cf5a91ae))
* **catalog:** prevent duplicate siblings and enforce safe slug resolution ([22d7894](https://github.com/iarley0/animesice/commit/22d7894413cea49b25f16733bdadb20ffc8d1d46))
* **catalog:** suppress requeueing identical rejected season reviews ([15ff999](https://github.com/iarley0/animesice/commit/15ff9991c4ab60e27c876dfb9746878ffe502d02))
* centralized chunk error recovery with retry limit ([799f63c](https://github.com/iarley0/animesice/commit/799f63c93ee11d0f3d39edc8e45cf7ed30811388))
* **ci:** build e publica imagem Docker somente na main ([5c4e6b0](https://github.com/iarley0/animesice/commit/5c4e6b0a6ba41b81d4165ac928e08a0feac547cc))
* **ci:** checkout current head branch on backend release workflow_run ([dcc965a](https://github.com/iarley0/animesice/commit/dcc965acdb040f5861e8e5191279a5f6d955fbc2))
* **ci:** corrigir workflows de CI do monorepo ([810c138](https://github.com/iarley0/animesice/commit/810c138a069b1514e1f8ce7b4af2121f694ad29d))
* **ci:** gate backend release on latest backend-relevant commit ([88cff4b](https://github.com/iarley0/animesice/commit/88cff4b2ba3b42444d9226bd9197f7cba1681cbe))
* **ci:** gate backend release on verified CI for checked-out HEAD ([abdd42e](https://github.com/iarley0/animesice/commit/abdd42e462a6bc621acf18c9be96491f7f33cfa3))
* **ci:** read NEXT_PUBLIC_ENABLE_MONETAG from secrets ([7c27e56](https://github.com/iarley0/animesice/commit/7c27e56732d98225228f1e62cfe775fdb24637e1))
* **ci:** use --first-parent and include .gitmodules in backend release gate ([bf2a063](https://github.com/iarley0/animesice/commit/bf2a063fbae3d61996cbededb6937ff659a6a70b))
* **community:** format discovery spec and guard list.items in getBySlug ([4a2e5ae](https://github.com/iarley0/animesice/commit/4a2e5ae67e70b1a2728f96cf4f50f9385aa1323e))
* **community:** paginate profile lists and reuse adaptive covers ([14880b4](https://github.com/iarley0/animesice/commit/14880b41ed05ff6aee691e77bb938a16867a1d96))
* **community:** restore RustJX imports/signatures and normalize collaborator username ([65e4bce](https://github.com/iarley0/animesice/commit/65e4bcef801df58e1242cf73adc875633f260cf1))
* correct onSubmit handler in AdminCrystalCodesPage (remove void wrapper) ([a97f6bc](https://github.com/iarley0/animesice/commit/a97f6bc23391e7866be4fbc3478cfb659eaea6ec))
* correct onSubmit handler in AdminCrystalCodesPage form (remove void cast) ([fa6b2e2](https://github.com/iarley0/animesice/commit/fa6b2e29c69fb35435b1b6dc942928571c1410f8))
* cristal loading mobile mostrava PNG estático com fundo preto\n\nQuando o navegador bloqueava autoplay do vídeo (comum em iOS/Android\nem modo bateria ou WebM VP9+alpha sem suporte), o <video> mostrava\napenas o poster estático com fundo preto nativo.\n\n- Detecta falha de autoplay via Promise + stall timer de 800ms\n- Troca <video> por <img> do poster (transparência RGBA nativa)\n- Glow e motes continuam animando via CSS keyframes\n- Adiciona background: transparent no .crystal-logo\n- Branch prefers-reduced-motion também migrado para <img> ([f51bcd5](https://github.com/iarley0/animesice/commit/f51bcd5db7df63bf879381f43236d2b11add27ce))
* **crystal:** corrige fundo preto translucido no loading em dev ([cdafc9c](https://github.com/iarley0/animesice/commit/cdafc9cf7b0cb71e4a20daf78180939032fed48c))
* **crystal:** move mix-blend-mode screen to .crystal-logo for fallback transparency ([a3b11da](https://github.com/iarley0/animesice/commit/a3b11da996877d5a01fe15d7791b8f846b49540f))
* **crystal:** re-encode video with pure black background for screen blend ([32082bb](https://github.com/iarley0/animesice/commit/32082bbf328166517ed421ca19b4f77f4c1e60b9))
* **crystal:** remove mix-blend-mode screen, use native alpha transparency ([deee774](https://github.com/iarley0/animesice/commit/deee774b190cc41dfd1aec52e081391be41692f2))
* **crystals:** audit — add missing INITIAL/TAX types, fix stale pontos references ([d10c9b8](https://github.com/iarley0/animesice/commit/d10c9b8cca21faf5cdef1c5204e34d8133a9e6ba))
* **crystal:** scope screen blend to video only, remove from img fallback ([c4bfcb9](https://github.com/iarley0/animesice/commit/c4bfcb924897ce0aaaa3f6e49c66a907206628c6))
* **crystal:** ship H.264 fallback for Safari ([1c6bd33](https://github.com/iarley0/animesice/commit/1c6bd3309000cfb4b65c2dea10f8d636212588b6))
* **csp:** add maximaimg.online to media-src for HLS segment loading ([df918d9](https://github.com/iarley0/animesice/commit/df918d9bfad82056dd4b6c82f4490d379fc4892c))
* **csp:** allow challenges.cloudflare.com for Turnstile captcha ([c3f88c7](https://github.com/iarley0/animesice/commit/c3f88c7bb7fba951f0ff9f36cee49d2118fb7486))
* **csp:** allow challenges.cloudflare.com for Turnstile captcha ([5a2c915](https://github.com/iarley0/animesice/commit/5a2c915d1c077c2c526de7fa8513786ef21dfda0))
* **csp:** permitir domínios anilist.co em remotePatterns e img-src ([f85bf48](https://github.com/iarley0/animesice/commit/f85bf48fb41f04ae8cc76c6a1a5346b1e3ceed3d))
* **csp:** permitir domínios anilist.co em remotePatterns e img-src ([9f9c771](https://github.com/iarley0/animesice/commit/9f9c77174247a6bcaa74a7b0b7a51f052943f5e2))
* **csp:** permitir media-src p/ player video + host de avatares + ads iframe ([4117c5b](https://github.com/iarley0/animesice/commit/4117c5b29165d6ebe3c062cb406f9308c11e629a))
* **csp:** permitir media-src p/ player video + host de avatares + ads iframe ([6f80cf1](https://github.com/iarley0/animesice/commit/6f80cf1325f0c60dbcbecef6504fe5c6d736060b))
* **deps:** update Next.js security patches ([aa49566](https://github.com/iarley0/animesice/commit/aa4956684ee89053e4254c85ff923ba93330de8d))
* **deps:** upgrade Next.js 16.4.3 to 16.4.6 for security ([#46](https://github.com/iarley0/animesice/issues/46)) ([ada1f1f](https://github.com/iarley0/animesice/commit/ada1f1f4df3278cf3b598d2591018b5a56700c33))
* detect Blogger player embeds and show retry fallback instead of broken iframe ([36d80aa](https://github.com/iarley0/animesice/commit/36d80aadd5fe765e629b28061dcf88d2a14a56f4))
* **e2e:** scroll to stats before asserting follow counts ([df49b46](https://github.com/iarley0/animesice/commit/df49b46900feafea6d8be18eb5f1645cc9db8ab5))
* **e2e:** update tests for Portuguese route redirects and auth changes ([f013ba3](https://github.com/iarley0/animesice/commit/f013ba3d01fc9063be5ad24df7b309c97e82cf98))
* **episode:** align direct slug lookup and idempotent review queueing ([d5230d9](https://github.com/iarley0/animesice/commit/d5230d987eb0b7efc2f73c8b9d8ff226326d1916))
* **frontend:** address review feedback for rustjx migration ([a432a07](https://github.com/iarley0/animesice/commit/a432a07a2a990bf87535e07bd9280538c1363a6c))
* **gacha:** abrir preview ao clicar em carta no perfil público ([2e9f715](https://github.com/iarley0/animesice/commit/2e9f715b614cd61600ad0582909ff7e6f4bad0d4))
* **gacha:** ajusta proporcao do preview de verso e preenchimento da arte no card ([f867111](https://github.com/iarley0/animesice/commit/f86711184bd8081b25bd0e85ee6a0861ca3de361))
* **gacha:** alinha campo card do backend apos rename Card/UserCard ([aefc167](https://github.com/iarley0/animesice/commit/aefc1673943e44707246a1d9e552335ab19367c2))
* **gacha:** allow deleting redeemed reward codes ([ed7e84d](https://github.com/iarley0/animesice/commit/ed7e84d032f4b146b92dc1089bb8844e7fbe470f))
* **gacha:** botoes desabilitados em vez de erro apos clique ([6e0aa7e](https://github.com/iarley0/animesice/commit/6e0aa7eface0e7bb3b1fa7dc1da3249ba015a36b))
* **gacha:** center card-back radial gradient ([e416232](https://github.com/iarley0/animesice/commit/e416232b81d71c9f541d147a9175a24d24ecf37e))
* **gacha:** claim unlock variants, nested links e race no admin ([45d0c1e](https://github.com/iarley0/animesice/commit/45d0c1e5452482ab1235e1042e70bd2ea0500fc5))
* **gacha:** clamp points at zero, add per-user reset and order adjusted ranking ([c8f30c0](https://github.com/iarley0/animesice/commit/c8f30c01797610714ad8cf93a1cd7218ce02113e))
* **gacha:** combinar foil e condição no filtro da arte ([e173c20](https://github.com/iarley0/animesice/commit/e173c20012b01ec1e6795e56b4b81dab88ed64f0))
* **gacha:** config-driven daily bonus, box reward display, SVG round-trip ([c16de78](https://github.com/iarley0/animesice/commit/c16de788d3ad60774272849c15195304446fe91c))
* **gacha:** correct reroll cost display from 110% to 10% of card value ([deef1b5](https://github.com/iarley0/animesice/commit/deef1b52dcb9a24d17a5b5bd98e011e070d2b437))
* **gacha:** corrige achados de review da PR [#14](https://github.com/iarley0/animesice/issues/14) ([37d6d7b](https://github.com/iarley0/animesice/commit/37d6d7bfb7afcb5667a9256d0ad32716823a42ba))
* **gacha:** corrige race conditions e validação de config de animação ([14ec66a](https://github.com/iarley0/animesice/commit/14ec66aa85f20f418540abd41e2ad8d0b1f8472f))
* **gacha:** corrige seletor de anime no admin do gacha ([8490b47](https://github.com/iarley0/animesice/commit/8490b4792946a475e3ea9e5691dc768e5076bb7d))
* **gacha:** corrigir valores de Cristais nas trocas ([3a9ace9](https://github.com/iarley0/animesice/commit/3a9ace969c71ebed10d08cc3e8c697dcd9696981))
* **gacha:** corta lag da enciclopedia em /gacha/collection ([0575f59](https://github.com/iarley0/animesice/commit/0575f597f4294f1a9fa94e391e0f410c68746e82))
* **gacha:** default roll tease mode to climb ([7e72c8c](https://github.com/iarley0/animesice/commit/7e72c8ce5f659b692eeb8f0604112dfaabad1b13))
* **gacha:** detecta plano pintado em SVG e corrige aba do perfil ([a611613](https://github.com/iarley0/animesice/commit/a61161338ba99bf12175738a6f41dd1df61d4c48))
* **gacha:** drop empty card-back overlay, tighten reveal timing ([0b69d52](https://github.com/iarley0/animesice/commit/0b69d5262d9b270554fa817a8bf825cd86881041))
* **gacha:** entrada do stage fixada em t=0 e sweep sempre montado (alvo do tween existia so com foil) ([802d759](https://github.com/iarley0/animesice/commit/802d75936f7afe0a7f7a79b309c4c07087e4bcbc))
* **gacha:** evita marcar item do hub ativo em rota filha ([1fb8f1c](https://github.com/iarley0/animesice/commit/1fb8f1c3818ada033e2605723dae85c9b739df2b))
* **gacha:** exige superadmin e motivo ao gravar config de produção ([6598370](https://github.com/iarley0/animesice/commit/6598370e48a468514401e4892100d50212e689eb))
* **gacha:** expand stone forge scene ([4882339](https://github.com/iarley0/animesice/commit/48823397516bd304fac3bb75497267e39095c8a2))
* **gacha:** explicar o piloto de destaque no admin ([f8a6595](https://github.com/iarley0/animesice/commit/f8a65959804dc86a7d831130999a183b2b19f347))
* **gacha:** falhas parciais nao apagam a colecao e ancora nav na spec ([f3cc7de](https://github.com/iarley0/animesice/commit/f3cc7de484188daa8d7e9b35d8d5f5f0726ace5a))
* **gacha:** filter MAL sets by anime title ([3493f52](https://github.com/iarley0/animesice/commit/3493f52899528e095a74bb870792b39ec86ff865))
* **gacha:** guard market listings without a seller ([1351099](https://github.com/iarley0/animesice/commit/1351099c5679d8c2b4caa1e2ecdd9faff60a8e6c))
* **gacha:** guard unauth nav fetch, scope roulette storage and add admin itemId datalist ([26dc05a](https://github.com/iarley0/animesice/commit/26dc05ab561c6631ade9f36122bb1f0551ec366f))
* **gacha:** harden ampulheta eter state and guards ([6fde453](https://github.com/iarley0/animesice/commit/6fde45302526010adf23229c03bbdd7773134c3b))
* **gacha:** harden da enciclopédia — hierarquia h3 e legibilidade das cartas faltantes ([30dcb92](https://github.com/iarley0/animesice/commit/30dcb924bfa52345b0c8da1a5322d4720222d60c))
* **gacha:** harden roll stage validation and layout recovery ([d7dd5c6](https://github.com/iarley0/animesice/commit/d7dd5c62d03c36ac36b184ff170f356637e7755b))
* **gacha:** honor imageHidden on forged trade-up card ([e628069](https://github.com/iarley0/animesice/commit/e6280690040bf4e20700c3f27397b0e42fa79bdc))
* **gacha:** impede aba travada por ?tab= legado no perfil publico ([1210aeb](https://github.com/iarley0/animesice/commit/1210aeb28e36bd7b3fbf7ae9e756879a8fe90b19))
* **gacha:** make gem craft/apply idempotent across retries ([9c86c0d](https://github.com/iarley0/animesice/commit/9c86c0d536e34e0ed8eb1d0212e29682ca0aa435))
* **gacha:** make roll tease climb rarity tiers in ascending order ([38a390d](https://github.com/iarley0/animesice/commit/38a390dd0125ed0d52292da7d10b88e7f9df4237))
* **gacha:** mantem o erro visivel ao desfazer a atualizacao otimista ([23e1f4e](https://github.com/iarley0/animesice/commit/23e1f4e9a167860e3d0a8d74b3c9753cebd399f2))
* **gacha:** mostra crystals bloqueados em trocas ([f8a40ab](https://github.com/iarley0/animesice/commit/f8a40ab6c5ea03857031d3bce4d8ba1c3c88c943))
* **gacha:** mostra erro ao carregar trocas ([22bc573](https://github.com/iarley0/animesice/commit/22bc573f4db5e1d82a5df450a3ccaefc0aa17574))
* **gacha:** open roll stage only after spin result arrives ([a82dbe3](https://github.com/iarley0/animesice/commit/a82dbe396b2d43e1eaf2aebe5114348f755bd714))
* **gacha:** overlay da moldura escapa do max-width do preflight ([462a827](https://github.com/iarley0/animesice/commit/462a827335edf1675055873af218db384039babc))
* **gacha:** polish night market layout and modal overlay ([00fe8d5](https://github.com/iarley0/animesice/commit/00fe8d5d57988bf14b03da1469cc7f9bee2e2f06))
* **gacha:** polling Pix alinha TTL do checkout e tolera falhas transitórias ([2581bcd](https://github.com/iarley0/animesice/commit/2581bcd38ea1fcdc993cf740a561efb3a1c23f32))
* **gacha:** preserve box reveal state and announcements ([ed18fac](https://github.com/iarley0/animesice/commit/ed18fac5db5ea3967e0f55d4838af698c488f2d4))
* **gacha:** preserve forge state when craft resolves ([7f9502f](https://github.com/iarley0/animesice/commit/7f9502f19a6eef520853de10967732416c05fe48))
* **gacha:** preserve pending operations across inventory routes ([4eaa19d](https://github.com/iarley0/animesice/commit/4eaa19d34e7314e8a1d4e16852b5af7045d7403d))
* **gacha:** preserve roll stage recovery states ([8ed17f3](https://github.com/iarley0/animesice/commit/8ed17f36ca50ae2272c7e0da86fa551c02ebfc50))
* **gacha:** preserve trade-up error stage ([6b6ad3a](https://github.com/iarley0/animesice/commit/6b6ad3aac928bde0f113d8a8b8de33961ff53fa6))
* **gacha:** prevent roulette spin from stalling ([db9912e](https://github.com/iarley0/animesice/commit/db9912e966c0c3ba254330044000663adc863848))
* **gacha:** profile trade gem/crystal flow and crystal imagery ([#47](https://github.com/iarley0/animesice/issues/47)) ([3133123](https://github.com/iarley0/animesice/commit/31331236af976b6ca35aa2d70532a18408e76258))
* **gacha:** rely on backfaceVisibility for the roll card flip ([d7bdb00](https://github.com/iarley0/animesice/commit/d7bdb00643a14786d91628d2c854f023b1aa81d1))
* **gacha:** remove daily card option ([1db38c7](https://github.com/iarley0/animesice/commit/1db38c74dbb9ed7e2d3d1c3e02e4ae66c777f75b))
* **gacha:** render all trade cards and raise limit to 5 per side ([7c3b59a](https://github.com/iarley0/animesice/commit/7c3b59a298804aa5e7eb154a4afe28f9b3534012))
* **gacha:** render reroll ConfirmDialog inside CardPreview dialog ([e570146](https://github.com/iarley0/animesice/commit/e570146c4e75e2cfe07e3070c3017ac6ec99995f))
* **gacha:** renderiza container do Turnstile fora do estado de loading ([f54ae22](https://github.com/iarley0/animesice/commit/f54ae22685a159869d26167255b6c4bac0b1a737))
* **gacha:** renderiza destaque do loadout, corrige link da enciclopedia e limpa contrato de cosmeticos ([8fa5b08](https://github.com/iarley0/animesice/commit/8fa5b08c0a03327bd8e67a63d8f5fc895a831375))
* **gacha:** reroll cost = card value + 15% (frontend display) ([ee0bf25](https://github.com/iarley0/animesice/commit/ee0bf2505e53f0eef2990c290016b7efe0ea9535))
* **gacha:** restore trade-up animation fidelity and reveal flow ([8dacee4](https://github.com/iarley0/animesice/commit/8dacee4038039def7255157c41b6ee75b79ed2bc))
* **gacha:** restrict card back actions to owner ([1efeaf2](https://github.com/iarley0/animesice/commit/1efeaf2110a5270b953fb6d015eff67f030ad319))
* **gacha:** retry expired crystal checkout ([b4f5971](https://github.com/iarley0/animesice/commit/b4f5971d783e7c1f0d56025bc5ac654222215df8))
* **gacha:** reveal do cristal roda mesmo com reduced-motion ([e8c3e90](https://github.com/iarley0/animesice/commit/e8c3e902ce92e95ef4f7b20f6f5cc8d266fc1e9c))
* **gacha:** safe user fallbacks in trade snapshots ([7655904](https://github.com/iarley0/animesice/commit/76559040ff6e08eaacc6811653d3e90828c98069))
* **gacha:** sequence card art and details reveal ([90959db](https://github.com/iarley0/animesice/commit/90959db379d004ad7cef8dec7b551802386aed89))
* **gacha:** show empty card back during roll animation ([117f241](https://github.com/iarley0/animesice/commit/117f241be23a9eae8bbbb2057d1ad7aa47a43165))
* **gacha:** show festival cooldown immediately ([32df479](https://github.com/iarley0/animesice/commit/32df47933c631f80ac9e0fc1f6b4ecce7d75b0a0))
* **gacha:** sincroniza aba wishlist na url e exibe falha de carga ([87e416b](https://github.com/iarley0/animesice/commit/87e416b8654bb1171ed2243384c8523ff339bb0b))
* **gacha:** sincroniza virada do offer com o fim do burst ([f510489](https://github.com/iarley0/animesice/commit/f5104898c9d4a7617149fdf33889a38040b7ad2b))
* **gacha:** stabilize roll stage action button position ([db709f0](https://github.com/iarley0/animesice/commit/db709f0eed9585ad053514b50b278f1a8f6f5482))
* **gacha:** surface reroll errors in CardPreview instead of page-level error ([7a95bc4](https://github.com/iarley0/animesice/commit/7a95bc43cb64adb6a9456d252b454f040a3426a8))
* **gacha:** sync wishlist pagination with Next history ([2505109](https://github.com/iarley0/animesice/commit/2505109b6816c940eed381daeed1f54ad82d7547))
* **gacha:** tolerate missing user in UserProfilePreview ([1070e92](https://github.com/iarley0/animesice/commit/1070e926d2d8dc87d9779e5a2669f0a8bfbf5c70))
* **gacha:** tolerate null svg in capas editor ([1477211](https://github.com/iarley0/animesice/commit/147721145fe76afee16716c39b6da0a755209818))
* **gacha:** update and isolate custom card backs ([84dcfdd](https://github.com/iarley0/animesice/commit/84dcfdd91b27b31167c823d58563efd6eb738355))
* **gacha:** update hero copy for per-rarity claim cooldown ([a6207ee](https://github.com/iarley0/animesice/commit/a6207ee54566d97926b6dc838ca53bebcc1c8187))
* **gacha:** use ASCII inventory route ([f3f9e10](https://github.com/iarley0/animesice/commit/f3f9e10cd1bfb30abe594df016ea997cfb5cd8a7))
* **gacha:** use backend dailyClaimedToday flag instead of isToday heuristic ([3e1b179](https://github.com/iarley0/animesice/commit/3e1b1797c54bed77d25804489fc78352eff6d19f))
* **gacha:** validar cada campo da config de animação isoladamente ([27b2eb2](https://github.com/iarley0/animesice/commit/27b2eb2e38038e8de037f00891ebf5ead3c6958b))
* **gacha:** volta página ao excluir a última skin da listagem ([f958d13](https://github.com/iarley0/animesice/commit/f958d13df0bc8f1ee8452446acf8447691391365))
* handle chunk loading errors with forced reload ([a987636](https://github.com/iarley0/animesice/commit/a987636139b1c2b9ed9b21a1254bff30b05d7db1))
* harden async cleanup, refs, and error paths ([fb38def](https://github.com/iarley0/animesice/commit/fb38defcc93f489308181c6875406c85ae801096))
* harden RustJX SSR fallbacks and checkout flow ([60d66ba](https://github.com/iarley0/animesice/commit/60d66bace7471f22f4bf5f7b637cff09b7c752ca))
* harden service flows and stabilize test runtime ([b33415f](https://github.com/iarley0/animesice/commit/b33415f967e92226f129e3db9f51e4c3b58cc67b))
* **harden:** WCAG AA contrast, reduced-motion fix, keyboard nav, palette consistency ([a3d2c76](https://github.com/iarley0/animesice/commit/a3d2c76aa7c52a9fd0a243f2c78d541d58411c5f))
* **hero:** adjust responsive image sizing and quality for HeroCharacter ([a621a44](https://github.com/iarley0/animesice/commit/a621a44388b27dbc2fde0a6c57ee546a06ffd40f))
* **hero:** elimina upscale 1.73x no banner AniList 1900x400 ([dae65a1](https://github.com/iarley0/animesice/commit/dae65a154aeb1fcfd1eca372954851e2fe5b0c50))
* **home:** reduce hero motion work and improve accessibility ([ae9e804](https://github.com/iarley0/animesice/commit/ae9e804f0748f12ed771dfbd523542c876587772))
* **home:** remove momento do cristal do scroll da tela ([0fc28de](https://github.com/iarley0/animesice/commit/0fc28de329cad43250a5172f50b39637421b4aa0))
* **images:** allow local pattern for anime-cover proxy route ([28476d7](https://github.com/iarley0/animesice/commit/28476d7fe1528f9d9cda366bc457494f11203db5))
* **images:** enable Next.js image optimization ([b89c19a](https://github.com/iarley0/animesice/commit/b89c19a39351e33b26552f82984c7c934597120b))
* **images:** proxy blog covers with MAL fallback ([6ed49de](https://github.com/iarley0/animesice/commit/6ed49dee7622cc1b4731bf3bf2e6062a539089c4))
* **images:** proxy episode thumbnails through anime-cover route ([d6abeba](https://github.com/iarley0/animesice/commit/d6abeba73e9674755d3e9b7594076b9a5f7c8620))
* **images:** use literal revalidate in anime-cover route ([16e8b46](https://github.com/iarley0/animesice/commit/16e8b466e881fef78c260fc9b5ca243857bbbe84))
* improve accessibility and client-side navigation ([4e3d977](https://github.com/iarley0/animesice/commit/4e3d97794dc4a2038cb668a3a6fb386231b7fca1))
* invalida cache legado de streaming ([455b8a0](https://github.com/iarley0/animesice/commit/455b8a05756402b4366af4531973d1d962aeace5))
* isolate Next assets from proxy cache overrides ([e64eb97](https://github.com/iarley0/animesice/commit/e64eb97069c3d5f103dcb4de42a42685c5c37239))
* **layout:** render inline scripts with Next Script ([32c6387](https://github.com/iarley0/animesice/commit/32c63870185ee611aaf811ad201a5184008ec623))
* **lib:** export safeImageSrc + updated api (needed for AdSense build) ([a36df9c](https://github.com/iarley0/animesice/commit/a36df9c6d9842d542fbc9e2c3569c8127476eba9))
* limita Monetag a 1 anúncio por página (popup + DOM injection) ([5ac5dae](https://github.com/iarley0/animesice/commit/5ac5dae2ed17655ff3c208cb4904b8410cf27922))
* **listings:** parsePage shared, redirect de página fora do limite e retry quando backend cai ([30cd547](https://github.com/iarley0/animesice/commit/30cd5472d223570c60005aff94a0a25c21c229b8))
* **lists:** respect profile visibility and disabled collaboration ([30ed91a](https://github.com/iarley0/animesice/commit/30ed91ab3fd37942d3b939a4abc35d1c696a04f8))
* make episode fast shell opt-in and redirect favicon ([f6ad21d](https://github.com/iarley0/animesice/commit/f6ad21d4e7f02ab4c41cba301d9f293faa260125))
* make stale chunk recovery reliable ([f4385fb](https://github.com/iarley0/animesice/commit/f4385fbb18e1784d2d4ce23b02255f05bcbe1dd6))
* **manga:** isolate seed e2e boot tests from auto-ingest network ([ed628b9](https://github.com/iarley0/animesice/commit/ed628b98be0ccadd968e3ea146c6040d2c937e4b))
* **manga:** remove external Bleach reading section ([7ade431](https://github.com/iarley0/animesice/commit/7ade431309966328225ef207267b8130aa60cc00))
* **manga:** restore saved chapter position reliably ([523183f](https://github.com/iarley0/animesice/commit/523183fddfa90409caeea3ba98c7629021c28e78))
* **manga:** retry failed boot sync immediately ([1da0b6f](https://github.com/iarley0/animesice/commit/1da0b6f2e061bab35884fd340c93715b86a949be))
* **manga:** rotate ingest and bound sync failures ([2ecad41](https://github.com/iarley0/animesice/commit/2ecad41db0f5c05873d66dd17f8555e8df0d44a3))
* **manga:** stabilize reader progress restoration ([28fd45c](https://github.com/iarley0/animesice/commit/28fd45cf4f18fc1d0b58447c3090e8648b1d9261))
* **monetag:** add NEXT_PUBLIC_ENABLE_MONETAG to Docker build ([5255f35](https://github.com/iarley0/animesice/commit/5255f35e0569f98d3585c7ce83b7a8ca8309c4ac))
* **monetag:** cooldown de 60s via sessionStorage + override de window.open ([4df7ae9](https://github.com/iarley0/animesice/commit/4df7ae9079f8093052afded3927fb7fc269af912))
* **monetag:** interceptar cliques no capture phase em vez de window.open ([4d100c7](https://github.com/iarley0/animesice/commit/4d100c7f0a41b1bc3cb2b608417c323cc3bd534f))
* **monetag:** switch vignette to zone 11871321 (n6wxm tag) ([0e3cd17](https://github.com/iarley0/animesice/commit/0e3cd17f45a30f627321d249d62947812db334e7))
* **nav:** adicionar blog ao menu principal ([c7a7abe](https://github.com/iarley0/animesice/commit/c7a7abee8564c18b6d59bfedd2360fa2c6b54af8))
* noindex para páginas de hentai ([cf5d411](https://github.com/iarley0/animesice/commit/cf5d4115d793ec1efb912b59ed9c3b61f791c97f))
* **playback:** propaga falha do refresh de stream e usa rota de usuarios no card social ([6953616](https://github.com/iarley0/animesice/commit/6953616380894fc7d3c2e2fe0d0779ed4beff175))
* **player:** detect m3u8 through proxy URLs ([e934a91](https://github.com/iarley0/animesice/commit/e934a9122c450b01eb2b03fdd176bbfb00685275))
* **player:** detect m3u8 through proxy URLs ([7b6748c](https://github.com/iarley0/animesice/commit/7b6748c82a23cef719adef6f8b5f44b20e867003))
* **player:** HLS error recovery, playsInline, preload, stable deps — resolve play on 1st load ([b989e3a](https://github.com/iarley0/animesice/commit/b989e3a75088a837c9a6f46ed226bbafffbc4a75))
* **player:** overlay poster on player area with fade-out ([7741517](https://github.com/iarley0/animesice/commit/7741517bb78c3ef0cf89df2bfab984c54bb22338))
* **player:** remove external embed support, internal proxy only ([5b1ded8](https://github.com/iarley0/animesice/commit/5b1ded827d6a1825190c0035b13d715e3200a20d))
* PR review — retry tracking, HLS fatal errors, Modal lifecycle, Tailwind hover ([2e1e595](https://github.com/iarley0/animesice/commit/2e1e59542dd82a30b530691fcb7ab4ba5055d581))
* prevent immutable caching of missing chunks ([cf77247](https://github.com/iarley0/animesice/commit/cf77247d774afe543d187d932cdd8659bd311e38))
* prevent source pages from rendering as players ([57fbb38](https://github.com/iarley0/animesice/commit/57fbb380be73d1baafd379fa89d475f5429c241a))
* prevent splash stuck on reduced-motion hydration and force video play on mobile ([389a5ef](https://github.com/iarley0/animesice/commit/389a5efd6fd2ef37ad9610ec56021610c03d1f98))
* **profile:** add unoptimized prop to cover/hero images ([879c3ca](https://github.com/iarley0/animesice/commit/879c3ca87abcc7f2941d0f753f316adb6924e392))
* **profile:** zera abas lazy na troca de perfil e skeleton na aba Cartas ([7458292](https://github.com/iarley0/animesice/commit/7458292286e8a1d6adde46c2f5e05af321c30b4f))
* **reconcile:** prefer published canonical, detect metadata conflicts, and stay idempotent ([3cc0008](https://github.com/iarley0/animesice/commit/3cc000877519703eb92ba33505a5fc075ee6069c))
* **reconcile:** refuse --apply when duplicate holds secondary Anime FKs ([f410aac](https://github.com/iarley0/animesice/commit/f410aac178c6edfa0cb3d18915288f5af082af43))
* **reconcile:** use composite userId_animeId keys for Favorite, Rating, and UserAnimeList ([94535f7](https://github.com/iarley0/animesice/commit/94535f76c4e1d0d9bb21dc808ee37b7d5dec95bc))
* **reconcile:** use PrismaPg adapter for Prisma 7 compatibility ([d36d6dc](https://github.com/iarley0/animesice/commit/d36d6dcc614e8cef9f3e2bbab0af61cbaf06695e))
* **reconciliation:** include scopeKey in P2002 recovery lookup ([bddf2b8](https://github.com/iarley0/animesice/commit/bddf2b81c5e5aaf51f15a107012928ec9e154729))
* recover unavailable episodes and same-origin assets ([efe592c](https://github.com/iarley0/animesice/commit/efe592cf3a1ba1ead7524bfb6e533b0ab34ae1b5))
* reduce polling timeout, restore reduced-motion, dedup hover prefetch ([18fff4a](https://github.com/iarley0/animesice/commit/18fff4aef163d8ad0f1786fbb5df78ca24371c8b))
* reduz limite de loading de 15s para 8s ([10b3ecc](https://github.com/iarley0/animesice/commit/10b3ecc5cee15343f38eebcd935599fe1a8d1069))
* refatora MonetagGate com defesa em 3 camadas para limitar a 1 anúncio/página ([d4ba5fa](https://github.com/iarley0/animesice/commit/d4ba5fa6da5951ed345d493498cad47f8ac2e11f))
* refine navRef type from HTMLElement to HTMLDivElement ([2130127](https://github.com/iarley0/animesice/commit/2130127f6a821522109dcb366a47a4c6d5b38663))
* remove flag sessionStorage que impedia anúncios em navegações SPA ([7e1dd77](https://github.com/iarley0/animesice/commit/7e1dd7736e8e5490b983c026aa6a3e173e260be8))
* remove Vercel-only SpeedInsights/Analytics from layout (404 in Docker deploy) ([df39fb4](https://github.com/iarley0/animesice/commit/df39fb4efe3027c4eecceefe0952301fd9d93f5a))
* resolve next lint warnings - img to Image, useEffect deps ([898a547](https://github.com/iarley0/animesice/commit/898a547faa902408a014a3a36332715aa2aa8f8e))
* restore progress bar, skeleton, and fix crystal comment ([e6d275a](https://github.com/iarley0/animesice/commit/e6d275a364977a4b67af8b312952dbadcc59df54))
* reusa jobId do SSR e alinha TTL do cache com CDN (5m) ([900b8ef](https://github.com/iarley0/animesice/commit/900b8ef076486fa6c192f510aa8d18df93ae4b82))
* reusa jobId do SSR e alinha TTL do cache com CDN (5m) ([b542b08](https://github.com/iarley0/animesice/commit/b542b0883c9a247a1c23a00cc33d034f6b8e5727))
* review PR [#8](https://github.com/iarley0/animesice/issues/8) - remove new Function in tests, bound seenPages, drop empty other metadata ([9ae8c74](https://github.com/iarley0/animesice/commit/9ae8c744c15baf952d5adb8b17bfdf30b8fc59b3))
* **roll:** render fx overlay behind card and tint accent only after reveal ([6679fe7](https://github.com/iarley0/animesice/commit/6679fe77e31278871090b9b2cf3ad3e524bc3740))
* **roll:** set card art opacity instantly on reveal ([b4ddadc](https://github.com/iarley0/animesice/commit/b4ddadc2c1cd9495049bccaeeb1e0ecd81c3b869))
* **room:** load history after joining room ([d44ff49](https://github.com/iarley0/animesice/commit/d44ff4930bd3036397af5c370d7ab8afd7b89d6a))
* **room:** wait for auth before handling room join ([7ac76f7](https://github.com/iarley0/animesice/commit/7ac76f73e9eb3682fd8c62391f4559e37d5937b5))
* **schedule-sync:** pass explicit scopeKey to queueReview ([ea17599](https://github.com/iarley0/animesice/commit/ea1759999aba1a3e3c214294b64a5e6f83d764c3))
* **scrape:** prevent OOM crashes in scraper runtime ([a9013a2](https://github.com/iarley0/animesice/commit/a9013a2d10b211f8992ca40de4fb734404c6be72))
* **security:** bump Next.js 15.1.7 → 15.5.22 ([df663ac](https://github.com/iarley0/animesice/commit/df663ac716664009c752a8d55658d4af1f642eea))
* **security:** corrige 3 vulnerabilidades criticas ([1d23011](https://github.com/iarley0/animesice/commit/1d23011b07c1709d60c1863273518d5d59cc8861))
* **seo:** canonical de episodio para pagina do anime e noindex em /buscar ([4b6153a](https://github.com/iarley0/animesice/commit/4b6153a32952c4574c5aa9e6aab735c9a4d017c6))
* **seo:** remove orphaned monetag metadata ([e81a729](https://github.com/iarley0/animesice/commit/e81a729927f3fd82fb7cb68b40c2efd7fcb43721))
* **seo:** remove redirects to hentaisice.com and clean up hentai routing ([23eb5f6](https://github.com/iarley0/animesice/commit/23eb5f6ae672ddb5e75e42ddc97f20b8d69c4575))
* **seo:** unify canonical hosts on www ([ceea7d8](https://github.com/iarley0/animesice/commit/ceea7d8d75ab1e31cb866f54647d3e211959ac78))
* stabilize hero and first episode playback ([e0626c7](https://github.com/iarley0/animesice/commit/e0626c7f739a7ddeeee7aaa2c113c26e634be958))
* **stream:** handle 404 on extraction job polling ([47cc9e3](https://github.com/iarley0/animesice/commit/47cc9e3d23ed84d7fc64b9cb10a36be275d26a18))
* **streaming:** align _sourceCache get/set on src:v2 keys ([728f8e9](https://github.com/iarley0/animesice/commit/728f8e96518ab349c25eefa1e766f9c534e962f1))
* **streaming:** enforce episode URL identity parity across TS and Rust ([3edcadd](https://github.com/iarley0/animesice/commit/3edcadd451913643db3a9b926b71fe2c5b5b71c6))
* **stream:** stop blocking on exhausted extraction jobs ([da9d673](https://github.com/iarley0/animesice/commit/da9d673f7b2d48598fd3ee0b121d9befd6c06d8f))
* **stream:** stop blocking on exhausted extraction jobs ([afc2d8e](https://github.com/iarley0/animesice/commit/afc2d8e96a0a65526aac1bcb822d684816e6deec))
* **trade-up:** clear rejected request promise and unify three.js typings ([9fc108d](https://github.com/iarley0/animesice/commit/9fc108d88acd39290092e117af6481633ee762cb))
* **typeset:** blog prose, type token alignment, mobile label legibility ([f60baeb](https://github.com/iarley0/animesice/commit/f60baebeb66d8f20f1ba5e18c5ca690796947ce8))
* **ui:** corrige touch targets, acessibilidade, clipping e estados interativos ([4b97ce2](https://github.com/iarley0/animesice/commit/4b97ce24575b71b786396cb5f1eb71c94505f09e))
* use centralized formatDate/formatDateTime helpers ([be42b51](https://github.com/iarley0/animesice/commit/be42b51b7656440ac8cc8b5728703ed474cf5b6b))
* use max revalidation for tags and Link in global error ([fb07ce3](https://github.com/iarley0/animesice/commit/fb07ce34be90898435fbae795c993ec660d0b60e))
* use metadata.other for Bing verification tag ([5d20796](https://github.com/iarley0/animesice/commit/5d207969c8498b764aed74d6a5a0d60181b475a2))
* **user:** return 413 for oversized media uploads ([7a595f2](https://github.com/iarley0/animesice/commit/7a595f2ae308558f6a4570370a78d4c8cb802202))
* **users:** omit discord identifiers from public profile ([a7e7d40](https://github.com/iarley0/animesice/commit/a7e7d40d609bef57628657172a75d95f02ce3379))
* **watch-party:** overlay de controles custom, sync YouTube e correções de build ([0aef71f](https://github.com/iarley0/animesice/commit/0aef71f203bb8faeac7fc9332faf856da7803ce3))
* **watch-party:** permitir tela cheia para convidados e bloquear play/pause ([baf6d5d](https://github.com/iarley0/animesice/commit/baf6d5db8349ab0d97cf8d952e06d9100c86e703))
* **watch-party:** sincroniza player e preserva scroll do chat ([744675a](https://github.com/iarley0/animesice/commit/744675a54ade4662a26379dffc197211e5231bf3))
* **watch:** refresh stale cached source once on playback error/timeout ([13db1cc](https://github.com/iarley0/animesice/commit/13db1cc87367eacf37bd55e860821486930b8828))
* **watch:** stabilize playback resume and progress tracking ([1c7ca69](https://github.com/iarley0/animesice/commit/1c7ca69ed55168d8ff8095c6ab88ede020594c15))
* **watchtower:** add ResolveLocalReconciliationDto and respect APPROVED reviews ([3a4c864](https://github.com/iarley0/animesice/commit/3a4c864582a26de4bedd344b6c996eaac18cb6bc))
* **watchtower:** align job stats types and source key ([2249bfd](https://github.com/iarley0/animesice/commit/2249bfd276fd5e4e983422f64b1b7b55d079abc7))
* **watchtower:** avoid undefined feedback on anime release check ([9098c24](https://github.com/iarley0/animesice/commit/9098c248b510df3469312d1bddc5c9d7aebd8af4))
* **watchtower:** harden reconciliation conflicts, dry-run, DTO validation, and accented pt-BR admin search ([40c1c0d](https://github.com/iarley0/animesice/commit/40c1c0dbe3bf81bdc14c7c93069577adb9572a16))
* **watchtower:** harden season reconciliation approval flow ([bee3668](https://github.com/iarley0/animesice/commit/bee36688fb3ab26971a3a0ccdc8d8a3f1e7c146e))
* **watchtower:** queue discovery and repair manual admin operations ([57e0618](https://github.com/iarley0/animesice/commit/57e0618a5e791db7b5351f1ed58df748962a639d))
* **watchtower:** usa numeric na média de latência para evitar overflow int4 ([d97c731](https://github.com/iarley0/animesice/commit/d97c731d7462b072d9e22099c84868c5d4151ba9))
* **web:** /admin/auditoria falhava silenciosamente ([76348ab](https://github.com/iarley0/animesice/commit/76348ab069736a4f6eda9dc93538eb170c483868))
* **web:** /admin/watchtower crashaba com 'toLocaleString on undefined' ([b106ab1](https://github.com/iarley0/animesice/commit/b106ab124449ca8fc2f9dec8f3879d0d01eaba19))
* **web:** 404 em português e com ano automático ([028475c](https://github.com/iarley0/animesice/commit/028475cfe7c0431ab6438902fae0896eb9efc43c))
* **web:** 500 no /buscar ao filtrar (q duplicado -> searchParams array) ([7e23a12](https://github.com/iarley0/animesice/commit/7e23a12dc25a5e4a93e5ffb791a12ee2e2293173))
* **web:** 500 no /buscar ao filtrar (q duplicado -> searchParams array) ([9d9aac8](https://github.com/iarley0/animesice/commit/9d9aac8a6cc7f46656feadf0ec526957eddc9f3c))
* **web:** AdBlockNotice exige dupla evidência contra falsos positivos ([82d1832](https://github.com/iarley0/animesice/commit/82d1832c2833d18b490fceeafe64fad135ca7ed3))
* **web:** add force-dynamic to all server pages, fix 404 on anime detail ([817cd57](https://github.com/iarley0/animesice/commit/817cd57a675157e23f7bb22e208c7db57e013d3e))
* **web:** add force-dynamic to all server pages, fix 404 on anime detail ([4485a97](https://github.com/iarley0/animesice/commit/4485a97ac74d3f82859d557b351e6944b3e21e63))
* **web:** add INTERNAL_API_URL env + timeout for Vercel server-side fetch ([e6e2026](https://github.com/iarley0/animesice/commit/e6e2026af3a104aed407065c0615ced94e7b52d2))
* **web:** add INTERNAL_API_URL env + timeout for Vercel server-side fetch ([6f906b8](https://github.com/iarley0/animesice/commit/6f906b8a8fdd0a0cddeaba8bd3200f1d720642c9))
* **web:** add Turnstile captcha to register page ([1bfd1d4](https://github.com/iarley0/animesice/commit/1bfd1d4acc956207ab27316af46722b04081ec2c))
* **web:** add Turnstile captcha to register page ([ba0373a](https://github.com/iarley0/animesice/commit/ba0373a196830241594c327cd83b2eb14d4b9f30))
* **web:** adiciona canonical nas paginas de genero/listagem paginadas ([32cf8a8](https://github.com/iarley0/animesice/commit/32cf8a8979fdaec324247d4ca9d9cdb9302309e8))
* **web:** adjust smooth-scroll helper and auth context state handling ([a0f381f](https://github.com/iarley0/animesice/commit/a0f381fd1757c7cbf76e8a7b38b89ef1dfb2efa7))
* **web:** allow supabase host in next/image remotePatterns ([56fdff6](https://github.com/iarley0/animesice/commit/56fdff646e3e54a00dd281149e45f707f1405811))
* **web:** allow supabase host in next/image remotePatterns ([acea48a](https://github.com/iarley0/animesice/commit/acea48a58184202ddefc07ef96afbbeca2069b41))
* **web:** allow wss:// in CSP connect-src for Socket.IO watch party ([1ea1c7e](https://github.com/iarley0/animesice/commit/1ea1c7e222cbe2c62fa16e71ea476f058564fb4a))
* **web:** allow wss:// in CSP connect-src for Socket.IO watch party ([e4e179d](https://github.com/iarley0/animesice/commit/e4e179d69dffd8fcc37c646c16634735dcefdc58))
* **web:** avatar usa alt decorativo vazio de forma consistente ([f57cceb](https://github.com/iarley0/animesice/commit/f57cceb3b033f3307860b8449c3c477e410081eb))
* **web:** campo de busca móvel acima do backdrop e clicável ([c490958](https://github.com/iarley0/animesice/commit/c49095879d0f86f78b132a635a8ec7b84be0d49a))
* **web:** corrige seletor de ano do calendário ([9b9f50a](https://github.com/iarley0/animesice/commit/9b9f50ada8a7c180b1800cad020d2fa3b55bc1e1))
* **web:** deterministic mote values for CrystalMotion SSR hydration ([78548f7](https://github.com/iarley0/animesice/commit/78548f7394ac08913f317a73a9bd6403223e5d6c))
* **web:** dropdown de notificações aparecia atrás do hero banner ([5a2acd8](https://github.com/iarley0/animesice/commit/5a2acd83208295d19ce64ed91b588310c257f3e5))
* **web:** estabiliza suite e2e (splash, monetag, adblock) e prefetch da paginação ([9e05d24](https://github.com/iarley0/animesice/commit/9e05d2413055a48b41675655da07717d7ababe4c))
* **web:** feed Seguindo buscava scope=global por race condition ([8fddb1c](https://github.com/iarley0/animesice/commit/8fddb1ce780aca02785e260ff2f29d9fbd66b9ed))
* **web:** force home page dynamic (SSR) to prevent empty SSG cache ([c1587a2](https://github.com/iarley0/animesice/commit/c1587a2497dc4b10d17f4bd1e1849955712c86a4))
* **web:** force home page dynamic (SSR) to prevent empty SSG cache ([67cbf09](https://github.com/iarley0/animesice/commit/67cbf092b915fd268509f84eb53af03599a95b3d))
* **web:** hidratação do cristal, splash no mobile e alta resolução das imagens ([d25908c](https://github.com/iarley0/animesice/commit/d25908c22b2ee202d31a5cc194f0f7f12a7663c5))
* **web:** imagens direto dos CDNs sem otimizador da Vercel (402 cota) ([1b81de7](https://github.com/iarley0/animesice/commit/1b81de7e6f879c8f4ec2de0f2d550551a972d956))
* **web:** impedir splash de travar cliques em novos usuarios ([a68c5b0](https://github.com/iarley0/animesice/commit/a68c5b006dafeea2fc3aeb0de3f896293e41e002))
* **web:** layout da home com 'ReferenceError: ScrollTrigger is not defined' ([94b40a0](https://github.com/iarley0/animesice/commit/94b40a0260f03192cf86551feda625582d5dcbc3))
* **web:** limitar parallax do hero para não gerar espaço vazio na borda ([06bb238](https://github.com/iarley0/animesice/commit/06bb238f7afd9eb00d47da59c6406e12d303373e))
* **web:** menu mobile fechava sozinho no iOS (ghost click no backdrop) ([29fd94e](https://github.com/iarley0/animesice/commit/29fd94eb77ee39fcf2c94cd407dc3724609129ff))
* **web:** menu mobile nao fechava logo depois de abrir — fechava apenas em troca real de rota ([5756a51](https://github.com/iarley0/animesice/commit/5756a51d34a6a58c7ffb155f80c51ffbae3416d8))
* **web:** monetag nunca carregava — env opt-in nunca configurada em prod ([074c73e](https://github.com/iarley0/animesice/commit/074c73e0d9161e92d9449175e830a383d6437773))
* **web:** normalize async params in perfil page and use renamed CommentRow ([ba75ec7](https://github.com/iarley0/animesice/commit/ba75ec70e3307e50a3876eed42b69138ed2717a0))
* **web:** normalize async params in perfil page and use renamed CommentRow ([34177f4](https://github.com/iarley0/animesice/commit/34177f4f56fd4229769368e651543fc5a00c810b))
* **web:** paginação do /buscar preserva a busca e filtros entre páginas ([b90a7e2](https://github.com/iarley0/animesice/commit/b90a7e2634ac5d883fd52d3905dcd0dd7d22345c))
* **web:** read reduced-motion preference only on the client ([e06bbeb](https://github.com/iarley0/animesice/commit/e06bbeb81759f8e0fbe75d9a738c7738d41c248f))
* **web:** redireciona conteúdo Hentai para hentais.animesice.app ([debdf98](https://github.com/iarley0/animesice/commit/debdf98ccb1a390dd98b263d2915d93832322c3e))
* **web:** redireciona conteúdo Hentai para hentaisice.com ([837f455](https://github.com/iarley0/animesice/commit/837f455fe310ebe5648e38f055d4ee323ff464d8))
* **web:** remove async/defer from Turnstile script tag ([090b6b5](https://github.com/iarley0/animesice/commit/090b6b58fb829f3d557b82ac622ba6742c367459))
* **web:** remove async/defer from Turnstile script tag ([0383252](https://github.com/iarley0/animesice/commit/0383252831e7b21f3aeebedb68f706541b136a7f))
* **web:** remove auto-login after register, add email verification page ([9efdbfa](https://github.com/iarley0/animesice/commit/9efdbfadecb9b1f801b75ce7de2750f62337fd23))
* **web:** remove auto-login after register, add email verification page ([7662ad0](https://github.com/iarley0/animesice/commit/7662ad00e960814cf4100f757631b43c0cf585f5))
* **web:** remove badge estático 'Sinal da madrugada' do header ([bf3558e](https://github.com/iarley0/animesice/commit/bf3558e50a473451ed8b19321a121da6929b2ec6))
* **web:** remove insecure role-cookie auth gate from middleware.ts ([26e70c2](https://github.com/iarley0/animesice/commit/26e70c28030c9ff542f1968e105638674f75be9c))
* **web:** remove insecure role-cookie auth gate from middleware.ts ([d4ddc9f](https://github.com/iarley0/animesice/commit/d4ddc9ff924c7abea08765f811adac76a35c89ac))
* **web:** replace next revalidate with cache:no-store in serverFetchJson ([9226cfe](https://github.com/iarley0/animesice/commit/9226cfe017e507690900d9f2c9445901fafceb29))
* **web:** replace next revalidate with cache:no-store in serverFetchJson ([63c2118](https://github.com/iarley0/animesice/commit/63c2118b05e20219de43995d02f38e3061172354))
* **web:** restaura scripts bloqueados pela CSP ([9934769](https://github.com/iarley0/animesice/commit/993476964f8027e944722152c583ff13eabd2d99))
* **web:** restore original serverFetchJson — retry/timeout broke Vercel SSR ([3f75154](https://github.com/iarley0/animesice/commit/3f751542d8e6890d967efe6b7b568bd84a384d35))
* **web:** restore original serverFetchJson — retry/timeout broke Vercel SSR ([fb0d7a0](https://github.com/iarley0/animesice/commit/fb0d7a0634374ed8e3d4941a5ae7d2a5487e8b97))
* **web:** SEO canonical www, ISR cache em episódios, 404 real em gêneros, remove link Jikan do footer ([d351933](https://github.com/iarley0/animesice/commit/d351933c5490193b0d5c71ede385a48585107827))
* **web:** serve remote anime images without /_next/image optimization ([a62f6a9](https://github.com/iarley0/animesice/commit/a62f6a95a7535aa8b444b9c7f16f5bc1026c5910))
* **web:** set turnstile script async=false to silence ready() warning ([1372258](https://github.com/iarley0/animesice/commit/13722587561fc34d5ff69b0a497107846f999211))
* **web:** set turnstile script async=false to silence ready() warning ([9fa63d4](https://github.com/iarley0/animesice/commit/9fa63d4abbd0d1ce8410c8a097adb6489e140776))
* **web:** splash do cristal mais longo sem hint de toque ([d326f22](https://github.com/iarley0/animesice/commit/d326f22c449cb73e277add679ce946c73aaac89a))
* **web:** splash não intercepta cliques (pointer-events-none) ([22608fb](https://github.com/iarley0/animesice/commit/22608fb02f876bb7f55bb28d8439341002d34c1f))
* **web:** surface comment/reply errors, sync like count, rename CommentItem to CommentRow ([b8c6b85](https://github.com/iarley0/animesice/commit/b8c6b85f78f8d05f65cac967034b52999e7fa0e4))
* **web:** surface comment/reply errors, sync like count, rename CommentItem to CommentRow ([69673a4](https://github.com/iarley0/animesice/commit/69673a46997cb93535d3c08f0ff77146facc3ea6))
* **web:** tipar MotionValues explicitamente no hero parallax ([efbca03](https://github.com/iarley0/animesice/commit/efbca03f86c47a8cd4d2691d4112a3a1bfabba2b))
* **web:** upgradeiano imagens WordPress do hero p/ resolução original ([9333bc1](https://github.com/iarley0/animesice/commit/9333bc1c197f75236024e2b0e1c9e0875241a18d))
* **web:** use cache:no-store instead of revalidate to prevent stale 404 cache ([f6932a5](https://github.com/iarley0/animesice/commit/f6932a5fb4bc46c070597f7cd5ba0d6fcdf36b49))
* **web:** use cache:no-store instead of revalidate to prevent stale 404 cache ([90ac2d6](https://github.com/iarley0/animesice/commit/90ac2d67be6699d3298ecbcbb3a7652295270778))
* **web:** use production API URL fallback and allow meusanimes.blog images ([ad712e1](https://github.com/iarley0/animesice/commit/ad712e1746d909745412622948180a62a9e88c11))
* **web:** use production API URL fallback and allow meusanimes.blog images ([f16a55c](https://github.com/iarley0/animesice/commit/f16a55c996625b0d9f2d41978298f097702f0159))
* **web:** use Turnstile onload callback instead of async/defer ([81384c2](https://github.com/iarley0/animesice/commit/81384c2cb97a1848005be03452bea71ed1cdd829))
* **web:** use Turnstile onload callback instead of async/defer ([1e1aba8](https://github.com/iarley0/animesice/commit/1e1aba83ec36f02b5f0d803c67ec347310b731e9))
* **web:** use() async params, abort stale requests, guard source races in watch page ([bac88ae](https://github.com/iarley0/animesice/commit/bac88aecee2ba7d0be1d474523789014a1b1c281))
* **web:** use() async params, abort stale requests, guard source races in watch page ([0da796f](https://github.com/iarley0/animesice/commit/0da796f3f7a778895455f6c9b1cc610a50046380))
* **web:** vinheta nao cobre mais dropdown de categorias e modal ([3026c77](https://github.com/iarley0/animesice/commit/3026c77c06887f9be12d90af26f539db8a4651fb))
* **workflows:** correct git log path in backend-release workflow ([85f03e2](https://github.com/iarley0/animesice/commit/85f03e219977df3cacf2be72d906ae2755df59f9))


### Features

* **account:** manage sessions, notification preferences and personal requests ([741f772](https://github.com/iarley0/animesice/commit/741f7721a5f704de2ffe4000e1893074cafb0602))
* add brand assets ([7e1205e](https://github.com/iarley0/animesice/commit/7e1205e69f2bd7738e7a719779516b41e5619eb6))
* add crystal codes system ([5f975ea](https://github.com/iarley0/animesice/commit/5f975ea57e5273cd20dfe1417e0128267c89b150))
* add giro reset mechanic ([7cbb1d6](https://github.com/iarley0/animesice/commit/7cbb1d6362b88b73f78e69fc8a3a0137fbc7a458))
* add ko-fi link for supporters ([a82adaf](https://github.com/iarley0/animesice/commit/a82adaf61f97b2bc876a95c78050498b63090295))
* add ko-fi link for supporters ([cc8b08c](https://github.com/iarley0/animesice/commit/cc8b08ca5e9c371ac2c8164943a88495de740717))
* add new common components: SectionLabel and ThirdPartyScripts ([e2c0b6f](https://github.com/iarley0/animesice/commit/e2c0b6f56c24023b7ccf47be1c43a6d0283f70c3))
* add new common components: SectionLabel and ThirdPartyScripts ([bda59a9](https://github.com/iarley0/animesice/commit/bda59a91ed11d0c793df10fea2912dd99dd6f463))
* add showListAction prop and improve UI components ([dcc2c07](https://github.com/iarley0/animesice/commit/dcc2c07e7d79e6e383e8d093d0e821787c57c56f))
* add soft adblock wall ([d870be4](https://github.com/iarley0/animesice/commit/d870be453779eb172463f6ef9aae8d0a41f6f3d5))
* add temporary service stability notice ([ca9d74a](https://github.com/iarley0/animesice/commit/ca9d74a54f8b103f78f2b348be869b861e708cf3))
* add watch-history deletion UI with two-step confirmation ([a97bfa4](https://github.com/iarley0/animesice/commit/a97bfa483059f0ad046530a6584c4683e8a1ef35))
* adiciona service worker de push ads na raiz do site ([63681a3](https://github.com/iarley0/animesice/commit/63681a3a0f0fdfa9085463ee4c6ab542104318bb))
* adiciona service worker de push ads na raiz do site ([10f2f98](https://github.com/iarley0/animesice/commit/10f2f988e0a0d360f7dd4915b05ade2da56784a9))
* **admin-gacha:** add CosmeticAuthoringEditor and CosmeticsSubNav components ([06e994a](https://github.com/iarley0/animesice/commit/06e994a55ebbfa479ff1273392721bff5c860664))
* **admin-gacha:** hub de cosméticos com sub-rotas por tipo ([2d6083f](https://github.com/iarley0/animesice/commit/2d6083fc6f5ed90dce8fa7702c7b70a11e5f24c9))
* **admin-gacha:** painel de concedes com qualidade, foil e sorteio ([d5d5f8b](https://github.com/iarley0/animesice/commit/d5d5f8b5aa7dcd939034affd775ae0de0d1d9bde))
* **admin-ui:** add minimal reconciliations page for local-candidate review ([2d791b7](https://github.com/iarley0/animesice/commit/2d791b7417af2f5b9cd389d0a406c813c21f2f6f))
* **admin/gacha:** add grant card search and confirm dialog ([f4ec43b](https://github.com/iarley0/animesice/commit/f4ec43bc3247f2d4e26a22e44b0818426fee4e8e))
* **admin:** add live image previews in edit and external-works forms ([e10dc98](https://github.com/iarley0/animesice/commit/e10dc9882cd7bd64fdefba13721cf22b697f1336))
* **admin:** add notification center for player communication ([7caf5d2](https://github.com/iarley0/animesice/commit/7caf5d2abd540702b19f196a977bfc921398875e))
* **admin:** add obra externa para gacha sem catalogo ([553b065](https://github.com/iarley0/animesice/commit/553b065b25baca221a3edbbb2cc4a6a971a230c9))
* **admin:** add user detail, genres, audit, watchtower pages and anime list button ([a2e843f](https://github.com/iarley0/animesice/commit/a2e843f65fdd734cdca2b59e5d61d264f6a024a5))
* **admin:** add user detail, genres, audit, watchtower pages and anime list button ([a00ff62](https://github.com/iarley0/animesice/commit/a00ff628bf62e6c70e2a4bdf83dc629857aa2170))
* **admin:** áudio derivado do título e status padronizado (FINALIZADO/EM_BREVE/PAUSADO) ([365d7de](https://github.com/iarley0/animesice/commit/365d7de3d8b0f2aa1f08e632f44ecdb66cd29f4d))
* **admin:** cms de generos, seasons por episodio, revalidate e aba de mutacoes ([08c0fb4](https://github.com/iarley0/animesice/commit/08c0fb4c09cb99d7d2ea0271911a4a534f80da2a))
* **admin:** modularize admin pages and expand management api ([a859e7d](https://github.com/iarley0/animesice/commit/a859e7dd931faa33479da602b59abc417f8f7c82))
* **admin:** modularize admin pages and expand management api ([7ea31a8](https://github.com/iarley0/animesice/commit/7ea31a80f0f19e0b885166fe127eebd7999f3847))
* **admin:** overhaul gacha admin with sets, bulk actions, and dialogs ([08d101c](https://github.com/iarley0/animesice/commit/08d101cde50ef69adda28731bfca6b9077a00c0b))
* **admin:** pagina de gerenciamento do gacha (pool, cartas de usuario, reset de roll) ([6552dd6](https://github.com/iarley0/animesice/commit/6552dd6415bae10474b1799ee043b4e6a18bb8f0))
* **admin:** polish admin modals and shared UI ([2be0061](https://github.com/iarley0/animesice/commit/2be006137a9ebd03a6b637e010427bcfe0297ec4))
* **admin:** redesign admin + create anime + create episode + delete ([d425ace](https://github.com/iarley0/animesice/commit/d425ace2772c0a65ed4f6898cfb7a4a3712dc42e))
* **admin:** role gate, admin/edit and redesigned admin pages ([98354d2](https://github.com/iarley0/animesice/commit/98354d283e16aef242c00d5781e70a76d9e9a92b))
* **ads:** add Exoclick popunder script ([8d4934a](https://github.com/iarley0/animesice/commit/8d4934ac7ad62fb3a14b35e9fdebc766b7eec0b7))
* **ads:** add Monetag MultiTag script to head ([29bb8a1](https://github.com/iarley0/animesice/commit/29bb8a113e5be324a409152abf22d0f68227072c))
* **ads:** add Monetag verification meta tag and service worker ([16b427a](https://github.com/iarley0/animesice/commit/16b427a52190a03584e3314fd7472fba873aef5a))
* **ads:** integrate Google AdSense (ca-pub-2885915887212760) ([2a2f323](https://github.com/iarley0/animesice/commit/2a2f32380b2b08acf77b2b3457efa4c80bacb641))
* **ads:** reativa Google AdSense com slots por ad unit ([e8bdf3a](https://github.com/iarley0/animesice/commit/e8bdf3a46ee5a177ace13bd918345b80acd2ce6c))
* **ads:** remove Monetag entirely ([74b558e](https://github.com/iarley0/animesice/commit/74b558e9a9f235a687d46640cba3a2ea9a8382f7))
* **ads:** sinal de patrocinador nas paginas de anime e watch ([df85942](https://github.com/iarley0/animesice/commit/df8594228567533bc3cff7bca6788f686e67d8cb))
* **ads:** switch provider to Monetag ([dff9175](https://github.com/iarley0/animesice/commit/dff9175acb61632bf135944f2c64cf01ad964e5d))
* **anime-search:** integrate pinned catalog index ([0667409](https://github.com/iarley0/animesice/commit/066740971cdbfa27f905d2b1b1ba8e4641d733d5))
* **anime:** add rating, favorite, related list and comments to detail page ([35927aa](https://github.com/iarley0/animesice/commit/35927aaf9d187697c40487afec258d755f032a21))
* **animes:** adiciona pagina indice do catalogo (/animes) ([0d875f3](https://github.com/iarley0/animesice/commit/0d875f3103e1a49f90f37b59aff6072b50ed8a15))
* **anime:** support en and manual pt-BR locale aliases across API, search, and frontend ([1c805b3](https://github.com/iarley0/animesice/commit/1c805b3d156fbf7ff65f82f5e096ec2aebc68729))
* **api:** add comments, ratings, favorites, history, notification and profile endpoints ([326b17f](https://github.com/iarley0/animesice/commit/326b17f2547f83d63e408f3def1d477a0a826de2))
* **api:** streamSource, auth management, admin delete endpoints ([d723439](https://github.com/iarley0/animesice/commit/d72343938ba5dcc4c524c17c53c39409605e8e4a))
* async extraction support, episode prefetch on hover ([7cc23a4](https://github.com/iarley0/animesice/commit/7cc23a4269f49ff4146128df63c7974e10e9d7d5))
* **auth:** bind JWT access to revocable refresh families ([d397e8a](https://github.com/iarley0/animesice/commit/d397e8ae55deeb0c2c8727202c71227b1cef5f4e))
* **auth:** userName + avatar UI em todo o site ([056d5d2](https://github.com/iarley0/animesice/commit/056d5d2986f2f0cb2238a7b1f976ca4099664db0))
* **auth:** userName + avatar UI em todo o site ([457e840](https://github.com/iarley0/animesice/commit/457e84078ef96acfd4c48cfd45c62723eb1d595d))
* **blog:** integra CMS ao painel e paginas publicas ([afc22a2](https://github.com/iarley0/animesice/commit/afc22a258f652ef38ddbb432dba2d335e59e4dfb))
* **calendario:** usar calendário MyAnimeList com links externos ([0cbd01d](https://github.com/iarley0/animesice/commit/0cbd01d824bfe090b52c07b3689bcd7253a2cab8))
* canonical migra para o dominio apex animesice.app ([297275d](https://github.com/iarley0/animesice/commit/297275d913307c9cdfa9b75a35da65d65aeb9fba))
* canonical migra para o dominio apex animesice.app ([9ac8130](https://github.com/iarley0/animesice/commit/9ac8130ac4d5cdb04cd495ca298ff6fda3a7ab49))
* **common:** add Discord community link to footer, header, and site nav ([df30008](https://github.com/iarley0/animesice/commit/df3000899d4d9d103eef707bd88db11726417a13))
* **common:** add DiscordIcon component with invite URL ([e60477f](https://github.com/iarley0/animesice/commit/e60477f21c2993a215775e37924490cf5fba9bff))
* **community:** add EpisodeView pruning, episodeCount, and persisted RoomBan ([9877070](https://github.com/iarley0/animesice/commit/98770705607c2d67032f070f80c849ea07255d1c))
* **community:** award seasonal XP and expose public profile activity ([6e5419e](https://github.com/iarley0/animesice/commit/6e5419e95469062e35f1381e43853debe6449091))
* **components:** Header + Wordmark — autoral branding ([091c465](https://github.com/iarley0/animesice/commit/091c465736b12c1494f0ebce70d5fd6e3f2716e6))
* **components:** redesign cards, nav, footer, auth buttons ([5903dc4](https://github.com/iarley0/animesice/commit/5903dc438950214ab0f22376cae2a8eb4cba34e8))
* comunidade, perfil social e motion (React Bits) no tema ([c5807d9](https://github.com/iarley0/animesice/commit/c5807d97b61ff8375d688acb03762ca4dc656ffd))
* comunidade, perfil social e motion (React Bits) no tema ([93b7b8c](https://github.com/iarley0/animesice/commit/93b7b8c6f4fd6631f1ae4522d5f2ee3cdf556668))
* deploy frontend em Docker na VPS (standalone + docker-build) ([5680942](https://github.com/iarley0/animesice/commit/5680942a83a99a30309d1f605581699a79815349))
* deploy frontend em Docker na VPS (standalone + docker-build) ([70f96a3](https://github.com/iarley0/animesice/commit/70f96a385d0792c0418de37d8fdf80513d96b1ba))
* **design:** design system autoral — tokens, fonts, base styles ([d1dd72d](https://github.com/iarley0/animesice/commit/d1dd72d951e540f22dd9cb205a2af8b29b8d51f9))
* **discovery:** connect surprise, trends and public watch party lobby ([c0ba9ce](https://github.com/iarley0/animesice/commit/c0ba9ce6b1c945ed5b1b292a14017a4c35762ff7))
* **discovery:** filter random titles, measure trends and coordinate watch rooms ([bac7a71](https://github.com/iarley0/animesice/commit/bac7a719f8121596257a0e173faf71d550aee2de))
* **donations:** add donations system with LivePix webhook ([7ff2d3c](https://github.com/iarley0/animesice/commit/7ff2d3c31949d140f55ddbd9c5d9577ce8d9826c))
* exibir donos de carta na enciclopédia e inspecionar cartas do mercado ([a27c691](https://github.com/iarley0/animesice/commit/a27c69191b5fc93c66ddee1ed3fec8901e004e63))
* fast shell para episodio — desacopla stream do HTML inicial ([2ccc4bf](https://github.com/iarley0/animesice/commit/2ccc4bfcab6c1942d3e394cbe1e80d9537943e1e))
* frontend updates - header auth visibility, banner mobile sizing, CSS optimizations ([a788b64](https://github.com/iarley0/animesice/commit/a788b64e9ac814f9f93de69f760c532530c6d198))
* **frontend:** add MAL link to anime detail page ([59ae7cc](https://github.com/iarley0/animesice/commit/59ae7cc9c4ecf7bbe8325ea0e5ba57f4300daae3))
* full CRUD for crystal codes admin page ([540b5e0](https://github.com/iarley0/animesice/commit/540b5e04899d39805761e755af23ffb564cfb23d))
* **gacha/mercado:** UI/UX improvements — larger artwork, full details, purchase confirmation, BRT countdown ([2e67a21](https://github.com/iarley0/animesice/commit/2e67a215bae5ba8613ebfd76e2295f2ed00160bc))
* **gacha:** 5 giros/hora com preview, claim 1/12h e bypass Pix ([bdadb7d](https://github.com/iarley0/animesice/commit/bdadb7d75fdee5841326d8af6689cdfddc209a78))
* **gacha:** abre recompensa em dialog BoxReveal com animação da caixa ([b386729](https://github.com/iarley0/animesice/commit/b3867295ca0b55f7367c46ad7e5c36e36a1b322f))
* **gacha:** aceita config da animação colada em JSON ([207d03e](https://github.com/iarley0/animesice/commit/207d03ee393503a713ee781041cde52d9b762f1f))
* **gacha:** adapt frontend to Crystais currency system ([ea65089](https://github.com/iarley0/animesice/commit/ea65089f14ed38cfc05c93052eb95b686a5786bc))
* **gacha:** add admin card publication controls and anime selection ([878303e](https://github.com/iarley0/animesice/commit/878303e9c1ddf490411cb9fc1c35b22615abeac0))
* **gacha:** add admin value controls and hidden card presentation ([74a5c92](https://github.com/iarley0/animesice/commit/74a5c929fca57c899e235c4bde31b59764ade450))
* **gacha:** add Ampulheta do Éter UI, inventory and artwork ([f962c3a](https://github.com/iarley0/animesice/commit/f962c3a5c3b56707a96c9844895b5712fa818516))
* **gacha:** add apply-ranking button in CardPreview + handlers ([3fcfa62](https://github.com/iarley0/animesice/commit/3fcfa62069d0f98710fb4729e4dcdec0828c94b3))
* **gacha:** add burn result overlay with payout feedback ([d8894b3](https://github.com/iarley0/animesice/commit/d8894b3bbd07c2ec40ea4094b84ea94aeb343094))
* **gacha:** add card kind support to box reveal ([401b9fd](https://github.com/iarley0/animesice/commit/401b9fd66b401e546fdf139d40c2cf39c7276e8a))
* **gacha:** add card search, protection reroll section, shop/drop toggles ([a1dbd3c](https://github.com/iarley0/animesice/commit/a1dbd3c86a0571fc0f7dc5ee2cee1f33b5f98ebf))
* **gacha:** add card wishlist button, profile tab and market filter ([3ed2b02](https://github.com/iarley0/animesice/commit/3ed2b0278dca59373608847c63e2c9a84426e91f))
* **gacha:** add common box reveal flow ([7590945](https://github.com/iarley0/animesice/commit/759094534288d39f7b6117f05481d97141980652))
* **gacha:** add condition selector to admin card grant ([44b0a12](https://github.com/iarley0/animesice/commit/44b0a12ea8426bbed7fbafe2568ded1d316cc68c))
* **gacha:** add confirmation dialog before using spin reset ([d7c6304](https://github.com/iarley0/animesice/commit/d7c6304282ec93a250d006ea718b380ffaa394a4))
* **gacha:** add conversion confirmation dialog and fix forge dialog sizing ([fb5a288](https://github.com/iarley0/animesice/commit/fb5a288bd8c578aaaffba757a0d9ac8312ddb046))
* **gacha:** add cosmetic authoring kit and external highlights ([72fc05d](https://github.com/iarley0/animesice/commit/72fc05d8ec169e10560a328a741f9f2786fd8f71))
* **gacha:** add essence system, ITEM type, and API restructuring ([f7efce9](https://github.com/iarley0/animesice/commit/f7efce9d042680e3804d6f943330c3d5a604b0dc))
* **gacha:** add extravagant forge stage for trade-up results ([88569d8](https://github.com/iarley0/animesice/commit/88569d869d7944ed64816243807545ad5b43bddc))
* **gacha:** add foil extractor flow ([1a1ea96](https://github.com/iarley0/animesice/commit/1a1ea961636b241cc34d93f02886e07ef3515994))
* **gacha:** add foil gem crafting and apply, burn fragments, sync economy ([0df24f2](https://github.com/iarley0/animesice/commit/0df24f2c633844d4dcd9c3aafe0c529b82c679c7))
* **gacha:** add foil shine animation and extract motion constants ([ce4fd67](https://github.com/iarley0/animesice/commit/ce4fd676758caf4b18f19c4ec77a5f0a799bdb5e))
* **gacha:** add gacha collection and admin pages ([50d76e4](https://github.com/iarley0/animesice/commit/50d76e43c1a33d95cfa08d65b4a2a54a47f66202))
* **gacha:** add gacha profile component and API client ([50379c6](https://github.com/iarley0/animesice/commit/50379c66e123ba01dd3759b4f53eb005efb53afe))
* **gacha:** add gem forge reveal animation ([a1f374f](https://github.com/iarley0/animesice/commit/a1f374f587294f763519fe8f93d0c950b0e1c841))
* **gacha:** add global points, rank reset script and admin points adjustment ([cf57dec](https://github.com/iarley0/animesice/commit/cf57dec017e8cb6e50f55c38a1a15b3c01cc388f))
* **gacha:** add global ranking reset and derive global points from cards ([#148](https://github.com/iarley0/animesice/issues/148)) ([98992a5](https://github.com/iarley0/animesice/commit/98992a592bdbd599b93829742d123e6a01005395))
* **gacha:** add item exchange support to trade proposals ([8a4a779](https://github.com/iarley0/animesice/commit/8a4a7795776d5f925f3015986690f06b6cc603f2))
* **gacha:** add loading skeletons, filter bar, pagination, and page skeleton components ([374cb47](https://github.com/iarley0/animesice/commit/374cb4748af4dd97f3d9135632ee0bb4af2d7443))
* **gacha:** add loot item inventory ([cd68c97](https://github.com/iarley0/animesice/commit/cd68c9761f7cf490ab0e2a3c94777bf99ab09f35))
* **gacha:** add market eligibility rules, search filters, and cancel listing ([3e17c08](https://github.com/iarley0/animesice/commit/3e17c082ccc43d01da9929904866c09bfe62ff41)), closes [#market-eligibility](https://github.com/iarley0/animesice/issues/market-eligibility)
* **gacha:** add Night Market card reveal animation with ModernGL ([3bc48dc](https://github.com/iarley0/animesice/commit/3bc48dc5d6b79ae526d2edcd53b03d14feb31c21))
* **gacha:** add per-stone forge variants ([7bd03bf](https://github.com/iarley0/animesice/commit/7bd03bf38df2e1ba30dbe6e219f3218d9fdcfc78))
* **gacha:** add per-user points reset button to admin players page ([e3dc9ff](https://github.com/iarley0/animesice/commit/e3dc9ff1387506fc4cec1667eb8708ce12f7b0b5))
* **gacha:** add ranking reset button and rank-only points adjustment ([c2b926e](https://github.com/iarley0/animesice/commit/c2b926e96b548a697c490466a4afab9c7427e6dd))
* **gacha:** add recent skin spins feed and move skin equip to collection ([0737d6f](https://github.com/iarley0/animesice/commit/0737d6f5ed61c84f90982a88dc0edba9eb0fa0a2))
* **gacha:** add rewards hub (/gacha/recompensas) and prize roulette ([2bd6a8e](https://github.com/iarley0/animesice/commit/2bd6a8ece5b3fc1386aa9c305a67675c6d36bb0f))
* **gacha:** add skin catalog and collection page ([92e5e66](https://github.com/iarley0/animesice/commit/92e5e66b1d5a7c2a022b70620dd9f29a39b1bf2e))
* **gacha:** add social group label for gacha config ([22bcac0](https://github.com/iarley0/animesice/commit/22bcac07618f9b79933afaab7d1c34249cead39d))
* **gacha:** add stone forge animation to gem crafting ([2069bb3](https://github.com/iarley0/animesice/commit/2069bb368452715816ce181939966b45227fbcd5))
* **gacha:** add teaseMode config for roll animation ([630dd3f](https://github.com/iarley0/animesice/commit/630dd3f5a9588f5e545e966bd4b3d14a4470c3b7))
* **gacha:** add tier-motif check, roll-anim spec, and capture e2e ([d9b439d](https://github.com/iarley0/animesice/commit/d9b439d1167a7e6f63a866b9b42d07640ac8f38e))
* **gacha:** add trade counterproposal composer ([8d1c080](https://github.com/iarley0/animesice/commit/8d1c0802cfbfe2a6eff5aebeac2632ac8b08f942))
* **gacha:** add trade-up UI and logic ([0c664c3](https://github.com/iarley0/animesice/commit/0c664c3be7116e88cc8700fb5194488276580dad))
* **gacha:** adiciona coleção e preview público ([488177d](https://github.com/iarley0/animesice/commit/488177d1912125e70f8726b022b684c19ef21798))
* **gacha:** adiciona Mercado Noturno com ofertas seladas ([8718ebd](https://github.com/iarley0/animesice/commit/8718ebd13aa10ae7d2f9f2b2b34233594f6dbd0d))
* **gacha:** adiciona pagina de roll, colecao no perfil e pulls no feed ([5f82f80](https://github.com/iarley0/animesice/commit/5f82f800a717e16d3e8500773bb920521da5f6fc))
* **gacha:** align loading states across pages ([5c8a8da](https://github.com/iarley0/animesice/commit/5c8a8da1991b9bd08362db1bab10bdc091c7e85c))
* **gacha:** anima o cristal com Manim e permite pular com API pendente ([002e012](https://github.com/iarley0/animesice/commit/002e012d33b934b3c1a98289e4f62d11c4eedcad))
* **gacha:** arte foil GOLD com tonalizacao dourada e microtextura ([4c6f4b3](https://github.com/iarley0/animesice/commit/4c6f4b30a20b41ae0cae1e9cc6fc35f21acc7a26))
* **gacha:** bonus de fragmento de 5% no giro e icones Magnetita ([#42](https://github.com/iarley0/animesice/issues/42)) ([68bf7a2](https://github.com/iarley0/animesice/commit/68bf7a21ac0c6d172f9a19c739b697c61597eab9))
* **gacha:** bonus de fragmento de 5% no giro e icones Magnetita ([#43](https://github.com/iarley0/animesice/issues/43)) ([29e898b](https://github.com/iarley0/animesice/commit/29e898bcc7437862c2ab1e322d17be4471abd662))
* **gacha:** bonus de fragmento de 5% no giro e icones Magnetita ([#43](https://github.com/iarley0/animesice/issues/43)) ([56312b1](https://github.com/iarley0/animesice/commit/56312b1acc716d6bdc19f3d2be1410c757994f86))
* **gacha:** bonus de fragmento de 5% no giro e icones Magnetita ([#43](https://github.com/iarley0/animesice/issues/43)) ([bde6705](https://github.com/iarley0/animesice/commit/bde6705699c5fcf69f8b732fda4e7e4308ab7114))
* **gacha:** bonus de fragmento de 5% no giro e icones Magnetita ([#43](https://github.com/iarley0/animesice/issues/43)) ([32988a3](https://github.com/iarley0/animesice/commit/32988a36ec4f33721a29e907f2dbba73e0ef7288))
* **gacha:** box reveal polish, key vault, and economy refresh ([68bd1b3](https://github.com/iarley0/animesice/commit/68bd1b30d7a184fa9a448e46acf7a9c3410075d1))
* **gacha:** burn cards + claim confirm dialog ([0e8bd70](https://github.com/iarley0/animesice/commit/0e8bd70f44208ac74a5582d034273a12e4542435))
* **gacha:** capas de carta compraveis com ativacao e editor admin ([ed9f676](https://github.com/iarley0/animesice/commit/ed9f676eb5178ee5f29696c8f49838ee0dedf670))
* **gacha:** card back selector in card preview and SVG rendering ([274a031](https://github.com/iarley0/animesice/commit/274a031bd4ca456d27885525ba6d1a42d002c676))
* **gacha:** cerimônia de giro no hero, enciclopédia de coleção e conjunto completo no perfil ([45bd3e0](https://github.com/iarley0/animesice/commit/45bd3e096e1a64a1a468721a180bbeefa33c4a8e))
* **gacha:** cinematic skin reveal and fake-drop tease mode ([995af63](https://github.com/iarley0/animesice/commit/995af6384b9f7903f468f7761acb3cbd45e3eb43))
* **gacha:** clarify loot box rewards ([cc6c741](https://github.com/iarley0/animesice/commit/cc6c7412677791cc123583ff4d260ce6a47a9e8b))
* **gacha:** condition visivel por cor, glifo e textura de dano com seed por carta ([53267db](https://github.com/iarley0/animesice/commit/53267db35836e1b660c5127df618809096d69300))
* **gacha:** Cristais e contraproposta na UI de trocas ([ea089d2](https://github.com/iarley0/animesice/commit/ea089d2a082702d238f857bd613cf93e211771b9)), closes [#119](https://github.com/iarley0/animesice/issues/119)
* **gacha:** Cristais e contraproposta na UI de trocas ([#34](https://github.com/iarley0/animesice/issues/34)) ([f25f982](https://github.com/iarley0/animesice/commit/f25f9823a6c180934df1c23378c24db5307597c7)), closes [#119](https://github.com/iarley0/animesice/issues/119)
* **gacha:** crystal economy config-driven frontend ([2ac1867](https://github.com/iarley0/animesice/commit/2ac1867dfc22dafc536becf5728e6ff3761ecdbe))
* **gacha:** desenha o verso da carta no padrao do slot 750x1000 ([d5288db](https://github.com/iarley0/animesice/commit/d5288db54a7e3a5930edbc11c76528b803e39a8c))
* **gacha:** distinguish card conditions with surface effects ([68e25a7](https://github.com/iarley0/animesice/commit/68e25a7f4e84a028b2f56d36bb6dfe4dd4caf298))
* **gacha:** edita e previsualiza o arquivo da animação sem deploy ([5a36eb2](https://github.com/iarley0/animesice/commit/5a36eb250c6d47eb67954327f11e61e45c87aa5e))
* **gacha:** enciclopédia dedicada com paginação, filtros e grayscale em faltantes ([cf5efd5](https://github.com/iarley0/animesice/commit/cf5efd52ea2663ec071d6d625d46807ef04f51e2))
* **gacha:** escada visual de raridade, secao como funciona e busca no admin ([64f1efe](https://github.com/iarley0/animesice/commit/64f1efeb759f0400467fc383c9074739bb2c342e))
* **gacha:** exibe foils INK e NEGATIVE na UI ([e05965f](https://github.com/iarley0/animesice/commit/e05965fb5cb5a2f9d0ca9834e40e983061338830)), closes [#120](https://github.com/iarley0/animesice/issues/120)
* **gacha:** explica renda da carta em destaque e tira números fixos do texto ([890f105](https://github.com/iarley0/animesice/commit/890f1050e114fab3c2177194e7fc30e85d3d170e))
* **gacha:** foil PRISM substitui NEGATIVE ([1b8b352](https://github.com/iarley0/animesice/commit/1b8b352fa905d81425c4e5b7ab658c14c3a0ab06))
* **gacha:** foils INK e NEGATIVE no frontend ([8f19d5d](https://github.com/iarley0/animesice/commit/8f19d5df9897e8e5ac4492b40de7dec629fcb2f4))
* **gacha:** fragmento bonus no preview e icones Magnetita ([#41](https://github.com/iarley0/animesice/issues/41)) ([#44](https://github.com/iarley0/animesice/issues/44)) ([54a609f](https://github.com/iarley0/animesice/commit/54a609fec680c87b0035e6e4e716cf94fe0257e4))
* **gacha:** fragmento bonus no preview e icones Magnetita ([#41](https://github.com/iarley0/animesice/issues/41)) ([#44](https://github.com/iarley0/animesice/issues/44)) ([fb4a1ed](https://github.com/iarley0/animesice/commit/fb4a1edfb5e13ed431cbce454686a21abd83d81b))
* **gacha:** fragmento bonus no preview e icones Magnetita ([#41](https://github.com/iarley0/animesice/issues/41)) ([#44](https://github.com/iarley0/animesice/issues/44)) ([c775710](https://github.com/iarley0/animesice/commit/c775710929743e05346f38b059cd5be0e5ab6f84))
* **gacha:** fragmento bonus no preview e icones Magnetita ([#41](https://github.com/iarley0/animesice/issues/41)) ([#44](https://github.com/iarley0/animesice/issues/44)) ([2efd7fe](https://github.com/iarley0/animesice/commit/2efd7fe979d39f92efa666c784e2032719765927))
* **gacha:** gerencia skins de personagens no admin ([ad483fb](https://github.com/iarley0/animesice/commit/ad483fb776980fe1efb080539c407b08b4267155))
* **gacha:** gerenciador de cosmeticos com moldura e destaque ([7a8a415](https://github.com/iarley0/animesice/commit/7a8a415827861d63261a1926bc14c683c340aefd)), closes [#106](https://github.com/iarley0/animesice/issues/106)
* **gacha:** implement three-stage trade-up with animations and shader effects ([ecf5ca5](https://github.com/iarley0/animesice/commit/ecf5ca556c5e6907f531f51d5899b1e2ebc5c375))
* **gacha:** improve UI/UX of /gacha page ([4f1c297](https://github.com/iarley0/animesice/commit/4f1c29759f2d4cfa6b0dd80f55175c4e7f1692be))
* **gacha:** mostra mercado noturno so no fim de semana ([d1d416b](https://github.com/iarley0/animesice/commit/d1d416b4aa325392fe8c9db1b9f9343482542f68))
* **gacha:** move card upgrade to fragments workshop ([32abf16](https://github.com/iarley0/animesice/commit/32abf16a40b648fa2b8abaede29fdcee28d2a574))
* **gacha:** move skin catalog to encyclopedia skins view ([7b0184e](https://github.com/iarley0/animesice/commit/7b0184e35c3c87505bc93f1e80a10c6a28cb5319))
* **gacha:** odds da API e foil compartilhado ([89390e3](https://github.com/iarley0/animesice/commit/89390e38a568840340181af61ee8c0878cc3f878))
* **gacha:** pagina cartas e conjuntos da wishlist de forma independente ([e62845f](https://github.com/iarley0/animesice/commit/e62845f76183d252e5cad07c7f10e659f085889a))
* **gacha:** página de trocas com composer ([2787106](https://github.com/iarley0/animesice/commit/2787106e22ea214ccdcf9b19e0e90a01834073d3))
* **gacha:** página do mercado, anúncio pela preview da carta e link no gacha ([247c63c](https://github.com/iarley0/animesice/commit/247c63c53be41de2495cd0e904427d0906b79a18))
* **gacha:** paginate skin catalog ([6782209](https://github.com/iarley0/animesice/commit/67822094a3e0261b07a2f0aab479c2a97d2fab0e))
* **gacha:** persiste revelacao do mercado noturno com animacao de carta ([f279cda](https://github.com/iarley0/animesice/commit/f279cda954c78f6018e4f13c6b705e7ea0b4b52d))
* **gacha:** popup de compensação com resgate de giro garantido ([a248835](https://github.com/iarley0/animesice/commit/a2488359a98afb61ad15e0f25e9f6af25ea6e37a))
* **gacha:** preview com verso, detalhes e confirmacao de guarda ([77ffcd8](https://github.com/iarley0/animesice/commit/77ffcd8173eb6fe50a01cc4a4118bcd54ce1427e))
* **gacha:** preview de cartas nas trades ([36b8580](https://github.com/iarley0/animesice/commit/36b8580d5e6a1b9a87082d1ffaeca14b760a4d74))
* **gacha:** redesign crystals/market pages and card-back picking ([fc28811](https://github.com/iarley0/animesice/commit/fc288118bcda0038d2f3553520d1eae418ca9859))
* **gacha:** redesign night market experience ([bccd9cc](https://github.com/iarley0/animesice/commit/bccd9cc7fff3c44859a9b8a34d3eb9684f7af927))
* **gacha:** redesign tier box reveal flow ([b3efd23](https://github.com/iarley0/animesice/commit/b3efd23e6c625a7a843889eff2d5d0499717bbeb))
* **gacha:** reescreve invocação com three e pixi ([#36](https://github.com/iarley0/animesice/issues/36)) ([f00fae3](https://github.com/iarley0/animesice/commit/f00fae3a647a19c8963aada83db938cdc0f5f95f))
* **gacha:** refactor pages and components with new loading states and UI improvements ([30a2dad](https://github.com/iarley0/animesice/commit/30a2dada5366dbd384f223123e215b925e05ae66))
* **gacha:** refatorar carregamento de odds e visita ao mercado separadamente do listings ([62d280a](https://github.com/iarley0/animesice/commit/62d280a34824ba87dd1ec6c9ecdb3025ba9a8dc4))
* **gacha:** refatorar wishlist pagination para hook unificado use-gacha-wishlist ([c83da54](https://github.com/iarley0/animesice/commit/c83da548a3b2cc41759e8165102a0143b061e7ee))
* **gacha:** refaz animação de invocação do cristal ([d8058f6](https://github.com/iarley0/animesice/commit/d8058f6c0503e5875c517a1e06ca91680265539f))
* **gacha:** refresh gacha navigation and card previews ([c9ac728](https://github.com/iarley0/animesice/commit/c9ac7280eb030277aab0984f84acdeb205f1b93e))
* **gacha:** refresh market board after buy and skin listing ([4e67a82](https://github.com/iarley0/animesice/commit/4e67a82c5c98178e7f7a0bc530a00756fd482b98))
* **gacha:** render night market offers as gacha card previews ([2669f29](https://github.com/iarley0/animesice/commit/2669f2975eb242c54a3d4eab69f496ad4225cf40))
* **gacha:** reorder market sections and anchor links ([43ed078](https://github.com/iarley0/animesice/commit/43ed0785a4b16f7a4d7b01a2e28c7ad284a72f6d))
* **gacha:** replace roll stage with Three.js scene ([033506f](https://github.com/iarley0/animesice/commit/033506fb6e61f90d430febbe7b7dbb0fbae051af))
* **gacha:** reroll na preview de carta e loja de cosméticos em /gacha/pontos ([5563d56](https://github.com/iarley0/animesice/commit/5563d56aaf9c313040390cf258a70dd335917247))
* **gacha:** restyle mercado page with premium editorial layout ([9664537](https://github.com/iarley0/animesice/commit/9664537e03aaaee09e96be33ceccd99048315612))
* **gacha:** reveal animado do roll com GSAP puro ([db28d72](https://github.com/iarley0/animesice/commit/db28d720168e48596822c45d5c8c7192d366cde8))
* **gacha:** reveal animation refactor + weekly free spin copy ([96d2382](https://github.com/iarley0/animesice/commit/96d23821b2afe2d53fa4756d890e60ecd88d8030))
* **gacha:** reveal com cristal vivo em WebGL ([4ed84fc](https://github.com/iarley0/animesice/commit/4ed84fcf1f558fcd6cf2a22f5f97d30530a1ca2b))
* **gacha:** revela carta com timeline GSAP e cristal estatico ([1f7e11c](https://github.com/iarley0/animesice/commit/1f7e11c73e5b7089f060cfaea2d3a541666c6b79))
* **gacha:** revela raridade no giro com callout e shake ([7f69a60](https://github.com/iarley0/animesice/commit/7f69a602038dba413189b6267eae2256a8cf2bde))
* **gacha:** rework prism foil layers and crystal sparkles ([480412e](https://github.com/iarley0/animesice/commit/480412e4a68ae6534d334fdafc11be5c18bc1c01))
* **gacha:** rework trade-up forge stages ([ac83b9e](https://github.com/iarley0/animesice/commit/ac83b9e79a02fb026c4d6834f840570aa8dcce8a))
* **gacha:** saldo de pontos no status e extrato em /gacha/pontos ([1474dbc](https://github.com/iarley0/animesice/commit/1474dbc2ca385798595c43db74c2a7a48587f63c))
* **gacha:** select up to three cards per side in trades ([12e918b](https://github.com/iarley0/animesice/commit/12e918b90893b59fb2eff97cd0b999703f94d703))
* **gacha:** separa desativar e excluir skins no admin ([ad35eb5](https://github.com/iarley0/animesice/commit/ad35eb57ece8f6c5860dea79b524b84f0bc37e00))
* **gacha:** sequencia de revelacao escalada por raridade (estilhaço, rings, flip 2 estagios, sweep) ([587d6ae](https://github.com/iarley0/animesice/commit/587d6ae9f3b7e519df5391ffddbe79435f0ffc19))
* **gacha:** show box item-probability details in economy hub ([47f64fa](https://github.com/iarley0/animesice/commit/47f64fa850aee9e7d95563d518bc1a017f77c75a))
* **gacha:** show equipped skin as public profile avatar ([f9b4a57](https://github.com/iarley0/animesice/commit/f9b4a57c1e74ead15b82e5e4fee65b500c82b787))
* **gacha:** show global points on profile and manage points in admin ([d3b28f8](https://github.com/iarley0/animesice/commit/d3b28f8f20a1fb7ddf7bec32075ab33a5f44925f))
* **gacha:** show watch-earned crystals in economy hub and player toast ([d3381f4](https://github.com/iarley0/animesice/commit/d3381f4b0ddce68d32152aac84f47299c880991c))
* **gacha:** sincroniza paginacao da wishlist com a url e trata falha de carga ([72db74a](https://github.com/iarley0/animesice/commit/72db74a0d6d09a2baddb3f2652c96065f8920cec))
* **gacha:** split fragment workshop into its own inventory route ([f797e81](https://github.com/iarley0/animesice/commit/f797e81452c387c3010ccc3ae9971f47acd13971))
* **gacha:** sugestoes de busca na enciclopedia ([417f52e](https://github.com/iarley0/animesice/commit/417f52e9dce0d5065128e63a5f791ee3974dffcf))
* **gacha:** support wishlist for orphan sets ([9b06c91](https://github.com/iarley0/animesice/commit/9b06c914aaf03a730061f6c92ddb7dba43300b5e))
* **gacha:** sync offer module and reward display ([361ea3c](https://github.com/iarley0/animesice/commit/361ea3ca52ba4c9cc41bce0ac14150808eacb743))
* **gacha:** teste de conservacao das cinco qualidades e remove skeletons de loading ([9623a84](https://github.com/iarley0/animesice/commit/9623a84e98ccc171fba94c7d4b1c57abfbb28b25))
* **gacha:** tilt holo em cards HOLO e brilho dourado em GOLD ([d4947e9](https://github.com/iarley0/animesice/commit/d4947e9f094711f0d8da07c701edf73a7926bfa1))
* **gacha:** torna timings da animação de roll editáveis ([7051e03](https://github.com/iarley0/animesice/commit/7051e030af95fe385e6636773257bbafee97fb66))
* **gacha:** unifica mercado e loja com propostas de troca ([e823494](https://github.com/iarley0/animesice/commit/e823494baf0a9ec4e6cd82a4c2f6a6b079133bb6))
* **gacha:** unify offer cards into reusable cards module ([9b6de60](https://github.com/iarley0/animesice/commit/9b6de60b469230eaf0a8975ee5d004b84cc4351a))
* **generos:** adiciona pagina indice de generos ([0699ea8](https://github.com/iarley0/animesice/commit/0699ea868964ae3ce3aeec57c9d090b9a331fc31))
* **header:** make header sticky and retract on scroll ([b5a6e5d](https://github.com/iarley0/animesice/commit/b5a6e5d70b74580890d0547ce30aae853fe8c81f))
* **hero:** split banner vs AniList-banner layout in HeroCharacter ([473bdf6](https://github.com/iarley0/animesice/commit/473bdf63f852ebdcf0084e1d1b649795bb8b107a))
* **home:** add continue watching rail ([e8407d3](https://github.com/iarley0/animesice/commit/e8407d382007b4a941f304354339047066f53703))
* **home:** cristal com scrub, divisor de feixe e backdrop de fragmentos ([0ead4ce](https://github.com/iarley0/animesice/commit/0ead4ce0f7cff8f27ab5f16664fc6b4e6662980c))
* **home:** divulga gacha diário ([aa5badc](https://github.com/iarley0/animesice/commit/aa5badc456a6cca95128e0bbaf092843fc4a4b3d))
* HomeHero em carrossel rotativo ([4ea99c4](https://github.com/iarley0/animesice/commit/4ea99c49a242c76f1b8b7eb974d74440fbc82e5e))
* HomeHero em carrossel rotativo ([b298d62](https://github.com/iarley0/animesice/commit/b298d62e810b3bf965f329a4b00770f36ad6b4f5))
* **home:** redesign hero carousel with accessible pause controls ([e348990](https://github.com/iarley0/animesice/commit/e348990b90167d1726b496e90c07ac9d6636310f))
* **home:** refresh gacha promo card ([d9b8490](https://github.com/iarley0/animesice/commit/d9b84909119e2a86526ae1459172153359579634))
* **home:** reveals em onda no scroll e micro-interações ([f2adb91](https://github.com/iarley0/animesice/commit/f2adb91d13f793020ddbcb8c64639363080848cf))
* **home:** smooth scroll Lenis integrado com GSAP ([c3aa646](https://github.com/iarley0/animesice/commit/c3aa6462b773d20bd233597e1454e59a41bde817))
* **home:** tema Guerra Sangrenta no hero e banner de evento ([ca6c80c](https://github.com/iarley0/animesice/commit/ca6c80c2c3a9233c36ded639ac43d820facbde6b))
* **images:** proxy blog covers to MAL via anime-cover route ([d3d90d6](https://github.com/iarley0/animesice/commit/d3d90d6ebf1f02180f934348afcc0e79530e480a))
* **images:** support external image domains and avoid optimizer 400s ([2a34a36](https://github.com/iarley0/animesice/commit/2a34a366813f86fdc95c78624226c2da7ac4e5cc))
* integra identidade de motion da marca (cristal em splash, loading, transição e wordmark) ([645c44d](https://github.com/iarley0/animesice/commit/645c44d49ec4a4d9de3b5a5c766cfbd1877c51a5))
* **intro:** replace CrystalSplash with pixel-art SiteIntro animation ([1482f60](https://github.com/iarley0/animesice/commit/1482f6007bc254093db773075155e591dbf5809b))
* **landing:** add interactive WebGL Aeliana hero scene ([b842cc8](https://github.com/iarley0/animesice/commit/b842cc844a042f962c9ee4073665ae62c7d752c1))
* **landing:** destacar calendário e lançamentos na home ([c88b235](https://github.com/iarley0/animesice/commit/c88b235e49633cdc4f8a711845c0a917e6c4c6db))
* **landing:** destacar calendário e lançamentos na home ([74f8607](https://github.com/iarley0/animesice/commit/74f8607cdc2bc4ba00aa006ad075b7eb5240524b))
* **landing:** novo hero Aeliana e ajustes de composição ([ea1d84d](https://github.com/iarley0/animesice/commit/ea1d84da3dcd15fcf105d9bca69c9f80ca301c09))
* **landing:** replace hero with Three.js opening ([28451de](https://github.com/iarley0/animesice/commit/28451dede837345307f080a499b81110050dbb16))
* limit Monetag to 1 popup per page with MonetagGate ([a52cfca](https://github.com/iarley0/animesice/commit/a52cfca2aab0f26db9b9a54228c02a97dc12bdde))
* **lists:** add discovery, collaborative editing and quick actions ([8fa9664](https://github.com/iarley0/animesice/commit/8fa9664e429fd0e02e36fc1dad78aabb126fad1c))
* **lists:** persist community lists and enforce editing permissions ([9fb5ba0](https://github.com/iarley0/animesice/commit/9fb5ba0c0e1d889d50249ae180e726d8a61f32cf))
* make anime search non-mandatory in admin gacha form ([2d32d60](https://github.com/iarley0/animesice/commit/2d32d60a26c5fda85605304b97c44568d4dda617))
* make market account age configurable via gacha config ([041af5b](https://github.com/iarley0/animesice/commit/041af5b497120e52195377bf85e06c383ce5d9f0))
* **manga-admin:** add Watchtower settings panel ([9bebabc](https://github.com/iarley0/animesice/commit/9bebabcb2d48b4b6ef8b0ab6b14bae56b8501f3d))
* **manga:** add latest-chapters feed and enrich reading progress ([e172a2b](https://github.com/iarley0/animesice/commit/e172a2bb14f94b3af7ede175389dc65075b8a780))
* **manga:** add licensed auto-ingest to the sync cycle ([e1a62ce](https://github.com/iarley0/animesice/commit/e1a62ce6b817a89483716a025301902407b80a43))
* **manga:** add manga reading experience ([7750468](https://github.com/iarley0/animesice/commit/7750468f4fa149fee761fccd403b3f6d482f60b1))
* **manga:** add manga showcase, catalog, detail, reader and library ([13e8204](https://github.com/iarley0/animesice/commit/13e8204c2e82748e474ab6a5874a123eae96e566))
* **manga:** add MangaLivre auto-ingest and remove chapter provenance ([ccf8743](https://github.com/iarley0/animesice/commit/ccf8743584d229e4f0acfbf7efff5a6b43047834))
* **manga:** add offline catalog prep and Pepper&Carrot episodes 3-4 ([1e27301](https://github.com/iarley0/animesice/commit/1e27301cfcab806313ea8a881ea10da160c3e6e4))
* **manga:** adiciona plataforma de leitura ([#147](https://github.com/iarley0/animesice/issues/147)) ([7542dc8](https://github.com/iarley0/animesice/commit/7542dc8b393bad14dd49db8f89c88a882458fd09))
* **manga:** remove Pepper from runtime auto-ingest ([45b0242](https://github.com/iarley0/animesice/commit/45b0242f6f4853b5a82b8851d5cb1109b0ff3024))
* **manga:** show MangaLivre sync stats in admin ([0064ff7](https://github.com/iarley0/animesice/commit/0064ff7e6d2ce8478f8303f76ef5511ea28a9d0f))
* **marketing:** rebuild discovery landing page ([4dd0e8e](https://github.com/iarley0/animesice/commit/4dd0e8e5aebd15c73df00f9c62dcd55501407259))
* **monetag:** cooldown global com sessionStorage e teste e2e ([f8e5ac1](https://github.com/iarley0/animesice/commit/f8e5ac17f363ed205803adb68585cf75f1e1b17b))
* **monetag:** interceptar listeners de interação com cooldown de 60s ([1edf260](https://github.com/iarley0/animesice/commit/1edf26004f92cc03a4684e3e3095704e05246715))
* **monetag:** permitir primeiro gesto intacto e remover listeners após uso ([56b4705](https://github.com/iarley0/animesice/commit/56b4705e453f94a7a56fa32a77c74487650e3810))
* **monetag:** replace direct link with lazy-loaded vignette ([1de1669](https://github.com/iarley0/animesice/commit/1de1669ce50cea08145504591e4eada19b415b22))
* **notifications:** deliver opted-in community events and private submissions ([66d7e71](https://github.com/iarley0/animesice/commit/66d7e718806505a6f26ea748a25acc9faa97d160))
* **notifications:** link NEW_FOLLOW notifications to actor profile ([21856c8](https://github.com/iarley0/animesice/commit/21856c80fddfb57e075279f0aa39c103f2781d82))
* opt-in de conteudo adulto na busca com indexacao ([d71b777](https://github.com/iarley0/animesice/commit/d71b777cf3ee4c2c7422363135a7e2c27acbe865))
* **pages:** add library, notifications and profile pages ([7e52b22](https://github.com/iarley0/animesice/commit/7e52b222c341a638376bd7286a49bd91bd6acecc))
* **pages:** redesign home, anime detail, watch, login, register ([f7eb2f4](https://github.com/iarley0/animesice/commit/f7eb2f428d13ef5a2fd6453ff25641e7e7adac98))
* **player:** add AniSkip opening and ending skip controls ([79c6a85](https://github.com/iarley0/animesice/commit/79c6a8538f5d37d24b2a070579ede5255926d585))
* **player:** allow authenticated refresh via same-origin route ([70bcd7d](https://github.com/iarley0/animesice/commit/70bcd7debf2dac70e737bc3958676ab8ee0dbd5c))
* **player:** auto-advance to next episode with countdown and skip link ([c40b6cf](https://github.com/iarley0/animesice/commit/c40b6cfc36ece9c239b415f9ff4748f8d7f7beff))
* **player:** render YouTube embed sources as iframe ([5575043](https://github.com/iarley0/animesice/commit/5575043ec99ef223ab7f8b83bdf9516aaf75d7a4))
* **player:** render YouTube embed sources as iframe ([dcf3243](https://github.com/iarley0/animesice/commit/dcf3243634efe870a7b6580432187535c4f7f414))
* **player:** track watch progress and increment episode views ([e2abac0](https://github.com/iarley0/animesice/commit/e2abac08375b813dbbac06ff02ef461f953598aa))
* **preview:** add isolated docker compose stack for gacha preview ([2dcc53e](https://github.com/iarley0/animesice/commit/2dcc53e86a135d7883d5190e43964102fad8ce70))
* **prisma:** add external metadata IDs, reconciliation reviews, and locale aliases ([f9bb417](https://github.com/iarley0/animesice/commit/f9bb4175a386b7727bb01857602051f5e75e8429))
* **profile:** add profile cover upload and gacha showcase settings ([9f4ccfc](https://github.com/iarley0/animesice/commit/9f4ccfc1781d002cb4bbfafb413306960b1e9781))
* **profile:** display seasonal progress, leaderboard and public likes ([fe2c0e5](https://github.com/iarley0/animesice/commit/fe2c0e5b44ce67a4d61d767698432b23ab9250b8))
* **proxy:** normalize season slug variants to numeric form ([e639e48](https://github.com/iarley0/animesice/commit/e639e487647fa39017fcba2df9babd3b08fa33a0))
* **reconcile:** complete reversible duplicate reconciler and admin UI ([b3fcad7](https://github.com/iarley0/animesice/commit/b3fcad77332e8372b52ea694e3c46197e29dbb8b))
* **reconcile:** implement option B coalescing for 8 unique Anime relations ([0e3b761](https://github.com/iarley0/animesice/commit/0e3b761ab876b880af54c5d6e82f69feb9ce28f7))
* **reconcile:** migrate Post, Genre, and Gacha relations with audit snapshots ([1c73f3b](https://github.com/iarley0/animesice/commit/1c73f3b0cbb97667836683d51456113e8ca135cb))
* **reconcile:** migrate safe secondary FKs and guard unique-constrained ones ([905a791](https://github.com/iarley0/animesice/commit/905a791012848f0231d362fb3ce2d92236a9fd2d))
* **reconciliation:** add resolve-local endpoint for season candidate reviews ([d2b2b6a](https://github.com/iarley0/animesice/commit/d2b2b6a6c6dfbd09341097d376ffce64b1ca04c0))
* **reconciliation:** add scopeKey migration, dry-run dedup tool, and fix CI lint ([5ebbdc1](https://github.com/iarley0/animesice/commit/5ebbdc177381af64af98472f87936b26e723696c))
* refactor UI components, admin pages, and improve navigation ([a29d593](https://github.com/iarley0/animesice/commit/a29d5939d3bbd7659d9adb9ba3f2aedab7545ff3))
* refactor UI components, admin pages, and improve navigation ([6b77851](https://github.com/iarley0/animesice/commit/6b778515d55f655a237157de9d6c7db89ab079ff))
* **remotion:** integrate video authoring framework ([84c34d8](https://github.com/iarley0/animesice/commit/84c34d8010fe4bd510cfe54e3c65f24392697aa0))
* **routes:** aliases em portugues com redirects 308 ([676c86a](https://github.com/iarley0/animesice/commit/676c86a412514fdb5d9aad0c4cb585fa2f4ca6e7))
* **runtime:** add RustJX server, V8 SSR pipeline, and client runtime adapters ([0fcc05c](https://github.com/iarley0/animesice/commit/0fcc05c7473160c42789e77d4606a40815676829))
* **scraper-rust:** vendor reconcile-rs submodule and add anime-reconciler binary ([d6ecc00](https://github.com/iarley0/animesice/commit/d6ecc004bea0e1308e1113b7f8f1af3422b07356))
* SEO optimizations — redirects, sitemap, and institutional page ([16ac77a](https://github.com/iarley0/animesice/commit/16ac77a4eeef16e1c7a0dfc00499b13880ed9d64))
* **seo:** adiciona VideoObject JSON-LD em paginas de episodio ([b426840](https://github.com/iarley0/animesice/commit/b42684083091d1e92074c73261e598f0837314f8))
* **seo:** adiciona WebSite + Organization JSON-LD global no layout raiz ([5f35b2d](https://github.com/iarley0/animesice/commit/5f35b2d4cbd8e0c4a8c8bfc23b000f5e6e1d591a))
* **seo:** breadcrumbs, blog e melhorias de gênero ([bb466fb](https://github.com/iarley0/animesice/commit/bb466fb6a2cdc97721541ac98136097579d94dcc))
* **seo:** melhorias técnicas de SEO e metadata ([59a4575](https://github.com/iarley0/animesice/commit/59a4575752882ecd5b0d1a284e011bf95e1a2fcf))
* **seo:** RSS feed, share buttons e mais artigos ([f227d9f](https://github.com/iarley0/animesice/commit/f227d9ff91f07e215478dcfe9717b366ed995ceb))
* **seo:** sitemap, robots e OG image dinamico por anime ([5b1d6cb](https://github.com/iarley0/animesice/commit/5b1d6cba70dff4e01d5ebb85082f930b6b725508))
* **seo:** sitemap, robots e OG image dinamico por anime ([3765cda](https://github.com/iarley0/animesice/commit/3765cda5e6c6aa195283682bd158039e6954af53))
* **settings:** account settings + email confirmation page ([51640dc](https://github.com/iarley0/animesice/commit/51640dc4b1a7e0b7d2fe1dc4214c460ef93d077c))
* **sitemap:** adiciona rotas dinamicas de generos ([bc2fd05](https://github.com/iarley0/animesice/commit/bc2fd0522dd2f7df1d34400f3d99b2f7442a11ee))
* **social:** add UserProfilePreview component and unify user profile links ([aa31699](https://github.com/iarley0/animesice/commit/aa31699465ebf76a3f7d9ab0dbf0aa57808f36c9))
* **streaming:** add selectable stream source for episodes ([edf4e1e](https://github.com/iarley0/animesice/commit/edf4e1ed71ea27c6492213cafba7c8ff6f1e9448))
* **streaming:** sse, prefetch, polling rapido e crystal animation na extracao ([951ae12](https://github.com/iarley0/animesice/commit/951ae125cfa7bd8dbffc7864bbe1aa5b4ad23358))
* **types:** add social, rating, watch-history and notification contracts ([e117c47](https://github.com/iarley0/animesice/commit/e117c47ebe0accf222186baa5a2af20cab943b92))
* **ui:** add comment, rating, favorite, chat, bell and continue-watching components ([8ad6347](https://github.com/iarley0/animesice/commit/8ad634768fef106c658d45c0371fd9019aabd3d9))
* **ui:** add notification bell to header ([d04a1f5](https://github.com/iarley0/animesice/commit/d04a1f547d7ce47c3e8cba105c67a286a677d0cc))
* **ui:** header search, admin-aware nav, legal pages and 404 polish ([666f364](https://github.com/iarley0/animesice/commit/666f3641c8e654cf15bf3182b83317226987ec6a))
* **ui:** high-res hero banner, wordmark hover glow, room source error fix ([5087668](https://github.com/iarley0/animesice/commit/508766861359fde92ee981329a94bee8f400ef62)), closes [hi#res](https://github.com/hi/issues/res)
* **ui:** high-res hero banner, wordmark hover glow, room source error fix ([70a8fb9](https://github.com/iarley0/animesice/commit/70a8fb9e60bfdad77b962b86796f550842e066eb)), closes [hi#res](https://github.com/hi/issues/res)
* **ui:** home hero banner, card micro-interactions, ko-fi in header and room source loading ([c027309](https://github.com/iarley0/animesice/commit/c0273095a907d1a87582feab8b809a2b8117ac85))
* **ui:** home hero banner, card micro-interactions, ko-fi in header and room source loading ([ebeeba4](https://github.com/iarley0/animesice/commit/ebeeba42bce5898a6ac4b91d086dd9ae6cfdbf0b))
* **ui:** melhorias de UI/UX baseadas no Laws of UX ([6def627](https://github.com/iarley0/animesice/commit/6def6271be721bafedfc77f7e13740afb27b034f))
* update anime pages and types with editorial fields ([1c0ee00](https://github.com/iarley0/animesice/commit/1c0ee00d6d3a2b427391584f950609eaf4dc042e))
* update auth context and common components ([9a4da99](https://github.com/iarley0/animesice/commit/9a4da990511672ee7664e966d8c02915c9555db8))
* update auth context and common components ([314a4a3](https://github.com/iarley0/animesice/commit/314a4a3a9a74aa097ca342b37450a71c6bbc245f))
* update frontend changes ([1bd0a0a](https://github.com/iarley0/animesice/commit/1bd0a0aad50a56b1bf7d6328c9eace05da42c005))
* update page layout and configuration ([f23eeb9](https://github.com/iarley0/animesice/commit/f23eeb98a4ea3480e18c9a30d4cb58e1ffdaac36))
* update page layout and configuration ([58746db](https://github.com/iarley0/animesice/commit/58746db14875e31ef554b306657f5ac10ae8f777))
* update ThirdPartyScripts component ([94dfb58](https://github.com/iarley0/animesice/commit/94dfb58ee60905dad5ba95aff50817037d43eab0))
* **vip:** add cosmetics and social profile updates ([4e4a314](https://github.com/iarley0/animesice/commit/4e4a3141ed89f179bbc42c8033e58b72fabfaa23))
* **vip:** add phase 2 perks and social updates ([b9a38bf](https://github.com/iarley0/animesice/commit/b9a38bf8f28e057d2af5c4be747cb073947ace04))
* **watch:** add episode chat and comments to watch page ([9f34c5b](https://github.com/iarley0/animesice/commit/9f34c5b908760f8a44ae5782d0464afcbdfbf83e))
* **watchtower:** integrate anime-reconciler batch matching and review queue ([6d49e75](https://github.com/iarley0/animesice/commit/6d49e75999985fad2956813dcdb2b7bf2fb1957e))
* **web:** AdaptiveImage — arte desktop em alta resolução com fallback ([c161a4a](https://github.com/iarley0/animesice/commit/c161a4abee46d1c7aa799ade009f1d49f61b83e3))
* **web:** add /me page and expand public profile (tabs, pagination, report modal, reuse comment component) ([4055434](https://github.com/iarley0/animesice/commit/4055434a0c57be601c3d600022f7f016c6bd1601))
* **web:** add /me page and expand public profile (tabs, pagination, report modal, reuse comment component) ([11494bd](https://github.com/iarley0/animesice/commit/11494bd0824315f55b277028f43cc319d3f86211))
* **web:** add content pages (calendar, genres, top, rooms, requests, feedback, moderation) and expand API client ([71be232](https://github.com/iarley0/animesice/commit/71be23207d106871a72e21cfeed3e9602402c908))
* **web:** add content pages (calendar, genres, top, rooms, requests, feedback, moderation) and expand API client ([0aa8552](https://github.com/iarley0/animesice/commit/0aa855219e146353bf374cfb86e1d89d24da80cb))
* **web:** add deferred components for home hero and personalized rails ([df087e0](https://github.com/iarley0/animesice/commit/df087e0493f20710a7dbfef5d2d959d837503f60))
* **web:** blur placeholders + tuned next/image device sizes ([c7a9aa3](https://github.com/iarley0/animesice/commit/c7a9aa339e979f25581e17aac12fd15e38351fa4))
* **web:** cristal animado em vídeo na identidade de motion ([b8755d4](https://github.com/iarley0/animesice/commit/b8755d4a45efeda71b97617078fce2a39bc1b6bf))
* **web:** ctas do hero alinhados a esquerda, longe dos pontinhos ([2723f0e](https://github.com/iarley0/animesice/commit/2723f0e23042627e61912ee7cd86711dff864677))
* **web:** friendly episode loading state with reload hint after 15s ([b90da4a](https://github.com/iarley0/animesice/commit/b90da4a014f919ec86e5a4602b8d76638e39a63a))
* **web:** friendly episode loading state with reload hint after 15s ([cfecf73](https://github.com/iarley0/animesice/commit/cfecf7354e6f91bfa1a50863f75129742fce7c78))
* **web:** gate do Monetag atrás de NEXT_PUBLIC_ENABLE_MONETAG ([6a22e68](https://github.com/iarley0/animesice/commit/6a22e68ea77be720052a5670e0b710ab7099f89a))
* **web:** hero cinematográfico — 5 camadas com parallax differential e cross-dissolve ([9400b57](https://github.com/iarley0/animesice/commit/9400b57f174bc18b8941e67f64dbf7f6f800aba7))
* **web:** labels amigáveis em chips e filtros (Filme, Inverno, Verão...) ([09e5986](https://github.com/iarley0/animesice/commit/09e5986db4e76248caed5d4e741b739a6427c095))
* **web:** link AniList na página do anime + seletor de ano no calendário + cards admin ([509bc3c](https://github.com/iarley0/animesice/commit/509bc3cf875791ab5ba44828fc9c30b3188064d5))
* **web:** recupera playback automaticamente com refresh forçado ([9dd5db1](https://github.com/iarley0/animesice/commit/9dd5db11837e33678ea653864ceea397ccb701a3))
* **web:** redesign 'sinal da madrugada' + remove CRT scan ([45344be](https://github.com/iarley0/animesice/commit/45344be9b847b8fe3b250a37e1c4a2325e1f1d4a))
* **web:** redesign 'sinal da madrugada' + remove CRT scan ([18cdcea](https://github.com/iarley0/animesice/commit/18cdcea8bf4070925f1e5252147f6096df7ecef7))
* **web:** redesign design system - paleta cinematografica premium (core tokens, gradients, base styles) ([3840470](https://github.com/iarley0/animesice/commit/3840470717897f635a3439fe237bed2278846d40))
* **web:** redesign editorial da home — Barlow Condensed, poster cards, ranking e escolhas da semana ([849cace](https://github.com/iarley0/animesice/commit/849cace773a2ff705dc666e54e3cb4b9ee9b4189))
* **web:** redesign public profile as a social identity page ([ece99c6](https://github.com/iarley0/animesice/commit/ece99c6cf24887cd9ac47e9bbc2b5fd8e0a23cc5))
* **web:** redesign public profile as a social identity page ([be3516c](https://github.com/iarley0/animesice/commit/be3516cfdf96a01a5fde5428737efa9e1ba8a417))
* **web:** render Turnstile widget on login and submit token ([2e34f7c](https://github.com/iarley0/animesice/commit/2e34f7c8b735e6c5279ce7cf98c9ac6e688e6eab))
* **web:** render Turnstile widget on login and submit token ([47c415d](https://github.com/iarley0/animesice/commit/47c415d17464b5fbd9ee3f66e8a4951479d2e370))
* **web:** responsividade mobile — grids 2-col, MobileTabBar, safe-area ([59ac848](https://github.com/iarley0/animesice/commit/59ac84808838affe11134a26765aa3789c4e9e93))
* **web:** rótulos dinâmicos por horário no hero e header ([d3d5711](https://github.com/iarley0/animesice/commit/d3d57115930df8656efd4956e6bc6c77dabf43fd))
* **web:** unify public profiles on /users with canonical URLs and typed API contract ([b902709](https://github.com/iarley0/animesice/commit/b90270929f0d96b3d05dbddfa34a21b19d145165))
* **web:** unify public profiles on /users with canonical URLs and typed API contract ([806ffb8](https://github.com/iarley0/animesice/commit/806ffb84de9b7f63b80f6aec3197c76fe0590135))
* **web:** update pagination UI component ([7c28110](https://github.com/iarley0/animesice/commit/7c2811013d94f553e9bd5984fd8ee2823c52f11a))
* **web:** watch party com player sincronizado + presença ([0886814](https://github.com/iarley0/animesice/commit/0886814b881506e2d0feaf1062a11ba4405f9fd9))


### Performance Improvements

* **episode:** use SSR episode numbers for navigation, eliminate redundant fetch ([fd102e4](https://github.com/iarley0/animesice/commit/fd102e4b883781b4b1dd960200d46b5f464ac70e))
* **gacha:** paginate large collections and selectors ([b537201](https://github.com/iarley0/animesice/commit/b5372012554580542ffa1523fb20611883d2ad7f))
* **gacha:** parallelize economy hub initial fetches ([042cffb](https://github.com/iarley0/animesice/commit/042cffb27e63f2d936289a3b6845c9bb1581b51d))
* **gacha:** split market load into full load and wallet refresh ([b89f57f](https://github.com/iarley0/animesice/commit/b89f57f28aa760b4aba5443ac9c6db41071aa1f9))
* **gacha:** usa next/image na previa de animacao ([6044630](https://github.com/iarley0/animesice/commit/6044630a31671a2611e10b15d9841c02a776adc8))
* **hero:** optimize AniList banner image sizes ([616cca0](https://github.com/iarley0/animesice/commit/616cca05a45d83e691f2fbc74c3bd2812c4ec68d))
* **image:** alinha preload do Next com a URL exibida no AdaptiveImage ([c63a0cd](https://github.com/iarley0/animesice/commit/c63a0cd2b4938e1ce882d784cca74d341ee168b8))
* lazy-load motion via LazyMotion and motion/react-m ([c67d86c](https://github.com/iarley0/animesice/commit/c67d86c488608b2f2d15b236afdfffa8e9b06d3d))
* loading states, Suspense streaming, ISR 300s, generateStaticParams, prefetch on hover ([1dcaf48](https://github.com/iarley0/animesice/commit/1dcaf48435f8b59b390b66665c5012ef2fecd47c))
* optimize LCP across slow routes ([49f4e3c](https://github.com/iarley0/animesice/commit/49f4e3ccef864b55d8a0f3af8f45287525ee9d62))
* **player:** add source cache and extraction timer for better UX ([e256875](https://github.com/iarley0/animesice/commit/e25687599fcae5e9cb0e61363d7742f1b06569d4))
* scope transition-all to specific CSS properties ([c2e0388](https://github.com/iarley0/animesice/commit/c2e0388916c60b4ce2fd2544f2b554222e10632b))
* **watch:** prefetch next episode source on playback start ([04d7f98](https://github.com/iarley0/animesice/commit/04d7f983258d238f64624551fec5f57e332aa924))
* **web:** carrega AdSense sob demanda no slot (tira ~1s de thread do load) ([a3811fe](https://github.com/iarley0/animesice/commit/a3811fee638252b7376610617e036edfca4983ed))
* **web:** enable ISR revalidate=60 and next/image on detail and list pages ([cd7c092](https://github.com/iarley0/animesice/commit/cd7c092d59e687c1eb9f9b1ec1687afe388b5875))
* **web:** enable ISR revalidate=60 and next/image on detail and list pages ([527827e](https://github.com/iarley0/animesice/commit/527827edc7a566ee25aa6ccbfdb9f664bfecd48b))
* **web:** fluidez no mobile - sem rAF continuo, blur de slide e parallax no toque ([9e0d6ad](https://github.com/iarley0/animesice/commit/9e0d6ad64f1f814885b051a2daec4d47a41ee7cb))
* **web:** LCP do hero a caminho critico - fetchpriority alto e sem blur-fade inicial ([f7e2163](https://github.com/iarley0/animesice/commit/f7e216319fc672bc0f43062aef70770ea9974cfe))
* **web:** logo do cristal em webp (-88% de payload) ([69a04fe](https://github.com/iarley0/animesice/commit/69a04fe43836e8218354a6a57de7a0359b904cc2))
* **web:** mobile fora do path critico - sem gsap/ogl/fonte extra ([f1c98d5](https://github.com/iarley0/animesice/commit/f1c98d50f5d0bf791dffca7456c1c71a8d4fc136))
* **web:** mobile fora do path critico - sem splash, reflow e Lenis ([eec3e24](https://github.com/iarley0/animesice/commit/eec3e2488bf8b734067db2e53225c767c1002bfc))


### Reverts

* **gacha:** restaura cena three/pixi na revelação ([43f38fc](https://github.com/iarley0/animesice/commit/43f38fc33bfd76e77ff4c007c17b2f33ed5337c6))
* **player:** remove redundant poster img ([aec3810](https://github.com/iarley0/animesice/commit/aec381077fa010a291baf837042291b27a3eb604))
* remove Bing verification tag ([a38f75c](https://github.com/iarley0/animesice/commit/a38f75cec3dd4ca9743d9204ef628ab75fe2ded4))
* restore cyan palette + fix layout-transition anti-pattern ([c78f82f](https://github.com/iarley0/animesice/commit/c78f82fc8d192bc529ad91c0e1a9635cf00bbdec)), closes [#E8DFCC](https://github.com/iarley0/animesice/issues/E8DFCC) [#38E8DA](https://github.com/iarley0/animesice/issues/38E8DA)
* Revert "fix(api): skip refresh attempt when no session cookie" ([b21d5d2](https://github.com/iarley0/animesice/commit/b21d5d23280fe845b68aacb73cd537151f2e57cf))

# [1.81.0](https://github.com/1arley/animesice-back/compare/v1.80.0...v1.81.0) (2026-11-30)


### Features

* **anilist:** add mediaRelations method to AniListClient ([0d7a611](https://github.com/1arley/animesice-back/commit/0d7a61153868717c315ad53f2fd609c416f47f3c))
* **gacha:** add catalog sets, appearances and relation candidates ([3a61424](https://github.com/1arley/animesice-back/commit/3a614240f9862765a8e77e22653554608dc7022e))

# [1.80.0](https://github.com/1arley/animesice-back/compare/v1.79.1...v1.80.0) (2026-11-30)


### Features

* **anime:** add MyAnimeList season calendar endpoint ([154d1f4](https://github.com/1arley/animesice-back/commit/154d1f4488761ad8f7469cd7df0c3fd481f5c73d))

## [1.79.1](https://github.com/1arley/animesice-back/compare/v1.79.0...v1.79.1) (2026-11-29)


### Bug Fixes

* **gacha:** batch roulette config updates and allow random essence prizes ([0427049](https://github.com/1arley/animesice-back/commit/04270494666f3206ea21649d1ba0048efdd823eb))

# [1.79.0](https://github.com/1arley/animesice-back/compare/v1.78.0...v1.79.0) (2026-11-28)


### Features

* **gacha:** Central de Recompensas e Roleta de Prêmios ([#144](https://github.com/1arley/animesice-back/issues/144)) ([6dca893](https://github.com/1arley/animesice-back/commit/6dca893fdb9730359f2a20f64b21b0a752200c7c))

# [1.78.0](https://github.com/1arley/animesice-back/compare/v1.77.0...v1.78.0) (2026-11-28)


### Features

* **notification:** central de notificações administrativas ([#143](https://github.com/1arley/animesice-back/issues/143)) ([935269f](https://github.com/1arley/animesice-back/commit/935269ff6e0066d06e1cf5044a3502555c9c97db))

# [1.77.0](https://github.com/1arley/animesice-back/compare/v1.76.0...v1.77.0) (2026-11-28)


### Features

* **gacha:** add Ampulheta do Éter consumable and cooldown bypass ([#142](https://github.com/1arley/animesice-back/issues/142)) ([c09b8ca](https://github.com/1arley/animesice-back/commit/c09b8ca0b6295b45e8562748734abf1290160315))

# [1.76.0](https://github.com/1arley/animesice-back/compare/v1.75.0...v1.76.0) (2026-11-28)


### Features

* **gacha:** add foil extractor consumable ([8858ea9](https://github.com/1arley/animesice-back/commit/8858ea9d588eec8c157a68501de1062a7df8d559))

# [1.75.0](https://github.com/1arley/animesice-back/compare/v1.74.3...v1.75.0) (2026-11-28)


### Features

* **gacha:** support wishlists for orphan card sets ([b11ac6d](https://github.com/1arley/animesice-back/commit/b11ac6dde282105c7a023e2a7f27169df31e9e8e))

## [1.74.3](https://github.com/1arley/animesice-back/compare/v1.74.2...v1.74.3) (2026-11-27)


### Bug Fixes

* **gacha:** make foil gem operations idempotent ([f9ede12](https://github.com/1arley/animesice-back/commit/f9ede12ede9dcc708cf7ea5c8bcb2396b673fca9))

## [1.74.2](https://github.com/1arley/animesice-back/compare/v1.74.1...v1.74.2) (2026-11-27)


### Bug Fixes

* **gacha:** allow deleting crystal codes with redemptions ([d365ef3](https://github.com/1arley/animesice-back/commit/d365ef330938e3b2b99bc921da67e677d2e2109e))

## [1.74.1](https://github.com/1arley/animesice-back/compare/v1.74.0...v1.74.1) (2026-11-27)


### Bug Fixes

* **anime:** normalize season titles and reuse records ([c86fb99](https://github.com/1arley/animesice-back/commit/c86fb996ba5e3b06f9d0e47deeccfedb1a8aee96))

# [1.74.0](https://github.com/1arley/animesice-back/compare/v1.73.0...v1.74.0) (2026-11-26)


### Features

* **gacha:** add itemsOffered and itemsRequested to trades ([6268ffa](https://github.com/1arley/animesice-back/commit/6268ffae2984bd77eae1b5b67b7027aeaf41e060))

# [1.73.0](https://github.com/1arley/animesice-back/compare/v1.72.0...v1.73.0) (2026-11-26)


### Bug Fixes

* **deps:** patch minimatch advisory ([024b6f9](https://github.com/1arley/animesice-back/commit/024b6f910bde360b42216c9bbe9da785dd39f7f5))
* **gacha:** address trade item escrow review findings ([d2dcee2](https://github.com/1arley/animesice-back/commit/d2dcee22e890869ab58882d406382d0d053d380a))


### Features

* **gacha:** support inventory items in trades ([#140](https://github.com/1arley/animesice-back/issues/140)) ([0df065e](https://github.com/1arley/animesice-back/commit/0df065e95f34a8a775e8c83628b5b7951614f33e)), closes [#130](https://github.com/1arley/animesice-back/issues/130)

# [1.72.0](https://github.com/1arley/animesice-back/compare/v1.71.0...v1.72.0) (2026-11-25)


### Features

* **gacha:** make spin shard bonus chance configurable ([2cd2ea2](https://github.com/1arley/animesice-back/commit/2cd2ea221db97fa371d6ddbcc9c53eee9a5b7fe7))

# [1.71.0](https://github.com/1arley/animesice-back/compare/v1.70.1...v1.71.0) (2026-11-25)


### Bug Fixes

* **admin:** harden MAL cover fetch for external anime ([9611c04](https://github.com/1arley/animesice-back/commit/9611c0420d3420e914dc6c8ae022eaa914bb8eee))


### Features

* **gacha:** add toggle to disable pull posts in community feed ([d2b6823](https://github.com/1arley/animesice-back/commit/d2b682338e020ce6ad83e8490c0ee9de06116712))
* **watchtower:** add incremental anime cover repair ([635692f](https://github.com/1arley/animesice-back/commit/635692f392c754242c2cfa8064542df0a7752549))

## [1.70.1](https://github.com/1arley/animesice-back/compare/v1.70.0...v1.70.1) (2026-11-25)


### Bug Fixes

* **watchtower:** prevent catalog scan starvation ([ef5aa5b](https://github.com/1arley/animesice-back/commit/ef5aa5b614efbe0089766def0b3d9aad7d28da54))

# [1.70.0](https://github.com/1arley/animesice-back/compare/v1.69.0...v1.70.0) (2026-11-22)


### Bug Fixes

* **deps:** override effect to 3.22.5 (ReDoS vulnerability) ([46c7f97](https://github.com/1arley/animesice-back/commit/46c7f971b4c61fba45b9ddc7a0fc1989d6a22463))
* **gacha:** skip skin reward when eligible skin pool is empty ([75ae0ab](https://github.com/1arley/animesice-back/commit/75ae0ab0a3b1396b719b6398ddbd3e9bae5eafbc))
* **gacha:** skip skin reward when no eligible skin for rolled quality ([63992c4](https://github.com/1arley/animesice-back/commit/63992c4e8960e7c09ad1de71e8506bf42a534c3b))


### Features

* **watchtower:** add airingOnly parameter to scanAll ([d827c53](https://github.com/1arley/animesice-back/commit/d827c53ee76a66574dba10b7b853ac42f72f64a2))

# [1.69.0](https://github.com/1arley/animesice-back/compare/v1.68.0...v1.69.0) (2026-11-19)


### Features

* **gacha:** add market age exemption for young verified accounts ([80d92a5](https://github.com/1arley/animesice-back/commit/80d92a565a8564faf4e4d3c94d6a94ab79b7de42))

# [1.68.0](https://github.com/1arley/animesice-back/compare/v1.67.1...v1.68.0) (2026-11-19)


### Features

* add market_account_age_days config for admin control ([e3603cc](https://github.com/1arley/animesice-back/commit/e3603ccade3f0f22a376c3323f61997dfd6c517a))

## [1.67.1](https://github.com/1arley/animesice-back/compare/v1.67.0...v1.67.1) (2026-11-18)


### Bug Fixes

* **gacha:** apply uniform 1-hour cooldown for event claims ([7730058](https://github.com/1arley/animesice-back/commit/7730058b3becd78a95e57cb4bea5d8ffae19f3c9))

# [1.67.0](https://github.com/1arley/animesice-back/compare/v1.66.3...v1.67.0) (2026-11-18)


### Features

* **gacha:** add e2e tests for essence, crystal codes, claim event and ITEM type ([1c953cf](https://github.com/1arley/animesice-back/commit/1c953cffaf5fdb8190fc1c4caf7e55f953735e47))
* **gacha:** add essence, crystal codes, claim event and ITEM type ([7818db0](https://github.com/1arley/animesice-back/commit/7818db0a1b6c78eb97c32b1641a4479da5386880))

## [1.66.3](https://github.com/1arley/animesice-back/compare/v1.66.2...v1.66.3) (2026-11-15)


### Performance Improvements

* **gacha:** trim the odds payload and the official offer selection ([0223513](https://github.com/1arley/animesice-back/commit/02235137acb72737b5aec6c8d92e15c091c4f752))

## [1.66.2](https://github.com/1arley/animesice-back/compare/v1.66.1...v1.66.2) (2026-11-02)


### Bug Fixes

* **gacha:** preserve legacy collection call arguments ([060360a](https://github.com/1arley/animesice-back/commit/060360aa76b9059df1224ac40fd02c119666125b))


### Performance Improvements

* **gacha:** filter inventory results before pagination ([2dbcca4](https://github.com/1arley/animesice-back/commit/2dbcca40dcade122b2761db7c333ae1eb59156aa))

## [1.66.1](https://github.com/1arley/animesice-back/compare/v1.66.0...v1.66.1) (2026-11-02)


### Performance Improvements

* **gacha:** paginate encyclopedia queries in database ([78d2795](https://github.com/1arley/animesice-back/commit/78d2795abc404c8d613852ccfc656c5e913a29be))

# [1.66.0](https://github.com/1arley/animesice-back/compare/v1.65.0...v1.66.0) (2026-11-01)


### Bug Fixes

* **seed:** enfileira scan do inazuma com prioridade do slug ([ba04093](https://github.com/1arley/animesice-back/commit/ba0409324704fcfe5bce410c55e3fd40941f60c8))


### Features

* **watchtower:** prioriza inazuma-eleven na fila de extracao ([4c4b470](https://github.com/1arley/animesice-back/commit/4c4b4700df27f6c75827e64aa1fee2fb45e3ef15))

# [1.65.0](https://github.com/1arley/animesice-back/compare/v1.64.0...v1.65.0) (2026-11-01)


### Features

* **catalog:** pagina listagem do animesdigital e mapeia animesorion ([78edb30](https://github.com/1arley/animesice-back/commit/78edb305efb90b10e2332349fe720a713db8b5bb))
* **catalog:** semeia Inazuma Eleven com audio dublado e fontes mapeadas ([df5e19b](https://github.com/1arley/animesice-back/commit/df5e19b6a684f3a186b6515411144bc9e3f2c78c))

# [1.64.0](https://github.com/1arley/animesice-back/compare/v1.63.1...v1.64.0) (2026-10-31)


### Bug Fixes

* **gacha:** narrow spin slot conflict handling ([93e2058](https://github.com/1arley/animesice-back/commit/93e2058c693072e5ff802a5aa04e042a70e6d7de))


### Features

* **ci:** replace commit-based PR description with LLM-generated title and body ([c1a3abb](https://github.com/1arley/animesice-back/commit/c1a3abbc639426547a8e2ed6c7b3bf7e678afa39))

## [1.63.1](https://github.com/1arley/animesice-back/compare/v1.63.0...v1.63.1) (2026-10-31)


### Bug Fixes

* **deps:** bump rustls to 0.23.46 ([febba6d](https://github.com/1arley/animesice-back/commit/febba6d3f46c2e01a8a8fc87128461c8f1e2757b))

# [1.63.0](https://github.com/1arley/animesice-back/compare/v1.62.0...v1.63.0) (2026-10-31)


### Features

* **gacha:** add foil gem crafting and application ([#129](https://github.com/1arley/animesice-back/issues/129)) ([9b3f77a](https://github.com/1arley/animesice-back/commit/9b3f77a7fb118b28233a61a83cdf62a3ab5840cc))
* **gacha:** bonus de fragmento de 5% no giro (5% dos previews vêm com fragmento) ([#131](https://github.com/1arley/animesice-back/issues/131)) ([94af3e5](https://github.com/1arley/animesice-back/commit/94af3e50ef7b0bf2cbc7bc0a2fd2f393b7dd99c9))

# [1.62.0](https://github.com/1arley/animesice-back/compare/v1.61.1...v1.62.0) (2026-10-31)


### Features

* **catalog:** suporta topanimes no scanner e semeia Avatar Seven Havens ([27db255](https://github.com/1arley/animesice-back/commit/27db25529fbc13078d6ba07c7eaf6d942c88757d))

## [1.61.1](https://github.com/1arley/animesice-back/compare/v1.61.0...v1.61.1) (2026-10-30)


### Bug Fixes

* **gacha:** use computed card value for reroll cost instead of stale stored value ([f1a6b99](https://github.com/1arley/animesice-back/commit/f1a6b997c66c12e52f3ca1f74bd650889bc7ddb7))

# [1.61.0](https://github.com/1arley/animesice-back/compare/v1.60.0...v1.61.0) (2026-10-30)


### Bug Fixes

* **gacha:** reroll cost is now 15% above card value instead of 15% of tier floor ([6dac3b9](https://github.com/1arley/animesice-back/commit/6dac3b932b1c6d16d17220e05fc2141f64970cd9))
* **gacha:** satisfy tsc strictness for adminGrantUserCard condition lookup ([f5b8ac2](https://github.com/1arley/animesice-back/commit/f5b8ac27dc7621476ba3df8ba8f5d7c4877aa506))


### Features

* **gacha:** allow admin grant to specify card condition ([be45782](https://github.com/1arley/animesice-back/commit/be4578273e9d4adabe91b5e2e2dde48e98f0c729))

# [1.60.0](https://github.com/1arley/animesice-back/compare/v1.59.0...v1.60.0) (2026-10-28)


### Features

* **gacha:** conceder carta com qualidade e foil escolhidos ([394a47f](https://github.com/1arley/animesice-back/commit/394a47f238d409058bcc7067bcc84a59e45472c5))

# [1.59.0](https://github.com/1arley/animesice-back/compare/v1.58.0...v1.59.0) (2026-10-27)


### Features

* **streaming:** add source selection and persisted media host trust ([135d19c](https://github.com/1arley/animesice-back/commit/135d19c564fa1afdaea9a7f95375e8874c5aca92))

# [1.58.0](https://github.com/1arley/animesice-back/compare/v1.57.0...v1.58.0) (2026-10-27)


### Bug Fixes

* **embed:** preserve trailing slash in incvideo1 CDN URLs and allow redirect hops to inherit trust ([ffd32c3](https://github.com/1arley/animesice-back/commit/ffd32c3d6f99b40dc1a711971090df935f485320))


### Features

* **gacha:** include details in box rewards ([c452cdc](https://github.com/1arley/animesice-back/commit/c452cdc2acccd45a4b24b9bd0e7d4cc577cd9c1d))

# [1.57.0](https://github.com/1arley/animesice-back/compare/v1.56.0...v1.57.0) (2026-10-24)


### Features

* **gacha:** add item shop availability config and migration ([6fb018d](https://github.com/1arley/animesice-back/commit/6fb018dffabb491cbee602dc526489188500df8d))

# [1.56.0](https://github.com/1arley/animesice-back/compare/v1.55.0...v1.56.0) (2026-10-24)


### Bug Fixes

* **deps:** align Nest adapter and secure runtime ([d557ef2](https://github.com/1arley/animesice-back/commit/d557ef23ae76d26d5aa2e261cc25080e45feddcf))
* **gacha:** validate economy config before write ([c01d557](https://github.com/1arley/animesice-back/commit/c01d55783b79d0298a2ee032b0925bf7219dc52b))
* **gacha:** validate economy config candidates ([751bd40](https://github.com/1arley/animesice-back/commit/751bd4096bf2cc84294152e41dc560cb2d6e5888))


### Features

* **gacha:** add idempotent item operations ([1a9f6f4](https://github.com/1arley/animesice-back/commit/1a9f6f4aec335bfb122c00cc25650a8a6f20c04b))
* **gacha:** add loot box item drops and reroll protection ([26f84d4](https://github.com/1arley/animesice-back/commit/26f84d4bfaccf911d92385d8009e71d311aca8d4))

# [1.55.0](https://github.com/1arley/animesice-back/compare/v1.54.0...v1.55.0) (2026-10-20)


### Features

* **gacha:** allow parallel card trade proposals ([9db9ab6](https://github.com/1arley/animesice-back/commit/9db9ab62fa21128b15c5e7fa713fccdf8a8b2a4e))
* **gacha:** credit crystals for watch time ([c003611](https://github.com/1arley/animesice-back/commit/c003611d99e5f31e08cb0fb4ee4f05b448143bc8))
* **scrape:** resolve meusanimes episodes from the catalog listing ([1fbfe71](https://github.com/1arley/animesice-back/commit/1fbfe71c271e073db392329a5ea96d2d046eea50))

# [1.54.0](https://github.com/1arley/animesice-back/compare/v1.53.2...v1.54.0) (2026-10-18)


### Features

* **watchtower:** auto-unpublish anime when all episodes lose video source ([eb4547c](https://github.com/1arley/animesice-back/commit/eb4547c4f521f52c6bce63a669c7162cd1078184))

## [1.53.2](https://github.com/1arley/animesice-back/compare/v1.53.1...v1.53.2) (2026-10-17)


### Bug Fixes

* **scrape:** resolve episodio pela listagem da pagina do anime ([fbbb4c8](https://github.com/1arley/animesice-back/commit/fbbb4c8ada3aced7cb17c9d10147a6c4eb13fe63))

## [1.53.1](https://github.com/1arley/animesice-back/compare/v1.53.0...v1.53.1) (2026-10-17)


### Bug Fixes

* **topanimes:** resolve player embed csst/fsst/incvideo1 e republica animes reparados ([cd34df5](https://github.com/1arley/animesice-back/commit/cd34df5ee3a2823931fc10aece8994ed3dc2b9cc))

# [1.53.0](https://github.com/1arley/animesice-back/compare/v1.52.2...v1.53.0) (2026-10-17)


### Bug Fixes

* **docker:** pin rustbuild to bookworm to match production glibc ([0c6c759](https://github.com/1arley/animesice-back/commit/0c6c759aa9e3d0ed0594e7fb7a74b8c7ab9cfc9f))
* **watchtower:** stop auto-disabling sources on isolated episode failures ([b1d6ae9](https://github.com/1arley/animesice-back/commit/b1d6ae94b2ba6af0a2c4067aefa8b0469a66cd34))


### Features

* **watchtower:** add Rust repair worker ([0bc98e7](https://github.com/1arley/animesice-back/commit/0bc98e73f33beb6dd82df3fb57886f2b8f87e22c))

## [1.52.2](https://github.com/1arley/animesice-back/compare/v1.52.1...v1.52.2) (2026-10-16)


### Bug Fixes

* **gacha:** return forged card art in trade-up result ([dd4a86d](https://github.com/1arley/animesice-back/commit/dd4a86d6d0164a04077e63db370aefc2834ab212))

## [1.52.1](https://github.com/1arley/animesice-back/compare/v1.52.0...v1.52.1) (2026-10-16)


### Bug Fixes

* **gacha:** roll trade-up condition uniformly and guarantee foil when copies match ([abff389](https://github.com/1arley/animesice-back/commit/abff38965873282314aaa08633deb48619f4f734))
* **social:** point follow notification link at the follower ([b7490fd](https://github.com/1arley/animesice-back/commit/b7490fdc688abfc61fb65ed2e17c358b7e30c2fe))

# [1.52.0](https://github.com/1arley/animesice-back/compare/v1.51.0...v1.52.0) (2026-10-15)


### Bug Fixes

* **embed:** increase meusanimes scrape fetch timeout to 30s ([719825f](https://github.com/1arley/animesice-back/commit/719825f13100f5b97fda5395b92d8c76733526d5))
* **gacha:** validate counterproposal target cards ([24fa164](https://github.com/1arley/animesice-back/commit/24fa1641480dde7a23e9036cad3b5d95df1aa4b6))
* **scrape:** allow slower MeusAnimes responses ([#124](https://github.com/1arley/animesice-back/issues/124)) ([ac7283e](https://github.com/1arley/animesice-back/commit/ac7283e6e5c418ef004a555f03f6f8d0cb2e7c42))


### Features

* **gacha:** add admin card management endpoints ([61b9130](https://github.com/1arley/animesice-back/commit/61b9130d9b53263763cc0f2fd511810def269c0b))
* **gacha:** add card and skin trade-up endpoints ([b98c853](https://github.com/1arley/animesice-back/commit/b98c853a98f32bcd2f2f770de6e2d07c7aa385a4))

# [1.51.0](https://github.com/1arley/animesice-back/compare/v1.50.0...v1.51.0) (2026-10-15)


### Features

* **watchtower:** enhanced load handling with database pooling and backpressure control ([cbc86c9](https://github.com/1arley/animesice-back/commit/cbc86c917cf30f14c151b5498646762596eae6f3))

# [1.50.0](https://github.com/1arley/animesice-back/compare/v1.49.0...v1.50.0) (2026-10-15)


### Bug Fixes

* **upload:** disable avatar caching with no-store header ([5b79ff8](https://github.com/1arley/animesice-back/commit/5b79ff871bc0bbbd5e54dd8d8d257df9bce09296))
* **watchtower,embed:** align specs with real behavior and drop NODE_ENV=test shortcut ([73163a0](https://github.com/1arley/animesice-back/commit/73163a05d7b336e95a6e22929175075879ef6f58))


### Features

* **user:** add cache busting to avatar URLs ([0e8eec2](https://github.com/1arley/animesice-back/commit/0e8eec22cd3927f52c386803a270c97c4c7c1be3))
* **watchtower,streaming:** add catalog absence tracking with auto-unpublish and audio support ([a35d001](https://github.com/1arley/animesice-back/commit/a35d001b359ab5ebb1d275fc611b60f2657e0770)), closes [#catalog-tracking](https://github.com/1arley/animesice-back/issues/catalog-tracking)

# [1.49.0](https://github.com/1arley/animesice-back/compare/v1.48.0...v1.49.0) (2026-10-14)


### Features

* **streaming:** add job resumption for expired extraction leases ([b437038](https://github.com/1arley/animesice-back/commit/b43703829ccc40d7f01ab1f8ebbfacd3b5582544))

# [1.48.0](https://github.com/1arley/animesice-back/compare/v1.47.0...v1.48.0) (2026-10-13)


### Features

* **embed:** confia em host de mídia que o próprio scraper validou ([5553ccf](https://github.com/1arley/animesice-back/commit/5553ccfc78781c642e2bc2959d239d356f2dc2b6))

# [1.47.0](https://github.com/1arley/animesice-back/compare/v1.46.1...v1.47.0) (2026-10-13)


### Features

* **streaming:** adiciona topanimes e animesorion como fontes e adapta slugs por fonte ([2a62e3d](https://github.com/1arley/animesice-back/commit/2a62e3d29e167b3e9fad009891fdc576b28f7a96))

## [1.46.1](https://github.com/1arley/animesice-back/compare/v1.46.0...v1.46.1) (2026-10-13)


### Bug Fixes

* **scrape:** stop retrying providers that return 403 ([3b3edbf](https://github.com/1arley/animesice-back/commit/3b3edbfee3f4ec5d40b2890cc246f8330e5c8404))

# [1.46.0](https://github.com/1arley/animesice-back/compare/v1.45.3...v1.46.0) (2026-10-13)


### Bug Fixes

* **sweep:** detecção local de expiração + filtro slug + Dockerfile sem chown duplicado ([2fd0f29](https://github.com/1arley/animesice-back/commit/2fd0f299c03f8b91c9b042717503b67142939f93))


### Features

* **scheduler:** sweep roda a cada 15 min no cron existente ([71861ab](https://github.com/1arley/animesice-back/commit/71861abafbcf873b0a38f9b14fd6fe28e37af956))

## [1.45.3](https://github.com/1arley/animesice-back/compare/v1.45.2...v1.45.3) (2026-10-13)


### Bug Fixes

* **scrape:** busca animesonlinecc quando o slug da fonte difere ([80a92b4](https://github.com/1arley/animesice-back/commit/80a92b4b0530e7305ed0e73ae215e1240611b946))

## [1.45.2](https://github.com/1arley/animesice-back/compare/v1.45.1...v1.45.2) (2026-10-13)


### Bug Fixes

* **stream:** ativa fallback cross-source em produção ([347389d](https://github.com/1arley/animesice-back/commit/347389d72c4d080fd4bdb46cad2d4e65a6abf5e9))

## [1.45.1](https://github.com/1arley/animesice-back/compare/v1.45.0...v1.45.1) (2026-10-13)


### Bug Fixes

* **scrape:** fallback animesonlinecc com slug resolvido ([47b854a](https://github.com/1arley/animesice-back/commit/47b854aaab9e2a16d158ee330ef86ec822cd7ed3))

# [1.45.0](https://github.com/1arley/animesice-back/compare/v1.44.0...v1.45.0) (2026-10-12)


### Bug Fixes

* **watchtower:** deriva externalKey do Meus Animes pela URL do catálogo certo ([40a825b](https://github.com/1arley/animesice-back/commit/40a825beaa112e4d2c0d59bfb343ffdb246c23e0))
* **watchtower:** recheck mapped AnimesDigital catalogs ([26312d4](https://github.com/1arley/animesice-back/commit/26312d44656db74ed90f13f458dd665dc2d32ca5))


### Features

* **gacha:** expoe id do dono no card da enciclopedia ([3da6b40](https://github.com/1arley/animesice-back/commit/3da6b40d8038e273f159878f56da102dfbb500f6))
* **users:** inclui skin de gacha equipada no select ([6fe19d1](https://github.com/1arley/animesice-back/commit/6fe19d1266e30650b5cf78ca4a4b5f74dafe1d09))


### Performance Improvements

* **gacha:** encurta animacao padrao do giro do gacha ([d8a754c](https://github.com/1arley/animesice-back/commit/d8a754c5631177bbe4e487d40d9d29bfe4cc8baf))

# [1.44.0](https://github.com/1arley/animesice-back/compare/v1.43.0...v1.44.0) (2026-10-12)


### Features

* **gacha:** posta skin pulls e expõe giros recentes de skins ([c81ced0](https://github.com/1arley/animesice-back/commit/c81ced021e3c3c04bd60edd39c5d4d6756720729))

# [1.43.0](https://github.com/1arley/animesice-back/compare/v1.42.0...v1.43.0) (2026-10-11)


### Features

* **gacha:economy:** add night market status endpoint ([826f6d7](https://github.com/1arley/animesice-back/commit/826f6d7ec4ce89f32da7c48479f3e2f7660fc429))

# [1.42.0](https://github.com/1arley/animesice-back/compare/v1.41.0...v1.42.0) (2026-10-11)


### Features

* **perfil:** capa de perfil e vitrine de cartas no perfil público ([55754b6](https://github.com/1arley/animesice-back/commit/55754b6544bd6092b3f507562d654cd7aa01493e))
* **perfil:** recorte, seções ordenadas e fundo no showcase do perfil ([9dcfe15](https://github.com/1arley/animesice-back/commit/9dcfe152643d0bffbcb12aa4e0a7def3a6a68ace))

# [1.41.0](https://github.com/1arley/animesice-back/compare/v1.40.1...v1.41.0) (2026-10-11)


### Features

* **gacha/economy:** reequilibra lootboxes com novas categorias de prêmio ([c826c97](https://github.com/1arley/animesice-back/commit/c826c97b76b64864a45ce97b4f8967509824adc5))

## [1.40.1](https://github.com/1arley/animesice-back/compare/v1.40.0...v1.40.1) (2026-10-11)


### Bug Fixes

* **gacha/economy:** mescla pesos por camada e valida box_category_weights ([055cfb9](https://github.com/1arley/animesice-back/commit/055cfb9b87ffacad0912f2eeb7413bf05c0aa323))

# [1.40.0](https://github.com/1arley/animesice-back/compare/v1.39.0...v1.40.0) (2026-10-11)


### Bug Fixes

* **gacha/economy:** exige carta vinculada para ocultar e resgatar skins ([7d4d882](https://github.com/1arley/animesice-back/commit/7d4d882766dee1edc7740990e6e86a7e3ac35471))


### Features

* **gacha/economy:** restrict skin offers to owned cards ([f02d51c](https://github.com/1arley/animesice-back/commit/f02d51c1a7802aa576e18f5fc97a282c725b08f9))
* **gacha:** exclusão real de skins e config de animação do giro ([0090157](https://github.com/1arley/animesice-back/commit/0090157e44a18bb219dcfcd21f244cef749ec415))

# [1.39.0](https://github.com/1arley/animesice-back/compare/v1.38.0...v1.39.0) (2026-10-09)


### Features

* **gacha:** substitui foil NEGATIVE por PRISM ([b3fc05d](https://github.com/1arley/animesice-back/commit/b3fc05d0d0524123b91b327592f6f316b2e8c309))

# [1.38.0](https://github.com/1arley/animesice-back/compare/v1.37.0...v1.38.0) (2026-10-08)


### Features

* **scrape:** cobre animesonline e animesdigital no scraper Rust ([aa3199a](https://github.com/1arley/animesice-back/commit/aa3199af51afb6d12a70ff80c1200d38626b1109))

# [1.37.0](https://github.com/1arley/animesice-back/compare/v1.36.2...v1.37.0) (2026-10-08)


### Bug Fixes

* **economy:** validate foil snapshot objects ([e3db264](https://github.com/1arley/animesice-back/commit/e3db264892da49c7daa46732ed33bd1831caed60))
* **gacha:** backfill de escrow e cancela propostas legadas conflitantes ([144c1ad](https://github.com/1arley/animesice-back/commit/144c1ad0d013a788eafec24581f7a09ed4faba99))


### Features

* **gacha:** escrow e Cristais nas trocas, com contraproposta ([6c7920a](https://github.com/1arley/animesice-back/commit/6c7920a5f81020d6e0a93d19ca19d5e574421c3c))
* **gacha:** expõe pesos de raridade e pity em /gacha/economy/odds ([9e046da](https://github.com/1arley/animesice-back/commit/9e046da00fd9cac8a36ab87ee07189a8690b5ee1))
* **gacha:** foils INK e NEGATIVE ([247043f](https://github.com/1arley/animesice-back/commit/247043ff9b6f98d7e7864fadf5cb819999fa9b76))

## [1.36.2](https://github.com/1arley/animesice-back/compare/v1.36.1...v1.36.2) (2026-10-08)


### Bug Fixes

* **gacha:** informa crystals reservados em trocas ([936e4d3](https://github.com/1arley/animesice-back/commit/936e4d3737ca6f41df0e3128692efd05bbbbf97b))

## [1.36.1](https://github.com/1arley/animesice-back/compare/v1.36.0...v1.36.1) (2026-10-08)


### Bug Fixes

* **deploy:** aplica migrations no entrypoint da imagem ([a248e45](https://github.com/1arley/animesice-back/commit/a248e454ded5bde6edc5665335fa15e20da17597))

# [1.36.0](https://github.com/1arley/animesice-back/compare/v1.35.0...v1.36.0) (2026-10-08)


### Features

* **gacha:** escrow e Cristais nas trocas, com contraproposta ([#119](https://github.com/1arley/animesice-back/issues/119)) ([a3869e8](https://github.com/1arley/animesice-back/commit/a3869e8313c0b13edd089dec45506257f9e21eda))
* **gacha:** foils INK e NEGATIVE ([#120](https://github.com/1arley/animesice-back/issues/120)) ([ae52517](https://github.com/1arley/animesice-back/commit/ae52517d4b1058f34029eca84bf83a6039a8b605))

# [1.35.0](https://github.com/1arley/animesice-back/compare/v1.34.0...v1.35.0) (2026-10-07)


### Features

* **gacha:** lista, apaga e valida skins no admin ([#118](https://github.com/1arley/animesice-back/issues/118)) ([57f8abc](https://github.com/1arley/animesice-back/commit/57f8abc9e61f241ed9e79c4f34b33ec39244a689))

# [1.34.0](https://github.com/1arley/animesice-back/compare/v1.33.1...v1.34.0) (2026-10-07)


### Bug Fixes

* **admin:** constrain MAL API request target ([0ab1577](https://github.com/1arley/animesice-back/commit/0ab15778d2f7d658ed688993145a930a2a6edaa0))
* **admin:** import MAL and AniList external works ([e160835](https://github.com/1arley/animesice-back/commit/e160835dd7f423e8959876b1748033880e262c1a))
* **admin:** optional-chain MAL media type match group ([273eb68](https://github.com/1arley/animesice-back/commit/273eb688032737dbc2c715256fe7e0ed1a013325))
* **admin:** resolve external anime import conflict ([e4c0e5b](https://github.com/1arley/animesice-back/commit/e4c0e5b70ed53b1f9aee56a638047abb201b9b86))
* **ci:** invoke dotenv-cli directly in checks ([8d1e390](https://github.com/1arley/animesice-back/commit/8d1e39007913c20ca02dcf53a43ed9c44b469eb0))
* **deps:** update vulnerable production packages ([49486b1](https://github.com/1arley/animesice-back/commit/49486b1830939ea53cd50cf8f693611e7e495797))
* **gacha:** mede o limite do SVG de verso em bytes e sobe o body limit ([b67ad80](https://github.com/1arley/animesice-back/commit/b67ad8056f609d3ac4aa8f6fa4b3f6ab5cee0c47))
* **gacha:** preserve zero credits and wishlist metadata ([8316c64](https://github.com/1arley/animesice-back/commit/8316c641f9ff134f4f73a9301c12c40691c13ee9))
* **test:** add notification.create mock for trade notification tests ([bfcea4d](https://github.com/1arley/animesice-back/commit/bfcea4d098d321732737677b5a5552c266d081b1))


### Features

* **admin:** allow any HTTPS URL for external anime, keep MAL/AniList auto-fetch ([f178598](https://github.com/1arley/animesice-back/commit/f1785982b63db7c335f2e207bcd7280fc79264e1))
* endpoint de donos de carta e campo imageHidden nas listagens ([aec0d53](https://github.com/1arley/animesice-back/commit/aec0d532d18cb4f4d72820893500e6de5ff12286))
* **gacha:** notificações para trocas entre jogadores e propostas de mercado recusadas/canceladas ([ae8a554](https://github.com/1arley/animesice-back/commit/ae8a5543fe9e33dc6b9fd0c6617b02af295ea92b))
* **gacha:** pagina cartas e conjuntos da wishlist de forma independente ([#110](https://github.com/1arley/animesice-back/issues/110)) ([e544df1](https://github.com/1arley/animesice-back/commit/e544df1f5a72149ff4d17505b3cdb1989e957a9a))

## [1.33.1](https://github.com/1arley/animesice-back/compare/v1.33.0...v1.33.1) (2026-10-04)


### Bug Fixes

* calculate value and rankedValue by rarity, condition, foil and edition for store cards and box rewards ([41fbb6e](https://github.com/1arley/animesice-back/commit/41fbb6ecaabed4afeb8b128eff08f4ee4c690282))

# [1.33.0](https://github.com/1arley/animesice-back/compare/v1.32.1...v1.33.0) (2026-10-03)


### Bug Fixes

* **gacha:** mensagem de capa em assertEquippable e serializa setLoadout ([e1d9a0a](https://github.com/1arley/animesice-back/commit/e1d9a0a1119040128adfbad99ac64fed44c51158))


### Features

* **gacha:** adiciona loadout equipado de moldura e destaque ([bca4324](https://github.com/1arley/animesice-back/commit/bca43240226fd14b49dec8bb4a6373a37c9fc12c))

## [1.32.1](https://github.com/1arley/animesice-back/compare/v1.32.0...v1.32.1) (2026-10-03)


### Bug Fixes

* **api:** aceita SVG grande no admin de capas e devolve 413 em payload excedente ([#105](https://github.com/1arley/animesice-back/issues/105)) ([48bfd74](https://github.com/1arley/animesice-back/commit/48bfd74ccdd02768218cd9eee9584accc3c9cd3f))

# [1.32.0](https://github.com/1arley/animesice-back/compare/v1.31.0...v1.32.0) (2026-10-03)


### Features

* **gacha:** persiste revelacao do Mercado Noturno e torna a oferta semanal ([de98d46](https://github.com/1arley/animesice-back/commit/de98d4676f932d8d6084bd575820cd1fe8cb68f3))

# [1.31.0](https://github.com/1arley/animesice-back/compare/v1.30.1...v1.31.0) (2026-10-03)


### Bug Fixes

* **gacha:** remover userId do select público de anúncios do mercado ([bb8d1bc](https://github.com/1arley/animesice-back/commit/bb8d1bc3f5d06063afa854612e13be9183c9bd58))
* **notifications:** tolerar falha de transação no list retornando lista vazia ([2516828](https://github.com/1arley/animesice-back/commit/251682828ba7fece825da59f8b14a8074ae0583b))


### Features

* **gacha:** adiciona ofertas de troca no mercado ([1d8e74d](https://github.com/1arley/animesice-back/commit/1d8e74d6139016f764d8ef32e4190b7dc6f46df7))

## [1.30.1](https://github.com/1arley/animesice-back/compare/v1.30.0...v1.30.1) (2026-10-02)


### Bug Fixes

* **ci:** gate image publish on actual releases ([bb21197](https://github.com/1arley/animesice-back/commit/bb21197aa59691619a1baa59e037e86969030dd0))
* **lint:** remover type assertions desnecessárias em outboundFetch ([d259e92](https://github.com/1arley/animesice-back/commit/d259e92235dfc885e9c0313baac17823cb821b6f))
* **watchtower:** resolve extraction and source issues ([bbeb4a6](https://github.com/1arley/animesice-back/commit/bbeb4a6aa6d7d79b7bc10222159ced9ce389bd93))

# [1.29.0](https://github.com/1arley/animesice-back/compare/v1.28.0...v1.29.0) (2026-09-28)


### Bug Fixes

* alinha scrape.service.spec com construtor apos remocao de fontes ([e3ffbb4](https://github.com/1arley/animesice-back/commit/e3ffbb4fe3571863b1e12629656f37730c242a01))
* alinha specs watchtower e scrape com SOURCE_IDS pos-ca81689 ([e1e0045](https://github.com/1arley/animesice-back/commit/e1e00454949742051453dfc24fd1aef68fe5a06f))
* **anime:** public catalog always filters published=true ([443ea47](https://github.com/1arley/animesice-back/commit/443ea47ee8a6436150c49cfaa09c200e67e69192))
* **api:** melhora tratamento de erros sem regressão ([4f6ae77](https://github.com/1arley/animesice-back/commit/4f6ae776634fffa64f43824be230c83ab8c0dae7))
* **auth:** adjust refresh token reuse tests for persistent token behavior ([50b5d04](https://github.com/1arley/animesice-back/commit/50b5d04fda11434c4f4461d96142c7e31fcad58c))
* **auth:** adjust refresh token reuse tests for persistent token behavior ([#67](https://github.com/1arley/animesice-back/issues/67)) ([6876169](https://github.com/1arley/animesice-back/commit/687616970190d099fc5a44f7395cf9dc6f02fa5b))
* **auth:** align role cookie with refresh cookie options ([1b5b688](https://github.com/1arley/animesice-back/commit/1b5b688c0dc62af2b976199f4e8f0077168aa6a6))
* **auth:** make refresh rotation atomic ([661dc94](https://github.com/1arley/animesice-back/commit/661dc94a38dd2224fea42d8b1600ad937e9680d7))
* **auth:** reuse current refresh token on refresh ([605ab0a](https://github.com/1arley/animesice-back/commit/605ab0a75fa3378a6088895ab65654cd9f0c3420))
* **auth:** transactionalize password reset + add Turnstile timeout ([f7ff24c](https://github.com/1arley/animesice-back/commit/f7ff24c4b4c84eb1c721711de97ccf0eb010a89d))
* **billing:** add AbortController timeouts to LivePix fetch calls ([f3246ba](https://github.com/1arley/animesice-back/commit/f3246ba6848bbd6ecb382270cc7b6cadef4a75b8))
* **billing:** use payments:write scope when creating LivePix bypass charges ([57f07e0](https://github.com/1arley/animesice-back/commit/57f07e0bcaeef108e0fa4ce4b2ac7dfc02dcdd2b))
* **ci:** restore backend test compatibility ([c58a289](https://github.com/1arley/animesice-back/commit/c58a2893d564b73e46e94b7e2cd14e8e209f26c0))
* corrige lint de reject no rust-scraper e campo rankedValue no teste de ranking ([fff9a87](https://github.com/1arley/animesice-back/commit/fff9a877ac2c192ae76686b1ed5c97799c54886f))
* **deps:** força multer ^2.3.0 via overrides contra GHSA DoS ([df6f002](https://github.com/1arley/animesice-back/commit/df6f0021cb26514584eb88063fd2bb6ce6da1dea))
* **deps:** override multer vulnerability ([3786f20](https://github.com/1arley/animesice-back/commit/3786f202f9cb440aea41a8d8016e7e86daa79d8e))
* disable unavailable scrape sources ([ca81689](https://github.com/1arley/animesice-back/commit/ca816899d4934c84d92bfcc96234c409d3c9cb49))
* **economy:** drop unused ReviewSaleDto import (lint gate) ([7e38ece](https://github.com/1arley/animesice-back/commit/7e38ece4767944a2d74e035d23f46d0f36756fe5))
* **economy:** review fixes - pagination, seeded random, timing-safe webhook, ParseUUIDPipe, FOR UPDATE ([c6c1d63](https://github.com/1arley/animesice-back/commit/c6c1d63fc10d00066221964f663691bb848417b8))
* **embed:** add vidcache.net:8166 to allowed non-default ports ([1e46892](https://github.com/1arley/animesice-back/commit/1e46892f4c5b0b34c473e13cb60a41964ac8ebc5))
* **embed:** allow vidcache.net:8161 media port in proxy allowlist ([6b3ca0f](https://github.com/1arley/animesice-back/commit/6b3ca0f06b844480ce4ea957808710523deecd55))
* **embed:** resolve segmentos HLS relativos na reescrita da playlist ([c544a2f](https://github.com/1arley/animesice-back/commit/c544a2f98db8891966da127b7f66a51a40f52f80))
* **embed:** rewrite HLS segment URLs to route through media proxy ([4c0d096](https://github.com/1arley/animesice-back/commit/4c0d096ca8024cf24b40eb4c77989465472ba25a))
* **embed:** rewrite HLS segment URLs to route through media proxy ([33e2a01](https://github.com/1arley/animesice-back/commit/33e2a01bf4d9ed93741d29c0ac54528afda568df))
* **embed:** support subdomains in non-default port allowlist check ([56f6550](https://github.com/1arley/animesice-back/commit/56f6550496d2ec5030def1afaf13301ab264e3cd))
* finaliza alinhamento specs fonte disabled e probe 404 tioanime ([1e9ee33](https://github.com/1arley/animesice-back/commit/1e9ee335e275bfe4260506fb83d3234c48429fc2))
* fire-and-forget unhandled notifications + filter visible comments ([9b03a45](https://github.com/1arley/animesice-back/commit/9b03a456789f3300bccb6780fc4810db7c8d4bb2))
* **gacha:** disable daily card roll ([dc693af](https://github.com/1arley/animesice-back/commit/dc693afa85b23d0080a7ef7bfad68465ee07b14c))
* **gacha:** expõe coleção pública sem quebrar a privacidade ([4e4947f](https://github.com/1arley/animesice-back/commit/4e4947f1fa3be1b40cc1c4ef477f7f5e888fcc1a))
* **gacha:** harden crystal code CRUD ([6607232](https://github.com/1arley/animesice-back/commit/66072323452719166c58a3718bd2a2be8f19ef6c))
* **gacha:** make claims atomic and use LivePix payments ([59369ee](https://github.com/1arley/animesice-back/commit/59369ee505a23f6d714608fff40affe2f014e1be))
* **gacha:** malCharacterId sintetico em carta manual do admin ([3d87ba2](https://github.com/1arley/animesice-back/commit/3d87ba2128d6266235b7c043899524c364604f87))
* **gacha:** raise trade card limit from 3 to 5 per side ([3272b38](https://github.com/1arley/animesice-back/commit/3272b3897e7b0acc8b6897e59f8e5b451e477c60))
* **gacha:** recalibra curva de valor das raridades e bônus de edição proporcional ([3d1b70c](https://github.com/1arley/animesice-back/commit/3d1b70c58a88ee09f5fbb2dd07c5a0a35b9b945a)), closes [#1](https://github.com/1arley/animesice-back/issues/1) [#10](https://github.com/1arley/animesice-back/issues/10)
* **gacha:** reroll cost = card value + 15% (was 10% of value) ([dc3721c](https://github.com/1arley/animesice-back/commit/dc3721c5923213bba96509b0f7aaad4ffed094ea))
* **gacha:** return dailyClaimedToday in GET /gacha/crystals response ([0810d6b](https://github.com/1arley/animesice-back/commit/0810d6bc39a52328b99234d2b1606808a87b2385))
* **gacha:** tolerate null svg in card-back sanitizer ([af83ef0](https://github.com/1arley/animesice-back/commit/af83ef08f3290e4271531a1af0fd5f4544d741e3))
* grava updatedAt ao salvar avatar e garante default na tabela ([20b74a5](https://github.com/1arley/animesice-back/commit/20b74a55094810f9e3b7b83e6563f6ae565517c5))
* increase avatar max size from 50KB to 1MB ([7417938](https://github.com/1arley/animesice-back/commit/74179381a7a702a0bc4683e83c8f8b7688dd3efb))
* reject placeholder videos during extraction ([931e5e8](https://github.com/1arley/animesice-back/commit/931e5e8438031f71e2d82db69c03c84e202b9453))
* remapeia teste de scrape para meusanimes sem reintroduzir fonte morta ([7a8c6eb](https://github.com/1arley/animesice-back/commit/7a8c6ebf9ed58d0fb9d7eecec3d952633728437d))
* restore animefire source test contracts ([e374a17](https://github.com/1arley/animesice-back/commit/e374a17428d16f75b0861884a449cd081b2bc76a))
* **scrape:** pula retry Xvfb quando token Blogger nem carrega ([015daae](https://github.com/1arley/animesice-back/commit/015daaec57ff357d18f5365fa6e1e128e08acde6))
* **security:** corrige vulnerabilidades de auditoria no backend ([db75584](https://github.com/1arley/animesice-back/commit/db75584c876e8004698c6f8f0093595ebc70fe37))
* serialize gacha remainder and probe async sources ([e920a95](https://github.com/1arley/animesice-back/commit/e920a953fc5b7af6e1d221a5ac7a88756978db27))
* **social:** gate post detail by profilePublic + fix interleaved pagination ([d245d6a](https://github.com/1arley/animesice-back/commit/d245d6ad889d35343fb62d9e02665035de23b386))
* **stream:** accept embed sources from async jobs ([2a0861b](https://github.com/1arley/animesice-back/commit/2a0861bbb8056f93f18bc6f221988f56fad78be6))
* **streaming:** fallback embedUrl iframe quando extração falha sem .mp4 ([de07082](https://github.com/1arley/animesice-back/commit/de070822ada6ccbef52b9f5eb6ce79fdc2f2f73b))
* **streaming:** persiste extraction jobs no Postgres com dedup e lease ([ee1ee7a](https://github.com/1arley/animesice-back/commit/ee1ee7a9ed2b92628fdda9c3ff9a13126da0dbb9))
* **streaming:** remove fallback embedUrl iframe when extraction fails ([a3bd31a](https://github.com/1arley/animesice-back/commit/a3bd31ac87471830039c030b7878ea44c0d72773))
* **streaming:** restore backendOrigin host allowlist and prod guard ([b2fad7d](https://github.com/1arley/animesice-back/commit/b2fad7d8c8c3ed7ca149062f180910f32c95a0f8))
* **streaming:** skip liveness on resolve and fall back to last known videoUrl ([de1019b](https://github.com/1arley/animesice-back/commit/de1019b69f37bedad9fd2647d5ad4f35455a1df3))
* **streaming:** source/async devolve source direto quando vídeo está pronto ([9f595fd](https://github.com/1arley/animesice-back/commit/9f595fddbee021368618e4ec1bd9b923fa9517d8))
* **streaming:** treat upstream 5xx as dead and validate fresh URLs before saving ([be861e0](https://github.com/1arley/animesice-back/commit/be861e0de5e40ce292f568789dd94d08082cdbe5))
* **tests:** align specs with current service behavior ([09bc175](https://github.com/1arley/animesice-back/commit/09bc1751f11e41f68b2b222118b7f0b3bde875d3))
* transações atômicas em trade/settle/upvote, keyset cursor no sync, reconciliação de pagamento e timeout no fetchSafeRaw ([6c0ff31](https://github.com/1arley/animesice-back/commit/6c0ff314d69f747560c4fc61dec34e0bc403bd9b))
* use contentType column in AvatarFile queries ([d2c74a3](https://github.com/1arley/animesice-back/commit/d2c74a3bb3619f170072527d92878cc9301da08e))
* **user:** serialize featuredRemainder BigInt in me endpoint ([66ef6e3](https://github.com/1arley/animesice-back/commit/66ef6e346c9de42e3e5b9c6418e74bce8c42c018))
* valida X server vivo antes de reusar DISPLAY no fallback Xvfb ([419ac41](https://github.com/1arley/animesice-back/commit/419ac41d092f8e64da619f68107d1abc109b4464))
* validate numeric filters + align avatar column names ([c042804](https://github.com/1arley/animesice-back/commit/c042804d51872352f2f39dacb67cc2f228e2ee7a))
* **watchtower:** adult sync em background sem bloquear app.listen() ([593b553](https://github.com/1arley/animesice-back/commit/593b55367f1229d6de1be0ca372d53008f40bcbf))
* **watchtower:** cast int no enqueueMany para destravar GAP_CHECK ([236ee68](https://github.com/1arley/animesice-back/commit/236ee68ddd6116ba8ac44274f546945a74072ac1))
* **watchtower:** deduplica dedupeKey no GAP_CHECK para evitar 21000 do ON CONFLICT ([73a8955](https://github.com/1arley/animesice-back/commit/73a8955aa4e1bde7e42481a38b3904fd684e12c2))
* **watchtower:** select shared adult source fields ([ec5a267](https://github.com/1arley/animesice-back/commit/ec5a2670d2f1e79d2880df997e2d638bebbca2f2))
* **watchtower:** sync adult catalog on startup ([76dc1fc](https://github.com/1arley/animesice-back/commit/76dc1fcf2cc9bb544bbf65c018b779e40e4722a6))


### Features

* add crystal codes system ([0ad8e7d](https://github.com/1arley/animesice-back/commit/0ad8e7d72532329eda371a454f66360e2de36c7e))
* add gacha skins and database avatars ([232954c](https://github.com/1arley/animesice-back/commit/232954cb8b79b176f60879bf4a780076928bdb0a))
* add rust scraper for meusanimes ([d8d4030](https://github.com/1arley/animesice-back/commit/d8d40309cf78a8d53a83efd73be592d8f6c64c9e))
* **admin:** audit decorators, season param on episodes, mutation log endpoint ([b462cb1](https://github.com/1arley/animesice-back/commit/b462cb1a36e96d419d39a118da0ebbf241c0d9e8))
* **admin:** criar obra externa via MAL/AniList e bonus diario 200 ([80bdc76](https://github.com/1arley/animesice-back/commit/80bdc763f2b40f155d77d923b5ea03a5ecba87ba))
* **app:** register global MaintenanceInterceptor ([afe9c21](https://github.com/1arley/animesice-back/commit/afe9c2189f4722d4d3d53534aba1a1d88558a118))
* **auth:** refresh token rotation, shorter access token, brute-force fixes ([a032d12](https://github.com/1arley/animesice-back/commit/a032d1286143fc154cd00ddfe529fe607be47f3b))
* **auth:** reject banned users at login, refresh, and registration ([ce8f8d8](https://github.com/1arley/animesice-back/commit/ce8f8d8c489de6cb616df39b5739957d7b03d3ae))
* **catalog:** oculta catalogo adulto da vitrine com opt-in na busca ([853b3c3](https://github.com/1arley/animesice-back/commit/853b3c3090fafc92e4d884b62a3fd80824e1f73e))
* full CRUD for crystal codes (get/update/delete) ([098efff](https://github.com/1arley/animesice-back/commit/098efffaf9a1d6bbb862e5a532b0495db5a17c44))
* **gacha:** 5 giros/hora com preview, claim 1/12h e bypass LivePix ([f737470](https://github.com/1arley/animesice-back/commit/f737470031874bc36e060b2513f84e7e2acbc92c))
* **gacha:** 7 tiers de raridade, pity em EPICA+ e filtros nos endpoints admin ([46c60e9](https://github.com/1arley/animesice-back/commit/46c60e9f6ac70c1c84cd6e2eca4cab252df122af))
* **gacha:** add admin card controls and value overrides ([9ecf724](https://github.com/1arley/animesice-back/commit/9ecf72471fe84309b315395457401c27d8c2f776))
* **gacha:** add apply-ranking — pays crystals to commit reroll points to ranking ([f68e3ff](https://github.com/1arley/animesice-back/commit/f68e3ffca06a42164f0c15b084b6e0f8894af069))
* **gacha:** add burn system, UserCard status filtering, and repricing ([e7b1943](https://github.com/1arley/animesice-back/commit/e7b19436285f1c21e52797cc716a54265217825c))
* **gacha:** add card publication workflow and active pool filtering ([35ca29e](https://github.com/1arley/animesice-back/commit/35ca29e442ca2286999b9f391b199f0655304b44))
* **gacha:** add card wishlist with toggle endpoints and profile listing ([07311ff](https://github.com/1arley/animesice-back/commit/07311ff870084a5d5bd71de24328996200d82da9))
* **gacha:** add card-back shop, dynamic rarities, collections and encyclopedia filters ([fe13a9e](https://github.com/1arley/animesice-back/commit/fe13a9e8215f6c0bfd25acb0b90f11262125e652))
* **gacha:** add featured rewards database schema and migration ([281b234](https://github.com/1arley/animesice-back/commit/281b234af80ffff1d1764531078c6a348217d56e))
* **gacha:** add GET /gacha/card-backs/:key endpoint ([963b3a0](https://github.com/1arley/animesice-back/commit/963b3a0e3b050d839c9047ac9c301a7c786e920d))
* **gacha:** add rarities, collections, card backs and original owner tables ([8d026d5](https://github.com/1arley/animesice-back/commit/8d026d575f451056ce82080190cfde8b04c025c2))
* **gacha:** add skin catalog, spins and equipment ([9de018f](https://github.com/1arley/animesice-back/commit/9de018f8c20ef21ebcd6c6b912a42c64cf1e2010))
* **gacha:** adiciona coleção e carta destacada ([51dbafa](https://github.com/1arley/animesice-back/commit/51dbafa3ca64aaacadd8cb3561493095e57c0701))
* **gacha:** adiciona gacha waifu com roll diario, pity e feed ([083e766](https://github.com/1arley/animesice-back/commit/083e76633fd773d33346a747757e5b802db15b92))
* **gacha:** allow equipping any owned cosmetic as card back ([08e774e](https://github.com/1arley/animesice-back/commit/08e774e5b58382a39e328977dfdb088b8aa3d3d8))
* **gacha:** backfill alternate skin images ([8a2353e](https://github.com/1arley/animesice-back/commit/8a2353e353fa2f803e31422bfa0b0aa5919bbb85))
* **gacha:** backfill skin images from official MAL API ([4e37553](https://github.com/1arley/animesice-back/commit/4e3755363187762972f18490a7f877f8882764b0))
* **gacha:** claim lock per rarity + crystal economy ([080640b](https://github.com/1arley/animesice-back/commit/080640b2f1f6e0f0d81d1365c3e36547cf2a149a))
* **gacha:** crystal economy config-driven + billing LivePix ([eb217f3](https://github.com/1arley/animesice-back/commit/eb217f3a277e1c2fa6f0663bf653f51218555a49))
* **gacha:** enciclopédia da coleção e flag de conjunto completo no perfil ([84f7d01](https://github.com/1arley/animesice-back/commit/84f7d013b38fca152c097ca429828ad06f696a20))
* **gacha:** endpoints admin para pool de cartas, concessão, remoção e reset de roll ([c450ec6](https://github.com/1arley/animesice-back/commit/c450ec6319b9bebba63f16a54b1f315a6d963dd1))
* **gacha:** ensure skin art differs from base card ([6a523bb](https://github.com/1arley/animesice-back/commit/6a523bb6d20e6562dbd7389728828a4f603ed09a))
* **gacha:** expand character pool to 50 per anime ([5620488](https://github.com/1arley/animesice-back/commit/56204884458fac2367943e5a4d5b6b0423c3d31f))
* **gacha:** fase 1 — carteira de pontos com mint no claim, extrato e ajuste admin ([bf87e3a](https://github.com/1arley/animesice-back/commit/bf87e3aecd6858207b44fa5cfe77abb7291f8fc0))
* **gacha:** fase 2 — reroll por pontos e loja de cosméticos ([412c9c1](https://github.com/1arley/animesice-back/commit/412c9c1cd66820cbc675291b6133ea03c6c2ec2c))
* **gacha:** fase 3 — mercado de cartas por pontos (anúncio, buy-now, taxa 10% queimada) ([3e7f545](https://github.com/1arley/animesice-back/commit/3e7f545463b4dbef123fcb406dd70af98216722e))
* **gacha:** implement gacha API layer ([391a02a](https://github.com/1arley/animesice-back/commit/391a02af786400277462e67c7b908600b8fa1270))
* **gacha:** lock de claim de 12h para 6h ([26778fa](https://github.com/1arley/animesice-back/commit/26778fa53612229ca16b1adbc180b347979c353b))
* **gacha:** reequilibra valor base de MITICA e GALACTICA ([99a2470](https://github.com/1arley/animesice-back/commit/99a247024df32273e9841ea36f31143da4fcab47))
* **gacha:** resgate único de compensação com giro garantido por notificação ([7e5b3e1](https://github.com/1arley/animesice-back/commit/7e5b3e121af434bd8da9e8e5d246b09933b53030))
* **gacha:** seed via API oficial do MAL (num_favorites real, sem Jikan) ([f015682](https://github.com/1arley/animesice-back/commit/f015682a955e52955c7b1b47f19515684cd8c953))
* **gacha:** support trades with up to three cards per side ([e53df86](https://github.com/1arley/animesice-back/commit/e53df868a042e6957b904ca8b54efcdbff77d5a9))
* **gacha:** troca de cartas 1:1 — escrow com confirmação ([ed08416](https://github.com/1arley/animesice-back/commit/ed0841627d0a17f483f230338844d55392b845f9))
* **moderation:** enforce restrictions on content creation, improve audit ([30a9a96](https://github.com/1arley/animesice-back/commit/30a9a9698e86941c43db98bd9da0e6a5176c5831))
* **scrape:** substitui tioanime por animesonline.cloud como fonte pt-BR ([680cb22](https://github.com/1arley/animesice-back/commit/680cb220ae77aed9212784c6a2b4e816fb85eb83))
* **scraping:** adiciona tioanime como fallback e suporte a proxy para animefire ([547f7e2](https://github.com/1arley/animesice-back/commit/547f7e226a9f4704d3868a2f591ec135ce270a21))
* **scraping:** persist MeusAnimes source urls, gate TioAnime, add AnimesDigital adapter ([5b19ee7](https://github.com/1arley/animesice-back/commit/5b19ee72fa89b5d63643cda7fbac7b2ccd8300c0))
* **settings:** public settings endpoint, role guard, vote counter fix ([45615c6](https://github.com/1arley/animesice-back/commit/45615c6d40c5d62da8365eb540d942c6ce558165))
* **social,rating,room:** harden concurrency, idempotency and captcha ([8b0001c](https://github.com/1arley/animesice-back/commit/8b0001c6903b65794cf758a48407e4f237155038))
* **social:** resolve live card data for gacha_pull posts in feed ([a1336e7](https://github.com/1arley/animesice-back/commit/a1336e79652b8edf0211b1dc4919187346f39cbb))
* **streaming:** extract backendOrigin util, filter novideo placeholders ([3be72ed](https://github.com/1arley/animesice-back/commit/3be72edf7781e1d838ce4a0bf1cec5a795de3b71))
* **watchtower:** add tioanime source and admin disable flag ([35141c5](https://github.com/1arley/animesice-back/commit/35141c5bb401e4c0d63ad1eb402d601060498fdd))
* **watchtower:** catalogo animesdigital como fallback do meusanimes ([007c3ed](https://github.com/1arley/animesice-back/commit/007c3ed4310a3c115e561ef780aa879b959b6d4a))
* **watchtower:** warmup sweep on startup and scope repair to published ([dd644fb](https://github.com/1arley/animesice-back/commit/dd644fb58aceecc504302c2ba30f4b89b10a387d))


### Performance Improvements

* **anime:** corta egress Supabase com projeção, cache TTL e sync incremental ([04bd555](https://github.com/1arley/animesice-back/commit/04bd5552e6399b4a91ea2ed38c9a8588f8be552c))
* **streaming:** serve persisted source without blocking probe ([728f286](https://github.com/1arley/animesice-back/commit/728f2860910106b79b50a7ddb348216fb193b569))

# [1.29.0](https://github.com/1arley/animesice-back/compare/v1.28.0...v1.29.0) (2026-09-27)


### Bug Fixes

* alinha scrape.service.spec com construtor apos remocao de fontes ([e3ffbb4](https://github.com/1arley/animesice-back/commit/e3ffbb4fe3571863b1e12629656f37730c242a01))
* alinha specs watchtower e scrape com SOURCE_IDS pos-ca81689 ([e1e0045](https://github.com/1arley/animesice-back/commit/e1e00454949742051453dfc24fd1aef68fe5a06f))
* **anime:** public catalog always filters published=true ([443ea47](https://github.com/1arley/animesice-back/commit/443ea47ee8a6436150c49cfaa09c200e67e69192))
* **api:** melhora tratamento de erros sem regressão ([4f6ae77](https://github.com/1arley/animesice-back/commit/4f6ae776634fffa64f43824be230c83ab8c0dae7))
* **auth:** adjust refresh token reuse tests for persistent token behavior ([50b5d04](https://github.com/1arley/animesice-back/commit/50b5d04fda11434c4f4461d96142c7e31fcad58c))
* **auth:** adjust refresh token reuse tests for persistent token behavior ([#67](https://github.com/1arley/animesice-back/issues/67)) ([6876169](https://github.com/1arley/animesice-back/commit/687616970190d099fc5a44f7395cf9dc6f02fa5b))
* **auth:** align role cookie with refresh cookie options ([1b5b688](https://github.com/1arley/animesice-back/commit/1b5b688c0dc62af2b976199f4e8f0077168aa6a6))
* **auth:** make refresh rotation atomic ([661dc94](https://github.com/1arley/animesice-back/commit/661dc94a38dd2224fea42d8b1600ad937e9680d7))
* **auth:** reuse current refresh token on refresh ([605ab0a](https://github.com/1arley/animesice-back/commit/605ab0a75fa3378a6088895ab65654cd9f0c3420))
* **auth:** transactionalize password reset + add Turnstile timeout ([f7ff24c](https://github.com/1arley/animesice-back/commit/f7ff24c4b4c84eb1c721711de97ccf0eb010a89d))
* **billing:** add AbortController timeouts to LivePix fetch calls ([f3246ba](https://github.com/1arley/animesice-back/commit/f3246ba6848bbd6ecb382270cc7b6cadef4a75b8))
* **billing:** use payments:write scope when creating LivePix bypass charges ([57f07e0](https://github.com/1arley/animesice-back/commit/57f07e0bcaeef108e0fa4ce4b2ac7dfc02dcdd2b))
* **ci:** restore backend test compatibility ([c58a289](https://github.com/1arley/animesice-back/commit/c58a2893d564b73e46e94b7e2cd14e8e209f26c0))
* corrige lint de reject no rust-scraper e campo rankedValue no teste de ranking ([fff9a87](https://github.com/1arley/animesice-back/commit/fff9a877ac2c192ae76686b1ed5c97799c54886f))
* **deps:** força multer ^2.3.0 via overrides contra GHSA DoS ([df6f002](https://github.com/1arley/animesice-back/commit/df6f0021cb26514584eb88063fd2bb6ce6da1dea))
* **deps:** override multer vulnerability ([3786f20](https://github.com/1arley/animesice-back/commit/3786f202f9cb440aea41a8d8016e7e86daa79d8e))
* disable unavailable scrape sources ([ca81689](https://github.com/1arley/animesice-back/commit/ca816899d4934c84d92bfcc96234c409d3c9cb49))
* **economy:** drop unused ReviewSaleDto import (lint gate) ([7e38ece](https://github.com/1arley/animesice-back/commit/7e38ece4767944a2d74e035d23f46d0f36756fe5))
* **economy:** review fixes - pagination, seeded random, timing-safe webhook, ParseUUIDPipe, FOR UPDATE ([c6c1d63](https://github.com/1arley/animesice-back/commit/c6c1d63fc10d00066221964f663691bb848417b8))
* **embed:** add vidcache.net:8166 to allowed non-default ports ([1e46892](https://github.com/1arley/animesice-back/commit/1e46892f4c5b0b34c473e13cb60a41964ac8ebc5))
* **embed:** allow vidcache.net:8161 media port in proxy allowlist ([6b3ca0f](https://github.com/1arley/animesice-back/commit/6b3ca0f06b844480ce4ea957808710523deecd55))
* **embed:** resolve segmentos HLS relativos na reescrita da playlist ([c544a2f](https://github.com/1arley/animesice-back/commit/c544a2f98db8891966da127b7f66a51a40f52f80))
* **embed:** rewrite HLS segment URLs to route through media proxy ([4c0d096](https://github.com/1arley/animesice-back/commit/4c0d096ca8024cf24b40eb4c77989465472ba25a))
* **embed:** rewrite HLS segment URLs to route through media proxy ([33e2a01](https://github.com/1arley/animesice-back/commit/33e2a01bf4d9ed93741d29c0ac54528afda568df))
* **embed:** support subdomains in non-default port allowlist check ([56f6550](https://github.com/1arley/animesice-back/commit/56f6550496d2ec5030def1afaf13301ab264e3cd))
* finaliza alinhamento specs fonte disabled e probe 404 tioanime ([1e9ee33](https://github.com/1arley/animesice-back/commit/1e9ee335e275bfe4260506fb83d3234c48429fc2))
* fire-and-forget unhandled notifications + filter visible comments ([9b03a45](https://github.com/1arley/animesice-back/commit/9b03a456789f3300bccb6780fc4810db7c8d4bb2))
* **gacha:** disable daily card roll ([dc693af](https://github.com/1arley/animesice-back/commit/dc693afa85b23d0080a7ef7bfad68465ee07b14c))
* **gacha:** expõe coleção pública sem quebrar a privacidade ([4e4947f](https://github.com/1arley/animesice-back/commit/4e4947f1fa3be1b40cc1c4ef477f7f5e888fcc1a))
* **gacha:** harden crystal code CRUD ([6607232](https://github.com/1arley/animesice-back/commit/66072323452719166c58a3718bd2a2be8f19ef6c))
* **gacha:** make claims atomic and use LivePix payments ([59369ee](https://github.com/1arley/animesice-back/commit/59369ee505a23f6d714608fff40affe2f014e1be))
* **gacha:** malCharacterId sintetico em carta manual do admin ([3d87ba2](https://github.com/1arley/animesice-back/commit/3d87ba2128d6266235b7c043899524c364604f87))
* **gacha:** raise trade card limit from 3 to 5 per side ([3272b38](https://github.com/1arley/animesice-back/commit/3272b3897e7b0acc8b6897e59f8e5b451e477c60))
* **gacha:** recalibra curva de valor das raridades e bônus de edição proporcional ([3d1b70c](https://github.com/1arley/animesice-back/commit/3d1b70c58a88ee09f5fbb2dd07c5a0a35b9b945a)), closes [#1](https://github.com/1arley/animesice-back/issues/1) [#10](https://github.com/1arley/animesice-back/issues/10)
* **gacha:** reroll cost = card value + 15% (was 10% of value) ([dc3721c](https://github.com/1arley/animesice-back/commit/dc3721c5923213bba96509b0f7aaad4ffed094ea))
* **gacha:** return dailyClaimedToday in GET /gacha/crystals response ([0810d6b](https://github.com/1arley/animesice-back/commit/0810d6bc39a52328b99234d2b1606808a87b2385))
* **gacha:** tolerate null svg in card-back sanitizer ([af83ef0](https://github.com/1arley/animesice-back/commit/af83ef08f3290e4271531a1af0fd5f4544d741e3))
* grava updatedAt ao salvar avatar e garante default na tabela ([20b74a5](https://github.com/1arley/animesice-back/commit/20b74a55094810f9e3b7b83e6563f6ae565517c5))
* increase avatar max size from 50KB to 1MB ([7417938](https://github.com/1arley/animesice-back/commit/74179381a7a702a0bc4683e83c8f8b7688dd3efb))
* reject placeholder videos during extraction ([931e5e8](https://github.com/1arley/animesice-back/commit/931e5e8438031f71e2d82db69c03c84e202b9453))
* remapeia teste de scrape para meusanimes sem reintroduzir fonte morta ([7a8c6eb](https://github.com/1arley/animesice-back/commit/7a8c6ebf9ed58d0fb9d7eecec3d952633728437d))
* restore animefire source test contracts ([e374a17](https://github.com/1arley/animesice-back/commit/e374a17428d16f75b0861884a449cd081b2bc76a))
* **scrape:** pula retry Xvfb quando token Blogger nem carrega ([015daae](https://github.com/1arley/animesice-back/commit/015daaec57ff357d18f5365fa6e1e128e08acde6))
* **security:** corrige vulnerabilidades de auditoria no backend ([db75584](https://github.com/1arley/animesice-back/commit/db75584c876e8004698c6f8f0093595ebc70fe37))
* serialize gacha remainder and probe async sources ([e920a95](https://github.com/1arley/animesice-back/commit/e920a953fc5b7af6e1d221a5ac7a88756978db27))
* **social:** gate post detail by profilePublic + fix interleaved pagination ([d245d6a](https://github.com/1arley/animesice-back/commit/d245d6ad889d35343fb62d9e02665035de23b386))
* **stream:** accept embed sources from async jobs ([2a0861b](https://github.com/1arley/animesice-back/commit/2a0861bbb8056f93f18bc6f221988f56fad78be6))
* **streaming:** fallback embedUrl iframe quando extração falha sem .mp4 ([de07082](https://github.com/1arley/animesice-back/commit/de070822ada6ccbef52b9f5eb6ce79fdc2f2f73b))
* **streaming:** persiste extraction jobs no Postgres com dedup e lease ([ee1ee7a](https://github.com/1arley/animesice-back/commit/ee1ee7a9ed2b92628fdda9c3ff9a13126da0dbb9))
* **streaming:** remove fallback embedUrl iframe when extraction fails ([a3bd31a](https://github.com/1arley/animesice-back/commit/a3bd31ac87471830039c030b7878ea44c0d72773))
* **streaming:** restore backendOrigin host allowlist and prod guard ([b2fad7d](https://github.com/1arley/animesice-back/commit/b2fad7d8c8c3ed7ca149062f180910f32c95a0f8))
* **streaming:** skip liveness on resolve and fall back to last known videoUrl ([de1019b](https://github.com/1arley/animesice-back/commit/de1019b69f37bedad9fd2647d5ad4f35455a1df3))
* **streaming:** source/async devolve source direto quando vídeo está pronto ([9f595fd](https://github.com/1arley/animesice-back/commit/9f595fddbee021368618e4ec1bd9b923fa9517d8))
* **streaming:** treat upstream 5xx as dead and validate fresh URLs before saving ([be861e0](https://github.com/1arley/animesice-back/commit/be861e0de5e40ce292f568789dd94d08082cdbe5))
* **tests:** align specs with current service behavior ([09bc175](https://github.com/1arley/animesice-back/commit/09bc1751f11e41f68b2b222118b7f0b3bde875d3))
* transações atômicas em trade/settle/upvote, keyset cursor no sync, reconciliação de pagamento e timeout no fetchSafeRaw ([6c0ff31](https://github.com/1arley/animesice-back/commit/6c0ff314d69f747560c4fc61dec34e0bc403bd9b))
* use contentType column in AvatarFile queries ([d2c74a3](https://github.com/1arley/animesice-back/commit/d2c74a3bb3619f170072527d92878cc9301da08e))
* **user:** serialize featuredRemainder BigInt in me endpoint ([66ef6e3](https://github.com/1arley/animesice-back/commit/66ef6e346c9de42e3e5b9c6418e74bce8c42c018))
* valida X server vivo antes de reusar DISPLAY no fallback Xvfb ([419ac41](https://github.com/1arley/animesice-back/commit/419ac41d092f8e64da619f68107d1abc109b4464))
* validate numeric filters + align avatar column names ([c042804](https://github.com/1arley/animesice-back/commit/c042804d51872352f2f39dacb67cc2f228e2ee7a))
* **watchtower:** adult sync em background sem bloquear app.listen() ([593b553](https://github.com/1arley/animesice-back/commit/593b55367f1229d6de1be0ca372d53008f40bcbf))
* **watchtower:** cast int no enqueueMany para destravar GAP_CHECK ([236ee68](https://github.com/1arley/animesice-back/commit/236ee68ddd6116ba8ac44274f546945a74072ac1))
* **watchtower:** deduplica dedupeKey no GAP_CHECK para evitar 21000 do ON CONFLICT ([73a8955](https://github.com/1arley/animesice-back/commit/73a8955aa4e1bde7e42481a38b3904fd684e12c2))
* **watchtower:** select shared adult source fields ([ec5a267](https://github.com/1arley/animesice-back/commit/ec5a2670d2f1e79d2880df997e2d638bebbca2f2))
* **watchtower:** sync adult catalog on startup ([76dc1fc](https://github.com/1arley/animesice-back/commit/76dc1fcf2cc9bb544bbf65c018b779e40e4722a6))


### Features

* add crystal codes system ([0ad8e7d](https://github.com/1arley/animesice-back/commit/0ad8e7d72532329eda371a454f66360e2de36c7e))
* add gacha skins and database avatars ([232954c](https://github.com/1arley/animesice-back/commit/232954cb8b79b176f60879bf4a780076928bdb0a))
* add rust scraper for meusanimes ([d8d4030](https://github.com/1arley/animesice-back/commit/d8d40309cf78a8d53a83efd73be592d8f6c64c9e))
* **admin:** audit decorators, season param on episodes, mutation log endpoint ([b462cb1](https://github.com/1arley/animesice-back/commit/b462cb1a36e96d419d39a118da0ebbf241c0d9e8))
* **admin:** criar obra externa via MAL/AniList e bonus diario 200 ([80bdc76](https://github.com/1arley/animesice-back/commit/80bdc763f2b40f155d77d923b5ea03a5ecba87ba))
* **app:** register global MaintenanceInterceptor ([afe9c21](https://github.com/1arley/animesice-back/commit/afe9c2189f4722d4d3d53534aba1a1d88558a118))
* **auth:** refresh token rotation, shorter access token, brute-force fixes ([a032d12](https://github.com/1arley/animesice-back/commit/a032d1286143fc154cd00ddfe529fe607be47f3b))
* **auth:** reject banned users at login, refresh, and registration ([ce8f8d8](https://github.com/1arley/animesice-back/commit/ce8f8d8c489de6cb616df39b5739957d7b03d3ae))
* **catalog:** oculta catalogo adulto da vitrine com opt-in na busca ([853b3c3](https://github.com/1arley/animesice-back/commit/853b3c3090fafc92e4d884b62a3fd80824e1f73e))
* full CRUD for crystal codes (get/update/delete) ([098efff](https://github.com/1arley/animesice-back/commit/098efffaf9a1d6bbb862e5a532b0495db5a17c44))
* **gacha:** 5 giros/hora com preview, claim 1/12h e bypass LivePix ([f737470](https://github.com/1arley/animesice-back/commit/f737470031874bc36e060b2513f84e7e2acbc92c))
* **gacha:** 7 tiers de raridade, pity em EPICA+ e filtros nos endpoints admin ([46c60e9](https://github.com/1arley/animesice-back/commit/46c60e9f6ac70c1c84cd6e2eca4cab252df122af))
* **gacha:** add admin card controls and value overrides ([9ecf724](https://github.com/1arley/animesice-back/commit/9ecf72471fe84309b315395457401c27d8c2f776))
* **gacha:** add apply-ranking — pays crystals to commit reroll points to ranking ([f68e3ff](https://github.com/1arley/animesice-back/commit/f68e3ffca06a42164f0c15b084b6e0f8894af069))
* **gacha:** add burn system, UserCard status filtering, and repricing ([e7b1943](https://github.com/1arley/animesice-back/commit/e7b19436285f1c21e52797cc716a54265217825c))
* **gacha:** add card publication workflow and active pool filtering ([35ca29e](https://github.com/1arley/animesice-back/commit/35ca29e442ca2286999b9f391b199f0655304b44))
* **gacha:** add card wishlist with toggle endpoints and profile listing ([07311ff](https://github.com/1arley/animesice-back/commit/07311ff870084a5d5bd71de24328996200d82da9))
* **gacha:** add card-back shop, dynamic rarities, collections and encyclopedia filters ([fe13a9e](https://github.com/1arley/animesice-back/commit/fe13a9e8215f6c0bfd25acb0b90f11262125e652))
* **gacha:** add featured rewards database schema and migration ([281b234](https://github.com/1arley/animesice-back/commit/281b234af80ffff1d1764531078c6a348217d56e))
* **gacha:** add GET /gacha/card-backs/:key endpoint ([963b3a0](https://github.com/1arley/animesice-back/commit/963b3a0e3b050d839c9047ac9c301a7c786e920d))
* **gacha:** add rarities, collections, card backs and original owner tables ([8d026d5](https://github.com/1arley/animesice-back/commit/8d026d575f451056ce82080190cfde8b04c025c2))
* **gacha:** add skin catalog, spins and equipment ([9de018f](https://github.com/1arley/animesice-back/commit/9de018f8c20ef21ebcd6c6b912a42c64cf1e2010))
* **gacha:** adiciona coleção e carta destacada ([51dbafa](https://github.com/1arley/animesice-back/commit/51dbafa3ca64aaacadd8cb3561493095e57c0701))
* **gacha:** adiciona gacha waifu com roll diario, pity e feed ([083e766](https://github.com/1arley/animesice-back/commit/083e76633fd773d33346a747757e5b802db15b92))
* **gacha:** allow equipping any owned cosmetic as card back ([08e774e](https://github.com/1arley/animesice-back/commit/08e774e5b58382a39e328977dfdb088b8aa3d3d8))
* **gacha:** backfill alternate skin images ([8a2353e](https://github.com/1arley/animesice-back/commit/8a2353e353fa2f803e31422bfa0b0aa5919bbb85))
* **gacha:** backfill skin images from official MAL API ([4e37553](https://github.com/1arley/animesice-back/commit/4e3755363187762972f18490a7f877f8882764b0))
* **gacha:** claim lock per rarity + crystal economy ([080640b](https://github.com/1arley/animesice-back/commit/080640b2f1f6e0f0d81d1365c3e36547cf2a149a))
* **gacha:** crystal economy config-driven + billing LivePix ([eb217f3](https://github.com/1arley/animesice-back/commit/eb217f3a277e1c2fa6f0663bf653f51218555a49))
* **gacha:** enciclopédia da coleção e flag de conjunto completo no perfil ([84f7d01](https://github.com/1arley/animesice-back/commit/84f7d013b38fca152c097ca429828ad06f696a20))
* **gacha:** endpoints admin para pool de cartas, concessão, remoção e reset de roll ([c450ec6](https://github.com/1arley/animesice-back/commit/c450ec6319b9bebba63f16a54b1f315a6d963dd1))
* **gacha:** ensure skin art differs from base card ([6a523bb](https://github.com/1arley/animesice-back/commit/6a523bb6d20e6562dbd7389728828a4f603ed09a))
* **gacha:** expand character pool to 50 per anime ([5620488](https://github.com/1arley/animesice-back/commit/56204884458fac2367943e5a4d5b6b0423c3d31f))
* **gacha:** fase 1 — carteira de pontos com mint no claim, extrato e ajuste admin ([bf87e3a](https://github.com/1arley/animesice-back/commit/bf87e3aecd6858207b44fa5cfe77abb7291f8fc0))
* **gacha:** fase 2 — reroll por pontos e loja de cosméticos ([412c9c1](https://github.com/1arley/animesice-back/commit/412c9c1cd66820cbc675291b6133ea03c6c2ec2c))
* **gacha:** fase 3 — mercado de cartas por pontos (anúncio, buy-now, taxa 10% queimada) ([3e7f545](https://github.com/1arley/animesice-back/commit/3e7f545463b4dbef123fcb406dd70af98216722e))
* **gacha:** implement gacha API layer ([391a02a](https://github.com/1arley/animesice-back/commit/391a02af786400277462e67c7b908600b8fa1270))
* **gacha:** lock de claim de 12h para 6h ([26778fa](https://github.com/1arley/animesice-back/commit/26778fa53612229ca16b1adbc180b347979c353b))
* **gacha:** reequilibra valor base de MITICA e GALACTICA ([99a2470](https://github.com/1arley/animesice-back/commit/99a247024df32273e9841ea36f31143da4fcab47))
* **gacha:** resgate único de compensação com giro garantido por notificação ([7e5b3e1](https://github.com/1arley/animesice-back/commit/7e5b3e121af434bd8da9e8e5d246b09933b53030))
* **gacha:** seed via API oficial do MAL (num_favorites real, sem Jikan) ([f015682](https://github.com/1arley/animesice-back/commit/f015682a955e52955c7b1b47f19515684cd8c953))
* **gacha:** support trades with up to three cards per side ([e53df86](https://github.com/1arley/animesice-back/commit/e53df868a042e6957b904ca8b54efcdbff77d5a9))
* **gacha:** troca de cartas 1:1 — escrow com confirmação ([ed08416](https://github.com/1arley/animesice-back/commit/ed0841627d0a17f483f230338844d55392b845f9))
* **moderation:** enforce restrictions on content creation, improve audit ([30a9a96](https://github.com/1arley/animesice-back/commit/30a9a9698e86941c43db98bd9da0e6a5176c5831))
* **scraping:** adiciona tioanime como fallback e suporte a proxy para animefire ([547f7e2](https://github.com/1arley/animesice-back/commit/547f7e226a9f4704d3868a2f591ec135ce270a21))
* **scraping:** persist MeusAnimes source urls, gate TioAnime, add AnimesDigital adapter ([5b19ee7](https://github.com/1arley/animesice-back/commit/5b19ee72fa89b5d63643cda7fbac7b2ccd8300c0))
* **settings:** public settings endpoint, role guard, vote counter fix ([45615c6](https://github.com/1arley/animesice-back/commit/45615c6d40c5d62da8365eb540d942c6ce558165))
* **social,rating,room:** harden concurrency, idempotency and captcha ([8b0001c](https://github.com/1arley/animesice-back/commit/8b0001c6903b65794cf758a48407e4f237155038))
* **social:** resolve live card data for gacha_pull posts in feed ([a1336e7](https://github.com/1arley/animesice-back/commit/a1336e79652b8edf0211b1dc4919187346f39cbb))
* **streaming:** extract backendOrigin util, filter novideo placeholders ([3be72ed](https://github.com/1arley/animesice-back/commit/3be72edf7781e1d838ce4a0bf1cec5a795de3b71))
* **watchtower:** add tioanime source and admin disable flag ([35141c5](https://github.com/1arley/animesice-back/commit/35141c5bb401e4c0d63ad1eb402d601060498fdd))
* **watchtower:** catalogo animesdigital como fallback do meusanimes ([007c3ed](https://github.com/1arley/animesice-back/commit/007c3ed4310a3c115e561ef780aa879b959b6d4a))
* **watchtower:** warmup sweep on startup and scope repair to published ([dd644fb](https://github.com/1arley/animesice-back/commit/dd644fb58aceecc504302c2ba30f4b89b10a387d))


### Performance Improvements

* **anime:** corta egress Supabase com projeção, cache TTL e sync incremental ([04bd555](https://github.com/1arley/animesice-back/commit/04bd5552e6399b4a91ea2ed38c9a8588f8be552c))
* **streaming:** serve persisted source without blocking probe ([728f286](https://github.com/1arley/animesice-back/commit/728f2860910106b79b50a7ddb348216fb193b569))

# [1.29.0](https://github.com/1arley/animesice-back/compare/v1.28.0...v1.29.0) (2026-09-25)


### Bug Fixes

* alinha scrape.service.spec com construtor apos remocao de fontes ([e3ffbb4](https://github.com/1arley/animesice-back/commit/e3ffbb4fe3571863b1e12629656f37730c242a01))
* alinha specs watchtower e scrape com SOURCE_IDS pos-ca81689 ([e1e0045](https://github.com/1arley/animesice-back/commit/e1e00454949742051453dfc24fd1aef68fe5a06f))
* **anime:** public catalog always filters published=true ([443ea47](https://github.com/1arley/animesice-back/commit/443ea47ee8a6436150c49cfaa09c200e67e69192))
* **api:** melhora tratamento de erros sem regressão ([4f6ae77](https://github.com/1arley/animesice-back/commit/4f6ae776634fffa64f43824be230c83ab8c0dae7))
* **auth:** adjust refresh token reuse tests for persistent token behavior ([50b5d04](https://github.com/1arley/animesice-back/commit/50b5d04fda11434c4f4461d96142c7e31fcad58c))
* **auth:** adjust refresh token reuse tests for persistent token behavior ([#67](https://github.com/1arley/animesice-back/issues/67)) ([6876169](https://github.com/1arley/animesice-back/commit/687616970190d099fc5a44f7395cf9dc6f02fa5b))
* **auth:** align role cookie with refresh cookie options ([1b5b688](https://github.com/1arley/animesice-back/commit/1b5b688c0dc62af2b976199f4e8f0077168aa6a6))
* **auth:** make refresh rotation atomic ([661dc94](https://github.com/1arley/animesice-back/commit/661dc94a38dd2224fea42d8b1600ad937e9680d7))
* **auth:** reuse current refresh token on refresh ([605ab0a](https://github.com/1arley/animesice-back/commit/605ab0a75fa3378a6088895ab65654cd9f0c3420))
* **auth:** transactionalize password reset + add Turnstile timeout ([f7ff24c](https://github.com/1arley/animesice-back/commit/f7ff24c4b4c84eb1c721711de97ccf0eb010a89d))
* **billing:** add AbortController timeouts to LivePix fetch calls ([f3246ba](https://github.com/1arley/animesice-back/commit/f3246ba6848bbd6ecb382270cc7b6cadef4a75b8))
* **billing:** use payments:write scope when creating LivePix bypass charges ([57f07e0](https://github.com/1arley/animesice-back/commit/57f07e0bcaeef108e0fa4ce4b2ac7dfc02dcdd2b))
* **ci:** restore backend test compatibility ([c58a289](https://github.com/1arley/animesice-back/commit/c58a2893d564b73e46e94b7e2cd14e8e209f26c0))
* corrige lint de reject no rust-scraper e campo rankedValue no teste de ranking ([fff9a87](https://github.com/1arley/animesice-back/commit/fff9a877ac2c192ae76686b1ed5c97799c54886f))
* **deps:** força multer ^2.3.0 via overrides contra GHSA DoS ([df6f002](https://github.com/1arley/animesice-back/commit/df6f0021cb26514584eb88063fd2bb6ce6da1dea))
* **deps:** override multer vulnerability ([3786f20](https://github.com/1arley/animesice-back/commit/3786f202f9cb440aea41a8d8016e7e86daa79d8e))
* disable unavailable scrape sources ([ca81689](https://github.com/1arley/animesice-back/commit/ca816899d4934c84d92bfcc96234c409d3c9cb49))
* **economy:** drop unused ReviewSaleDto import (lint gate) ([7e38ece](https://github.com/1arley/animesice-back/commit/7e38ece4767944a2d74e035d23f46d0f36756fe5))
* **economy:** review fixes - pagination, seeded random, timing-safe webhook, ParseUUIDPipe, FOR UPDATE ([c6c1d63](https://github.com/1arley/animesice-back/commit/c6c1d63fc10d00066221964f663691bb848417b8))
* **embed:** add vidcache.net:8166 to allowed non-default ports ([1e46892](https://github.com/1arley/animesice-back/commit/1e46892f4c5b0b34c473e13cb60a41964ac8ebc5))
* **embed:** allow vidcache.net:8161 media port in proxy allowlist ([6b3ca0f](https://github.com/1arley/animesice-back/commit/6b3ca0f06b844480ce4ea957808710523deecd55))
* **embed:** rewrite HLS segment URLs to route through media proxy ([4c0d096](https://github.com/1arley/animesice-back/commit/4c0d096ca8024cf24b40eb4c77989465472ba25a))
* **embed:** rewrite HLS segment URLs to route through media proxy ([33e2a01](https://github.com/1arley/animesice-back/commit/33e2a01bf4d9ed93741d29c0ac54528afda568df))
* **embed:** support subdomains in non-default port allowlist check ([56f6550](https://github.com/1arley/animesice-back/commit/56f6550496d2ec5030def1afaf13301ab264e3cd))
* finaliza alinhamento specs fonte disabled e probe 404 tioanime ([1e9ee33](https://github.com/1arley/animesice-back/commit/1e9ee335e275bfe4260506fb83d3234c48429fc2))
* fire-and-forget unhandled notifications + filter visible comments ([9b03a45](https://github.com/1arley/animesice-back/commit/9b03a456789f3300bccb6780fc4810db7c8d4bb2))
* **gacha:** disable daily card roll ([dc693af](https://github.com/1arley/animesice-back/commit/dc693afa85b23d0080a7ef7bfad68465ee07b14c))
* **gacha:** expõe coleção pública sem quebrar a privacidade ([4e4947f](https://github.com/1arley/animesice-back/commit/4e4947f1fa3be1b40cc1c4ef477f7f5e888fcc1a))
* **gacha:** harden crystal code CRUD ([6607232](https://github.com/1arley/animesice-back/commit/66072323452719166c58a3718bd2a2be8f19ef6c))
* **gacha:** make claims atomic and use LivePix payments ([59369ee](https://github.com/1arley/animesice-back/commit/59369ee505a23f6d714608fff40affe2f014e1be))
* **gacha:** malCharacterId sintetico em carta manual do admin ([3d87ba2](https://github.com/1arley/animesice-back/commit/3d87ba2128d6266235b7c043899524c364604f87))
* **gacha:** raise trade card limit from 3 to 5 per side ([3272b38](https://github.com/1arley/animesice-back/commit/3272b3897e7b0acc8b6897e59f8e5b451e477c60))
* **gacha:** recalibra curva de valor das raridades e bônus de edição proporcional ([3d1b70c](https://github.com/1arley/animesice-back/commit/3d1b70c58a88ee09f5fbb2dd07c5a0a35b9b945a)), closes [#1](https://github.com/1arley/animesice-back/issues/1) [#10](https://github.com/1arley/animesice-back/issues/10)
* **gacha:** reroll cost = card value + 15% (was 10% of value) ([dc3721c](https://github.com/1arley/animesice-back/commit/dc3721c5923213bba96509b0f7aaad4ffed094ea))
* **gacha:** return dailyClaimedToday in GET /gacha/crystals response ([0810d6b](https://github.com/1arley/animesice-back/commit/0810d6bc39a52328b99234d2b1606808a87b2385))
* **gacha:** tolerate null svg in card-back sanitizer ([af83ef0](https://github.com/1arley/animesice-back/commit/af83ef08f3290e4271531a1af0fd5f4544d741e3))
* grava updatedAt ao salvar avatar e garante default na tabela ([20b74a5](https://github.com/1arley/animesice-back/commit/20b74a55094810f9e3b7b83e6563f6ae565517c5))
* increase avatar max size from 50KB to 1MB ([7417938](https://github.com/1arley/animesice-back/commit/74179381a7a702a0bc4683e83c8f8b7688dd3efb))
* reject placeholder videos during extraction ([931e5e8](https://github.com/1arley/animesice-back/commit/931e5e8438031f71e2d82db69c03c84e202b9453))
* remapeia teste de scrape para meusanimes sem reintroduzir fonte morta ([7a8c6eb](https://github.com/1arley/animesice-back/commit/7a8c6ebf9ed58d0fb9d7eecec3d952633728437d))
* restore animefire source test contracts ([e374a17](https://github.com/1arley/animesice-back/commit/e374a17428d16f75b0861884a449cd081b2bc76a))
* **scrape:** pula retry Xvfb quando token Blogger nem carrega ([015daae](https://github.com/1arley/animesice-back/commit/015daaec57ff357d18f5365fa6e1e128e08acde6))
* **security:** corrige vulnerabilidades de auditoria no backend ([db75584](https://github.com/1arley/animesice-back/commit/db75584c876e8004698c6f8f0093595ebc70fe37))
* serialize gacha remainder and probe async sources ([e920a95](https://github.com/1arley/animesice-back/commit/e920a953fc5b7af6e1d221a5ac7a88756978db27))
* **social:** gate post detail by profilePublic + fix interleaved pagination ([d245d6a](https://github.com/1arley/animesice-back/commit/d245d6ad889d35343fb62d9e02665035de23b386))
* **stream:** accept embed sources from async jobs ([2a0861b](https://github.com/1arley/animesice-back/commit/2a0861bbb8056f93f18bc6f221988f56fad78be6))
* **streaming:** fallback embedUrl iframe quando extração falha sem .mp4 ([de07082](https://github.com/1arley/animesice-back/commit/de070822ada6ccbef52b9f5eb6ce79fdc2f2f73b))
* **streaming:** persiste extraction jobs no Postgres com dedup e lease ([ee1ee7a](https://github.com/1arley/animesice-back/commit/ee1ee7a9ed2b92628fdda9c3ff9a13126da0dbb9))
* **streaming:** remove fallback embedUrl iframe when extraction fails ([a3bd31a](https://github.com/1arley/animesice-back/commit/a3bd31ac87471830039c030b7878ea44c0d72773))
* **streaming:** restore backendOrigin host allowlist and prod guard ([b2fad7d](https://github.com/1arley/animesice-back/commit/b2fad7d8c8c3ed7ca149062f180910f32c95a0f8))
* **streaming:** skip liveness on resolve and fall back to last known videoUrl ([de1019b](https://github.com/1arley/animesice-back/commit/de1019b69f37bedad9fd2647d5ad4f35455a1df3))
* **streaming:** source/async devolve source direto quando vídeo está pronto ([9f595fd](https://github.com/1arley/animesice-back/commit/9f595fddbee021368618e4ec1bd9b923fa9517d8))
* **streaming:** treat upstream 5xx as dead and validate fresh URLs before saving ([be861e0](https://github.com/1arley/animesice-back/commit/be861e0de5e40ce292f568789dd94d08082cdbe5))
* **tests:** align specs with current service behavior ([09bc175](https://github.com/1arley/animesice-back/commit/09bc1751f11e41f68b2b222118b7f0b3bde875d3))
* transações atômicas em trade/settle/upvote, keyset cursor no sync, reconciliação de pagamento e timeout no fetchSafeRaw ([6c0ff31](https://github.com/1arley/animesice-back/commit/6c0ff314d69f747560c4fc61dec34e0bc403bd9b))
* use contentType column in AvatarFile queries ([d2c74a3](https://github.com/1arley/animesice-back/commit/d2c74a3bb3619f170072527d92878cc9301da08e))
* **user:** serialize featuredRemainder BigInt in me endpoint ([66ef6e3](https://github.com/1arley/animesice-back/commit/66ef6e346c9de42e3e5b9c6418e74bce8c42c018))
* valida X server vivo antes de reusar DISPLAY no fallback Xvfb ([419ac41](https://github.com/1arley/animesice-back/commit/419ac41d092f8e64da619f68107d1abc109b4464))
* validate numeric filters + align avatar column names ([c042804](https://github.com/1arley/animesice-back/commit/c042804d51872352f2f39dacb67cc2f228e2ee7a))
* **watchtower:** adult sync em background sem bloquear app.listen() ([593b553](https://github.com/1arley/animesice-back/commit/593b55367f1229d6de1be0ca372d53008f40bcbf))
* **watchtower:** cast int no enqueueMany para destravar GAP_CHECK ([236ee68](https://github.com/1arley/animesice-back/commit/236ee68ddd6116ba8ac44274f546945a74072ac1))
* **watchtower:** deduplica dedupeKey no GAP_CHECK para evitar 21000 do ON CONFLICT ([73a8955](https://github.com/1arley/animesice-back/commit/73a8955aa4e1bde7e42481a38b3904fd684e12c2))
* **watchtower:** select shared adult source fields ([ec5a267](https://github.com/1arley/animesice-back/commit/ec5a2670d2f1e79d2880df997e2d638bebbca2f2))
* **watchtower:** sync adult catalog on startup ([76dc1fc](https://github.com/1arley/animesice-back/commit/76dc1fcf2cc9bb544bbf65c018b779e40e4722a6))


### Features

* add crystal codes system ([0ad8e7d](https://github.com/1arley/animesice-back/commit/0ad8e7d72532329eda371a454f66360e2de36c7e))
* add gacha skins and database avatars ([232954c](https://github.com/1arley/animesice-back/commit/232954cb8b79b176f60879bf4a780076928bdb0a))
* add rust scraper for meusanimes ([d8d4030](https://github.com/1arley/animesice-back/commit/d8d40309cf78a8d53a83efd73be592d8f6c64c9e))
* **admin:** audit decorators, season param on episodes, mutation log endpoint ([b462cb1](https://github.com/1arley/animesice-back/commit/b462cb1a36e96d419d39a118da0ebbf241c0d9e8))
* **admin:** criar obra externa via MAL/AniList e bonus diario 200 ([80bdc76](https://github.com/1arley/animesice-back/commit/80bdc763f2b40f155d77d923b5ea03a5ecba87ba))
* **app:** register global MaintenanceInterceptor ([afe9c21](https://github.com/1arley/animesice-back/commit/afe9c2189f4722d4d3d53534aba1a1d88558a118))
* **auth:** refresh token rotation, shorter access token, brute-force fixes ([a032d12](https://github.com/1arley/animesice-back/commit/a032d1286143fc154cd00ddfe529fe607be47f3b))
* **auth:** reject banned users at login, refresh, and registration ([ce8f8d8](https://github.com/1arley/animesice-back/commit/ce8f8d8c489de6cb616df39b5739957d7b03d3ae))
* **catalog:** oculta catalogo adulto da vitrine com opt-in na busca ([853b3c3](https://github.com/1arley/animesice-back/commit/853b3c3090fafc92e4d884b62a3fd80824e1f73e))
* full CRUD for crystal codes (get/update/delete) ([098efff](https://github.com/1arley/animesice-back/commit/098efffaf9a1d6bbb862e5a532b0495db5a17c44))
* **gacha:** 5 giros/hora com preview, claim 1/12h e bypass LivePix ([f737470](https://github.com/1arley/animesice-back/commit/f737470031874bc36e060b2513f84e7e2acbc92c))
* **gacha:** 7 tiers de raridade, pity em EPICA+ e filtros nos endpoints admin ([46c60e9](https://github.com/1arley/animesice-back/commit/46c60e9f6ac70c1c84cd6e2eca4cab252df122af))
* **gacha:** add admin card controls and value overrides ([9ecf724](https://github.com/1arley/animesice-back/commit/9ecf72471fe84309b315395457401c27d8c2f776))
* **gacha:** add apply-ranking — pays crystals to commit reroll points to ranking ([f68e3ff](https://github.com/1arley/animesice-back/commit/f68e3ffca06a42164f0c15b084b6e0f8894af069))
* **gacha:** add burn system, UserCard status filtering, and repricing ([e7b1943](https://github.com/1arley/animesice-back/commit/e7b19436285f1c21e52797cc716a54265217825c))
* **gacha:** add card publication workflow and active pool filtering ([35ca29e](https://github.com/1arley/animesice-back/commit/35ca29e442ca2286999b9f391b199f0655304b44))
* **gacha:** add card wishlist with toggle endpoints and profile listing ([07311ff](https://github.com/1arley/animesice-back/commit/07311ff870084a5d5bd71de24328996200d82da9))
* **gacha:** add card-back shop, dynamic rarities, collections and encyclopedia filters ([fe13a9e](https://github.com/1arley/animesice-back/commit/fe13a9e8215f6c0bfd25acb0b90f11262125e652))
* **gacha:** add featured rewards database schema and migration ([281b234](https://github.com/1arley/animesice-back/commit/281b234af80ffff1d1764531078c6a348217d56e))
* **gacha:** add GET /gacha/card-backs/:key endpoint ([963b3a0](https://github.com/1arley/animesice-back/commit/963b3a0e3b050d839c9047ac9c301a7c786e920d))
* **gacha:** add rarities, collections, card backs and original owner tables ([8d026d5](https://github.com/1arley/animesice-back/commit/8d026d575f451056ce82080190cfde8b04c025c2))
* **gacha:** add skin catalog, spins and equipment ([9de018f](https://github.com/1arley/animesice-back/commit/9de018f8c20ef21ebcd6c6b912a42c64cf1e2010))
* **gacha:** adiciona coleção e carta destacada ([51dbafa](https://github.com/1arley/animesice-back/commit/51dbafa3ca64aaacadd8cb3561493095e57c0701))
* **gacha:** adiciona gacha waifu com roll diario, pity e feed ([083e766](https://github.com/1arley/animesice-back/commit/083e76633fd773d33346a747757e5b802db15b92))
* **gacha:** allow equipping any owned cosmetic as card back ([08e774e](https://github.com/1arley/animesice-back/commit/08e774e5b58382a39e328977dfdb088b8aa3d3d8))
* **gacha:** backfill alternate skin images ([8a2353e](https://github.com/1arley/animesice-back/commit/8a2353e353fa2f803e31422bfa0b0aa5919bbb85))
* **gacha:** backfill skin images from official MAL API ([4e37553](https://github.com/1arley/animesice-back/commit/4e3755363187762972f18490a7f877f8882764b0))
* **gacha:** claim lock per rarity + crystal economy ([080640b](https://github.com/1arley/animesice-back/commit/080640b2f1f6e0f0d81d1365c3e36547cf2a149a))
* **gacha:** crystal economy config-driven + billing LivePix ([eb217f3](https://github.com/1arley/animesice-back/commit/eb217f3a277e1c2fa6f0663bf653f51218555a49))
* **gacha:** enciclopédia da coleção e flag de conjunto completo no perfil ([84f7d01](https://github.com/1arley/animesice-back/commit/84f7d013b38fca152c097ca429828ad06f696a20))
* **gacha:** endpoints admin para pool de cartas, concessão, remoção e reset de roll ([c450ec6](https://github.com/1arley/animesice-back/commit/c450ec6319b9bebba63f16a54b1f315a6d963dd1))
* **gacha:** ensure skin art differs from base card ([6a523bb](https://github.com/1arley/animesice-back/commit/6a523bb6d20e6562dbd7389728828a4f603ed09a))
* **gacha:** expand character pool to 50 per anime ([5620488](https://github.com/1arley/animesice-back/commit/56204884458fac2367943e5a4d5b6b0423c3d31f))
* **gacha:** fase 1 — carteira de pontos com mint no claim, extrato e ajuste admin ([bf87e3a](https://github.com/1arley/animesice-back/commit/bf87e3aecd6858207b44fa5cfe77abb7291f8fc0))
* **gacha:** fase 2 — reroll por pontos e loja de cosméticos ([412c9c1](https://github.com/1arley/animesice-back/commit/412c9c1cd66820cbc675291b6133ea03c6c2ec2c))
* **gacha:** fase 3 — mercado de cartas por pontos (anúncio, buy-now, taxa 10% queimada) ([3e7f545](https://github.com/1arley/animesice-back/commit/3e7f545463b4dbef123fcb406dd70af98216722e))
* **gacha:** implement gacha API layer ([391a02a](https://github.com/1arley/animesice-back/commit/391a02af786400277462e67c7b908600b8fa1270))
* **gacha:** lock de claim de 12h para 6h ([26778fa](https://github.com/1arley/animesice-back/commit/26778fa53612229ca16b1adbc180b347979c353b))
* **gacha:** reequilibra valor base de MITICA e GALACTICA ([99a2470](https://github.com/1arley/animesice-back/commit/99a247024df32273e9841ea36f31143da4fcab47))
* **gacha:** resgate único de compensação com giro garantido por notificação ([7e5b3e1](https://github.com/1arley/animesice-back/commit/7e5b3e121af434bd8da9e8e5d246b09933b53030))
* **gacha:** seed via API oficial do MAL (num_favorites real, sem Jikan) ([f015682](https://github.com/1arley/animesice-back/commit/f015682a955e52955c7b1b47f19515684cd8c953))
* **gacha:** support trades with up to three cards per side ([e53df86](https://github.com/1arley/animesice-back/commit/e53df868a042e6957b904ca8b54efcdbff77d5a9))
* **gacha:** troca de cartas 1:1 — escrow com confirmação ([ed08416](https://github.com/1arley/animesice-back/commit/ed0841627d0a17f483f230338844d55392b845f9))
* **moderation:** enforce restrictions on content creation, improve audit ([30a9a96](https://github.com/1arley/animesice-back/commit/30a9a9698e86941c43db98bd9da0e6a5176c5831))
* **scraping:** adiciona tioanime como fallback e suporte a proxy para animefire ([547f7e2](https://github.com/1arley/animesice-back/commit/547f7e226a9f4704d3868a2f591ec135ce270a21))
* **scraping:** persist MeusAnimes source urls, gate TioAnime, add AnimesDigital adapter ([5b19ee7](https://github.com/1arley/animesice-back/commit/5b19ee72fa89b5d63643cda7fbac7b2ccd8300c0))
* **settings:** public settings endpoint, role guard, vote counter fix ([45615c6](https://github.com/1arley/animesice-back/commit/45615c6d40c5d62da8365eb540d942c6ce558165))
* **social,rating,room:** harden concurrency, idempotency and captcha ([8b0001c](https://github.com/1arley/animesice-back/commit/8b0001c6903b65794cf758a48407e4f237155038))
* **social:** resolve live card data for gacha_pull posts in feed ([a1336e7](https://github.com/1arley/animesice-back/commit/a1336e79652b8edf0211b1dc4919187346f39cbb))
* **streaming:** extract backendOrigin util, filter novideo placeholders ([3be72ed](https://github.com/1arley/animesice-back/commit/3be72edf7781e1d838ce4a0bf1cec5a795de3b71))
* **watchtower:** add tioanime source and admin disable flag ([35141c5](https://github.com/1arley/animesice-back/commit/35141c5bb401e4c0d63ad1eb402d601060498fdd))
* **watchtower:** warmup sweep on startup and scope repair to published ([dd644fb](https://github.com/1arley/animesice-back/commit/dd644fb58aceecc504302c2ba30f4b89b10a387d))


### Performance Improvements

* **anime:** corta egress Supabase com projeção, cache TTL e sync incremental ([04bd555](https://github.com/1arley/animesice-back/commit/04bd5552e6399b4a91ea2ed38c9a8588f8be552c))
* **streaming:** serve persisted source without blocking probe ([728f286](https://github.com/1arley/animesice-back/commit/728f2860910106b79b50a7ddb348216fb193b569))

# [1.29.0](https://github.com/1arley/animesice-back/compare/v1.28.0...v1.29.0) (2026-09-22)


### Bug Fixes

* **anime:** public catalog always filters published=true ([443ea47](https://github.com/1arley/animesice-back/commit/443ea47ee8a6436150c49cfaa09c200e67e69192))
* **api:** melhora tratamento de erros sem regressão ([4f6ae77](https://github.com/1arley/animesice-back/commit/4f6ae776634fffa64f43824be230c83ab8c0dae7))
* **auth:** adjust refresh token reuse tests for persistent token behavior ([50b5d04](https://github.com/1arley/animesice-back/commit/50b5d04fda11434c4f4461d96142c7e31fcad58c))
* **auth:** adjust refresh token reuse tests for persistent token behavior ([#67](https://github.com/1arley/animesice-back/issues/67)) ([6876169](https://github.com/1arley/animesice-back/commit/687616970190d099fc5a44f7395cf9dc6f02fa5b))
* **auth:** align role cookie with refresh cookie options ([1b5b688](https://github.com/1arley/animesice-back/commit/1b5b688c0dc62af2b976199f4e8f0077168aa6a6))
* **auth:** make refresh rotation atomic ([661dc94](https://github.com/1arley/animesice-back/commit/661dc94a38dd2224fea42d8b1600ad937e9680d7))
* **auth:** reuse current refresh token on refresh ([605ab0a](https://github.com/1arley/animesice-back/commit/605ab0a75fa3378a6088895ab65654cd9f0c3420))
* **auth:** transactionalize password reset + add Turnstile timeout ([f7ff24c](https://github.com/1arley/animesice-back/commit/f7ff24c4b4c84eb1c721711de97ccf0eb010a89d))
* **billing:** add AbortController timeouts to LivePix fetch calls ([f3246ba](https://github.com/1arley/animesice-back/commit/f3246ba6848bbd6ecb382270cc7b6cadef4a75b8))
* **billing:** use payments:write scope when creating LivePix bypass charges ([57f07e0](https://github.com/1arley/animesice-back/commit/57f07e0bcaeef108e0fa4ce4b2ac7dfc02dcdd2b))
* **ci:** restore backend test compatibility ([c58a289](https://github.com/1arley/animesice-back/commit/c58a2893d564b73e46e94b7e2cd14e8e209f26c0))
* **deps:** força multer ^2.3.0 via overrides contra GHSA DoS ([df6f002](https://github.com/1arley/animesice-back/commit/df6f0021cb26514584eb88063fd2bb6ce6da1dea))
* **deps:** override multer vulnerability ([3786f20](https://github.com/1arley/animesice-back/commit/3786f202f9cb440aea41a8d8016e7e86daa79d8e))
* **economy:** drop unused ReviewSaleDto import (lint gate) ([7e38ece](https://github.com/1arley/animesice-back/commit/7e38ece4767944a2d74e035d23f46d0f36756fe5))
* **economy:** review fixes - pagination, seeded random, timing-safe webhook, ParseUUIDPipe, FOR UPDATE ([c6c1d63](https://github.com/1arley/animesice-back/commit/c6c1d63fc10d00066221964f663691bb848417b8))
* **embed:** add vidcache.net:8166 to allowed non-default ports ([1e46892](https://github.com/1arley/animesice-back/commit/1e46892f4c5b0b34c473e13cb60a41964ac8ebc5))
* **embed:** allow vidcache.net:8161 media port in proxy allowlist ([6b3ca0f](https://github.com/1arley/animesice-back/commit/6b3ca0f06b844480ce4ea957808710523deecd55))
* **embed:** rewrite HLS segment URLs to route through media proxy ([4c0d096](https://github.com/1arley/animesice-back/commit/4c0d096ca8024cf24b40eb4c77989465472ba25a))
* **embed:** support subdomains in non-default port allowlist check ([56f6550](https://github.com/1arley/animesice-back/commit/56f6550496d2ec5030def1afaf13301ab264e3cd))
* fire-and-forget unhandled notifications + filter visible comments ([9b03a45](https://github.com/1arley/animesice-back/commit/9b03a456789f3300bccb6780fc4810db7c8d4bb2))
* **gacha:** disable daily card roll ([dc693af](https://github.com/1arley/animesice-back/commit/dc693afa85b23d0080a7ef7bfad68465ee07b14c))
* **gacha:** expõe coleção pública sem quebrar a privacidade ([4e4947f](https://github.com/1arley/animesice-back/commit/4e4947f1fa3be1b40cc1c4ef477f7f5e888fcc1a))
* **gacha:** make claims atomic and use LivePix payments ([59369ee](https://github.com/1arley/animesice-back/commit/59369ee505a23f6d714608fff40affe2f014e1be))
* **gacha:** malCharacterId sintetico em carta manual do admin ([3d87ba2](https://github.com/1arley/animesice-back/commit/3d87ba2128d6266235b7c043899524c364604f87))
* **gacha:** raise trade card limit from 3 to 5 per side ([3272b38](https://github.com/1arley/animesice-back/commit/3272b3897e7b0acc8b6897e59f8e5b451e477c60))
* **gacha:** recalibra curva de valor das raridades e bônus de edição proporcional ([3d1b70c](https://github.com/1arley/animesice-back/commit/3d1b70c58a88ee09f5fbb2dd07c5a0a35b9b945a)), closes [#1](https://github.com/1arley/animesice-back/issues/1) [#10](https://github.com/1arley/animesice-back/issues/10)
* **gacha:** reroll cost = card value + 15% (was 10% of value) ([dc3721c](https://github.com/1arley/animesice-back/commit/dc3721c5923213bba96509b0f7aaad4ffed094ea))
* **gacha:** return dailyClaimedToday in GET /gacha/crystals response ([0810d6b](https://github.com/1arley/animesice-back/commit/0810d6bc39a52328b99234d2b1606808a87b2385))
* **gacha:** tolerate null svg in card-back sanitizer ([af83ef0](https://github.com/1arley/animesice-back/commit/af83ef08f3290e4271531a1af0fd5f4544d741e3))
* increase avatar max size from 50KB to 1MB ([7417938](https://github.com/1arley/animesice-back/commit/74179381a7a702a0bc4683e83c8f8b7688dd3efb))
* reject placeholder videos during extraction ([931e5e8](https://github.com/1arley/animesice-back/commit/931e5e8438031f71e2d82db69c03c84e202b9453))
* **scrape:** pula retry Xvfb quando token Blogger nem carrega ([015daae](https://github.com/1arley/animesice-back/commit/015daaec57ff357d18f5365fa6e1e128e08acde6))
* **security:** corrige vulnerabilidades de auditoria no backend ([db75584](https://github.com/1arley/animesice-back/commit/db75584c876e8004698c6f8f0093595ebc70fe37))
* serialize gacha remainder and probe async sources ([e920a95](https://github.com/1arley/animesice-back/commit/e920a953fc5b7af6e1d221a5ac7a88756978db27))
* **social:** gate post detail by profilePublic + fix interleaved pagination ([d245d6a](https://github.com/1arley/animesice-back/commit/d245d6ad889d35343fb62d9e02665035de23b386))
* **stream:** accept embed sources from async jobs ([2a0861b](https://github.com/1arley/animesice-back/commit/2a0861bbb8056f93f18bc6f221988f56fad78be6))
* **streaming:** fallback embedUrl iframe quando extração falha sem .mp4 ([de07082](https://github.com/1arley/animesice-back/commit/de070822ada6ccbef52b9f5eb6ce79fdc2f2f73b))
* **streaming:** persiste extraction jobs no Postgres com dedup e lease ([ee1ee7a](https://github.com/1arley/animesice-back/commit/ee1ee7a9ed2b92628fdda9c3ff9a13126da0dbb9))
* **streaming:** remove fallback embedUrl iframe when extraction fails ([a3bd31a](https://github.com/1arley/animesice-back/commit/a3bd31ac87471830039c030b7878ea44c0d72773))
* **streaming:** restore backendOrigin host allowlist and prod guard ([b2fad7d](https://github.com/1arley/animesice-back/commit/b2fad7d8c8c3ed7ca149062f180910f32c95a0f8))
* **streaming:** skip liveness on resolve and fall back to last known videoUrl ([de1019b](https://github.com/1arley/animesice-back/commit/de1019b69f37bedad9fd2647d5ad4f35455a1df3))
* **streaming:** source/async devolve source direto quando vídeo está pronto ([9f595fd](https://github.com/1arley/animesice-back/commit/9f595fddbee021368618e4ec1bd9b923fa9517d8))
* **streaming:** treat upstream 5xx as dead and validate fresh URLs before saving ([be861e0](https://github.com/1arley/animesice-back/commit/be861e0de5e40ce292f568789dd94d08082cdbe5))
* **tests:** align specs with current service behavior ([09bc175](https://github.com/1arley/animesice-back/commit/09bc1751f11e41f68b2b222118b7f0b3bde875d3))
* transações atômicas em trade/settle/upvote, keyset cursor no sync, reconciliação de pagamento e timeout no fetchSafeRaw ([6c0ff31](https://github.com/1arley/animesice-back/commit/6c0ff314d69f747560c4fc61dec34e0bc403bd9b))
* use contentType column in AvatarFile queries ([d2c74a3](https://github.com/1arley/animesice-back/commit/d2c74a3bb3619f170072527d92878cc9301da08e))
* **user:** serialize featuredRemainder BigInt in me endpoint ([66ef6e3](https://github.com/1arley/animesice-back/commit/66ef6e346c9de42e3e5b9c6418e74bce8c42c018))
* validate numeric filters + align avatar column names ([c042804](https://github.com/1arley/animesice-back/commit/c042804d51872352f2f39dacb67cc2f228e2ee7a))
* **watchtower:** adult sync em background sem bloquear app.listen() ([593b553](https://github.com/1arley/animesice-back/commit/593b55367f1229d6de1be0ca372d53008f40bcbf))
* **watchtower:** cast int no enqueueMany para destravar GAP_CHECK ([236ee68](https://github.com/1arley/animesice-back/commit/236ee68ddd6116ba8ac44274f546945a74072ac1))
* **watchtower:** deduplica dedupeKey no GAP_CHECK para evitar 21000 do ON CONFLICT ([73a8955](https://github.com/1arley/animesice-back/commit/73a8955aa4e1bde7e42481a38b3904fd684e12c2))
* **watchtower:** select shared adult source fields ([ec5a267](https://github.com/1arley/animesice-back/commit/ec5a2670d2f1e79d2880df997e2d638bebbca2f2))
* **watchtower:** sync adult catalog on startup ([76dc1fc](https://github.com/1arley/animesice-back/commit/76dc1fcf2cc9bb544bbf65c018b779e40e4722a6))


### Features

* add crystal codes system ([0ad8e7d](https://github.com/1arley/animesice-back/commit/0ad8e7d72532329eda371a454f66360e2de36c7e))
* add gacha skins and database avatars ([232954c](https://github.com/1arley/animesice-back/commit/232954cb8b79b176f60879bf4a780076928bdb0a))
* **admin:** audit decorators, season param on episodes, mutation log endpoint ([b462cb1](https://github.com/1arley/animesice-back/commit/b462cb1a36e96d419d39a118da0ebbf241c0d9e8))
* **admin:** criar obra externa via MAL/AniList e bonus diario 200 ([80bdc76](https://github.com/1arley/animesice-back/commit/80bdc763f2b40f155d77d923b5ea03a5ecba87ba))
* **app:** register global MaintenanceInterceptor ([afe9c21](https://github.com/1arley/animesice-back/commit/afe9c2189f4722d4d3d53534aba1a1d88558a118))
* **auth:** refresh token rotation, shorter access token, brute-force fixes ([a032d12](https://github.com/1arley/animesice-back/commit/a032d1286143fc154cd00ddfe529fe607be47f3b))
* **auth:** reject banned users at login, refresh, and registration ([ce8f8d8](https://github.com/1arley/animesice-back/commit/ce8f8d8c489de6cb616df39b5739957d7b03d3ae))
* **catalog:** oculta catalogo adulto da vitrine com opt-in na busca ([853b3c3](https://github.com/1arley/animesice-back/commit/853b3c3090fafc92e4d884b62a3fd80824e1f73e))
* **gacha:** 5 giros/hora com preview, claim 1/12h e bypass LivePix ([f737470](https://github.com/1arley/animesice-back/commit/f737470031874bc36e060b2513f84e7e2acbc92c))
* **gacha:** 7 tiers de raridade, pity em EPICA+ e filtros nos endpoints admin ([46c60e9](https://github.com/1arley/animesice-back/commit/46c60e9f6ac70c1c84cd6e2eca4cab252df122af))
* **gacha:** add admin card controls and value overrides ([9ecf724](https://github.com/1arley/animesice-back/commit/9ecf72471fe84309b315395457401c27d8c2f776))
* **gacha:** add burn system, UserCard status filtering, and repricing ([e7b1943](https://github.com/1arley/animesice-back/commit/e7b19436285f1c21e52797cc716a54265217825c))
* **gacha:** add card publication workflow and active pool filtering ([35ca29e](https://github.com/1arley/animesice-back/commit/35ca29e442ca2286999b9f391b199f0655304b44))
* **gacha:** add card wishlist with toggle endpoints and profile listing ([07311ff](https://github.com/1arley/animesice-back/commit/07311ff870084a5d5bd71de24328996200d82da9))
* **gacha:** add card-back shop, dynamic rarities, collections and encyclopedia filters ([fe13a9e](https://github.com/1arley/animesice-back/commit/fe13a9e8215f6c0bfd25acb0b90f11262125e652))
* **gacha:** add featured rewards database schema and migration ([281b234](https://github.com/1arley/animesice-back/commit/281b234af80ffff1d1764531078c6a348217d56e))
* **gacha:** add GET /gacha/card-backs/:key endpoint ([963b3a0](https://github.com/1arley/animesice-back/commit/963b3a0e3b050d839c9047ac9c301a7c786e920d))
* **gacha:** add rarities, collections, card backs and original owner tables ([8d026d5](https://github.com/1arley/animesice-back/commit/8d026d575f451056ce82080190cfde8b04c025c2))
* **gacha:** add skin catalog, spins and equipment ([9de018f](https://github.com/1arley/animesice-back/commit/9de018f8c20ef21ebcd6c6b912a42c64cf1e2010))
* **gacha:** adiciona coleção e carta destacada ([51dbafa](https://github.com/1arley/animesice-back/commit/51dbafa3ca64aaacadd8cb3561493095e57c0701))
* **gacha:** adiciona gacha waifu com roll diario, pity e feed ([083e766](https://github.com/1arley/animesice-back/commit/083e76633fd773d33346a747757e5b802db15b92))
* **gacha:** backfill alternate skin images ([8a2353e](https://github.com/1arley/animesice-back/commit/8a2353e353fa2f803e31422bfa0b0aa5919bbb85))
* **gacha:** backfill skin images from official MAL API ([4e37553](https://github.com/1arley/animesice-back/commit/4e3755363187762972f18490a7f877f8882764b0))
* **gacha:** claim lock per rarity + crystal economy ([080640b](https://github.com/1arley/animesice-back/commit/080640b2f1f6e0f0d81d1365c3e36547cf2a149a))
* **gacha:** crystal economy config-driven + billing LivePix ([eb217f3](https://github.com/1arley/animesice-back/commit/eb217f3a277e1c2fa6f0663bf653f51218555a49))
* **gacha:** enciclopédia da coleção e flag de conjunto completo no perfil ([84f7d01](https://github.com/1arley/animesice-back/commit/84f7d013b38fca152c097ca429828ad06f696a20))
* **gacha:** endpoints admin para pool de cartas, concessão, remoção e reset de roll ([c450ec6](https://github.com/1arley/animesice-back/commit/c450ec6319b9bebba63f16a54b1f315a6d963dd1))
* **gacha:** ensure skin art differs from base card ([6a523bb](https://github.com/1arley/animesice-back/commit/6a523bb6d20e6562dbd7389728828a4f603ed09a))
* **gacha:** expand character pool to 50 per anime ([5620488](https://github.com/1arley/animesice-back/commit/56204884458fac2367943e5a4d5b6b0423c3d31f))
* **gacha:** fase 1 — carteira de pontos com mint no claim, extrato e ajuste admin ([bf87e3a](https://github.com/1arley/animesice-back/commit/bf87e3aecd6858207b44fa5cfe77abb7291f8fc0))
* **gacha:** fase 2 — reroll por pontos e loja de cosméticos ([412c9c1](https://github.com/1arley/animesice-back/commit/412c9c1cd66820cbc675291b6133ea03c6c2ec2c))
* **gacha:** fase 3 — mercado de cartas por pontos (anúncio, buy-now, taxa 10% queimada) ([3e7f545](https://github.com/1arley/animesice-back/commit/3e7f545463b4dbef123fcb406dd70af98216722e))
* **gacha:** implement gacha API layer ([391a02a](https://github.com/1arley/animesice-back/commit/391a02af786400277462e67c7b908600b8fa1270))
* **gacha:** lock de claim de 12h para 6h ([26778fa](https://github.com/1arley/animesice-back/commit/26778fa53612229ca16b1adbc180b347979c353b))
* **gacha:** reequilibra valor base de MITICA e GALACTICA ([99a2470](https://github.com/1arley/animesice-back/commit/99a247024df32273e9841ea36f31143da4fcab47))
* **gacha:** resgate único de compensação com giro garantido por notificação ([7e5b3e1](https://github.com/1arley/animesice-back/commit/7e5b3e121af434bd8da9e8e5d246b09933b53030))
* **gacha:** seed via API oficial do MAL (num_favorites real, sem Jikan) ([f015682](https://github.com/1arley/animesice-back/commit/f015682a955e52955c7b1b47f19515684cd8c953))
* **gacha:** support trades with up to three cards per side ([e53df86](https://github.com/1arley/animesice-back/commit/e53df868a042e6957b904ca8b54efcdbff77d5a9))
* **gacha:** troca de cartas 1:1 — escrow com confirmação ([ed08416](https://github.com/1arley/animesice-back/commit/ed0841627d0a17f483f230338844d55392b845f9))
* **moderation:** enforce restrictions on content creation, improve audit ([30a9a96](https://github.com/1arley/animesice-back/commit/30a9a9698e86941c43db98bd9da0e6a5176c5831))
* **scraping:** adiciona tioanime como fallback e suporte a proxy para animefire ([547f7e2](https://github.com/1arley/animesice-back/commit/547f7e226a9f4704d3868a2f591ec135ce270a21))
* **scraping:** persist MeusAnimes source urls, gate TioAnime, add AnimesDigital adapter ([5b19ee7](https://github.com/1arley/animesice-back/commit/5b19ee72fa89b5d63643cda7fbac7b2ccd8300c0))
* **settings:** public settings endpoint, role guard, vote counter fix ([45615c6](https://github.com/1arley/animesice-back/commit/45615c6d40c5d62da8365eb540d942c6ce558165))
* **social,rating,room:** harden concurrency, idempotency and captcha ([8b0001c](https://github.com/1arley/animesice-back/commit/8b0001c6903b65794cf758a48407e4f237155038))
* **social:** resolve live card data for gacha_pull posts in feed ([a1336e7](https://github.com/1arley/animesice-back/commit/a1336e79652b8edf0211b1dc4919187346f39cbb))
* **streaming:** extract backendOrigin util, filter novideo placeholders ([3be72ed](https://github.com/1arley/animesice-back/commit/3be72edf7781e1d838ce4a0bf1cec5a795de3b71))
* **watchtower:** add tioanime source and admin disable flag ([35141c5](https://github.com/1arley/animesice-back/commit/35141c5bb401e4c0d63ad1eb402d601060498fdd))
* **watchtower:** warmup sweep on startup and scope repair to published ([dd644fb](https://github.com/1arley/animesice-back/commit/dd644fb58aceecc504302c2ba30f4b89b10a387d))


### Performance Improvements

* **anime:** corta egress Supabase com projeção, cache TTL e sync incremental ([04bd555](https://github.com/1arley/animesice-back/commit/04bd5552e6399b4a91ea2ed38c9a8588f8be552c))
* **streaming:** serve persisted source without blocking probe ([728f286](https://github.com/1arley/animesice-back/commit/728f2860910106b79b50a7ddb348216fb193b569))

# [1.29.0](https://github.com/1arley/animesice-back/compare/v1.28.0...v1.29.0) (2026-09-22)


### Bug Fixes

* **anime:** public catalog always filters published=true ([443ea47](https://github.com/1arley/animesice-back/commit/443ea47ee8a6436150c49cfaa09c200e67e69192))
* **api:** melhora tratamento de erros sem regressão ([4f6ae77](https://github.com/1arley/animesice-back/commit/4f6ae776634fffa64f43824be230c83ab8c0dae7))
* **auth:** adjust refresh token reuse tests for persistent token behavior ([50b5d04](https://github.com/1arley/animesice-back/commit/50b5d04fda11434c4f4461d96142c7e31fcad58c))
* **auth:** adjust refresh token reuse tests for persistent token behavior ([#67](https://github.com/1arley/animesice-back/issues/67)) ([6876169](https://github.com/1arley/animesice-back/commit/687616970190d099fc5a44f7395cf9dc6f02fa5b))
* **auth:** align role cookie with refresh cookie options ([1b5b688](https://github.com/1arley/animesice-back/commit/1b5b688c0dc62af2b976199f4e8f0077168aa6a6))
* **auth:** make refresh rotation atomic ([661dc94](https://github.com/1arley/animesice-back/commit/661dc94a38dd2224fea42d8b1600ad937e9680d7))
* **auth:** reuse current refresh token on refresh ([605ab0a](https://github.com/1arley/animesice-back/commit/605ab0a75fa3378a6088895ab65654cd9f0c3420))
* **auth:** transactionalize password reset + add Turnstile timeout ([f7ff24c](https://github.com/1arley/animesice-back/commit/f7ff24c4b4c84eb1c721711de97ccf0eb010a89d))
* **billing:** add AbortController timeouts to LivePix fetch calls ([f3246ba](https://github.com/1arley/animesice-back/commit/f3246ba6848bbd6ecb382270cc7b6cadef4a75b8))
* **billing:** use payments:write scope when creating LivePix bypass charges ([57f07e0](https://github.com/1arley/animesice-back/commit/57f07e0bcaeef108e0fa4ce4b2ac7dfc02dcdd2b))
* **ci:** restore backend test compatibility ([c58a289](https://github.com/1arley/animesice-back/commit/c58a2893d564b73e46e94b7e2cd14e8e209f26c0))
* **deps:** força multer ^2.3.0 via overrides contra GHSA DoS ([df6f002](https://github.com/1arley/animesice-back/commit/df6f0021cb26514584eb88063fd2bb6ce6da1dea))
* **deps:** override multer vulnerability ([3786f20](https://github.com/1arley/animesice-back/commit/3786f202f9cb440aea41a8d8016e7e86daa79d8e))
* **economy:** drop unused ReviewSaleDto import (lint gate) ([7e38ece](https://github.com/1arley/animesice-back/commit/7e38ece4767944a2d74e035d23f46d0f36756fe5))
* **economy:** review fixes - pagination, seeded random, timing-safe webhook, ParseUUIDPipe, FOR UPDATE ([c6c1d63](https://github.com/1arley/animesice-back/commit/c6c1d63fc10d00066221964f663691bb848417b8))
* **embed:** add vidcache.net:8166 to allowed non-default ports ([1e46892](https://github.com/1arley/animesice-back/commit/1e46892f4c5b0b34c473e13cb60a41964ac8ebc5))
* **embed:** allow vidcache.net:8161 media port in proxy allowlist ([6b3ca0f](https://github.com/1arley/animesice-back/commit/6b3ca0f06b844480ce4ea957808710523deecd55))
* **embed:** support subdomains in non-default port allowlist check ([56f6550](https://github.com/1arley/animesice-back/commit/56f6550496d2ec5030def1afaf13301ab264e3cd))
* fire-and-forget unhandled notifications + filter visible comments ([9b03a45](https://github.com/1arley/animesice-back/commit/9b03a456789f3300bccb6780fc4810db7c8d4bb2))
* **gacha:** disable daily card roll ([dc693af](https://github.com/1arley/animesice-back/commit/dc693afa85b23d0080a7ef7bfad68465ee07b14c))
* **gacha:** expõe coleção pública sem quebrar a privacidade ([4e4947f](https://github.com/1arley/animesice-back/commit/4e4947f1fa3be1b40cc1c4ef477f7f5e888fcc1a))
* **gacha:** make claims atomic and use LivePix payments ([59369ee](https://github.com/1arley/animesice-back/commit/59369ee505a23f6d714608fff40affe2f014e1be))
* **gacha:** malCharacterId sintetico em carta manual do admin ([3d87ba2](https://github.com/1arley/animesice-back/commit/3d87ba2128d6266235b7c043899524c364604f87))
* **gacha:** raise trade card limit from 3 to 5 per side ([3272b38](https://github.com/1arley/animesice-back/commit/3272b3897e7b0acc8b6897e59f8e5b451e477c60))
* **gacha:** recalibra curva de valor das raridades e bônus de edição proporcional ([3d1b70c](https://github.com/1arley/animesice-back/commit/3d1b70c58a88ee09f5fbb2dd07c5a0a35b9b945a)), closes [#1](https://github.com/1arley/animesice-back/issues/1) [#10](https://github.com/1arley/animesice-back/issues/10)
* **gacha:** reroll cost = card value + 15% (was 10% of value) ([dc3721c](https://github.com/1arley/animesice-back/commit/dc3721c5923213bba96509b0f7aaad4ffed094ea))
* **gacha:** return dailyClaimedToday in GET /gacha/crystals response ([0810d6b](https://github.com/1arley/animesice-back/commit/0810d6bc39a52328b99234d2b1606808a87b2385))
* **gacha:** tolerate null svg in card-back sanitizer ([af83ef0](https://github.com/1arley/animesice-back/commit/af83ef08f3290e4271531a1af0fd5f4544d741e3))
* increase avatar max size from 50KB to 1MB ([7417938](https://github.com/1arley/animesice-back/commit/74179381a7a702a0bc4683e83c8f8b7688dd3efb))
* reject placeholder videos during extraction ([931e5e8](https://github.com/1arley/animesice-back/commit/931e5e8438031f71e2d82db69c03c84e202b9453))
* **scrape:** pula retry Xvfb quando token Blogger nem carrega ([015daae](https://github.com/1arley/animesice-back/commit/015daaec57ff357d18f5365fa6e1e128e08acde6))
* **security:** corrige vulnerabilidades de auditoria no backend ([db75584](https://github.com/1arley/animesice-back/commit/db75584c876e8004698c6f8f0093595ebc70fe37))
* serialize gacha remainder and probe async sources ([e920a95](https://github.com/1arley/animesice-back/commit/e920a953fc5b7af6e1d221a5ac7a88756978db27))
* **social:** gate post detail by profilePublic + fix interleaved pagination ([d245d6a](https://github.com/1arley/animesice-back/commit/d245d6ad889d35343fb62d9e02665035de23b386))
* **stream:** accept embed sources from async jobs ([2a0861b](https://github.com/1arley/animesice-back/commit/2a0861bbb8056f93f18bc6f221988f56fad78be6))
* **streaming:** fallback embedUrl iframe quando extração falha sem .mp4 ([de07082](https://github.com/1arley/animesice-back/commit/de070822ada6ccbef52b9f5eb6ce79fdc2f2f73b))
* **streaming:** persiste extraction jobs no Postgres com dedup e lease ([ee1ee7a](https://github.com/1arley/animesice-back/commit/ee1ee7a9ed2b92628fdda9c3ff9a13126da0dbb9))
* **streaming:** remove fallback embedUrl iframe when extraction fails ([a3bd31a](https://github.com/1arley/animesice-back/commit/a3bd31ac87471830039c030b7878ea44c0d72773))
* **streaming:** restore backendOrigin host allowlist and prod guard ([b2fad7d](https://github.com/1arley/animesice-back/commit/b2fad7d8c8c3ed7ca149062f180910f32c95a0f8))
* **streaming:** skip liveness on resolve and fall back to last known videoUrl ([de1019b](https://github.com/1arley/animesice-back/commit/de1019b69f37bedad9fd2647d5ad4f35455a1df3))
* **streaming:** source/async devolve source direto quando vídeo está pronto ([9f595fd](https://github.com/1arley/animesice-back/commit/9f595fddbee021368618e4ec1bd9b923fa9517d8))
* **streaming:** treat upstream 5xx as dead and validate fresh URLs before saving ([be861e0](https://github.com/1arley/animesice-back/commit/be861e0de5e40ce292f568789dd94d08082cdbe5))
* **tests:** align specs with current service behavior ([09bc175](https://github.com/1arley/animesice-back/commit/09bc1751f11e41f68b2b222118b7f0b3bde875d3))
* transações atômicas em trade/settle/upvote, keyset cursor no sync, reconciliação de pagamento e timeout no fetchSafeRaw ([6c0ff31](https://github.com/1arley/animesice-back/commit/6c0ff314d69f747560c4fc61dec34e0bc403bd9b))
* use contentType column in AvatarFile queries ([d2c74a3](https://github.com/1arley/animesice-back/commit/d2c74a3bb3619f170072527d92878cc9301da08e))
* **user:** serialize featuredRemainder BigInt in me endpoint ([66ef6e3](https://github.com/1arley/animesice-back/commit/66ef6e346c9de42e3e5b9c6418e74bce8c42c018))
* validate numeric filters + align avatar column names ([c042804](https://github.com/1arley/animesice-back/commit/c042804d51872352f2f39dacb67cc2f228e2ee7a))
* **watchtower:** adult sync em background sem bloquear app.listen() ([593b553](https://github.com/1arley/animesice-back/commit/593b55367f1229d6de1be0ca372d53008f40bcbf))
* **watchtower:** cast int no enqueueMany para destravar GAP_CHECK ([236ee68](https://github.com/1arley/animesice-back/commit/236ee68ddd6116ba8ac44274f546945a74072ac1))
* **watchtower:** deduplica dedupeKey no GAP_CHECK para evitar 21000 do ON CONFLICT ([73a8955](https://github.com/1arley/animesice-back/commit/73a8955aa4e1bde7e42481a38b3904fd684e12c2))
* **watchtower:** select shared adult source fields ([ec5a267](https://github.com/1arley/animesice-back/commit/ec5a2670d2f1e79d2880df997e2d638bebbca2f2))
* **watchtower:** sync adult catalog on startup ([76dc1fc](https://github.com/1arley/animesice-back/commit/76dc1fcf2cc9bb544bbf65c018b779e40e4722a6))


### Features

* add crystal codes system ([0ad8e7d](https://github.com/1arley/animesice-back/commit/0ad8e7d72532329eda371a454f66360e2de36c7e))
* add gacha skins and database avatars ([232954c](https://github.com/1arley/animesice-back/commit/232954cb8b79b176f60879bf4a780076928bdb0a))
* **admin:** audit decorators, season param on episodes, mutation log endpoint ([b462cb1](https://github.com/1arley/animesice-back/commit/b462cb1a36e96d419d39a118da0ebbf241c0d9e8))
* **admin:** criar obra externa via MAL/AniList e bonus diario 200 ([80bdc76](https://github.com/1arley/animesice-back/commit/80bdc763f2b40f155d77d923b5ea03a5ecba87ba))
* **app:** register global MaintenanceInterceptor ([afe9c21](https://github.com/1arley/animesice-back/commit/afe9c2189f4722d4d3d53534aba1a1d88558a118))
* **auth:** refresh token rotation, shorter access token, brute-force fixes ([a032d12](https://github.com/1arley/animesice-back/commit/a032d1286143fc154cd00ddfe529fe607be47f3b))
* **auth:** reject banned users at login, refresh, and registration ([ce8f8d8](https://github.com/1arley/animesice-back/commit/ce8f8d8c489de6cb616df39b5739957d7b03d3ae))
* **catalog:** oculta catalogo adulto da vitrine com opt-in na busca ([853b3c3](https://github.com/1arley/animesice-back/commit/853b3c3090fafc92e4d884b62a3fd80824e1f73e))
* **gacha:** 5 giros/hora com preview, claim 1/12h e bypass LivePix ([f737470](https://github.com/1arley/animesice-back/commit/f737470031874bc36e060b2513f84e7e2acbc92c))
* **gacha:** 7 tiers de raridade, pity em EPICA+ e filtros nos endpoints admin ([46c60e9](https://github.com/1arley/animesice-back/commit/46c60e9f6ac70c1c84cd6e2eca4cab252df122af))
* **gacha:** add admin card controls and value overrides ([9ecf724](https://github.com/1arley/animesice-back/commit/9ecf72471fe84309b315395457401c27d8c2f776))
* **gacha:** add burn system, UserCard status filtering, and repricing ([e7b1943](https://github.com/1arley/animesice-back/commit/e7b19436285f1c21e52797cc716a54265217825c))
* **gacha:** add card publication workflow and active pool filtering ([35ca29e](https://github.com/1arley/animesice-back/commit/35ca29e442ca2286999b9f391b199f0655304b44))
* **gacha:** add card wishlist with toggle endpoints and profile listing ([07311ff](https://github.com/1arley/animesice-back/commit/07311ff870084a5d5bd71de24328996200d82da9))
* **gacha:** add card-back shop, dynamic rarities, collections and encyclopedia filters ([fe13a9e](https://github.com/1arley/animesice-back/commit/fe13a9e8215f6c0bfd25acb0b90f11262125e652))
* **gacha:** add featured rewards database schema and migration ([281b234](https://github.com/1arley/animesice-back/commit/281b234af80ffff1d1764531078c6a348217d56e))
* **gacha:** add GET /gacha/card-backs/:key endpoint ([963b3a0](https://github.com/1arley/animesice-back/commit/963b3a0e3b050d839c9047ac9c301a7c786e920d))
* **gacha:** add rarities, collections, card backs and original owner tables ([8d026d5](https://github.com/1arley/animesice-back/commit/8d026d575f451056ce82080190cfde8b04c025c2))
* **gacha:** add skin catalog, spins and equipment ([9de018f](https://github.com/1arley/animesice-back/commit/9de018f8c20ef21ebcd6c6b912a42c64cf1e2010))
* **gacha:** adiciona coleção e carta destacada ([51dbafa](https://github.com/1arley/animesice-back/commit/51dbafa3ca64aaacadd8cb3561493095e57c0701))
* **gacha:** adiciona gacha waifu com roll diario, pity e feed ([083e766](https://github.com/1arley/animesice-back/commit/083e76633fd773d33346a747757e5b802db15b92))
* **gacha:** backfill alternate skin images ([8a2353e](https://github.com/1arley/animesice-back/commit/8a2353e353fa2f803e31422bfa0b0aa5919bbb85))
* **gacha:** backfill skin images from official MAL API ([4e37553](https://github.com/1arley/animesice-back/commit/4e3755363187762972f18490a7f877f8882764b0))
* **gacha:** claim lock per rarity + crystal economy ([080640b](https://github.com/1arley/animesice-back/commit/080640b2f1f6e0f0d81d1365c3e36547cf2a149a))
* **gacha:** crystal economy config-driven + billing LivePix ([eb217f3](https://github.com/1arley/animesice-back/commit/eb217f3a277e1c2fa6f0663bf653f51218555a49))
* **gacha:** enciclopédia da coleção e flag de conjunto completo no perfil ([84f7d01](https://github.com/1arley/animesice-back/commit/84f7d013b38fca152c097ca429828ad06f696a20))
* **gacha:** endpoints admin para pool de cartas, concessão, remoção e reset de roll ([c450ec6](https://github.com/1arley/animesice-back/commit/c450ec6319b9bebba63f16a54b1f315a6d963dd1))
* **gacha:** ensure skin art differs from base card ([6a523bb](https://github.com/1arley/animesice-back/commit/6a523bb6d20e6562dbd7389728828a4f603ed09a))
* **gacha:** expand character pool to 50 per anime ([5620488](https://github.com/1arley/animesice-back/commit/56204884458fac2367943e5a4d5b6b0423c3d31f))
* **gacha:** fase 1 — carteira de pontos com mint no claim, extrato e ajuste admin ([bf87e3a](https://github.com/1arley/animesice-back/commit/bf87e3aecd6858207b44fa5cfe77abb7291f8fc0))
* **gacha:** fase 2 — reroll por pontos e loja de cosméticos ([412c9c1](https://github.com/1arley/animesice-back/commit/412c9c1cd66820cbc675291b6133ea03c6c2ec2c))
* **gacha:** fase 3 — mercado de cartas por pontos (anúncio, buy-now, taxa 10% queimada) ([3e7f545](https://github.com/1arley/animesice-back/commit/3e7f545463b4dbef123fcb406dd70af98216722e))
* **gacha:** implement gacha API layer ([391a02a](https://github.com/1arley/animesice-back/commit/391a02af786400277462e67c7b908600b8fa1270))
* **gacha:** lock de claim de 12h para 6h ([26778fa](https://github.com/1arley/animesice-back/commit/26778fa53612229ca16b1adbc180b347979c353b))
* **gacha:** reequilibra valor base de MITICA e GALACTICA ([99a2470](https://github.com/1arley/animesice-back/commit/99a247024df32273e9841ea36f31143da4fcab47))
* **gacha:** resgate único de compensação com giro garantido por notificação ([7e5b3e1](https://github.com/1arley/animesice-back/commit/7e5b3e121af434bd8da9e8e5d246b09933b53030))
* **gacha:** seed via API oficial do MAL (num_favorites real, sem Jikan) ([f015682](https://github.com/1arley/animesice-back/commit/f015682a955e52955c7b1b47f19515684cd8c953))
* **gacha:** support trades with up to three cards per side ([e53df86](https://github.com/1arley/animesice-back/commit/e53df868a042e6957b904ca8b54efcdbff77d5a9))
* **gacha:** troca de cartas 1:1 — escrow com confirmação ([ed08416](https://github.com/1arley/animesice-back/commit/ed0841627d0a17f483f230338844d55392b845f9))
* **moderation:** enforce restrictions on content creation, improve audit ([30a9a96](https://github.com/1arley/animesice-back/commit/30a9a9698e86941c43db98bd9da0e6a5176c5831))
* **scraping:** adiciona tioanime como fallback e suporte a proxy para animefire ([547f7e2](https://github.com/1arley/animesice-back/commit/547f7e226a9f4704d3868a2f591ec135ce270a21))
* **scraping:** persist MeusAnimes source urls, gate TioAnime, add AnimesDigital adapter ([5b19ee7](https://github.com/1arley/animesice-back/commit/5b19ee72fa89b5d63643cda7fbac7b2ccd8300c0))
* **settings:** public settings endpoint, role guard, vote counter fix ([45615c6](https://github.com/1arley/animesice-back/commit/45615c6d40c5d62da8365eb540d942c6ce558165))
* **social,rating,room:** harden concurrency, idempotency and captcha ([8b0001c](https://github.com/1arley/animesice-back/commit/8b0001c6903b65794cf758a48407e4f237155038))
* **social:** resolve live card data for gacha_pull posts in feed ([a1336e7](https://github.com/1arley/animesice-back/commit/a1336e79652b8edf0211b1dc4919187346f39cbb))
* **streaming:** extract backendOrigin util, filter novideo placeholders ([3be72ed](https://github.com/1arley/animesice-back/commit/3be72edf7781e1d838ce4a0bf1cec5a795de3b71))
* **watchtower:** add tioanime source and admin disable flag ([35141c5](https://github.com/1arley/animesice-back/commit/35141c5bb401e4c0d63ad1eb402d601060498fdd))
* **watchtower:** warmup sweep on startup and scope repair to published ([dd644fb](https://github.com/1arley/animesice-back/commit/dd644fb58aceecc504302c2ba30f4b89b10a387d))


### Performance Improvements

* **anime:** corta egress Supabase com projeção, cache TTL e sync incremental ([04bd555](https://github.com/1arley/animesice-back/commit/04bd5552e6399b4a91ea2ed38c9a8588f8be552c))
* **streaming:** serve persisted source without blocking probe ([728f286](https://github.com/1arley/animesice-back/commit/728f2860910106b79b50a7ddb348216fb193b569))

# [1.29.0](https://github.com/1arley/animesice-back/compare/v1.28.0...v1.29.0) (2026-09-21)


### Bug Fixes

* **anime:** public catalog always filters published=true ([443ea47](https://github.com/1arley/animesice-back/commit/443ea47ee8a6436150c49cfaa09c200e67e69192))
* **api:** melhora tratamento de erros sem regressão ([4f6ae77](https://github.com/1arley/animesice-back/commit/4f6ae776634fffa64f43824be230c83ab8c0dae7))
* **auth:** adjust refresh token reuse tests for persistent token behavior ([50b5d04](https://github.com/1arley/animesice-back/commit/50b5d04fda11434c4f4461d96142c7e31fcad58c))
* **auth:** adjust refresh token reuse tests for persistent token behavior ([#67](https://github.com/1arley/animesice-back/issues/67)) ([6876169](https://github.com/1arley/animesice-back/commit/687616970190d099fc5a44f7395cf9dc6f02fa5b))
* **auth:** align role cookie with refresh cookie options ([1b5b688](https://github.com/1arley/animesice-back/commit/1b5b688c0dc62af2b976199f4e8f0077168aa6a6))
* **auth:** make refresh rotation atomic ([661dc94](https://github.com/1arley/animesice-back/commit/661dc94a38dd2224fea42d8b1600ad937e9680d7))
* **auth:** reuse current refresh token on refresh ([605ab0a](https://github.com/1arley/animesice-back/commit/605ab0a75fa3378a6088895ab65654cd9f0c3420))
* **auth:** transactionalize password reset + add Turnstile timeout ([f7ff24c](https://github.com/1arley/animesice-back/commit/f7ff24c4b4c84eb1c721711de97ccf0eb010a89d))
* **billing:** add AbortController timeouts to LivePix fetch calls ([f3246ba](https://github.com/1arley/animesice-back/commit/f3246ba6848bbd6ecb382270cc7b6cadef4a75b8))
* **billing:** use payments:write scope when creating LivePix bypass charges ([57f07e0](https://github.com/1arley/animesice-back/commit/57f07e0bcaeef108e0fa4ce4b2ac7dfc02dcdd2b))
* **ci:** restore backend test compatibility ([c58a289](https://github.com/1arley/animesice-back/commit/c58a2893d564b73e46e94b7e2cd14e8e209f26c0))
* **deps:** força multer ^2.3.0 via overrides contra GHSA DoS ([df6f002](https://github.com/1arley/animesice-back/commit/df6f0021cb26514584eb88063fd2bb6ce6da1dea))
* **deps:** override multer vulnerability ([3786f20](https://github.com/1arley/animesice-back/commit/3786f202f9cb440aea41a8d8016e7e86daa79d8e))
* **economy:** drop unused ReviewSaleDto import (lint gate) ([7e38ece](https://github.com/1arley/animesice-back/commit/7e38ece4767944a2d74e035d23f46d0f36756fe5))
* **economy:** review fixes - pagination, seeded random, timing-safe webhook, ParseUUIDPipe, FOR UPDATE ([c6c1d63](https://github.com/1arley/animesice-back/commit/c6c1d63fc10d00066221964f663691bb848417b8))
* **embed:** allow vidcache.net:8161 media port in proxy allowlist ([6b3ca0f](https://github.com/1arley/animesice-back/commit/6b3ca0f06b844480ce4ea957808710523deecd55))
* fire-and-forget unhandled notifications + filter visible comments ([9b03a45](https://github.com/1arley/animesice-back/commit/9b03a456789f3300bccb6780fc4810db7c8d4bb2))
* **gacha:** disable daily card roll ([dc693af](https://github.com/1arley/animesice-back/commit/dc693afa85b23d0080a7ef7bfad68465ee07b14c))
* **gacha:** expõe coleção pública sem quebrar a privacidade ([4e4947f](https://github.com/1arley/animesice-back/commit/4e4947f1fa3be1b40cc1c4ef477f7f5e888fcc1a))
* **gacha:** make claims atomic and use LivePix payments ([59369ee](https://github.com/1arley/animesice-back/commit/59369ee505a23f6d714608fff40affe2f014e1be))
* **gacha:** malCharacterId sintetico em carta manual do admin ([3d87ba2](https://github.com/1arley/animesice-back/commit/3d87ba2128d6266235b7c043899524c364604f87))
* **gacha:** raise trade card limit from 3 to 5 per side ([3272b38](https://github.com/1arley/animesice-back/commit/3272b3897e7b0acc8b6897e59f8e5b451e477c60))
* **gacha:** recalibra curva de valor das raridades e bônus de edição proporcional ([3d1b70c](https://github.com/1arley/animesice-back/commit/3d1b70c58a88ee09f5fbb2dd07c5a0a35b9b945a)), closes [#1](https://github.com/1arley/animesice-back/issues/1) [#10](https://github.com/1arley/animesice-back/issues/10)
* **gacha:** reroll cost = card value + 15% (was 10% of value) ([dc3721c](https://github.com/1arley/animesice-back/commit/dc3721c5923213bba96509b0f7aaad4ffed094ea))
* **gacha:** return dailyClaimedToday in GET /gacha/crystals response ([0810d6b](https://github.com/1arley/animesice-back/commit/0810d6bc39a52328b99234d2b1606808a87b2385))
* increase avatar max size from 50KB to 1MB ([7417938](https://github.com/1arley/animesice-back/commit/74179381a7a702a0bc4683e83c8f8b7688dd3efb))
* **scrape:** pula retry Xvfb quando token Blogger nem carrega ([015daae](https://github.com/1arley/animesice-back/commit/015daaec57ff357d18f5365fa6e1e128e08acde6))
* **security:** corrige vulnerabilidades de auditoria no backend ([db75584](https://github.com/1arley/animesice-back/commit/db75584c876e8004698c6f8f0093595ebc70fe37))
* serialize gacha remainder and probe async sources ([e920a95](https://github.com/1arley/animesice-back/commit/e920a953fc5b7af6e1d221a5ac7a88756978db27))
* **social:** gate post detail by profilePublic + fix interleaved pagination ([d245d6a](https://github.com/1arley/animesice-back/commit/d245d6ad889d35343fb62d9e02665035de23b386))
* **stream:** accept embed sources from async jobs ([2a0861b](https://github.com/1arley/animesice-back/commit/2a0861bbb8056f93f18bc6f221988f56fad78be6))
* **streaming:** persiste extraction jobs no Postgres com dedup e lease ([ee1ee7a](https://github.com/1arley/animesice-back/commit/ee1ee7a9ed2b92628fdda9c3ff9a13126da0dbb9))
* **streaming:** restore backendOrigin host allowlist and prod guard ([b2fad7d](https://github.com/1arley/animesice-back/commit/b2fad7d8c8c3ed7ca149062f180910f32c95a0f8))
* **streaming:** skip liveness on resolve and fall back to last known videoUrl ([de1019b](https://github.com/1arley/animesice-back/commit/de1019b69f37bedad9fd2647d5ad4f35455a1df3))
* **streaming:** source/async devolve source direto quando vídeo está pronto ([9f595fd](https://github.com/1arley/animesice-back/commit/9f595fddbee021368618e4ec1bd9b923fa9517d8))
* **streaming:** treat upstream 5xx as dead and validate fresh URLs before saving ([be861e0](https://github.com/1arley/animesice-back/commit/be861e0de5e40ce292f568789dd94d08082cdbe5))
* **tests:** align specs with current service behavior ([09bc175](https://github.com/1arley/animesice-back/commit/09bc1751f11e41f68b2b222118b7f0b3bde875d3))
* transações atômicas em trade/settle/upvote, keyset cursor no sync, reconciliação de pagamento e timeout no fetchSafeRaw ([6c0ff31](https://github.com/1arley/animesice-back/commit/6c0ff314d69f747560c4fc61dec34e0bc403bd9b))
* use contentType column in AvatarFile queries ([d2c74a3](https://github.com/1arley/animesice-back/commit/d2c74a3bb3619f170072527d92878cc9301da08e))
* **user:** serialize featuredRemainder BigInt in me endpoint ([66ef6e3](https://github.com/1arley/animesice-back/commit/66ef6e346c9de42e3e5b9c6418e74bce8c42c018))
* validate numeric filters + align avatar column names ([c042804](https://github.com/1arley/animesice-back/commit/c042804d51872352f2f39dacb67cc2f228e2ee7a))
* **watchtower:** adult sync em background sem bloquear app.listen() ([593b553](https://github.com/1arley/animesice-back/commit/593b55367f1229d6de1be0ca372d53008f40bcbf))
* **watchtower:** cast int no enqueueMany para destravar GAP_CHECK ([236ee68](https://github.com/1arley/animesice-back/commit/236ee68ddd6116ba8ac44274f546945a74072ac1))
* **watchtower:** deduplica dedupeKey no GAP_CHECK para evitar 21000 do ON CONFLICT ([73a8955](https://github.com/1arley/animesice-back/commit/73a8955aa4e1bde7e42481a38b3904fd684e12c2))
* **watchtower:** select shared adult source fields ([ec5a267](https://github.com/1arley/animesice-back/commit/ec5a2670d2f1e79d2880df997e2d638bebbca2f2))
* **watchtower:** sync adult catalog on startup ([76dc1fc](https://github.com/1arley/animesice-back/commit/76dc1fcf2cc9bb544bbf65c018b779e40e4722a6))


### Features

* add gacha skins and database avatars ([232954c](https://github.com/1arley/animesice-back/commit/232954cb8b79b176f60879bf4a780076928bdb0a))
* **admin:** audit decorators, season param on episodes, mutation log endpoint ([b462cb1](https://github.com/1arley/animesice-back/commit/b462cb1a36e96d419d39a118da0ebbf241c0d9e8))
* **admin:** criar obra externa via MAL/AniList e bonus diario 200 ([80bdc76](https://github.com/1arley/animesice-back/commit/80bdc763f2b40f155d77d923b5ea03a5ecba87ba))
* **app:** register global MaintenanceInterceptor ([afe9c21](https://github.com/1arley/animesice-back/commit/afe9c2189f4722d4d3d53534aba1a1d88558a118))
* **auth:** refresh token rotation, shorter access token, brute-force fixes ([a032d12](https://github.com/1arley/animesice-back/commit/a032d1286143fc154cd00ddfe529fe607be47f3b))
* **auth:** reject banned users at login, refresh, and registration ([ce8f8d8](https://github.com/1arley/animesice-back/commit/ce8f8d8c489de6cb616df39b5739957d7b03d3ae))
* **catalog:** oculta catalogo adulto da vitrine com opt-in na busca ([853b3c3](https://github.com/1arley/animesice-back/commit/853b3c3090fafc92e4d884b62a3fd80824e1f73e))
* **gacha:** 5 giros/hora com preview, claim 1/12h e bypass LivePix ([f737470](https://github.com/1arley/animesice-back/commit/f737470031874bc36e060b2513f84e7e2acbc92c))
* **gacha:** 7 tiers de raridade, pity em EPICA+ e filtros nos endpoints admin ([46c60e9](https://github.com/1arley/animesice-back/commit/46c60e9f6ac70c1c84cd6e2eca4cab252df122af))
* **gacha:** add admin card controls and value overrides ([9ecf724](https://github.com/1arley/animesice-back/commit/9ecf72471fe84309b315395457401c27d8c2f776))
* **gacha:** add burn system, UserCard status filtering, and repricing ([e7b1943](https://github.com/1arley/animesice-back/commit/e7b19436285f1c21e52797cc716a54265217825c))
* **gacha:** add card publication workflow and active pool filtering ([35ca29e](https://github.com/1arley/animesice-back/commit/35ca29e442ca2286999b9f391b199f0655304b44))
* **gacha:** add card wishlist with toggle endpoints and profile listing ([07311ff](https://github.com/1arley/animesice-back/commit/07311ff870084a5d5bd71de24328996200d82da9))
* **gacha:** add card-back shop, dynamic rarities, collections and encyclopedia filters ([fe13a9e](https://github.com/1arley/animesice-back/commit/fe13a9e8215f6c0bfd25acb0b90f11262125e652))
* **gacha:** add featured rewards database schema and migration ([281b234](https://github.com/1arley/animesice-back/commit/281b234af80ffff1d1764531078c6a348217d56e))
* **gacha:** add GET /gacha/card-backs/:key endpoint ([963b3a0](https://github.com/1arley/animesice-back/commit/963b3a0e3b050d839c9047ac9c301a7c786e920d))
* **gacha:** add rarities, collections, card backs and original owner tables ([8d026d5](https://github.com/1arley/animesice-back/commit/8d026d575f451056ce82080190cfde8b04c025c2))
* **gacha:** add skin catalog, spins and equipment ([9de018f](https://github.com/1arley/animesice-back/commit/9de018f8c20ef21ebcd6c6b912a42c64cf1e2010))
* **gacha:** adiciona coleção e carta destacada ([51dbafa](https://github.com/1arley/animesice-back/commit/51dbafa3ca64aaacadd8cb3561493095e57c0701))
* **gacha:** adiciona gacha waifu com roll diario, pity e feed ([083e766](https://github.com/1arley/animesice-back/commit/083e76633fd773d33346a747757e5b802db15b92))
* **gacha:** backfill alternate skin images ([8a2353e](https://github.com/1arley/animesice-back/commit/8a2353e353fa2f803e31422bfa0b0aa5919bbb85))
* **gacha:** backfill skin images from official MAL API ([4e37553](https://github.com/1arley/animesice-back/commit/4e3755363187762972f18490a7f877f8882764b0))
* **gacha:** claim lock per rarity + crystal economy ([080640b](https://github.com/1arley/animesice-back/commit/080640b2f1f6e0f0d81d1365c3e36547cf2a149a))
* **gacha:** crystal economy config-driven + billing LivePix ([eb217f3](https://github.com/1arley/animesice-back/commit/eb217f3a277e1c2fa6f0663bf653f51218555a49))
* **gacha:** enciclopédia da coleção e flag de conjunto completo no perfil ([84f7d01](https://github.com/1arley/animesice-back/commit/84f7d013b38fca152c097ca429828ad06f696a20))
* **gacha:** endpoints admin para pool de cartas, concessão, remoção e reset de roll ([c450ec6](https://github.com/1arley/animesice-back/commit/c450ec6319b9bebba63f16a54b1f315a6d963dd1))
* **gacha:** ensure skin art differs from base card ([6a523bb](https://github.com/1arley/animesice-back/commit/6a523bb6d20e6562dbd7389728828a4f603ed09a))
* **gacha:** expand character pool to 50 per anime ([5620488](https://github.com/1arley/animesice-back/commit/56204884458fac2367943e5a4d5b6b0423c3d31f))
* **gacha:** fase 1 — carteira de pontos com mint no claim, extrato e ajuste admin ([bf87e3a](https://github.com/1arley/animesice-back/commit/bf87e3aecd6858207b44fa5cfe77abb7291f8fc0))
* **gacha:** fase 2 — reroll por pontos e loja de cosméticos ([412c9c1](https://github.com/1arley/animesice-back/commit/412c9c1cd66820cbc675291b6133ea03c6c2ec2c))
* **gacha:** fase 3 — mercado de cartas por pontos (anúncio, buy-now, taxa 10% queimada) ([3e7f545](https://github.com/1arley/animesice-back/commit/3e7f545463b4dbef123fcb406dd70af98216722e))
* **gacha:** implement gacha API layer ([391a02a](https://github.com/1arley/animesice-back/commit/391a02af786400277462e67c7b908600b8fa1270))
* **gacha:** lock de claim de 12h para 6h ([26778fa](https://github.com/1arley/animesice-back/commit/26778fa53612229ca16b1adbc180b347979c353b))
* **gacha:** reequilibra valor base de MITICA e GALACTICA ([99a2470](https://github.com/1arley/animesice-back/commit/99a247024df32273e9841ea36f31143da4fcab47))
* **gacha:** resgate único de compensação com giro garantido por notificação ([7e5b3e1](https://github.com/1arley/animesice-back/commit/7e5b3e121af434bd8da9e8e5d246b09933b53030))
* **gacha:** seed via API oficial do MAL (num_favorites real, sem Jikan) ([f015682](https://github.com/1arley/animesice-back/commit/f015682a955e52955c7b1b47f19515684cd8c953))
* **gacha:** support trades with up to three cards per side ([e53df86](https://github.com/1arley/animesice-back/commit/e53df868a042e6957b904ca8b54efcdbff77d5a9))
* **gacha:** troca de cartas 1:1 — escrow com confirmação ([ed08416](https://github.com/1arley/animesice-back/commit/ed0841627d0a17f483f230338844d55392b845f9))
* **moderation:** enforce restrictions on content creation, improve audit ([30a9a96](https://github.com/1arley/animesice-back/commit/30a9a9698e86941c43db98bd9da0e6a5176c5831))
* **scraping:** adiciona tioanime como fallback e suporte a proxy para animefire ([547f7e2](https://github.com/1arley/animesice-back/commit/547f7e226a9f4704d3868a2f591ec135ce270a21))
* **scraping:** persist MeusAnimes source urls, gate TioAnime, add AnimesDigital adapter ([5b19ee7](https://github.com/1arley/animesice-back/commit/5b19ee72fa89b5d63643cda7fbac7b2ccd8300c0))
* **settings:** public settings endpoint, role guard, vote counter fix ([45615c6](https://github.com/1arley/animesice-back/commit/45615c6d40c5d62da8365eb540d942c6ce558165))
* **social,rating,room:** harden concurrency, idempotency and captcha ([8b0001c](https://github.com/1arley/animesice-back/commit/8b0001c6903b65794cf758a48407e4f237155038))
* **social:** resolve live card data for gacha_pull posts in feed ([a1336e7](https://github.com/1arley/animesice-back/commit/a1336e79652b8edf0211b1dc4919187346f39cbb))
* **streaming:** extract backendOrigin util, filter novideo placeholders ([3be72ed](https://github.com/1arley/animesice-back/commit/3be72edf7781e1d838ce4a0bf1cec5a795de3b71))
* **watchtower:** add tioanime source and admin disable flag ([35141c5](https://github.com/1arley/animesice-back/commit/35141c5bb401e4c0d63ad1eb402d601060498fdd))
* **watchtower:** warmup sweep on startup and scope repair to published ([dd644fb](https://github.com/1arley/animesice-back/commit/dd644fb58aceecc504302c2ba30f4b89b10a387d))


### Performance Improvements

* **anime:** corta egress Supabase com projeção, cache TTL e sync incremental ([04bd555](https://github.com/1arley/animesice-back/commit/04bd5552e6399b4a91ea2ed38c9a8588f8be552c))
* **streaming:** serve persisted source without blocking probe ([728f286](https://github.com/1arley/animesice-back/commit/728f2860910106b79b50a7ddb348216fb193b569))

# [1.29.0](https://github.com/1arley/animesice-back/compare/v1.28.0...v1.29.0) (2026-09-20)


### Bug Fixes

* **anime:** public catalog always filters published=true ([443ea47](https://github.com/1arley/animesice-back/commit/443ea47ee8a6436150c49cfaa09c200e67e69192))
* **api:** melhora tratamento de erros sem regressão ([4f6ae77](https://github.com/1arley/animesice-back/commit/4f6ae776634fffa64f43824be230c83ab8c0dae7))
* **auth:** adjust refresh token reuse tests for persistent token behavior ([50b5d04](https://github.com/1arley/animesice-back/commit/50b5d04fda11434c4f4461d96142c7e31fcad58c))
* **auth:** adjust refresh token reuse tests for persistent token behavior ([#67](https://github.com/1arley/animesice-back/issues/67)) ([6876169](https://github.com/1arley/animesice-back/commit/687616970190d099fc5a44f7395cf9dc6f02fa5b))
* **auth:** align role cookie with refresh cookie options ([1b5b688](https://github.com/1arley/animesice-back/commit/1b5b688c0dc62af2b976199f4e8f0077168aa6a6))
* **auth:** make refresh rotation atomic ([661dc94](https://github.com/1arley/animesice-back/commit/661dc94a38dd2224fea42d8b1600ad937e9680d7))
* **auth:** reuse current refresh token on refresh ([605ab0a](https://github.com/1arley/animesice-back/commit/605ab0a75fa3378a6088895ab65654cd9f0c3420))
* **auth:** transactionalize password reset + add Turnstile timeout ([f7ff24c](https://github.com/1arley/animesice-back/commit/f7ff24c4b4c84eb1c721711de97ccf0eb010a89d))
* **billing:** add AbortController timeouts to LivePix fetch calls ([f3246ba](https://github.com/1arley/animesice-back/commit/f3246ba6848bbd6ecb382270cc7b6cadef4a75b8))
* **billing:** use payments:write scope when creating LivePix bypass charges ([57f07e0](https://github.com/1arley/animesice-back/commit/57f07e0bcaeef108e0fa4ce4b2ac7dfc02dcdd2b))
* **ci:** restore backend test compatibility ([c58a289](https://github.com/1arley/animesice-back/commit/c58a2893d564b73e46e94b7e2cd14e8e209f26c0))
* **deps:** força multer ^2.3.0 via overrides contra GHSA DoS ([df6f002](https://github.com/1arley/animesice-back/commit/df6f0021cb26514584eb88063fd2bb6ce6da1dea))
* **deps:** override multer vulnerability ([3786f20](https://github.com/1arley/animesice-back/commit/3786f202f9cb440aea41a8d8016e7e86daa79d8e))
* **embed:** allow vidcache.net:8161 media port in proxy allowlist ([6b3ca0f](https://github.com/1arley/animesice-back/commit/6b3ca0f06b844480ce4ea957808710523deecd55))
* fire-and-forget unhandled notifications + filter visible comments ([9b03a45](https://github.com/1arley/animesice-back/commit/9b03a456789f3300bccb6780fc4810db7c8d4bb2))
* **gacha:** disable daily card roll ([dc693af](https://github.com/1arley/animesice-back/commit/dc693afa85b23d0080a7ef7bfad68465ee07b14c))
* **gacha:** expõe coleção pública sem quebrar a privacidade ([4e4947f](https://github.com/1arley/animesice-back/commit/4e4947f1fa3be1b40cc1c4ef477f7f5e888fcc1a))
* **gacha:** make claims atomic and use LivePix payments ([59369ee](https://github.com/1arley/animesice-back/commit/59369ee505a23f6d714608fff40affe2f014e1be))
* **gacha:** malCharacterId sintetico em carta manual do admin ([3d87ba2](https://github.com/1arley/animesice-back/commit/3d87ba2128d6266235b7c043899524c364604f87))
* **gacha:** recalibra curva de valor das raridades e bônus de edição proporcional ([3d1b70c](https://github.com/1arley/animesice-back/commit/3d1b70c58a88ee09f5fbb2dd07c5a0a35b9b945a)), closes [#1](https://github.com/1arley/animesice-back/issues/1) [#10](https://github.com/1arley/animesice-back/issues/10)
* **gacha:** reroll cost = card value + 15% (was 10% of value) ([dc3721c](https://github.com/1arley/animesice-back/commit/dc3721c5923213bba96509b0f7aaad4ffed094ea))
* **gacha:** return dailyClaimedToday in GET /gacha/crystals response ([0810d6b](https://github.com/1arley/animesice-back/commit/0810d6bc39a52328b99234d2b1606808a87b2385))
* increase avatar max size from 50KB to 1MB ([7417938](https://github.com/1arley/animesice-back/commit/74179381a7a702a0bc4683e83c8f8b7688dd3efb))
* **scrape:** pula retry Xvfb quando token Blogger nem carrega ([015daae](https://github.com/1arley/animesice-back/commit/015daaec57ff357d18f5365fa6e1e128e08acde6))
* **security:** corrige vulnerabilidades de auditoria no backend ([db75584](https://github.com/1arley/animesice-back/commit/db75584c876e8004698c6f8f0093595ebc70fe37))
* serialize gacha remainder and probe async sources ([e920a95](https://github.com/1arley/animesice-back/commit/e920a953fc5b7af6e1d221a5ac7a88756978db27))
* **social:** gate post detail by profilePublic + fix interleaved pagination ([d245d6a](https://github.com/1arley/animesice-back/commit/d245d6ad889d35343fb62d9e02665035de23b386))
* **stream:** accept embed sources from async jobs ([2a0861b](https://github.com/1arley/animesice-back/commit/2a0861bbb8056f93f18bc6f221988f56fad78be6))
* **streaming:** persiste extraction jobs no Postgres com dedup e lease ([ee1ee7a](https://github.com/1arley/animesice-back/commit/ee1ee7a9ed2b92628fdda9c3ff9a13126da0dbb9))
* **streaming:** restore backendOrigin host allowlist and prod guard ([b2fad7d](https://github.com/1arley/animesice-back/commit/b2fad7d8c8c3ed7ca149062f180910f32c95a0f8))
* **streaming:** skip liveness on resolve and fall back to last known videoUrl ([de1019b](https://github.com/1arley/animesice-back/commit/de1019b69f37bedad9fd2647d5ad4f35455a1df3))
* **streaming:** source/async devolve source direto quando vídeo está pronto ([9f595fd](https://github.com/1arley/animesice-back/commit/9f595fddbee021368618e4ec1bd9b923fa9517d8))
* **streaming:** treat upstream 5xx as dead and validate fresh URLs before saving ([be861e0](https://github.com/1arley/animesice-back/commit/be861e0de5e40ce292f568789dd94d08082cdbe5))
* **tests:** align specs with current service behavior ([09bc175](https://github.com/1arley/animesice-back/commit/09bc1751f11e41f68b2b222118b7f0b3bde875d3))
* transações atômicas em trade/settle/upvote, keyset cursor no sync, reconciliação de pagamento e timeout no fetchSafeRaw ([6c0ff31](https://github.com/1arley/animesice-back/commit/6c0ff314d69f747560c4fc61dec34e0bc403bd9b))
* use contentType column in AvatarFile queries ([d2c74a3](https://github.com/1arley/animesice-back/commit/d2c74a3bb3619f170072527d92878cc9301da08e))
* **user:** serialize featuredRemainder BigInt in me endpoint ([66ef6e3](https://github.com/1arley/animesice-back/commit/66ef6e346c9de42e3e5b9c6418e74bce8c42c018))
* validate numeric filters + align avatar column names ([c042804](https://github.com/1arley/animesice-back/commit/c042804d51872352f2f39dacb67cc2f228e2ee7a))
* **watchtower:** adult sync em background sem bloquear app.listen() ([593b553](https://github.com/1arley/animesice-back/commit/593b55367f1229d6de1be0ca372d53008f40bcbf))
* **watchtower:** cast int no enqueueMany para destravar GAP_CHECK ([236ee68](https://github.com/1arley/animesice-back/commit/236ee68ddd6116ba8ac44274f546945a74072ac1))
* **watchtower:** deduplica dedupeKey no GAP_CHECK para evitar 21000 do ON CONFLICT ([73a8955](https://github.com/1arley/animesice-back/commit/73a8955aa4e1bde7e42481a38b3904fd684e12c2))
* **watchtower:** select shared adult source fields ([ec5a267](https://github.com/1arley/animesice-back/commit/ec5a2670d2f1e79d2880df997e2d638bebbca2f2))
* **watchtower:** sync adult catalog on startup ([76dc1fc](https://github.com/1arley/animesice-back/commit/76dc1fcf2cc9bb544bbf65c018b779e40e4722a6))


### Features

* add gacha skins and database avatars ([232954c](https://github.com/1arley/animesice-back/commit/232954cb8b79b176f60879bf4a780076928bdb0a))
* **admin:** audit decorators, season param on episodes, mutation log endpoint ([b462cb1](https://github.com/1arley/animesice-back/commit/b462cb1a36e96d419d39a118da0ebbf241c0d9e8))
* **admin:** criar obra externa via MAL/AniList e bonus diario 200 ([80bdc76](https://github.com/1arley/animesice-back/commit/80bdc763f2b40f155d77d923b5ea03a5ecba87ba))
* **app:** register global MaintenanceInterceptor ([afe9c21](https://github.com/1arley/animesice-back/commit/afe9c2189f4722d4d3d53534aba1a1d88558a118))
* **auth:** refresh token rotation, shorter access token, brute-force fixes ([a032d12](https://github.com/1arley/animesice-back/commit/a032d1286143fc154cd00ddfe529fe607be47f3b))
* **auth:** reject banned users at login, refresh, and registration ([ce8f8d8](https://github.com/1arley/animesice-back/commit/ce8f8d8c489de6cb616df39b5739957d7b03d3ae))
* **catalog:** oculta catalogo adulto da vitrine com opt-in na busca ([853b3c3](https://github.com/1arley/animesice-back/commit/853b3c3090fafc92e4d884b62a3fd80824e1f73e))
* **gacha:** 5 giros/hora com preview, claim 1/12h e bypass LivePix ([f737470](https://github.com/1arley/animesice-back/commit/f737470031874bc36e060b2513f84e7e2acbc92c))
* **gacha:** 7 tiers de raridade, pity em EPICA+ e filtros nos endpoints admin ([46c60e9](https://github.com/1arley/animesice-back/commit/46c60e9f6ac70c1c84cd6e2eca4cab252df122af))
* **gacha:** add admin card controls and value overrides ([9ecf724](https://github.com/1arley/animesice-back/commit/9ecf72471fe84309b315395457401c27d8c2f776))
* **gacha:** add burn system, UserCard status filtering, and repricing ([e7b1943](https://github.com/1arley/animesice-back/commit/e7b19436285f1c21e52797cc716a54265217825c))
* **gacha:** add card publication workflow and active pool filtering ([35ca29e](https://github.com/1arley/animesice-back/commit/35ca29e442ca2286999b9f391b199f0655304b44))
* **gacha:** add card wishlist with toggle endpoints and profile listing ([07311ff](https://github.com/1arley/animesice-back/commit/07311ff870084a5d5bd71de24328996200d82da9))
* **gacha:** add card-back shop, dynamic rarities, collections and encyclopedia filters ([fe13a9e](https://github.com/1arley/animesice-back/commit/fe13a9e8215f6c0bfd25acb0b90f11262125e652))
* **gacha:** add featured rewards database schema and migration ([281b234](https://github.com/1arley/animesice-back/commit/281b234af80ffff1d1764531078c6a348217d56e))
* **gacha:** add GET /gacha/card-backs/:key endpoint ([963b3a0](https://github.com/1arley/animesice-back/commit/963b3a0e3b050d839c9047ac9c301a7c786e920d))
* **gacha:** add rarities, collections, card backs and original owner tables ([8d026d5](https://github.com/1arley/animesice-back/commit/8d026d575f451056ce82080190cfde8b04c025c2))
* **gacha:** add skin catalog, spins and equipment ([9de018f](https://github.com/1arley/animesice-back/commit/9de018f8c20ef21ebcd6c6b912a42c64cf1e2010))
* **gacha:** adiciona coleção e carta destacada ([51dbafa](https://github.com/1arley/animesice-back/commit/51dbafa3ca64aaacadd8cb3561493095e57c0701))
* **gacha:** adiciona gacha waifu com roll diario, pity e feed ([083e766](https://github.com/1arley/animesice-back/commit/083e76633fd773d33346a747757e5b802db15b92))
* **gacha:** backfill alternate skin images ([8a2353e](https://github.com/1arley/animesice-back/commit/8a2353e353fa2f803e31422bfa0b0aa5919bbb85))
* **gacha:** backfill skin images from official MAL API ([4e37553](https://github.com/1arley/animesice-back/commit/4e3755363187762972f18490a7f877f8882764b0))
* **gacha:** claim lock per rarity + crystal economy ([080640b](https://github.com/1arley/animesice-back/commit/080640b2f1f6e0f0d81d1365c3e36547cf2a149a))
* **gacha:** enciclopédia da coleção e flag de conjunto completo no perfil ([84f7d01](https://github.com/1arley/animesice-back/commit/84f7d013b38fca152c097ca429828ad06f696a20))
* **gacha:** endpoints admin para pool de cartas, concessão, remoção e reset de roll ([c450ec6](https://github.com/1arley/animesice-back/commit/c450ec6319b9bebba63f16a54b1f315a6d963dd1))
* **gacha:** ensure skin art differs from base card ([6a523bb](https://github.com/1arley/animesice-back/commit/6a523bb6d20e6562dbd7389728828a4f603ed09a))
* **gacha:** expand character pool to 50 per anime ([5620488](https://github.com/1arley/animesice-back/commit/56204884458fac2367943e5a4d5b6b0423c3d31f))
* **gacha:** fase 1 — carteira de pontos com mint no claim, extrato e ajuste admin ([bf87e3a](https://github.com/1arley/animesice-back/commit/bf87e3aecd6858207b44fa5cfe77abb7291f8fc0))
* **gacha:** fase 2 — reroll por pontos e loja de cosméticos ([412c9c1](https://github.com/1arley/animesice-back/commit/412c9c1cd66820cbc675291b6133ea03c6c2ec2c))
* **gacha:** fase 3 — mercado de cartas por pontos (anúncio, buy-now, taxa 10% queimada) ([3e7f545](https://github.com/1arley/animesice-back/commit/3e7f545463b4dbef123fcb406dd70af98216722e))
* **gacha:** implement gacha API layer ([391a02a](https://github.com/1arley/animesice-back/commit/391a02af786400277462e67c7b908600b8fa1270))
* **gacha:** lock de claim de 12h para 6h ([26778fa](https://github.com/1arley/animesice-back/commit/26778fa53612229ca16b1adbc180b347979c353b))
* **gacha:** reequilibra valor base de MITICA e GALACTICA ([99a2470](https://github.com/1arley/animesice-back/commit/99a247024df32273e9841ea36f31143da4fcab47))
* **gacha:** resgate único de compensação com giro garantido por notificação ([7e5b3e1](https://github.com/1arley/animesice-back/commit/7e5b3e121af434bd8da9e8e5d246b09933b53030))
* **gacha:** seed via API oficial do MAL (num_favorites real, sem Jikan) ([f015682](https://github.com/1arley/animesice-back/commit/f015682a955e52955c7b1b47f19515684cd8c953))
* **gacha:** support trades with up to three cards per side ([e53df86](https://github.com/1arley/animesice-back/commit/e53df868a042e6957b904ca8b54efcdbff77d5a9))
* **gacha:** troca de cartas 1:1 — escrow com confirmação ([ed08416](https://github.com/1arley/animesice-back/commit/ed0841627d0a17f483f230338844d55392b845f9))
* **moderation:** enforce restrictions on content creation, improve audit ([30a9a96](https://github.com/1arley/animesice-back/commit/30a9a9698e86941c43db98bd9da0e6a5176c5831))
* **scraping:** adiciona tioanime como fallback e suporte a proxy para animefire ([547f7e2](https://github.com/1arley/animesice-back/commit/547f7e226a9f4704d3868a2f591ec135ce270a21))
* **scraping:** persist MeusAnimes source urls, gate TioAnime, add AnimesDigital adapter ([5b19ee7](https://github.com/1arley/animesice-back/commit/5b19ee72fa89b5d63643cda7fbac7b2ccd8300c0))
* **settings:** public settings endpoint, role guard, vote counter fix ([45615c6](https://github.com/1arley/animesice-back/commit/45615c6d40c5d62da8365eb540d942c6ce558165))
* **social,rating,room:** harden concurrency, idempotency and captcha ([8b0001c](https://github.com/1arley/animesice-back/commit/8b0001c6903b65794cf758a48407e4f237155038))
* **social:** resolve live card data for gacha_pull posts in feed ([a1336e7](https://github.com/1arley/animesice-back/commit/a1336e79652b8edf0211b1dc4919187346f39cbb))
* **streaming:** extract backendOrigin util, filter novideo placeholders ([3be72ed](https://github.com/1arley/animesice-back/commit/3be72edf7781e1d838ce4a0bf1cec5a795de3b71))
* **watchtower:** add tioanime source and admin disable flag ([35141c5](https://github.com/1arley/animesice-back/commit/35141c5bb401e4c0d63ad1eb402d601060498fdd))
* **watchtower:** warmup sweep on startup and scope repair to published ([dd644fb](https://github.com/1arley/animesice-back/commit/dd644fb58aceecc504302c2ba30f4b89b10a387d))


### Performance Improvements

* **anime:** corta egress Supabase com projeção, cache TTL e sync incremental ([04bd555](https://github.com/1arley/animesice-back/commit/04bd5552e6399b4a91ea2ed38c9a8588f8be552c))
* **streaming:** serve persisted source without blocking probe ([728f286](https://github.com/1arley/animesice-back/commit/728f2860910106b79b50a7ddb348216fb193b569))

# [1.29.0](https://github.com/1arley/animesice-back/compare/v1.28.0...v1.29.0) (2026-09-20)


### Bug Fixes

* **anime:** public catalog always filters published=true ([443ea47](https://github.com/1arley/animesice-back/commit/443ea47ee8a6436150c49cfaa09c200e67e69192))
* **api:** melhora tratamento de erros sem regressão ([4f6ae77](https://github.com/1arley/animesice-back/commit/4f6ae776634fffa64f43824be230c83ab8c0dae7))
* **auth:** adjust refresh token reuse tests for persistent token behavior ([50b5d04](https://github.com/1arley/animesice-back/commit/50b5d04fda11434c4f4461d96142c7e31fcad58c))
* **auth:** adjust refresh token reuse tests for persistent token behavior ([#67](https://github.com/1arley/animesice-back/issues/67)) ([6876169](https://github.com/1arley/animesice-back/commit/687616970190d099fc5a44f7395cf9dc6f02fa5b))
* **auth:** align role cookie with refresh cookie options ([1b5b688](https://github.com/1arley/animesice-back/commit/1b5b688c0dc62af2b976199f4e8f0077168aa6a6))
* **auth:** reuse current refresh token on refresh ([605ab0a](https://github.com/1arley/animesice-back/commit/605ab0a75fa3378a6088895ab65654cd9f0c3420))
* **auth:** transactionalize password reset + add Turnstile timeout ([f7ff24c](https://github.com/1arley/animesice-back/commit/f7ff24c4b4c84eb1c721711de97ccf0eb010a89d))
* **billing:** add AbortController timeouts to LivePix fetch calls ([f3246ba](https://github.com/1arley/animesice-back/commit/f3246ba6848bbd6ecb382270cc7b6cadef4a75b8))
* **billing:** use payments:write scope when creating LivePix bypass charges ([57f07e0](https://github.com/1arley/animesice-back/commit/57f07e0bcaeef108e0fa4ce4b2ac7dfc02dcdd2b))
* **ci:** restore backend test compatibility ([c58a289](https://github.com/1arley/animesice-back/commit/c58a2893d564b73e46e94b7e2cd14e8e209f26c0))
* **deps:** força multer ^2.3.0 via overrides contra GHSA DoS ([df6f002](https://github.com/1arley/animesice-back/commit/df6f0021cb26514584eb88063fd2bb6ce6da1dea))
* **deps:** override multer vulnerability ([3786f20](https://github.com/1arley/animesice-back/commit/3786f202f9cb440aea41a8d8016e7e86daa79d8e))
* **embed:** allow vidcache.net:8161 media port in proxy allowlist ([6b3ca0f](https://github.com/1arley/animesice-back/commit/6b3ca0f06b844480ce4ea957808710523deecd55))
* fire-and-forget unhandled notifications + filter visible comments ([9b03a45](https://github.com/1arley/animesice-back/commit/9b03a456789f3300bccb6780fc4810db7c8d4bb2))
* **gacha:** disable daily card roll ([dc693af](https://github.com/1arley/animesice-back/commit/dc693afa85b23d0080a7ef7bfad68465ee07b14c))
* **gacha:** expõe coleção pública sem quebrar a privacidade ([4e4947f](https://github.com/1arley/animesice-back/commit/4e4947f1fa3be1b40cc1c4ef477f7f5e888fcc1a))
* **gacha:** make claims atomic and use LivePix payments ([59369ee](https://github.com/1arley/animesice-back/commit/59369ee505a23f6d714608fff40affe2f014e1be))
* **gacha:** malCharacterId sintetico em carta manual do admin ([3d87ba2](https://github.com/1arley/animesice-back/commit/3d87ba2128d6266235b7c043899524c364604f87))
* **gacha:** recalibra curva de valor das raridades e bônus de edição proporcional ([3d1b70c](https://github.com/1arley/animesice-back/commit/3d1b70c58a88ee09f5fbb2dd07c5a0a35b9b945a)), closes [#1](https://github.com/1arley/animesice-back/issues/1) [#10](https://github.com/1arley/animesice-back/issues/10)
* **gacha:** reroll cost = card value + 15% (was 10% of value) ([dc3721c](https://github.com/1arley/animesice-back/commit/dc3721c5923213bba96509b0f7aaad4ffed094ea))
* increase avatar max size from 50KB to 1MB ([7417938](https://github.com/1arley/animesice-back/commit/74179381a7a702a0bc4683e83c8f8b7688dd3efb))
* **scrape:** pula retry Xvfb quando token Blogger nem carrega ([015daae](https://github.com/1arley/animesice-back/commit/015daaec57ff357d18f5365fa6e1e128e08acde6))
* **security:** corrige vulnerabilidades de auditoria no backend ([db75584](https://github.com/1arley/animesice-back/commit/db75584c876e8004698c6f8f0093595ebc70fe37))
* serialize gacha remainder and probe async sources ([e920a95](https://github.com/1arley/animesice-back/commit/e920a953fc5b7af6e1d221a5ac7a88756978db27))
* **social:** gate post detail by profilePublic + fix interleaved pagination ([d245d6a](https://github.com/1arley/animesice-back/commit/d245d6ad889d35343fb62d9e02665035de23b386))
* **stream:** accept embed sources from async jobs ([2a0861b](https://github.com/1arley/animesice-back/commit/2a0861bbb8056f93f18bc6f221988f56fad78be6))
* **streaming:** persiste extraction jobs no Postgres com dedup e lease ([ee1ee7a](https://github.com/1arley/animesice-back/commit/ee1ee7a9ed2b92628fdda9c3ff9a13126da0dbb9))
* **streaming:** restore backendOrigin host allowlist and prod guard ([b2fad7d](https://github.com/1arley/animesice-back/commit/b2fad7d8c8c3ed7ca149062f180910f32c95a0f8))
* **streaming:** skip liveness on resolve and fall back to last known videoUrl ([de1019b](https://github.com/1arley/animesice-back/commit/de1019b69f37bedad9fd2647d5ad4f35455a1df3))
* **streaming:** source/async devolve source direto quando vídeo está pronto ([9f595fd](https://github.com/1arley/animesice-back/commit/9f595fddbee021368618e4ec1bd9b923fa9517d8))
* **streaming:** treat upstream 5xx as dead and validate fresh URLs before saving ([be861e0](https://github.com/1arley/animesice-back/commit/be861e0de5e40ce292f568789dd94d08082cdbe5))
* **tests:** align specs with current service behavior ([09bc175](https://github.com/1arley/animesice-back/commit/09bc1751f11e41f68b2b222118b7f0b3bde875d3))
* transações atômicas em trade/settle/upvote, keyset cursor no sync, reconciliação de pagamento e timeout no fetchSafeRaw ([6c0ff31](https://github.com/1arley/animesice-back/commit/6c0ff314d69f747560c4fc61dec34e0bc403bd9b))
* use contentType column in AvatarFile queries ([d2c74a3](https://github.com/1arley/animesice-back/commit/d2c74a3bb3619f170072527d92878cc9301da08e))
* **user:** serialize featuredRemainder BigInt in me endpoint ([66ef6e3](https://github.com/1arley/animesice-back/commit/66ef6e346c9de42e3e5b9c6418e74bce8c42c018))
* validate numeric filters + align avatar column names ([c042804](https://github.com/1arley/animesice-back/commit/c042804d51872352f2f39dacb67cc2f228e2ee7a))
* **watchtower:** adult sync em background sem bloquear app.listen() ([593b553](https://github.com/1arley/animesice-back/commit/593b55367f1229d6de1be0ca372d53008f40bcbf))
* **watchtower:** cast int no enqueueMany para destravar GAP_CHECK ([236ee68](https://github.com/1arley/animesice-back/commit/236ee68ddd6116ba8ac44274f546945a74072ac1))
* **watchtower:** deduplica dedupeKey no GAP_CHECK para evitar 21000 do ON CONFLICT ([73a8955](https://github.com/1arley/animesice-back/commit/73a8955aa4e1bde7e42481a38b3904fd684e12c2))
* **watchtower:** select shared adult source fields ([ec5a267](https://github.com/1arley/animesice-back/commit/ec5a2670d2f1e79d2880df997e2d638bebbca2f2))
* **watchtower:** sync adult catalog on startup ([76dc1fc](https://github.com/1arley/animesice-back/commit/76dc1fcf2cc9bb544bbf65c018b779e40e4722a6))


### Features

* add gacha skins and database avatars ([232954c](https://github.com/1arley/animesice-back/commit/232954cb8b79b176f60879bf4a780076928bdb0a))
* **admin:** audit decorators, season param on episodes, mutation log endpoint ([b462cb1](https://github.com/1arley/animesice-back/commit/b462cb1a36e96d419d39a118da0ebbf241c0d9e8))
* **admin:** criar obra externa via MAL/AniList e bonus diario 200 ([80bdc76](https://github.com/1arley/animesice-back/commit/80bdc763f2b40f155d77d923b5ea03a5ecba87ba))
* **app:** register global MaintenanceInterceptor ([afe9c21](https://github.com/1arley/animesice-back/commit/afe9c2189f4722d4d3d53534aba1a1d88558a118))
* **auth:** reject banned users at login, refresh, and registration ([ce8f8d8](https://github.com/1arley/animesice-back/commit/ce8f8d8c489de6cb616df39b5739957d7b03d3ae))
* **catalog:** oculta catalogo adulto da vitrine com opt-in na busca ([853b3c3](https://github.com/1arley/animesice-back/commit/853b3c3090fafc92e4d884b62a3fd80824e1f73e))
* **gacha:** 5 giros/hora com preview, claim 1/12h e bypass LivePix ([f737470](https://github.com/1arley/animesice-back/commit/f737470031874bc36e060b2513f84e7e2acbc92c))
* **gacha:** 7 tiers de raridade, pity em EPICA+ e filtros nos endpoints admin ([46c60e9](https://github.com/1arley/animesice-back/commit/46c60e9f6ac70c1c84cd6e2eca4cab252df122af))
* **gacha:** add admin card controls and value overrides ([9ecf724](https://github.com/1arley/animesice-back/commit/9ecf72471fe84309b315395457401c27d8c2f776))
* **gacha:** add burn system, UserCard status filtering, and repricing ([e7b1943](https://github.com/1arley/animesice-back/commit/e7b19436285f1c21e52797cc716a54265217825c))
* **gacha:** add card publication workflow and active pool filtering ([35ca29e](https://github.com/1arley/animesice-back/commit/35ca29e442ca2286999b9f391b199f0655304b44))
* **gacha:** add card wishlist with toggle endpoints and profile listing ([07311ff](https://github.com/1arley/animesice-back/commit/07311ff870084a5d5bd71de24328996200d82da9))
* **gacha:** add card-back shop, dynamic rarities, collections and encyclopedia filters ([fe13a9e](https://github.com/1arley/animesice-back/commit/fe13a9e8215f6c0bfd25acb0b90f11262125e652))
* **gacha:** add featured rewards database schema and migration ([281b234](https://github.com/1arley/animesice-back/commit/281b234af80ffff1d1764531078c6a348217d56e))
* **gacha:** add rarities, collections, card backs and original owner tables ([8d026d5](https://github.com/1arley/animesice-back/commit/8d026d575f451056ce82080190cfde8b04c025c2))
* **gacha:** add skin catalog, spins and equipment ([9de018f](https://github.com/1arley/animesice-back/commit/9de018f8c20ef21ebcd6c6b912a42c64cf1e2010))
* **gacha:** adiciona coleção e carta destacada ([51dbafa](https://github.com/1arley/animesice-back/commit/51dbafa3ca64aaacadd8cb3561493095e57c0701))
* **gacha:** adiciona gacha waifu com roll diario, pity e feed ([083e766](https://github.com/1arley/animesice-back/commit/083e76633fd773d33346a747757e5b802db15b92))
* **gacha:** backfill alternate skin images ([8a2353e](https://github.com/1arley/animesice-back/commit/8a2353e353fa2f803e31422bfa0b0aa5919bbb85))
* **gacha:** backfill skin images from official MAL API ([4e37553](https://github.com/1arley/animesice-back/commit/4e3755363187762972f18490a7f877f8882764b0))
* **gacha:** claim lock per rarity + crystal economy ([080640b](https://github.com/1arley/animesice-back/commit/080640b2f1f6e0f0d81d1365c3e36547cf2a149a))
* **gacha:** enciclopédia da coleção e flag de conjunto completo no perfil ([84f7d01](https://github.com/1arley/animesice-back/commit/84f7d013b38fca152c097ca429828ad06f696a20))
* **gacha:** endpoints admin para pool de cartas, concessão, remoção e reset de roll ([c450ec6](https://github.com/1arley/animesice-back/commit/c450ec6319b9bebba63f16a54b1f315a6d963dd1))
* **gacha:** ensure skin art differs from base card ([6a523bb](https://github.com/1arley/animesice-back/commit/6a523bb6d20e6562dbd7389728828a4f603ed09a))
* **gacha:** expand character pool to 50 per anime ([5620488](https://github.com/1arley/animesice-back/commit/56204884458fac2367943e5a4d5b6b0423c3d31f))
* **gacha:** fase 1 — carteira de pontos com mint no claim, extrato e ajuste admin ([bf87e3a](https://github.com/1arley/animesice-back/commit/bf87e3aecd6858207b44fa5cfe77abb7291f8fc0))
* **gacha:** fase 2 — reroll por pontos e loja de cosméticos ([412c9c1](https://github.com/1arley/animesice-back/commit/412c9c1cd66820cbc675291b6133ea03c6c2ec2c))
* **gacha:** fase 3 — mercado de cartas por pontos (anúncio, buy-now, taxa 10% queimada) ([3e7f545](https://github.com/1arley/animesice-back/commit/3e7f545463b4dbef123fcb406dd70af98216722e))
* **gacha:** implement gacha API layer ([391a02a](https://github.com/1arley/animesice-back/commit/391a02af786400277462e67c7b908600b8fa1270))
* **gacha:** lock de claim de 12h para 6h ([26778fa](https://github.com/1arley/animesice-back/commit/26778fa53612229ca16b1adbc180b347979c353b))
* **gacha:** reequilibra valor base de MITICA e GALACTICA ([99a2470](https://github.com/1arley/animesice-back/commit/99a247024df32273e9841ea36f31143da4fcab47))
* **gacha:** resgate único de compensação com giro garantido por notificação ([7e5b3e1](https://github.com/1arley/animesice-back/commit/7e5b3e121af434bd8da9e8e5d246b09933b53030))
* **gacha:** seed via API oficial do MAL (num_favorites real, sem Jikan) ([f015682](https://github.com/1arley/animesice-back/commit/f015682a955e52955c7b1b47f19515684cd8c953))
* **gacha:** support trades with up to three cards per side ([e53df86](https://github.com/1arley/animesice-back/commit/e53df868a042e6957b904ca8b54efcdbff77d5a9))
* **gacha:** troca de cartas 1:1 — escrow com confirmação ([ed08416](https://github.com/1arley/animesice-back/commit/ed0841627d0a17f483f230338844d55392b845f9))
* **moderation:** enforce restrictions on content creation, improve audit ([30a9a96](https://github.com/1arley/animesice-back/commit/30a9a9698e86941c43db98bd9da0e6a5176c5831))
* **scraping:** adiciona tioanime como fallback e suporte a proxy para animefire ([547f7e2](https://github.com/1arley/animesice-back/commit/547f7e226a9f4704d3868a2f591ec135ce270a21))
* **scraping:** persist MeusAnimes source urls, gate TioAnime, add AnimesDigital adapter ([5b19ee7](https://github.com/1arley/animesice-back/commit/5b19ee72fa89b5d63643cda7fbac7b2ccd8300c0))
* **settings:** public settings endpoint, role guard, vote counter fix ([45615c6](https://github.com/1arley/animesice-back/commit/45615c6d40c5d62da8365eb540d942c6ce558165))
* **social,rating,room:** harden concurrency, idempotency and captcha ([8b0001c](https://github.com/1arley/animesice-back/commit/8b0001c6903b65794cf758a48407e4f237155038))
* **social:** resolve live card data for gacha_pull posts in feed ([a1336e7](https://github.com/1arley/animesice-back/commit/a1336e79652b8edf0211b1dc4919187346f39cbb))
* **streaming:** extract backendOrigin util, filter novideo placeholders ([3be72ed](https://github.com/1arley/animesice-back/commit/3be72edf7781e1d838ce4a0bf1cec5a795de3b71))
* **watchtower:** add tioanime source and admin disable flag ([35141c5](https://github.com/1arley/animesice-back/commit/35141c5bb401e4c0d63ad1eb402d601060498fdd))
* **watchtower:** warmup sweep on startup and scope repair to published ([dd644fb](https://github.com/1arley/animesice-back/commit/dd644fb58aceecc504302c2ba30f4b89b10a387d))


### Performance Improvements

* **anime:** corta egress Supabase com projeção, cache TTL e sync incremental ([04bd555](https://github.com/1arley/animesice-back/commit/04bd5552e6399b4a91ea2ed38c9a8588f8be552c))
* **streaming:** serve persisted source without blocking probe ([728f286](https://github.com/1arley/animesice-back/commit/728f2860910106b79b50a7ddb348216fb193b569))

# [1.29.0](https://github.com/1arley/animesice-back/compare/v1.28.0...v1.29.0) (2026-09-20)


### Bug Fixes

* **anime:** public catalog always filters published=true ([443ea47](https://github.com/1arley/animesice-back/commit/443ea47ee8a6436150c49cfaa09c200e67e69192))
* **api:** melhora tratamento de erros sem regressão ([4f6ae77](https://github.com/1arley/animesice-back/commit/4f6ae776634fffa64f43824be230c83ab8c0dae7))
* **auth:** adjust refresh token reuse tests for persistent token behavior ([50b5d04](https://github.com/1arley/animesice-back/commit/50b5d04fda11434c4f4461d96142c7e31fcad58c))
* **auth:** adjust refresh token reuse tests for persistent token behavior ([#67](https://github.com/1arley/animesice-back/issues/67)) ([6876169](https://github.com/1arley/animesice-back/commit/687616970190d099fc5a44f7395cf9dc6f02fa5b))
* **auth:** align role cookie with refresh cookie options ([1b5b688](https://github.com/1arley/animesice-back/commit/1b5b688c0dc62af2b976199f4e8f0077168aa6a6))
* **auth:** reuse current refresh token on refresh ([605ab0a](https://github.com/1arley/animesice-back/commit/605ab0a75fa3378a6088895ab65654cd9f0c3420))
* **auth:** transactionalize password reset + add Turnstile timeout ([f7ff24c](https://github.com/1arley/animesice-back/commit/f7ff24c4b4c84eb1c721711de97ccf0eb010a89d))
* **billing:** add AbortController timeouts to LivePix fetch calls ([f3246ba](https://github.com/1arley/animesice-back/commit/f3246ba6848bbd6ecb382270cc7b6cadef4a75b8))
* **billing:** use payments:write scope when creating LivePix bypass charges ([57f07e0](https://github.com/1arley/animesice-back/commit/57f07e0bcaeef108e0fa4ce4b2ac7dfc02dcdd2b))
* **ci:** restore backend test compatibility ([c58a289](https://github.com/1arley/animesice-back/commit/c58a2893d564b73e46e94b7e2cd14e8e209f26c0))
* **deps:** força multer ^2.3.0 via overrides contra GHSA DoS ([df6f002](https://github.com/1arley/animesice-back/commit/df6f0021cb26514584eb88063fd2bb6ce6da1dea))
* **deps:** override multer vulnerability ([3786f20](https://github.com/1arley/animesice-back/commit/3786f202f9cb440aea41a8d8016e7e86daa79d8e))
* **embed:** allow vidcache.net:8161 media port in proxy allowlist ([6b3ca0f](https://github.com/1arley/animesice-back/commit/6b3ca0f06b844480ce4ea957808710523deecd55))
* fire-and-forget unhandled notifications + filter visible comments ([9b03a45](https://github.com/1arley/animesice-back/commit/9b03a456789f3300bccb6780fc4810db7c8d4bb2))
* **gacha:** disable daily card roll ([dc693af](https://github.com/1arley/animesice-back/commit/dc693afa85b23d0080a7ef7bfad68465ee07b14c))
* **gacha:** expõe coleção pública sem quebrar a privacidade ([4e4947f](https://github.com/1arley/animesice-back/commit/4e4947f1fa3be1b40cc1c4ef477f7f5e888fcc1a))
* **gacha:** make claims atomic and use LivePix payments ([59369ee](https://github.com/1arley/animesice-back/commit/59369ee505a23f6d714608fff40affe2f014e1be))
* **gacha:** malCharacterId sintetico em carta manual do admin ([3d87ba2](https://github.com/1arley/animesice-back/commit/3d87ba2128d6266235b7c043899524c364604f87))
* **gacha:** recalibra curva de valor das raridades e bônus de edição proporcional ([3d1b70c](https://github.com/1arley/animesice-back/commit/3d1b70c58a88ee09f5fbb2dd07c5a0a35b9b945a)), closes [#1](https://github.com/1arley/animesice-back/issues/1) [#10](https://github.com/1arley/animesice-back/issues/10)
* increase avatar max size from 50KB to 1MB ([7417938](https://github.com/1arley/animesice-back/commit/74179381a7a702a0bc4683e83c8f8b7688dd3efb))
* **scrape:** pula retry Xvfb quando token Blogger nem carrega ([015daae](https://github.com/1arley/animesice-back/commit/015daaec57ff357d18f5365fa6e1e128e08acde6))
* **security:** corrige vulnerabilidades de auditoria no backend ([db75584](https://github.com/1arley/animesice-back/commit/db75584c876e8004698c6f8f0093595ebc70fe37))
* serialize gacha remainder and probe async sources ([e920a95](https://github.com/1arley/animesice-back/commit/e920a953fc5b7af6e1d221a5ac7a88756978db27))
* **social:** gate post detail by profilePublic + fix interleaved pagination ([d245d6a](https://github.com/1arley/animesice-back/commit/d245d6ad889d35343fb62d9e02665035de23b386))
* **stream:** accept embed sources from async jobs ([2a0861b](https://github.com/1arley/animesice-back/commit/2a0861bbb8056f93f18bc6f221988f56fad78be6))
* **streaming:** persiste extraction jobs no Postgres com dedup e lease ([ee1ee7a](https://github.com/1arley/animesice-back/commit/ee1ee7a9ed2b92628fdda9c3ff9a13126da0dbb9))
* **streaming:** restore backendOrigin host allowlist and prod guard ([b2fad7d](https://github.com/1arley/animesice-back/commit/b2fad7d8c8c3ed7ca149062f180910f32c95a0f8))
* **streaming:** skip liveness on resolve and fall back to last known videoUrl ([de1019b](https://github.com/1arley/animesice-back/commit/de1019b69f37bedad9fd2647d5ad4f35455a1df3))
* **streaming:** source/async devolve source direto quando vídeo está pronto ([9f595fd](https://github.com/1arley/animesice-back/commit/9f595fddbee021368618e4ec1bd9b923fa9517d8))
* **streaming:** treat upstream 5xx as dead and validate fresh URLs before saving ([be861e0](https://github.com/1arley/animesice-back/commit/be861e0de5e40ce292f568789dd94d08082cdbe5))
* **tests:** align specs with current service behavior ([09bc175](https://github.com/1arley/animesice-back/commit/09bc1751f11e41f68b2b222118b7f0b3bde875d3))
* transações atômicas em trade/settle/upvote, keyset cursor no sync, reconciliação de pagamento e timeout no fetchSafeRaw ([6c0ff31](https://github.com/1arley/animesice-back/commit/6c0ff314d69f747560c4fc61dec34e0bc403bd9b))
* use contentType column in AvatarFile queries ([d2c74a3](https://github.com/1arley/animesice-back/commit/d2c74a3bb3619f170072527d92878cc9301da08e))
* **user:** serialize featuredRemainder BigInt in me endpoint ([66ef6e3](https://github.com/1arley/animesice-back/commit/66ef6e346c9de42e3e5b9c6418e74bce8c42c018))
* validate numeric filters + align avatar column names ([c042804](https://github.com/1arley/animesice-back/commit/c042804d51872352f2f39dacb67cc2f228e2ee7a))
* **watchtower:** adult sync em background sem bloquear app.listen() ([593b553](https://github.com/1arley/animesice-back/commit/593b55367f1229d6de1be0ca372d53008f40bcbf))
* **watchtower:** cast int no enqueueMany para destravar GAP_CHECK ([236ee68](https://github.com/1arley/animesice-back/commit/236ee68ddd6116ba8ac44274f546945a74072ac1))
* **watchtower:** deduplica dedupeKey no GAP_CHECK para evitar 21000 do ON CONFLICT ([73a8955](https://github.com/1arley/animesice-back/commit/73a8955aa4e1bde7e42481a38b3904fd684e12c2))
* **watchtower:** select shared adult source fields ([ec5a267](https://github.com/1arley/animesice-back/commit/ec5a2670d2f1e79d2880df997e2d638bebbca2f2))
* **watchtower:** sync adult catalog on startup ([76dc1fc](https://github.com/1arley/animesice-back/commit/76dc1fcf2cc9bb544bbf65c018b779e40e4722a6))


### Features

* add gacha skins and database avatars ([232954c](https://github.com/1arley/animesice-back/commit/232954cb8b79b176f60879bf4a780076928bdb0a))
* **admin:** audit decorators, season param on episodes, mutation log endpoint ([b462cb1](https://github.com/1arley/animesice-back/commit/b462cb1a36e96d419d39a118da0ebbf241c0d9e8))
* **admin:** criar obra externa via MAL/AniList e bonus diario 200 ([80bdc76](https://github.com/1arley/animesice-back/commit/80bdc763f2b40f155d77d923b5ea03a5ecba87ba))
* **app:** register global MaintenanceInterceptor ([afe9c21](https://github.com/1arley/animesice-back/commit/afe9c2189f4722d4d3d53534aba1a1d88558a118))
* **auth:** reject banned users at login, refresh, and registration ([ce8f8d8](https://github.com/1arley/animesice-back/commit/ce8f8d8c489de6cb616df39b5739957d7b03d3ae))
* **catalog:** oculta catalogo adulto da vitrine com opt-in na busca ([853b3c3](https://github.com/1arley/animesice-back/commit/853b3c3090fafc92e4d884b62a3fd80824e1f73e))
* **gacha:** 5 giros/hora com preview, claim 1/12h e bypass LivePix ([f737470](https://github.com/1arley/animesice-back/commit/f737470031874bc36e060b2513f84e7e2acbc92c))
* **gacha:** 7 tiers de raridade, pity em EPICA+ e filtros nos endpoints admin ([46c60e9](https://github.com/1arley/animesice-back/commit/46c60e9f6ac70c1c84cd6e2eca4cab252df122af))
* **gacha:** add admin card controls and value overrides ([9ecf724](https://github.com/1arley/animesice-back/commit/9ecf72471fe84309b315395457401c27d8c2f776))
* **gacha:** add burn system, UserCard status filtering, and repricing ([e7b1943](https://github.com/1arley/animesice-back/commit/e7b19436285f1c21e52797cc716a54265217825c))
* **gacha:** add card publication workflow and active pool filtering ([35ca29e](https://github.com/1arley/animesice-back/commit/35ca29e442ca2286999b9f391b199f0655304b44))
* **gacha:** add card wishlist with toggle endpoints and profile listing ([07311ff](https://github.com/1arley/animesice-back/commit/07311ff870084a5d5bd71de24328996200d82da9))
* **gacha:** add card-back shop, dynamic rarities, collections and encyclopedia filters ([fe13a9e](https://github.com/1arley/animesice-back/commit/fe13a9e8215f6c0bfd25acb0b90f11262125e652))
* **gacha:** add featured rewards database schema and migration ([281b234](https://github.com/1arley/animesice-back/commit/281b234af80ffff1d1764531078c6a348217d56e))
* **gacha:** add rarities, collections, card backs and original owner tables ([8d026d5](https://github.com/1arley/animesice-back/commit/8d026d575f451056ce82080190cfde8b04c025c2))
* **gacha:** add skin catalog, spins and equipment ([9de018f](https://github.com/1arley/animesice-back/commit/9de018f8c20ef21ebcd6c6b912a42c64cf1e2010))
* **gacha:** adiciona coleção e carta destacada ([51dbafa](https://github.com/1arley/animesice-back/commit/51dbafa3ca64aaacadd8cb3561493095e57c0701))
* **gacha:** adiciona gacha waifu com roll diario, pity e feed ([083e766](https://github.com/1arley/animesice-back/commit/083e76633fd773d33346a747757e5b802db15b92))
* **gacha:** backfill alternate skin images ([8a2353e](https://github.com/1arley/animesice-back/commit/8a2353e353fa2f803e31422bfa0b0aa5919bbb85))
* **gacha:** backfill skin images from official MAL API ([4e37553](https://github.com/1arley/animesice-back/commit/4e3755363187762972f18490a7f877f8882764b0))
* **gacha:** claim lock per rarity + crystal economy ([080640b](https://github.com/1arley/animesice-back/commit/080640b2f1f6e0f0d81d1365c3e36547cf2a149a))
* **gacha:** enciclopédia da coleção e flag de conjunto completo no perfil ([84f7d01](https://github.com/1arley/animesice-back/commit/84f7d013b38fca152c097ca429828ad06f696a20))
* **gacha:** endpoints admin para pool de cartas, concessão, remoção e reset de roll ([c450ec6](https://github.com/1arley/animesice-back/commit/c450ec6319b9bebba63f16a54b1f315a6d963dd1))
* **gacha:** ensure skin art differs from base card ([6a523bb](https://github.com/1arley/animesice-back/commit/6a523bb6d20e6562dbd7389728828a4f603ed09a))
* **gacha:** expand character pool to 50 per anime ([5620488](https://github.com/1arley/animesice-back/commit/56204884458fac2367943e5a4d5b6b0423c3d31f))
* **gacha:** fase 1 — carteira de pontos com mint no claim, extrato e ajuste admin ([bf87e3a](https://github.com/1arley/animesice-back/commit/bf87e3aecd6858207b44fa5cfe77abb7291f8fc0))
* **gacha:** fase 2 — reroll por pontos e loja de cosméticos ([412c9c1](https://github.com/1arley/animesice-back/commit/412c9c1cd66820cbc675291b6133ea03c6c2ec2c))
* **gacha:** fase 3 — mercado de cartas por pontos (anúncio, buy-now, taxa 10% queimada) ([3e7f545](https://github.com/1arley/animesice-back/commit/3e7f545463b4dbef123fcb406dd70af98216722e))
* **gacha:** implement gacha API layer ([391a02a](https://github.com/1arley/animesice-back/commit/391a02af786400277462e67c7b908600b8fa1270))
* **gacha:** lock de claim de 12h para 6h ([26778fa](https://github.com/1arley/animesice-back/commit/26778fa53612229ca16b1adbc180b347979c353b))
* **gacha:** reequilibra valor base de MITICA e GALACTICA ([99a2470](https://github.com/1arley/animesice-back/commit/99a247024df32273e9841ea36f31143da4fcab47))
* **gacha:** resgate único de compensação com giro garantido por notificação ([7e5b3e1](https://github.com/1arley/animesice-back/commit/7e5b3e121af434bd8da9e8e5d246b09933b53030))
* **gacha:** seed via API oficial do MAL (num_favorites real, sem Jikan) ([f015682](https://github.com/1arley/animesice-back/commit/f015682a955e52955c7b1b47f19515684cd8c953))
* **gacha:** support trades with up to three cards per side ([e53df86](https://github.com/1arley/animesice-back/commit/e53df868a042e6957b904ca8b54efcdbff77d5a9))
* **gacha:** troca de cartas 1:1 — escrow com confirmação ([ed08416](https://github.com/1arley/animesice-back/commit/ed0841627d0a17f483f230338844d55392b845f9))
* **moderation:** enforce restrictions on content creation, improve audit ([30a9a96](https://github.com/1arley/animesice-back/commit/30a9a9698e86941c43db98bd9da0e6a5176c5831))
* **scraping:** adiciona tioanime como fallback e suporte a proxy para animefire ([547f7e2](https://github.com/1arley/animesice-back/commit/547f7e226a9f4704d3868a2f591ec135ce270a21))
* **scraping:** persist MeusAnimes source urls, gate TioAnime, add AnimesDigital adapter ([5b19ee7](https://github.com/1arley/animesice-back/commit/5b19ee72fa89b5d63643cda7fbac7b2ccd8300c0))
* **settings:** public settings endpoint, role guard, vote counter fix ([45615c6](https://github.com/1arley/animesice-back/commit/45615c6d40c5d62da8365eb540d942c6ce558165))
* **social,rating,room:** harden concurrency, idempotency and captcha ([8b0001c](https://github.com/1arley/animesice-back/commit/8b0001c6903b65794cf758a48407e4f237155038))
* **social:** resolve live card data for gacha_pull posts in feed ([a1336e7](https://github.com/1arley/animesice-back/commit/a1336e79652b8edf0211b1dc4919187346f39cbb))
* **streaming:** extract backendOrigin util, filter novideo placeholders ([3be72ed](https://github.com/1arley/animesice-back/commit/3be72edf7781e1d838ce4a0bf1cec5a795de3b71))
* **watchtower:** add tioanime source and admin disable flag ([35141c5](https://github.com/1arley/animesice-back/commit/35141c5bb401e4c0d63ad1eb402d601060498fdd))
* **watchtower:** warmup sweep on startup and scope repair to published ([dd644fb](https://github.com/1arley/animesice-back/commit/dd644fb58aceecc504302c2ba30f4b89b10a387d))


### Performance Improvements

* **anime:** corta egress Supabase com projeção, cache TTL e sync incremental ([04bd555](https://github.com/1arley/animesice-back/commit/04bd5552e6399b4a91ea2ed38c9a8588f8be552c))
* **streaming:** serve persisted source without blocking probe ([728f286](https://github.com/1arley/animesice-back/commit/728f2860910106b79b50a7ddb348216fb193b569))

# [1.29.0](https://github.com/1arley/animesice-back/compare/v1.28.0...v1.29.0) (2026-09-19)


### Bug Fixes

* **anime:** public catalog always filters published=true ([443ea47](https://github.com/1arley/animesice-back/commit/443ea47ee8a6436150c49cfaa09c200e67e69192))
* **api:** melhora tratamento de erros sem regressão ([4f6ae77](https://github.com/1arley/animesice-back/commit/4f6ae776634fffa64f43824be230c83ab8c0dae7))
* **auth:** adjust refresh token reuse tests for persistent token behavior ([#67](https://github.com/1arley/animesice-back/issues/67)) ([6876169](https://github.com/1arley/animesice-back/commit/687616970190d099fc5a44f7395cf9dc6f02fa5b))
* **auth:** align role cookie with refresh cookie options ([1b5b688](https://github.com/1arley/animesice-back/commit/1b5b688c0dc62af2b976199f4e8f0077168aa6a6))
* **auth:** reuse current refresh token on refresh ([605ab0a](https://github.com/1arley/animesice-back/commit/605ab0a75fa3378a6088895ab65654cd9f0c3420))
* **auth:** transactionalize password reset + add Turnstile timeout ([f7ff24c](https://github.com/1arley/animesice-back/commit/f7ff24c4b4c84eb1c721711de97ccf0eb010a89d))
* **billing:** add AbortController timeouts to LivePix fetch calls ([f3246ba](https://github.com/1arley/animesice-back/commit/f3246ba6848bbd6ecb382270cc7b6cadef4a75b8))
* **billing:** use payments:write scope when creating LivePix bypass charges ([57f07e0](https://github.com/1arley/animesice-back/commit/57f07e0bcaeef108e0fa4ce4b2ac7dfc02dcdd2b))
* **ci:** restore backend test compatibility ([c58a289](https://github.com/1arley/animesice-back/commit/c58a2893d564b73e46e94b7e2cd14e8e209f26c0))
* **deps:** força multer ^2.3.0 via overrides contra GHSA DoS ([df6f002](https://github.com/1arley/animesice-back/commit/df6f0021cb26514584eb88063fd2bb6ce6da1dea))
* **deps:** override multer vulnerability ([3786f20](https://github.com/1arley/animesice-back/commit/3786f202f9cb440aea41a8d8016e7e86daa79d8e))
* **embed:** allow vidcache.net:8161 media port in proxy allowlist ([6b3ca0f](https://github.com/1arley/animesice-back/commit/6b3ca0f06b844480ce4ea957808710523deecd55))
* fire-and-forget unhandled notifications + filter visible comments ([9b03a45](https://github.com/1arley/animesice-back/commit/9b03a456789f3300bccb6780fc4810db7c8d4bb2))
* **gacha:** disable daily card roll ([dc693af](https://github.com/1arley/animesice-back/commit/dc693afa85b23d0080a7ef7bfad68465ee07b14c))
* **gacha:** expõe coleção pública sem quebrar a privacidade ([4e4947f](https://github.com/1arley/animesice-back/commit/4e4947f1fa3be1b40cc1c4ef477f7f5e888fcc1a))
* **gacha:** make claims atomic and use LivePix payments ([59369ee](https://github.com/1arley/animesice-back/commit/59369ee505a23f6d714608fff40affe2f014e1be))
* **gacha:** malCharacterId sintetico em carta manual do admin ([3d87ba2](https://github.com/1arley/animesice-back/commit/3d87ba2128d6266235b7c043899524c364604f87))
* **gacha:** recalibra curva de valor das raridades e bônus de edição proporcional ([3d1b70c](https://github.com/1arley/animesice-back/commit/3d1b70c58a88ee09f5fbb2dd07c5a0a35b9b945a)), closes [#1](https://github.com/1arley/animesice-back/issues/1) [#10](https://github.com/1arley/animesice-back/issues/10)
* **scrape:** pula retry Xvfb quando token Blogger nem carrega ([015daae](https://github.com/1arley/animesice-back/commit/015daaec57ff357d18f5365fa6e1e128e08acde6))
* **security:** corrige vulnerabilidades de auditoria no backend ([db75584](https://github.com/1arley/animesice-back/commit/db75584c876e8004698c6f8f0093595ebc70fe37))
* serialize gacha remainder and probe async sources ([e920a95](https://github.com/1arley/animesice-back/commit/e920a953fc5b7af6e1d221a5ac7a88756978db27))
* **social:** gate post detail by profilePublic + fix interleaved pagination ([d245d6a](https://github.com/1arley/animesice-back/commit/d245d6ad889d35343fb62d9e02665035de23b386))
* **stream:** accept embed sources from async jobs ([2a0861b](https://github.com/1arley/animesice-back/commit/2a0861bbb8056f93f18bc6f221988f56fad78be6))
* **streaming:** persiste extraction jobs no Postgres com dedup e lease ([ee1ee7a](https://github.com/1arley/animesice-back/commit/ee1ee7a9ed2b92628fdda9c3ff9a13126da0dbb9))
* **streaming:** restore backendOrigin host allowlist and prod guard ([b2fad7d](https://github.com/1arley/animesice-back/commit/b2fad7d8c8c3ed7ca149062f180910f32c95a0f8))
* **streaming:** skip liveness on resolve and fall back to last known videoUrl ([de1019b](https://github.com/1arley/animesice-back/commit/de1019b69f37bedad9fd2647d5ad4f35455a1df3))
* **streaming:** source/async devolve source direto quando vídeo está pronto ([9f595fd](https://github.com/1arley/animesice-back/commit/9f595fddbee021368618e4ec1bd9b923fa9517d8))
* **streaming:** treat upstream 5xx as dead and validate fresh URLs before saving ([be861e0](https://github.com/1arley/animesice-back/commit/be861e0de5e40ce292f568789dd94d08082cdbe5))
* **tests:** align specs with current service behavior ([09bc175](https://github.com/1arley/animesice-back/commit/09bc1751f11e41f68b2b222118b7f0b3bde875d3))
* transações atômicas em trade/settle/upvote, keyset cursor no sync, reconciliação de pagamento e timeout no fetchSafeRaw ([6c0ff31](https://github.com/1arley/animesice-back/commit/6c0ff314d69f747560c4fc61dec34e0bc403bd9b))
* use contentType column in AvatarFile queries ([d2c74a3](https://github.com/1arley/animesice-back/commit/d2c74a3bb3619f170072527d92878cc9301da08e))
* **user:** serialize featuredRemainder BigInt in me endpoint ([66ef6e3](https://github.com/1arley/animesice-back/commit/66ef6e346c9de42e3e5b9c6418e74bce8c42c018))
* validate numeric filters + align avatar column names ([c042804](https://github.com/1arley/animesice-back/commit/c042804d51872352f2f39dacb67cc2f228e2ee7a))
* **watchtower:** adult sync em background sem bloquear app.listen() ([593b553](https://github.com/1arley/animesice-back/commit/593b55367f1229d6de1be0ca372d53008f40bcbf))
* **watchtower:** cast int no enqueueMany para destravar GAP_CHECK ([236ee68](https://github.com/1arley/animesice-back/commit/236ee68ddd6116ba8ac44274f546945a74072ac1))
* **watchtower:** deduplica dedupeKey no GAP_CHECK para evitar 21000 do ON CONFLICT ([73a8955](https://github.com/1arley/animesice-back/commit/73a8955aa4e1bde7e42481a38b3904fd684e12c2))
* **watchtower:** select shared adult source fields ([ec5a267](https://github.com/1arley/animesice-back/commit/ec5a2670d2f1e79d2880df997e2d638bebbca2f2))
* **watchtower:** sync adult catalog on startup ([76dc1fc](https://github.com/1arley/animesice-back/commit/76dc1fcf2cc9bb544bbf65c018b779e40e4722a6))


### Features

* add gacha skins and database avatars ([232954c](https://github.com/1arley/animesice-back/commit/232954cb8b79b176f60879bf4a780076928bdb0a))
* **admin:** audit decorators, season param on episodes, mutation log endpoint ([b462cb1](https://github.com/1arley/animesice-back/commit/b462cb1a36e96d419d39a118da0ebbf241c0d9e8))
* **admin:** criar obra externa via MAL/AniList e bonus diario 200 ([80bdc76](https://github.com/1arley/animesice-back/commit/80bdc763f2b40f155d77d923b5ea03a5ecba87ba))
* **app:** register global MaintenanceInterceptor ([afe9c21](https://github.com/1arley/animesice-back/commit/afe9c2189f4722d4d3d53534aba1a1d88558a118))
* **auth:** reject banned users at login, refresh, and registration ([ce8f8d8](https://github.com/1arley/animesice-back/commit/ce8f8d8c489de6cb616df39b5739957d7b03d3ae))
* **catalog:** oculta catalogo adulto da vitrine com opt-in na busca ([853b3c3](https://github.com/1arley/animesice-back/commit/853b3c3090fafc92e4d884b62a3fd80824e1f73e))
* **gacha:** 5 giros/hora com preview, claim 1/12h e bypass LivePix ([f737470](https://github.com/1arley/animesice-back/commit/f737470031874bc36e060b2513f84e7e2acbc92c))
* **gacha:** 7 tiers de raridade, pity em EPICA+ e filtros nos endpoints admin ([46c60e9](https://github.com/1arley/animesice-back/commit/46c60e9f6ac70c1c84cd6e2eca4cab252df122af))
* **gacha:** add admin card controls and value overrides ([9ecf724](https://github.com/1arley/animesice-back/commit/9ecf72471fe84309b315395457401c27d8c2f776))
* **gacha:** add burn system, UserCard status filtering, and repricing ([e7b1943](https://github.com/1arley/animesice-back/commit/e7b19436285f1c21e52797cc716a54265217825c))
* **gacha:** add card publication workflow and active pool filtering ([35ca29e](https://github.com/1arley/animesice-back/commit/35ca29e442ca2286999b9f391b199f0655304b44))
* **gacha:** add card wishlist with toggle endpoints and profile listing ([07311ff](https://github.com/1arley/animesice-back/commit/07311ff870084a5d5bd71de24328996200d82da9))
* **gacha:** add card-back shop, dynamic rarities, collections and encyclopedia filters ([fe13a9e](https://github.com/1arley/animesice-back/commit/fe13a9e8215f6c0bfd25acb0b90f11262125e652))
* **gacha:** add featured rewards database schema and migration ([281b234](https://github.com/1arley/animesice-back/commit/281b234af80ffff1d1764531078c6a348217d56e))
* **gacha:** add rarities, collections, card backs and original owner tables ([8d026d5](https://github.com/1arley/animesice-back/commit/8d026d575f451056ce82080190cfde8b04c025c2))
* **gacha:** add skin catalog, spins and equipment ([9de018f](https://github.com/1arley/animesice-back/commit/9de018f8c20ef21ebcd6c6b912a42c64cf1e2010))
* **gacha:** adiciona coleção e carta destacada ([51dbafa](https://github.com/1arley/animesice-back/commit/51dbafa3ca64aaacadd8cb3561493095e57c0701))
* **gacha:** adiciona gacha waifu com roll diario, pity e feed ([083e766](https://github.com/1arley/animesice-back/commit/083e76633fd773d33346a747757e5b802db15b92))
* **gacha:** backfill alternate skin images ([8a2353e](https://github.com/1arley/animesice-back/commit/8a2353e353fa2f803e31422bfa0b0aa5919bbb85))
* **gacha:** backfill skin images from official MAL API ([4e37553](https://github.com/1arley/animesice-back/commit/4e3755363187762972f18490a7f877f8882764b0))
* **gacha:** claim lock per rarity + crystal economy ([080640b](https://github.com/1arley/animesice-back/commit/080640b2f1f6e0f0d81d1365c3e36547cf2a149a))
* **gacha:** enciclopédia da coleção e flag de conjunto completo no perfil ([84f7d01](https://github.com/1arley/animesice-back/commit/84f7d013b38fca152c097ca429828ad06f696a20))
* **gacha:** endpoints admin para pool de cartas, concessão, remoção e reset de roll ([c450ec6](https://github.com/1arley/animesice-back/commit/c450ec6319b9bebba63f16a54b1f315a6d963dd1))
* **gacha:** ensure skin art differs from base card ([6a523bb](https://github.com/1arley/animesice-back/commit/6a523bb6d20e6562dbd7389728828a4f603ed09a))
* **gacha:** fase 1 — carteira de pontos com mint no claim, extrato e ajuste admin ([bf87e3a](https://github.com/1arley/animesice-back/commit/bf87e3aecd6858207b44fa5cfe77abb7291f8fc0))
* **gacha:** fase 2 — reroll por pontos e loja de cosméticos ([412c9c1](https://github.com/1arley/animesice-back/commit/412c9c1cd66820cbc675291b6133ea03c6c2ec2c))
* **gacha:** fase 3 — mercado de cartas por pontos (anúncio, buy-now, taxa 10% queimada) ([3e7f545](https://github.com/1arley/animesice-back/commit/3e7f545463b4dbef123fcb406dd70af98216722e))
* **gacha:** implement gacha API layer ([391a02a](https://github.com/1arley/animesice-back/commit/391a02af786400277462e67c7b908600b8fa1270))
* **gacha:** lock de claim de 12h para 6h ([26778fa](https://github.com/1arley/animesice-back/commit/26778fa53612229ca16b1adbc180b347979c353b))
* **gacha:** reequilibra valor base de MITICA e GALACTICA ([99a2470](https://github.com/1arley/animesice-back/commit/99a247024df32273e9841ea36f31143da4fcab47))
* **gacha:** resgate único de compensação com giro garantido por notificação ([7e5b3e1](https://github.com/1arley/animesice-back/commit/7e5b3e121af434bd8da9e8e5d246b09933b53030))
* **gacha:** seed via API oficial do MAL (num_favorites real, sem Jikan) ([f015682](https://github.com/1arley/animesice-back/commit/f015682a955e52955c7b1b47f19515684cd8c953))
* **gacha:** support trades with up to three cards per side ([e53df86](https://github.com/1arley/animesice-back/commit/e53df868a042e6957b904ca8b54efcdbff77d5a9))
* **gacha:** troca de cartas 1:1 — escrow com confirmação ([ed08416](https://github.com/1arley/animesice-back/commit/ed0841627d0a17f483f230338844d55392b845f9))
* **moderation:** enforce restrictions on content creation, improve audit ([30a9a96](https://github.com/1arley/animesice-back/commit/30a9a9698e86941c43db98bd9da0e6a5176c5831))
* **scraping:** adiciona tioanime como fallback e suporte a proxy para animefire ([547f7e2](https://github.com/1arley/animesice-back/commit/547f7e226a9f4704d3868a2f591ec135ce270a21))
* **scraping:** persist MeusAnimes source urls, gate TioAnime, add AnimesDigital adapter ([5b19ee7](https://github.com/1arley/animesice-back/commit/5b19ee72fa89b5d63643cda7fbac7b2ccd8300c0))
* **settings:** public settings endpoint, role guard, vote counter fix ([45615c6](https://github.com/1arley/animesice-back/commit/45615c6d40c5d62da8365eb540d942c6ce558165))
* **social,rating,room:** harden concurrency, idempotency and captcha ([8b0001c](https://github.com/1arley/animesice-back/commit/8b0001c6903b65794cf758a48407e4f237155038))
* **social:** resolve live card data for gacha_pull posts in feed ([a1336e7](https://github.com/1arley/animesice-back/commit/a1336e79652b8edf0211b1dc4919187346f39cbb))
* **streaming:** extract backendOrigin util, filter novideo placeholders ([3be72ed](https://github.com/1arley/animesice-back/commit/3be72edf7781e1d838ce4a0bf1cec5a795de3b71))
* **watchtower:** add tioanime source and admin disable flag ([35141c5](https://github.com/1arley/animesice-back/commit/35141c5bb401e4c0d63ad1eb402d601060498fdd))
* **watchtower:** warmup sweep on startup and scope repair to published ([dd644fb](https://github.com/1arley/animesice-back/commit/dd644fb58aceecc504302c2ba30f4b89b10a387d))


### Performance Improvements

* **anime:** corta egress Supabase com projeção, cache TTL e sync incremental ([04bd555](https://github.com/1arley/animesice-back/commit/04bd5552e6399b4a91ea2ed38c9a8588f8be552c))
* **streaming:** serve persisted source without blocking probe ([728f286](https://github.com/1arley/animesice-back/commit/728f2860910106b79b50a7ddb348216fb193b569))

# [1.29.0](https://github.com/1arley/animesice-back/compare/v1.28.0...v1.29.0) (2026-09-19)


### Bug Fixes

* **anime:** public catalog always filters published=true ([443ea47](https://github.com/1arley/animesice-back/commit/443ea47ee8a6436150c49cfaa09c200e67e69192))
* **api:** melhora tratamento de erros sem regressão ([4f6ae77](https://github.com/1arley/animesice-back/commit/4f6ae776634fffa64f43824be230c83ab8c0dae7))
* **auth:** adjust refresh token reuse tests for persistent token behavior ([#67](https://github.com/1arley/animesice-back/issues/67)) ([6876169](https://github.com/1arley/animesice-back/commit/687616970190d099fc5a44f7395cf9dc6f02fa5b))
* **auth:** align role cookie with refresh cookie options ([1b5b688](https://github.com/1arley/animesice-back/commit/1b5b688c0dc62af2b976199f4e8f0077168aa6a6))
* **auth:** reuse current refresh token on refresh ([605ab0a](https://github.com/1arley/animesice-back/commit/605ab0a75fa3378a6088895ab65654cd9f0c3420))
* **auth:** transactionalize password reset + add Turnstile timeout ([f7ff24c](https://github.com/1arley/animesice-back/commit/f7ff24c4b4c84eb1c721711de97ccf0eb010a89d))
* **billing:** add AbortController timeouts to LivePix fetch calls ([f3246ba](https://github.com/1arley/animesice-back/commit/f3246ba6848bbd6ecb382270cc7b6cadef4a75b8))
* **billing:** use payments:write scope when creating LivePix bypass charges ([57f07e0](https://github.com/1arley/animesice-back/commit/57f07e0bcaeef108e0fa4ce4b2ac7dfc02dcdd2b))
* **ci:** restore backend test compatibility ([c58a289](https://github.com/1arley/animesice-back/commit/c58a2893d564b73e46e94b7e2cd14e8e209f26c0))
* **deps:** força multer ^2.3.0 via overrides contra GHSA DoS ([df6f002](https://github.com/1arley/animesice-back/commit/df6f0021cb26514584eb88063fd2bb6ce6da1dea))
* **deps:** override multer vulnerability ([3786f20](https://github.com/1arley/animesice-back/commit/3786f202f9cb440aea41a8d8016e7e86daa79d8e))
* **embed:** allow vidcache.net:8161 media port in proxy allowlist ([6b3ca0f](https://github.com/1arley/animesice-back/commit/6b3ca0f06b844480ce4ea957808710523deecd55))
* fire-and-forget unhandled notifications + filter visible comments ([9b03a45](https://github.com/1arley/animesice-back/commit/9b03a456789f3300bccb6780fc4810db7c8d4bb2))
* **gacha:** disable daily card roll ([dc693af](https://github.com/1arley/animesice-back/commit/dc693afa85b23d0080a7ef7bfad68465ee07b14c))
* **gacha:** expõe coleção pública sem quebrar a privacidade ([4e4947f](https://github.com/1arley/animesice-back/commit/4e4947f1fa3be1b40cc1c4ef477f7f5e888fcc1a))
* **gacha:** make claims atomic and use LivePix payments ([59369ee](https://github.com/1arley/animesice-back/commit/59369ee505a23f6d714608fff40affe2f014e1be))
* **gacha:** malCharacterId sintetico em carta manual do admin ([3d87ba2](https://github.com/1arley/animesice-back/commit/3d87ba2128d6266235b7c043899524c364604f87))
* **gacha:** recalibra curva de valor das raridades e bônus de edição proporcional ([3d1b70c](https://github.com/1arley/animesice-back/commit/3d1b70c58a88ee09f5fbb2dd07c5a0a35b9b945a)), closes [#1](https://github.com/1arley/animesice-back/issues/1) [#10](https://github.com/1arley/animesice-back/issues/10)
* **scrape:** pula retry Xvfb quando token Blogger nem carrega ([015daae](https://github.com/1arley/animesice-back/commit/015daaec57ff357d18f5365fa6e1e128e08acde6))
* **security:** corrige vulnerabilidades de auditoria no backend ([db75584](https://github.com/1arley/animesice-back/commit/db75584c876e8004698c6f8f0093595ebc70fe37))
* serialize gacha remainder and probe async sources ([e920a95](https://github.com/1arley/animesice-back/commit/e920a953fc5b7af6e1d221a5ac7a88756978db27))
* **social:** gate post detail by profilePublic + fix interleaved pagination ([d245d6a](https://github.com/1arley/animesice-back/commit/d245d6ad889d35343fb62d9e02665035de23b386))
* **stream:** accept embed sources from async jobs ([2a0861b](https://github.com/1arley/animesice-back/commit/2a0861bbb8056f93f18bc6f221988f56fad78be6))
* **streaming:** persiste extraction jobs no Postgres com dedup e lease ([ee1ee7a](https://github.com/1arley/animesice-back/commit/ee1ee7a9ed2b92628fdda9c3ff9a13126da0dbb9))
* **streaming:** restore backendOrigin host allowlist and prod guard ([b2fad7d](https://github.com/1arley/animesice-back/commit/b2fad7d8c8c3ed7ca149062f180910f32c95a0f8))
* **streaming:** skip liveness on resolve and fall back to last known videoUrl ([de1019b](https://github.com/1arley/animesice-back/commit/de1019b69f37bedad9fd2647d5ad4f35455a1df3))
* **streaming:** source/async devolve source direto quando vídeo está pronto ([9f595fd](https://github.com/1arley/animesice-back/commit/9f595fddbee021368618e4ec1bd9b923fa9517d8))
* **streaming:** treat upstream 5xx as dead and validate fresh URLs before saving ([be861e0](https://github.com/1arley/animesice-back/commit/be861e0de5e40ce292f568789dd94d08082cdbe5))
* **tests:** align specs with current service behavior ([09bc175](https://github.com/1arley/animesice-back/commit/09bc1751f11e41f68b2b222118b7f0b3bde875d3))
* transações atômicas em trade/settle/upvote, keyset cursor no sync, reconciliação de pagamento e timeout no fetchSafeRaw ([6c0ff31](https://github.com/1arley/animesice-back/commit/6c0ff314d69f747560c4fc61dec34e0bc403bd9b))
* use contentType column in AvatarFile queries ([d2c74a3](https://github.com/1arley/animesice-back/commit/d2c74a3bb3619f170072527d92878cc9301da08e))
* **user:** serialize featuredRemainder BigInt in me endpoint ([66ef6e3](https://github.com/1arley/animesice-back/commit/66ef6e346c9de42e3e5b9c6418e74bce8c42c018))
* validate numeric filters + align avatar column names ([c042804](https://github.com/1arley/animesice-back/commit/c042804d51872352f2f39dacb67cc2f228e2ee7a))
* **watchtower:** adult sync em background sem bloquear app.listen() ([593b553](https://github.com/1arley/animesice-back/commit/593b55367f1229d6de1be0ca372d53008f40bcbf))
* **watchtower:** cast int no enqueueMany para destravar GAP_CHECK ([236ee68](https://github.com/1arley/animesice-back/commit/236ee68ddd6116ba8ac44274f546945a74072ac1))
* **watchtower:** deduplica dedupeKey no GAP_CHECK para evitar 21000 do ON CONFLICT ([73a8955](https://github.com/1arley/animesice-back/commit/73a8955aa4e1bde7e42481a38b3904fd684e12c2))
* **watchtower:** select shared adult source fields ([ec5a267](https://github.com/1arley/animesice-back/commit/ec5a2670d2f1e79d2880df997e2d638bebbca2f2))
* **watchtower:** sync adult catalog on startup ([76dc1fc](https://github.com/1arley/animesice-back/commit/76dc1fcf2cc9bb544bbf65c018b779e40e4722a6))


### Features

* add gacha skins and database avatars ([232954c](https://github.com/1arley/animesice-back/commit/232954cb8b79b176f60879bf4a780076928bdb0a))
* **admin:** audit decorators, season param on episodes, mutation log endpoint ([b462cb1](https://github.com/1arley/animesice-back/commit/b462cb1a36e96d419d39a118da0ebbf241c0d9e8))
* **admin:** criar obra externa via MAL/AniList e bonus diario 200 ([80bdc76](https://github.com/1arley/animesice-back/commit/80bdc763f2b40f155d77d923b5ea03a5ecba87ba))
* **app:** register global MaintenanceInterceptor ([afe9c21](https://github.com/1arley/animesice-back/commit/afe9c2189f4722d4d3d53534aba1a1d88558a118))
* **auth:** reject banned users at login, refresh, and registration ([ce8f8d8](https://github.com/1arley/animesice-back/commit/ce8f8d8c489de6cb616df39b5739957d7b03d3ae))
* **catalog:** oculta catalogo adulto da vitrine com opt-in na busca ([853b3c3](https://github.com/1arley/animesice-back/commit/853b3c3090fafc92e4d884b62a3fd80824e1f73e))
* **gacha:** 5 giros/hora com preview, claim 1/12h e bypass LivePix ([f737470](https://github.com/1arley/animesice-back/commit/f737470031874bc36e060b2513f84e7e2acbc92c))
* **gacha:** 7 tiers de raridade, pity em EPICA+ e filtros nos endpoints admin ([46c60e9](https://github.com/1arley/animesice-back/commit/46c60e9f6ac70c1c84cd6e2eca4cab252df122af))
* **gacha:** add admin card controls and value overrides ([9ecf724](https://github.com/1arley/animesice-back/commit/9ecf72471fe84309b315395457401c27d8c2f776))
* **gacha:** add burn system, UserCard status filtering, and repricing ([e7b1943](https://github.com/1arley/animesice-back/commit/e7b19436285f1c21e52797cc716a54265217825c))
* **gacha:** add card publication workflow and active pool filtering ([35ca29e](https://github.com/1arley/animesice-back/commit/35ca29e442ca2286999b9f391b199f0655304b44))
* **gacha:** add card wishlist with toggle endpoints and profile listing ([07311ff](https://github.com/1arley/animesice-back/commit/07311ff870084a5d5bd71de24328996200d82da9))
* **gacha:** add card-back shop, dynamic rarities, collections and encyclopedia filters ([fe13a9e](https://github.com/1arley/animesice-back/commit/fe13a9e8215f6c0bfd25acb0b90f11262125e652))
* **gacha:** add featured rewards database schema and migration ([281b234](https://github.com/1arley/animesice-back/commit/281b234af80ffff1d1764531078c6a348217d56e))
* **gacha:** add rarities, collections, card backs and original owner tables ([8d026d5](https://github.com/1arley/animesice-back/commit/8d026d575f451056ce82080190cfde8b04c025c2))
* **gacha:** add skin catalog, spins and equipment ([9de018f](https://github.com/1arley/animesice-back/commit/9de018f8c20ef21ebcd6c6b912a42c64cf1e2010))
* **gacha:** adiciona coleção e carta destacada ([51dbafa](https://github.com/1arley/animesice-back/commit/51dbafa3ca64aaacadd8cb3561493095e57c0701))
* **gacha:** adiciona gacha waifu com roll diario, pity e feed ([083e766](https://github.com/1arley/animesice-back/commit/083e76633fd773d33346a747757e5b802db15b92))
* **gacha:** backfill alternate skin images ([8a2353e](https://github.com/1arley/animesice-back/commit/8a2353e353fa2f803e31422bfa0b0aa5919bbb85))
* **gacha:** backfill skin images from official MAL API ([4e37553](https://github.com/1arley/animesice-back/commit/4e3755363187762972f18490a7f877f8882764b0))
* **gacha:** claim lock per rarity + crystal economy ([080640b](https://github.com/1arley/animesice-back/commit/080640b2f1f6e0f0d81d1365c3e36547cf2a149a))
* **gacha:** enciclopédia da coleção e flag de conjunto completo no perfil ([84f7d01](https://github.com/1arley/animesice-back/commit/84f7d013b38fca152c097ca429828ad06f696a20))
* **gacha:** endpoints admin para pool de cartas, concessão, remoção e reset de roll ([c450ec6](https://github.com/1arley/animesice-back/commit/c450ec6319b9bebba63f16a54b1f315a6d963dd1))
* **gacha:** ensure skin art differs from base card ([6a523bb](https://github.com/1arley/animesice-back/commit/6a523bb6d20e6562dbd7389728828a4f603ed09a))
* **gacha:** fase 1 — carteira de pontos com mint no claim, extrato e ajuste admin ([bf87e3a](https://github.com/1arley/animesice-back/commit/bf87e3aecd6858207b44fa5cfe77abb7291f8fc0))
* **gacha:** fase 2 — reroll por pontos e loja de cosméticos ([412c9c1](https://github.com/1arley/animesice-back/commit/412c9c1cd66820cbc675291b6133ea03c6c2ec2c))
* **gacha:** fase 3 — mercado de cartas por pontos (anúncio, buy-now, taxa 10% queimada) ([3e7f545](https://github.com/1arley/animesice-back/commit/3e7f545463b4dbef123fcb406dd70af98216722e))
* **gacha:** implement gacha API layer ([391a02a](https://github.com/1arley/animesice-back/commit/391a02af786400277462e67c7b908600b8fa1270))
* **gacha:** lock de claim de 12h para 6h ([26778fa](https://github.com/1arley/animesice-back/commit/26778fa53612229ca16b1adbc180b347979c353b))
* **gacha:** reequilibra valor base de MITICA e GALACTICA ([99a2470](https://github.com/1arley/animesice-back/commit/99a247024df32273e9841ea36f31143da4fcab47))
* **gacha:** resgate único de compensação com giro garantido por notificação ([7e5b3e1](https://github.com/1arley/animesice-back/commit/7e5b3e121af434bd8da9e8e5d246b09933b53030))
* **gacha:** seed via API oficial do MAL (num_favorites real, sem Jikan) ([f015682](https://github.com/1arley/animesice-back/commit/f015682a955e52955c7b1b47f19515684cd8c953))
* **gacha:** support trades with up to three cards per side ([e53df86](https://github.com/1arley/animesice-back/commit/e53df868a042e6957b904ca8b54efcdbff77d5a9))
* **gacha:** troca de cartas 1:1 — escrow com confirmação ([ed08416](https://github.com/1arley/animesice-back/commit/ed0841627d0a17f483f230338844d55392b845f9))
* **moderation:** enforce restrictions on content creation, improve audit ([30a9a96](https://github.com/1arley/animesice-back/commit/30a9a9698e86941c43db98bd9da0e6a5176c5831))
* **scraping:** adiciona tioanime como fallback e suporte a proxy para animefire ([547f7e2](https://github.com/1arley/animesice-back/commit/547f7e226a9f4704d3868a2f591ec135ce270a21))
* **scraping:** persist MeusAnimes source urls, gate TioAnime, add AnimesDigital adapter ([5b19ee7](https://github.com/1arley/animesice-back/commit/5b19ee72fa89b5d63643cda7fbac7b2ccd8300c0))
* **settings:** public settings endpoint, role guard, vote counter fix ([45615c6](https://github.com/1arley/animesice-back/commit/45615c6d40c5d62da8365eb540d942c6ce558165))
* **social,rating,room:** harden concurrency, idempotency and captcha ([8b0001c](https://github.com/1arley/animesice-back/commit/8b0001c6903b65794cf758a48407e4f237155038))
* **social:** resolve live card data for gacha_pull posts in feed ([a1336e7](https://github.com/1arley/animesice-back/commit/a1336e79652b8edf0211b1dc4919187346f39cbb))
* **streaming:** extract backendOrigin util, filter novideo placeholders ([3be72ed](https://github.com/1arley/animesice-back/commit/3be72edf7781e1d838ce4a0bf1cec5a795de3b71))
* **watchtower:** add tioanime source and admin disable flag ([35141c5](https://github.com/1arley/animesice-back/commit/35141c5bb401e4c0d63ad1eb402d601060498fdd))
* **watchtower:** warmup sweep on startup and scope repair to published ([dd644fb](https://github.com/1arley/animesice-back/commit/dd644fb58aceecc504302c2ba30f4b89b10a387d))


### Performance Improvements

* **anime:** corta egress Supabase com projeção, cache TTL e sync incremental ([04bd555](https://github.com/1arley/animesice-back/commit/04bd5552e6399b4a91ea2ed38c9a8588f8be552c))
* **streaming:** serve persisted source without blocking probe ([728f286](https://github.com/1arley/animesice-back/commit/728f2860910106b79b50a7ddb348216fb193b569))

# [1.29.0](https://github.com/1arley/animesice-back/compare/v1.28.0...v1.29.0) (2026-09-19)


### Bug Fixes

* **anime:** public catalog always filters published=true ([443ea47](https://github.com/1arley/animesice-back/commit/443ea47ee8a6436150c49cfaa09c200e67e69192))
* **api:** melhora tratamento de erros sem regressão ([4f6ae77](https://github.com/1arley/animesice-back/commit/4f6ae776634fffa64f43824be230c83ab8c0dae7))
* **auth:** align role cookie with refresh cookie options ([1b5b688](https://github.com/1arley/animesice-back/commit/1b5b688c0dc62af2b976199f4e8f0077168aa6a6))
* **auth:** transactionalize password reset + add Turnstile timeout ([f7ff24c](https://github.com/1arley/animesice-back/commit/f7ff24c4b4c84eb1c721711de97ccf0eb010a89d))
* **billing:** add AbortController timeouts to LivePix fetch calls ([f3246ba](https://github.com/1arley/animesice-back/commit/f3246ba6848bbd6ecb382270cc7b6cadef4a75b8))
* **billing:** use payments:write scope when creating LivePix bypass charges ([57f07e0](https://github.com/1arley/animesice-back/commit/57f07e0bcaeef108e0fa4ce4b2ac7dfc02dcdd2b))
* **ci:** restore backend test compatibility ([c58a289](https://github.com/1arley/animesice-back/commit/c58a2893d564b73e46e94b7e2cd14e8e209f26c0))
* **deps:** força multer ^2.3.0 via overrides contra GHSA DoS ([df6f002](https://github.com/1arley/animesice-back/commit/df6f0021cb26514584eb88063fd2bb6ce6da1dea))
* **deps:** override multer vulnerability ([3786f20](https://github.com/1arley/animesice-back/commit/3786f202f9cb440aea41a8d8016e7e86daa79d8e))
* **embed:** allow vidcache.net:8161 media port in proxy allowlist ([6b3ca0f](https://github.com/1arley/animesice-back/commit/6b3ca0f06b844480ce4ea957808710523deecd55))
* fire-and-forget unhandled notifications + filter visible comments ([9b03a45](https://github.com/1arley/animesice-back/commit/9b03a456789f3300bccb6780fc4810db7c8d4bb2))
* **gacha:** disable daily card roll ([dc693af](https://github.com/1arley/animesice-back/commit/dc693afa85b23d0080a7ef7bfad68465ee07b14c))
* **gacha:** expõe coleção pública sem quebrar a privacidade ([4e4947f](https://github.com/1arley/animesice-back/commit/4e4947f1fa3be1b40cc1c4ef477f7f5e888fcc1a))
* **gacha:** make claims atomic and use LivePix payments ([59369ee](https://github.com/1arley/animesice-back/commit/59369ee505a23f6d714608fff40affe2f014e1be))
* **gacha:** malCharacterId sintetico em carta manual do admin ([3d87ba2](https://github.com/1arley/animesice-back/commit/3d87ba2128d6266235b7c043899524c364604f87))
* **gacha:** recalibra curva de valor das raridades e bônus de edição proporcional ([3d1b70c](https://github.com/1arley/animesice-back/commit/3d1b70c58a88ee09f5fbb2dd07c5a0a35b9b945a)), closes [#1](https://github.com/1arley/animesice-back/issues/1) [#10](https://github.com/1arley/animesice-back/issues/10)
* **scrape:** pula retry Xvfb quando token Blogger nem carrega ([015daae](https://github.com/1arley/animesice-back/commit/015daaec57ff357d18f5365fa6e1e128e08acde6))
* **security:** corrige vulnerabilidades de auditoria no backend ([db75584](https://github.com/1arley/animesice-back/commit/db75584c876e8004698c6f8f0093595ebc70fe37))
* serialize gacha remainder and probe async sources ([e920a95](https://github.com/1arley/animesice-back/commit/e920a953fc5b7af6e1d221a5ac7a88756978db27))
* **social:** gate post detail by profilePublic + fix interleaved pagination ([d245d6a](https://github.com/1arley/animesice-back/commit/d245d6ad889d35343fb62d9e02665035de23b386))
* **stream:** accept embed sources from async jobs ([2a0861b](https://github.com/1arley/animesice-back/commit/2a0861bbb8056f93f18bc6f221988f56fad78be6))
* **streaming:** persiste extraction jobs no Postgres com dedup e lease ([ee1ee7a](https://github.com/1arley/animesice-back/commit/ee1ee7a9ed2b92628fdda9c3ff9a13126da0dbb9))
* **streaming:** restore backendOrigin host allowlist and prod guard ([b2fad7d](https://github.com/1arley/animesice-back/commit/b2fad7d8c8c3ed7ca149062f180910f32c95a0f8))
* **streaming:** skip liveness on resolve and fall back to last known videoUrl ([de1019b](https://github.com/1arley/animesice-back/commit/de1019b69f37bedad9fd2647d5ad4f35455a1df3))
* **streaming:** source/async devolve source direto quando vídeo está pronto ([9f595fd](https://github.com/1arley/animesice-back/commit/9f595fddbee021368618e4ec1bd9b923fa9517d8))
* **streaming:** treat upstream 5xx as dead and validate fresh URLs before saving ([be861e0](https://github.com/1arley/animesice-back/commit/be861e0de5e40ce292f568789dd94d08082cdbe5))
* **tests:** align specs with current service behavior ([09bc175](https://github.com/1arley/animesice-back/commit/09bc1751f11e41f68b2b222118b7f0b3bde875d3))
* transações atômicas em trade/settle/upvote, keyset cursor no sync, reconciliação de pagamento e timeout no fetchSafeRaw ([6c0ff31](https://github.com/1arley/animesice-back/commit/6c0ff314d69f747560c4fc61dec34e0bc403bd9b))
* use contentType column in AvatarFile queries ([d2c74a3](https://github.com/1arley/animesice-back/commit/d2c74a3bb3619f170072527d92878cc9301da08e))
* validate numeric filters + align avatar column names ([c042804](https://github.com/1arley/animesice-back/commit/c042804d51872352f2f39dacb67cc2f228e2ee7a))
* **watchtower:** adult sync em background sem bloquear app.listen() ([593b553](https://github.com/1arley/animesice-back/commit/593b55367f1229d6de1be0ca372d53008f40bcbf))
* **watchtower:** cast int no enqueueMany para destravar GAP_CHECK ([236ee68](https://github.com/1arley/animesice-back/commit/236ee68ddd6116ba8ac44274f546945a74072ac1))
* **watchtower:** deduplica dedupeKey no GAP_CHECK para evitar 21000 do ON CONFLICT ([73a8955](https://github.com/1arley/animesice-back/commit/73a8955aa4e1bde7e42481a38b3904fd684e12c2))
* **watchtower:** select shared adult source fields ([ec5a267](https://github.com/1arley/animesice-back/commit/ec5a2670d2f1e79d2880df997e2d638bebbca2f2))
* **watchtower:** sync adult catalog on startup ([76dc1fc](https://github.com/1arley/animesice-back/commit/76dc1fcf2cc9bb544bbf65c018b779e40e4722a6))


### Features

* add gacha skins and database avatars ([232954c](https://github.com/1arley/animesice-back/commit/232954cb8b79b176f60879bf4a780076928bdb0a))
* **admin:** audit decorators, season param on episodes, mutation log endpoint ([b462cb1](https://github.com/1arley/animesice-back/commit/b462cb1a36e96d419d39a118da0ebbf241c0d9e8))
* **admin:** criar obra externa via MAL/AniList e bonus diario 200 ([80bdc76](https://github.com/1arley/animesice-back/commit/80bdc763f2b40f155d77d923b5ea03a5ecba87ba))
* **app:** register global MaintenanceInterceptor ([afe9c21](https://github.com/1arley/animesice-back/commit/afe9c2189f4722d4d3d53534aba1a1d88558a118))
* **auth:** reject banned users at login, refresh, and registration ([ce8f8d8](https://github.com/1arley/animesice-back/commit/ce8f8d8c489de6cb616df39b5739957d7b03d3ae))
* **catalog:** oculta catalogo adulto da vitrine com opt-in na busca ([853b3c3](https://github.com/1arley/animesice-back/commit/853b3c3090fafc92e4d884b62a3fd80824e1f73e))
* **gacha:** 5 giros/hora com preview, claim 1/12h e bypass LivePix ([f737470](https://github.com/1arley/animesice-back/commit/f737470031874bc36e060b2513f84e7e2acbc92c))
* **gacha:** 7 tiers de raridade, pity em EPICA+ e filtros nos endpoints admin ([46c60e9](https://github.com/1arley/animesice-back/commit/46c60e9f6ac70c1c84cd6e2eca4cab252df122af))
* **gacha:** add admin card controls and value overrides ([9ecf724](https://github.com/1arley/animesice-back/commit/9ecf72471fe84309b315395457401c27d8c2f776))
* **gacha:** add burn system, UserCard status filtering, and repricing ([e7b1943](https://github.com/1arley/animesice-back/commit/e7b19436285f1c21e52797cc716a54265217825c))
* **gacha:** add card publication workflow and active pool filtering ([35ca29e](https://github.com/1arley/animesice-back/commit/35ca29e442ca2286999b9f391b199f0655304b44))
* **gacha:** add card wishlist with toggle endpoints and profile listing ([07311ff](https://github.com/1arley/animesice-back/commit/07311ff870084a5d5bd71de24328996200d82da9))
* **gacha:** add card-back shop, dynamic rarities, collections and encyclopedia filters ([fe13a9e](https://github.com/1arley/animesice-back/commit/fe13a9e8215f6c0bfd25acb0b90f11262125e652))
* **gacha:** add featured rewards database schema and migration ([281b234](https://github.com/1arley/animesice-back/commit/281b234af80ffff1d1764531078c6a348217d56e))
* **gacha:** add rarities, collections, card backs and original owner tables ([8d026d5](https://github.com/1arley/animesice-back/commit/8d026d575f451056ce82080190cfde8b04c025c2))
* **gacha:** add skin catalog, spins and equipment ([9de018f](https://github.com/1arley/animesice-back/commit/9de018f8c20ef21ebcd6c6b912a42c64cf1e2010))
* **gacha:** adiciona coleção e carta destacada ([51dbafa](https://github.com/1arley/animesice-back/commit/51dbafa3ca64aaacadd8cb3561493095e57c0701))
* **gacha:** adiciona gacha waifu com roll diario, pity e feed ([083e766](https://github.com/1arley/animesice-back/commit/083e76633fd773d33346a747757e5b802db15b92))
* **gacha:** backfill alternate skin images ([8a2353e](https://github.com/1arley/animesice-back/commit/8a2353e353fa2f803e31422bfa0b0aa5919bbb85))
* **gacha:** backfill skin images from official MAL API ([4e37553](https://github.com/1arley/animesice-back/commit/4e3755363187762972f18490a7f877f8882764b0))
* **gacha:** claim lock per rarity + crystal economy ([080640b](https://github.com/1arley/animesice-back/commit/080640b2f1f6e0f0d81d1365c3e36547cf2a149a))
* **gacha:** enciclopédia da coleção e flag de conjunto completo no perfil ([84f7d01](https://github.com/1arley/animesice-back/commit/84f7d013b38fca152c097ca429828ad06f696a20))
* **gacha:** endpoints admin para pool de cartas, concessão, remoção e reset de roll ([c450ec6](https://github.com/1arley/animesice-back/commit/c450ec6319b9bebba63f16a54b1f315a6d963dd1))
* **gacha:** ensure skin art differs from base card ([6a523bb](https://github.com/1arley/animesice-back/commit/6a523bb6d20e6562dbd7389728828a4f603ed09a))
* **gacha:** fase 1 — carteira de pontos com mint no claim, extrato e ajuste admin ([bf87e3a](https://github.com/1arley/animesice-back/commit/bf87e3aecd6858207b44fa5cfe77abb7291f8fc0))
* **gacha:** fase 2 — reroll por pontos e loja de cosméticos ([412c9c1](https://github.com/1arley/animesice-back/commit/412c9c1cd66820cbc675291b6133ea03c6c2ec2c))
* **gacha:** fase 3 — mercado de cartas por pontos (anúncio, buy-now, taxa 10% queimada) ([3e7f545](https://github.com/1arley/animesice-back/commit/3e7f545463b4dbef123fcb406dd70af98216722e))
* **gacha:** implement gacha API layer ([391a02a](https://github.com/1arley/animesice-back/commit/391a02af786400277462e67c7b908600b8fa1270))
* **gacha:** lock de claim de 12h para 6h ([26778fa](https://github.com/1arley/animesice-back/commit/26778fa53612229ca16b1adbc180b347979c353b))
* **gacha:** reequilibra valor base de MITICA e GALACTICA ([99a2470](https://github.com/1arley/animesice-back/commit/99a247024df32273e9841ea36f31143da4fcab47))
* **gacha:** resgate único de compensação com giro garantido por notificação ([7e5b3e1](https://github.com/1arley/animesice-back/commit/7e5b3e121af434bd8da9e8e5d246b09933b53030))
* **gacha:** seed via API oficial do MAL (num_favorites real, sem Jikan) ([f015682](https://github.com/1arley/animesice-back/commit/f015682a955e52955c7b1b47f19515684cd8c953))
* **gacha:** support trades with up to three cards per side ([e53df86](https://github.com/1arley/animesice-back/commit/e53df868a042e6957b904ca8b54efcdbff77d5a9))
* **gacha:** troca de cartas 1:1 — escrow com confirmação ([ed08416](https://github.com/1arley/animesice-back/commit/ed0841627d0a17f483f230338844d55392b845f9))
* **moderation:** enforce restrictions on content creation, improve audit ([30a9a96](https://github.com/1arley/animesice-back/commit/30a9a9698e86941c43db98bd9da0e6a5176c5831))
* **scraping:** adiciona tioanime como fallback e suporte a proxy para animefire ([547f7e2](https://github.com/1arley/animesice-back/commit/547f7e226a9f4704d3868a2f591ec135ce270a21))
* **scraping:** persist MeusAnimes source urls, gate TioAnime, add AnimesDigital adapter ([5b19ee7](https://github.com/1arley/animesice-back/commit/5b19ee72fa89b5d63643cda7fbac7b2ccd8300c0))
* **settings:** public settings endpoint, role guard, vote counter fix ([45615c6](https://github.com/1arley/animesice-back/commit/45615c6d40c5d62da8365eb540d942c6ce558165))
* **social,rating,room:** harden concurrency, idempotency and captcha ([8b0001c](https://github.com/1arley/animesice-back/commit/8b0001c6903b65794cf758a48407e4f237155038))
* **social:** resolve live card data for gacha_pull posts in feed ([a1336e7](https://github.com/1arley/animesice-back/commit/a1336e79652b8edf0211b1dc4919187346f39cbb))
* **streaming:** extract backendOrigin util, filter novideo placeholders ([3be72ed](https://github.com/1arley/animesice-back/commit/3be72edf7781e1d838ce4a0bf1cec5a795de3b71))
* **watchtower:** add tioanime source and admin disable flag ([35141c5](https://github.com/1arley/animesice-back/commit/35141c5bb401e4c0d63ad1eb402d601060498fdd))


### Performance Improvements

* **anime:** corta egress Supabase com projeção, cache TTL e sync incremental ([04bd555](https://github.com/1arley/animesice-back/commit/04bd5552e6399b4a91ea2ed38c9a8588f8be552c))

# [1.28.0](https://github.com/1arley/animesice-back/compare/v1.27.2...v1.28.0) (2026-09-09)


### Bug Fixes

* **watchtower:** sync adult catalog on startup ([089315f](https://github.com/1arley/animesice-back/commit/089315f514b1af3387ad062a87775e9c602e84f6))


### Features

* **catalog:** oculta catalogo adulto da vitrine com opt-in na busca ([c9a9bf6](https://github.com/1arley/animesice-back/commit/c9a9bf6f1d2f88de26f7c940ac999d4668f758ab))

## [1.27.2](https://github.com/1arley/animesice-back/compare/v1.27.1...v1.27.2) (2026-09-08)


### Bug Fixes

* **embed:** allow vidcache.net:8161 media port in proxy allowlist ([f27e233](https://github.com/1arley/animesice-back/commit/f27e23364d150cea6d3263f923cf500e5b6484b1))

## [1.27.1](https://github.com/1arley/animesice-back/compare/v1.27.0...v1.27.1) (2026-09-08)


### Bug Fixes

* **scrape:** pass outbound proxy to Chromium via playwrightProxy() ([e9731d8](https://github.com/1arley/animesice-back/commit/e9731d8bd1ed0a45206c575ac26c08f0d31224be))

# [1.27.0](https://github.com/1arley/animesice-back/compare/v1.26.0...v1.27.0) (2026-09-08)


### Bug Fixes

* **ci:** restore dev CI — episode specs, coverage gate, npm audit ([5af8e9c](https://github.com/1arley/animesice-back/commit/5af8e9ced8591258eb1ce94216c25ac37ca69e10))
* **scrape:** resolve regressão na extração de player tokens Blogger ([8f66f00](https://github.com/1arley/animesice-back/commit/8f66f008529d9e00d8ee6958df9ae810a0530577)), closes [#42](https://github.com/1arley/animesice-back/issues/42)


### Features

* **streaming:** extração assíncrona, browser pool, waits event-based, prefetch ([1bfaf11](https://github.com/1arley/animesice-back/commit/1bfaf1107baba4d3ddae4db54d227d65f8b89925))
* **streaming:** sse, poll com src, completion callback, max-jobs configuravel ([796da5c](https://github.com/1arley/animesice-back/commit/796da5c053ae07fcd842aa19f752346f48176bfa))


### Performance Improvements

* **episode:** merge queries, inject episode numbers, simplify incrementViews ([176a84e](https://github.com/1arley/animesice-back/commit/176a84ea65767507f1298ee4a18293b7fa7cd185))
* **probe:** expand liveness cache TTL from 5min to 30min ([97db903](https://github.com/1arley/animesice-back/commit/97db903fe770a2a2e8a023ee8a9bfa6d54d63dcd))

# [1.26.0](https://github.com/1arley/animesice-back/compare/v1.25.1...v1.26.0) (2026-09-08)


### Features

* **streaming:** add async source extraction endpoint with job polling ([b7c6009](https://github.com/1arley/animesice-back/commit/b7c60091b65b3fcdd60d42fe6b74c37c082223f6))

## [1.25.1](https://github.com/1arley/animesice-back/compare/v1.25.0...v1.25.1) (2026-09-08)


### Bug Fixes

* **docker:** move prisma CLI to dependencies — prod image ships pinned CLI preventing npx from fetching broken v8 RC ([4d7bf36](https://github.com/1arley/animesice-back/commit/4d7bf366cfdd1f01526fef217f8caebd13514226))

# [1.25.0](https://github.com/1arley/animesice-back/compare/v1.24.4...v1.25.0) (2026-08-26)


### Bug Fixes

* **e2e:** usa prisma migrate reset no setup local ([50b2e08](https://github.com/1arley/animesice-back/commit/50b2e081c159d9f6125b1fccafa754a6bbb4659e))
* **embed:** load outbound allowlist from runtime config ([830c6f4](https://github.com/1arley/animesice-back/commit/830c6f49c17cb70ee998eb799e677bfe54c35292))
* resolve regressões do PR [#42](https://github.com/1arley/animesice-back/issues/42) — streaming fallback, schedule-sync pagination, CI ([74ac442](https://github.com/1arley/animesice-back/commit/74ac44242dab12152f30139e73962c8e37b58d62))
* **streaming:** preserve provider player fallback ([869424c](https://github.com/1arley/animesice-back/commit/869424c2fc828cb28fc0e3502c37a5a8b028f64e))
* **watchtower:** cast anilist_id para int no raw SQL do backfill ([a31fbde](https://github.com/1arley/animesice-back/commit/a31fbdefab52ba445da1ba807babe4d68b951d66))
* **watchtower:** cast end_date para timestamptz no raw SQL ([4eb29f9](https://github.com/1arley/animesice-back/commit/4eb29f99bee164ea217051c280ab37e98bebaee0))
* **watchtower:** cast year, episodeCount e dayOfWeek para int no raw SQL ([013d5df](https://github.com/1arley/animesice-back/commit/013d5df34b6a502335efe95abf0ad699a3d8bae4))
* **watchtower:** previne PrismaClientKnownRequestError no backfill e sync de calendário ([95db5d4](https://github.com/1arley/animesice-back/commit/95db5d428ce8f2c269175b36ce7b6a12b66ea53a))
* **watchtower:** sync limitado a animes em lançamento + enfileira no startup ([fe0de2d](https://github.com/1arley/animesice-back/commit/fe0de2d7267004dc369b66326b335de8a41fd239))


### Features

* **watchtower:** enfileira backfill+sync no startup do container ([702389e](https://github.com/1arley/animesice-back/commit/702389e0eff453a6007b6883b2372da04772172c))

## [1.24.4](https://github.com/1arley/animesice-back/compare/v1.24.3...v1.24.4) (2026-08-24)


### Bug Fixes

* **streaming:** preserve provider player fallback ([#38](https://github.com/1arley/animesice-back/issues/38)) ([9c73099](https://github.com/1arley/animesice-back/commit/9c73099e0d3cea4b0c5af962bffb545cd340d9c1))

## [1.24.3](https://github.com/1arley/animesice-back/compare/v1.24.2...v1.24.3) (2026-08-24)


### Bug Fixes

* **streaming:** refresh dead sources before response ([a9888a6](https://github.com/1arley/animesice-back/commit/a9888a6bb37b5d5cf8ec6cad726065b2c7e0c175))

## [1.24.2](https://github.com/1arley/animesice-back/compare/v1.24.1...v1.24.2) (2026-08-23)


### Bug Fixes

* streaming cache eviction, SSRF URL normalization, watchtower batch enqueue ([#32](https://github.com/1arley/animesice-back/issues/32) [#33](https://github.com/1arley/animesice-back/issues/33) [#34](https://github.com/1arley/animesice-back/issues/34)) ([#37](https://github.com/1arley/animesice-back/issues/37)) ([f6d716f](https://github.com/1arley/animesice-back/commit/f6d716f5c2870e7dc08f2b2ff4fb3d31d90901a7))

## [1.24.1](https://github.com/1arley/animesice-back/compare/v1.24.0...v1.24.1) (2026-08-23)


### Bug Fixes

* **ci:** update repair-worker tests for enqueueMany and add coverage/ to eslintignore ([69ee653](https://github.com/1arley/animesice-back/commit/69ee65341f88653f9f697d4f617de4021198d428))
* correct mock types in meusanimes.source.spec.ts ([53a025b](https://github.com/1arley/animesice-back/commit/53a025b84f48af931bec1f4f815c4e87bdf01b2f))
* remove invalid allowVidetagProtocolInlining option from sanitize-html ([5bf7940](https://github.com/1arley/animesice-back/commit/5bf7940b5c56d6dea9b78663201f4e55085a4607))
* **security:** corrige 5 vulnerabilidades criticas ([0f9f903](https://github.com/1arley/animesice-back/commit/0f9f903cfc438bde023554648718bc9f2b879125))
* **streaming:** add max-size eviction to scrapeCache and livenessCache ([#32](https://github.com/1arley/animesice-back/issues/32)) ([132f106](https://github.com/1arley/animesice-back/commit/132f106629ef5fb3ec4e759d6c4ef63c36b26549))
* **tests:** adjust unit tests for updated sanitizer and SSRF module mocking ([a36a865](https://github.com/1arley/animesice-back/commit/a36a865d2735e42b40bbe38f3fb27b35f2cefcf1))
* type dispatcher mock as undici Dispatcher in spec ([fee952d](https://github.com/1arley/animesice-back/commit/fee952d281df0a748c6908ea59490e58b6316287))
* **watchtower:** batch enqueue calls to eliminate N+1 queries ([#34](https://github.com/1arley/animesice-back/issues/34)) ([60abdbc](https://github.com/1arley/animesice-back/commit/60abdbc795a45cc1113371bd2c7e3d564fc7d41e))

# [1.24.0](https://github.com/1arley/animesice-back/compare/v1.23.1...v1.24.0) (2026-08-22)


### Features

* add editorial fields to anime and update admin DTO ([d7a9ba6](https://github.com/1arley/animesice-back/commit/d7a9ba6543df39ae058b730e9d0c91c19dc3859a))

## [1.23.1](https://github.com/1arley/animesice-back/compare/v1.23.0...v1.23.1) (2026-08-22)


### Bug Fixes

* **watch-party:** garante sincronizacao autoritativa ([0112c01](https://github.com/1arley/animesice-back/commit/0112c0119bef347a405bcaa635c4ded16c62a802))

# [1.23.0](https://github.com/1arley/animesice-back/compare/v1.22.0...v1.23.0) (2026-08-22)


### Features

* **blog:** adiciona CMS editorial ([adbb92b](https://github.com/1arley/animesice-back/commit/adbb92bb30631262322c67553d54090c98172321))

# [1.22.0](https://github.com/1arley/animesice-back/compare/v1.21.0...v1.22.0) (2026-08-20)


### Bug Fixes

* **search:** prioriza match exato e pagina por relevância fuzzy ([b650cfa](https://github.com/1arley/animesice-back/commit/b650cfa7677fde45010bac1147751390c9f4c9ba))


### Features

* **back:** update admin DTOs for anime import and update ([d7f2053](https://github.com/1arley/animesice-back/commit/d7f2053a2c6bb80550871b2ba66a72185e00cb17))
* **common:** probe de mídia aceita modo forçado de rede ([323325c](https://github.com/1arley/animesice-back/commit/323325c264a771e7066d6331cbf7b43a2478d449))
* **embed:** scrape aceita refresh forçado que ignora cache ([0bb3d46](https://github.com/1arley/animesice-back/commit/0bb3d4685b33cd6ca5efb9d917f965c96997cf22))
* **streaming:** endpoint aceita ?refresh=1 para re-extração do source ([bcd7f4a](https://github.com/1arley/animesice-back/commit/bcd7f4a7a19c48e49c7f03388df203f5550e593a))

# [1.21.0](https://github.com/1arley/animesice-back/compare/v1.20.3...v1.21.0) (2026-08-20)


### Features

* **common:** deriva o áudio do título (dublado → DUBLADO) em vez de valor manual ([e9d1126](https://github.com/1arley/animesice-back/commit/e9d1126bf88fa6798174476508e9f48eb485aafb))

## [1.20.3](https://github.com/1arley/animesice-back/compare/v1.20.2...v1.20.3) (2026-08-18)


### Bug Fixes

* **api:** published filter em busca, throttler atrás de proxy, rename Jikan para MAL no seed, script enrich-synopsis ([e9d8d73](https://github.com/1arley/animesice-back/commit/e9d8d73473f143ecc634bd61e1c9f9355adba303))

## [1.20.2](https://github.com/1arley/animesice-back/compare/v1.20.1...v1.20.2) (2026-08-18)


### Bug Fixes

* **streaming:** restore media proxy and queue extraction bursts ([e551499](https://github.com/1arley/animesice-back/commit/e551499090c5994985f357ac6fcc13571af068c2))

## [1.20.1](https://github.com/1arley/animesice-back/compare/v1.20.0...v1.20.1) (2026-08-18)


### Bug Fixes

* **embed:** converte ReadableStream web em Readable e libera agent DNS pinado ([5d07e0a](https://github.com/1arley/animesice-back/commit/5d07e0a20b08349b7f89f5cd07041126b37353f4))

# [1.20.0](https://github.com/1arley/animesice-back/compare/v1.19.0...v1.20.0) (2026-08-17)


### Bug Fixes

* **ssrf:** pin DNS resolution to close TOCTOU rebinding window ([070e0d7](https://github.com/1arley/animesice-back/commit/070e0d7f4971dfec6965ace585fb8ff2838e0cbb))
* type cast ssrf.spec.ts and CodeQL suppression embed.service.ts ([74e008d](https://github.com/1arley/animesice-back/commit/74e008d94396d09dd3ecff659f06525211739cad))


### Features

* batch query optimizations and performance indexes for Issue [#34](https://github.com/1arley/animesice-back/issues/34) ([211d042](https://github.com/1arley/animesice-back/commit/211d04285c7fcd5fdfe6886392269f7e7ab1454b))


### Performance Improvements

* **streaming:** cache de liveness com TTL e limpeza periódica de caches ([1a077a1](https://github.com/1arley/animesice-back/commit/1a077a1b94cc190d3e71acc73d0d72f0ce753aa9))

# [1.19.0](https://github.com/1arley/animesice-back/compare/v1.18.0...v1.19.0) (2026-08-17)


### Features

* add watch-history deletion endpoint ([e9fed89](https://github.com/1arley/animesice-back/commit/e9fed89f3adf77dcddde68c2b2435a01eee3c59d))

# [1.18.0](https://github.com/1arley/animesice-back/compare/v1.17.0...v1.18.0) (2026-08-16)


### Features

* **scripts:** backfill enriquecer catalogo com dados do AniList ([8fc5e97](https://github.com/1arley/animesice-back/commit/8fc5e9765ae8643b55158a870e2c418174b00e04))

# [1.17.0](https://github.com/1arley/animesice-back/compare/v1.16.1...v1.17.0) (2026-08-14)


### Features

* **room:** sync de player em tempo real via socket.io ([e8dacdd](https://github.com/1arley/animesice-back/commit/e8dacddc16c37d2e344bc084b8c9798de3122b74))

## [1.16.1](https://github.com/1arley/animesice-back/compare/v1.16.0...v1.16.1) (2026-08-13)


### Bug Fixes

* **watchtower:** reextrair com embedUrl real no repair de episódios ([7e4bae1](https://github.com/1arley/animesice-back/commit/7e4bae115d20b04f63a547178a0c2deffb2b336d))

# [1.16.0](https://github.com/1arley/animesice-back/compare/v1.15.0...v1.16.0) (2026-08-13)


### Features

* **watchtower:** boost temporário de prioridade p/ animes selecionados ([4f861c0](https://github.com/1arley/animesice-back/commit/4f861c0afcfeff334158a4ecba9a21f62450279e))

# [1.15.0](https://github.com/1arley/animesice-back/compare/v1.14.0...v1.15.0) (2026-08-13)


### Bug Fixes

* **watchtower:** sincroniza status/endDate reais no sync de horários ([486975b](https://github.com/1arley/animesice-back/commit/486975b91e1ae8a5913bb807aec51bcc54191c72))


### Features

* **scripts:** backfill de status AniList p/ corrigir o catálogo ([4704fa5](https://github.com/1arley/animesice-back/commit/4704fa54103d83a5541b168f5e5a11574f5d5f33))
* **watchtower:** backfill anilistId/metadados + sync de horários fixos do calendário ([78f5709](https://github.com/1arley/animesice-back/commit/78f5709d5ddc94135b1346f0841483f9bb2b62eb))

# [1.14.0](https://github.com/1arley/animesice-back/compare/v1.13.0...v1.14.0) (2026-08-13)


### Features

* **admin:** endpoints de dashboard, gestão de usuários e moderação de posts ([2747b1d](https://github.com/1arley/animesice-back/commit/2747b1dee69e305550f628058314bdfe4de513a5))

# [1.13.0](https://github.com/1arley/animesice-back/compare/v1.12.1...v1.13.0) (2026-08-12)


### Bug Fixes

* **lint:** limpando warnings do eslint ([917d34c](https://github.com/1arley/animesice-back/commit/917d34c0b9e9b4bf1f08880ec82a866ea8833351))


### Features

* **social:** posts, follow e feed da comunidade ([621eac1](https://github.com/1arley/animesice-back/commit/621eac181f63c6f61114fa5016160643142dbeb2))

## [1.12.1](https://github.com/1arley/animesice-back/compare/v1.12.0...v1.12.1) (2026-08-12)


### Bug Fixes

* **watchtower:** prioridades, timeout por job e scanAll sem force ([24b058c](https://github.com/1arley/animesice-back/commit/24b058ca59c0f4c0fbb0d38c2e64912703c43a28))

# [1.12.0](https://github.com/1arley/animesice-back/compare/v1.11.0...v1.12.0) (2026-08-12)


### Features

* **observability:** add MetricsService counters with periodic log and cover embed/anime with specs ([e4e5d30](https://github.com/1arley/animesice-back/commit/e4e5d303b05c963b0034cc7c83dbe4cfddd6cdcc))
* **observability:** metrics endpoint + fuzzy e2e + CI migrate deploy ([4e6b9ee](https://github.com/1arley/animesice-back/commit/4e6b9ee332ace6622b3ed67775a0c460852a82db))
* **search:** fuzzy ranking via pg_trgm word_similarity with dry-run tool ([656072b](https://github.com/1arley/animesice-back/commit/656072b793e218ac5b6fa02db15e08e53a2c7fe4))

# [1.11.0](https://github.com/1arley/animesice-back/compare/v1.10.0...v1.11.0) (2026-08-12)


### Features

* **embed:** provider orchestration layer with health-aware source selection and SWR cache ([c0b0bf7](https://github.com/1arley/animesice-back/commit/c0b0bf7dffc52c61281fe6c45955cfd04e29bfa2))

# [1.10.0](https://github.com/1arley/animesice-back/compare/v1.9.0...v1.10.0) (2026-08-12)


### Features

* **back:** public activity feed and episodeCount in public collection ([66e759d](https://github.com/1arley/animesice-back/commit/66e759d4592591229e02ca7c32ffe21d3ffcc9c7))

# [1.9.0](https://github.com/1arley/animesice-back/compare/v1.8.0...v1.9.0) (2026-08-12)


### Features

* **back:** public user profiles under /users, privacy settings and myAnimeList ([fab7e97](https://github.com/1arley/animesice-back/commit/fab7e971d9555796345afe23ff6362f981ed2024))

# [1.8.0](https://github.com/1arley/animesice-back/compare/v1.7.6...v1.8.0) (2026-08-12)


### Bug Fixes

* **security:** close SSRF/token-exposure vectors, persist settings in DB, harden watchtower queue ([c18a6db](https://github.com/1arley/animesice-back/commit/c18a6dbd35bdce3d888e60a7e1161796f51d702a))


### Features

* **me,settings,users:** register me, settings, and users modules in app.module.ts ([6877a90](https://github.com/1arley/animesice-back/commit/6877a907de6b3dd5172b5dfef82698d493d22863))

## [1.7.6](https://github.com/1arley/animesice-back/compare/v1.7.5...v1.7.6) (2026-08-11)


### Bug Fixes

* **auth:** update password on re-register for unverified users ([e5aeb6b](https://github.com/1arley/animesice-back/commit/e5aeb6b3f5c400d14d62ded7bfc4d39b87e73189))

## [1.7.5](https://github.com/1arley/animesice-back/compare/v1.7.4...v1.7.5) (2026-08-11)


### Bug Fixes

* **watchtower:** narrow enqueue catch + bound 429 recursion + remove dead mock ([9236df4](https://github.com/1arley/animesice-back/commit/9236df48b7ba44034fbcfd60a48fe9eaae90ff3d))

## [1.7.4](https://github.com/1arley/animesice-back/compare/v1.7.3...v1.7.4) (2026-08-11)


### Bug Fixes

* **watchtower:** airingSchedules -> airingSchedule (AniList API change) ([#30](https://github.com/1arley/animesice-back/issues/30)) ([2415983](https://github.com/1arley/animesice-back/commit/24159833e47494b5c5eaf03f77544057b2fb1b8e))

## [1.7.3](https://github.com/1arley/animesice-back/compare/v1.7.2...v1.7.3) (2026-08-11)


### Bug Fixes

* **watchtower:** enqueue now resets DONE/DEAD jobs to PENDING ([#29](https://github.com/1arley/animesice-back/issues/29)) ([6945497](https://github.com/1arley/animesice-back/commit/69454971a81da273fd604e330a678ee0beebb043))

## [1.7.2](https://github.com/1arley/animesice-back/compare/v1.7.1...v1.7.2) (2026-08-11)


### Bug Fixes

* **watchtower:** post-split self-healing — URL pattern, scanner siblings, repair sweep, gap detection ([879ba03](https://github.com/1arley/animesice-back/commit/879ba034342fc64210c2ad04cab96935d2840a1b))


### Reverts

* **streaming:** fully revert 2041d21 googlevideo rejection ([83af4e2](https://github.com/1arley/animesice-back/commit/83af4e2b12417ed345054b3677251d4241948b3e))

## [1.7.1](https://github.com/1arley/animesice-back/compare/v1.7.0...v1.7.1) (2026-08-10)


### Bug Fixes

* **scrape:** restore googlevideo acceptance in watchtower extraction ([1c433de](https://github.com/1arley/animesice-back/commit/1c433de95dce69fef110ae2d22ef1a697c935a9e))

# [1.7.0](https://github.com/1arley/animesice-back/compare/v1.6.0...v1.7.0) (2026-08-10)


### Bug Fixes

* **lint:** remove unused imports and apply prettier formatting ([b945095](https://github.com/1arley/animesice-back/commit/b94509542c3d5704ff18c23298952b6ca942fd57))
* **streaming:** classify and reject googlevideo URLs from media proxy ([2041d21](https://github.com/1arley/animesice-back/commit/2041d218882b2cb4effb90f8208aaa91b2a9e215))


### Features

* **audit:** add admin audit log for sensitive data access ([086ca5d](https://github.com/1arley/animesice-back/commit/086ca5d8a264882b4cb49249ab06ac25393d28c1))

# [1.6.0](https://github.com/1arley/animesice-back/compare/v1.5.1...v1.6.0) (2026-08-10)


### Features

* **streaming:** serve YouTube embed sources as iframe ([522e3ca](https://github.com/1arley/animesice-back/commit/522e3ca2042c503dd44fed61e52243b4675fd4fb))

## [1.5.1](https://github.com/1arley/animesice-back/compare/v1.5.0...v1.5.1) (2026-08-10)


### Bug Fixes

* **scrape:** resolve YouTube player embeds from meusanimes get-video.php ([0d48fa8](https://github.com/1arley/animesice-back/commit/0d48fa86bf3d6138185a0149a0c099e629e8b2f1))

# [1.5.0](https://github.com/1arley/animesice-back/compare/v1.4.1...v1.5.0) (2026-08-10)


### Bug Fixes

* **streaming:** unblock playback of expired CDN URLs and multi-season extraction ([017bd2c](https://github.com/1arley/animesice-back/commit/017bd2c184f4b0509a9af09bbccd5c6802ff69c5))


### Features

* **schema:** add season column to Episode with multi-season support ([c937534](https://github.com/1arley/animesice-back/commit/c93753470eed91e379f86ad499a8928102e1f8ed))

## [1.4.1](https://github.com/1arley/animesice-back/compare/v1.4.0...v1.4.1) (2026-08-10)


### Bug Fixes

* **watchtower:** throw on catalog fetch failure ([ca8fb62](https://github.com/1arley/animesice-back/commit/ca8fb620c99cc9050f3548236a4298b8f629c087))

# [1.4.0](https://github.com/1arley/animesice-back/compare/v1.3.1...v1.4.0) (2026-08-10)


### Features

* **auth:** userName unico, avatar upload via Supabase S3, mail templates ([6e9ca5a](https://github.com/1arley/animesice-back/commit/6e9ca5a28132ab922a9273c75c728bc7d97f7204))

## [1.3.1](https://github.com/1arley/animesice-back/compare/v1.3.0...v1.3.1) (2026-08-10)


### Bug Fixes

* **auth:** set role cookie for middleware + skip Turnstile outside prod ([abdd935](https://github.com/1arley/animesice-back/commit/abdd9356ce07ced884f58a67efe53ae5efcdb0e3))
* **auth:** skip captcha with demo/empty Turnstile secret + clear role cookie on logout ([15cb879](https://github.com/1arley/animesice-back/commit/15cb8794c02f0914ff67f3f4036c701c241c51a5))

# [1.3.0](https://github.com/1arley/animesice-back/compare/v1.2.1...v1.3.0) (2026-08-10)


### Features

* add catalog scanner service ([436807b](https://github.com/1arley/animesice-back/commit/436807b6a438ecda9ab92f38e42255286388a2b2))
* improve streaming URL handling ([570b981](https://github.com/1arley/animesice-back/commit/570b9816b9fd762223b9eca533240492413c8bd9))

## [1.2.1](https://github.com/1arley/animesice-back/compare/v1.2.0...v1.2.1) (2026-08-09)


### Bug Fixes

* **deploy:** remove GHA Docker cache (quota exhausted) ([c037c8a](https://github.com/1arley/animesice-back/commit/c037c8a4463cdfba4713010ca91dcf2e610389cf))

# [1.2.0](https://github.com/1arley/animesice-back/compare/v1.1.5...v1.2.0) (2026-08-09)


### Features

* **watchtower:** autonomous anime release monitoring & episode extraction ([209d15b](https://github.com/1arley/animesice-back/commit/209d15b7054b7e73047f46d3ed9b217952723c80))

## [1.1.5](https://github.com/1arley/animesice-back/compare/v1.1.4...v1.1.5) (2026-08-09)


### Bug Fixes

* **admin:** harden HTML tag stripping in sanitizer ([96f291d](https://github.com/1arley/animesice-back/commit/96f291d4302f16b96084b16d945780808e549cb1))
* **auth:** rename unused param to satisfy lint ([3a5b450](https://github.com/1arley/animesice-back/commit/3a5b4502edecdf791ba9cb5431c2983472f0c32e))
* Clear text storage of sensitive information ([313fb4d](https://github.com/1arley/animesice-back/commit/313fb4d353c68db7f7f3059d9eca27d20580f153))
* **comment:** sanitize HTML with sanitize-html to close XSS bypass ([d776d0c](https://github.com/1arley/animesice-back/commit/d776d0ce11fb0077b3218bd48ab5030306db2973))
* **deps:** bump multer to 2.2.0 and patch js-yaml via override ([55b38e0](https://github.com/1arley/animesice-back/commit/55b38e007bfc63f6abae1ea4ca63821d713e3b34))
* **embed:** harden SSRF validation of outbound URLs ([6393433](https://github.com/1arley/animesice-back/commit/6393433363d3cedc767342b1fc749714518df97f))
* **embed:** sanitize log lines and drop file debug logger ([e091bc8](https://github.com/1arley/animesice-back/commit/e091bc8b1eeb30a9dfc69d7c5f56e3fa8d06cb97))
* **seed:** strip stray angle brackets from AniList description ([73267e4](https://github.com/1arley/animesice-back/commit/73267e4525a2b8d44b427946de3cdcf1bff54ee0))

## [1.1.4](https://github.com/1arley/animesice-back/compare/v1.1.3...v1.1.4) (2026-08-09)


### Bug Fixes

* **admin:** avoid ReDoS in slugify by using negative look-behind ([f3d7b14](https://github.com/1arley/animesice-back/commit/f3d7b144bf8e377b803e3de8680f8ec66cb57fdf))

## [1.1.3](https://github.com/1arley/animesice-back/compare/v1.1.2...v1.1.3) (2026-08-09)


### Bug Fixes

* Server-side request forgery ([40668ca](https://github.com/1arley/animesice-back/commit/40668cafd23b4e6dc72e67d586635e97baa4eb66))

## [1.1.2](https://github.com/1arley/animesice-back/compare/v1.1.1...v1.1.2) (2026-08-09)


### Bug Fixes

* **back:** verify Turnstile token on register ([d5bd95f](https://github.com/1arley/animesice-back/commit/d5bd95f50b8033601141fe964092b96df289d102))
* Server-side request forgery ([e14f8e6](https://github.com/1arley/animesice-back/commit/e14f8e6b766a273748c4f2d8a95483c9b853bd95))

## [1.1.1](https://github.com/1arley/animesice-back/compare/v1.1.0...v1.1.1) (2026-08-09)


### Bug Fixes

* **back:** add search to admin anime list + raise limit cap ([0ca5249](https://github.com/1arley/animesice-back/commit/0ca524914638d45a187c6bae7face0c9ee9cf874))

# [1.1.0](https://github.com/1arley/animesice-back/compare/v1.0.5...v1.1.0) (2026-08-08)


### Bug Fixes

* **episode:** remove dateModified not-null filter from latest query ([85b747d](https://github.com/1arley/animesice-back/commit/85b747d9021711faf3e82dd39eee2d174416ab0a))
* **turnstile:** fix TS build errors — cast json() and accept undefined token ([3e0a781](https://github.com/1arley/animesice-back/commit/3e0a781f1618b80a31dfb2e7aae0141d059afe04))


### Features

* **auth:** add Cloudflare Turnstile verify on login ([031fcdb](https://github.com/1arley/animesice-back/commit/031fcdbab033730185591ed9b5565b1d48cd1ebe))

## [1.0.5](https://github.com/1arley/animesice-back/compare/v1.0.4...v1.0.5) (2026-08-08)


### Bug Fixes

* **scrape:** resolve movie/single episodes from meusanimes ([2ae8119](https://github.com/1arley/animesice-back/commit/2ae8119d0ee42b73c5c11e0b907a0a7d58870b19))

## [1.0.4](https://github.com/1arley/animesice-back/compare/v1.0.3...v1.0.4) (2026-08-08)


### Bug Fixes

* **streaming:** probe stored media URL and auto re-extract when dead in getSource ([78cc3e8](https://github.com/1arley/animesice-back/commit/78cc3e8c78eb0c653a59b0a1cd9b29ac8cafffad))

## [1.0.3](https://github.com/1arley/animesice-back/compare/v1.0.2...v1.0.3) (2026-08-08)


### Bug Fixes

* **ci:** provide GH_TOKEN to gh in tag resolution step ([bd8e21a](https://github.com/1arley/animesice-back/commit/bd8e21a6f5d560757937dbfe1771cb6d59a2a650))

## [1.0.2](https://github.com/1arley/animesice-back/compare/v1.0.1...v1.0.2) (2026-08-08)


### Bug Fixes

* **ci:** resolve release tag via API and isolate deploy cache scope ([8707f06](https://github.com/1arley/animesice-back/commit/8707f06ecceb0da7125538285c0dfd0a77772811))

## [1.0.1](https://github.com/1arley/animesice-back/compare/v1.0.0...v1.0.1) (2026-08-08)


### Bug Fixes

* **ci:** trigger deploy after semantic-release completes ([3990148](https://github.com/1arley/animesice-back/commit/3990148bc545cedd3743e959659d52617607e3a6))

# 1.0.0 (2026-08-08)


### Bug Fixes

* clamp pagination limits and validate numeric episode params ([521127c](https://github.com/1arley/animesice-back/commit/521127c330d898082249a748e22cf02aae81e866))
* drop dotenv import from prisma config for prod image ([49fadff](https://github.com/1arley/animesice-back/commit/49fadff6bc753d04fb58b801fe682d0a85593a40))
* fail fast on placeholder jwt secrets and disable cors without explicit origins ([7e2014c](https://github.com/1arley/animesice-back/commit/7e2014c3ff2b294de3ca36b5c9229d5c5162fcba))
* gate x-forwarded headers behind trust proxy and honor public backend url ([5cbc6fa](https://github.com/1arley/animesice-back/commit/5cbc6faa8bee58db9693d11a96335aa690f2e01e))
* harden auth with hashed tokens, password-verified email change and cookie flags ([8975fda](https://github.com/1arley/animesice-back/commit/8975fdac431a1639840ead71d467aeaa691d2f11))
* log uncaught exceptions on http filter ([2cbcb15](https://github.com/1arley/animesice-back/commit/2cbcb1511116129ce8590d2c16a586d4e3be90cf))
* strip query strings from logs to avoid leaking tokens ([2e7f879](https://github.com/1arley/animesice-back/commit/2e7f879209066ec4047e9794b0c9431cb70a207e))
* **test:** e2e auth com mock de mail e fluxo de registro atualizado ([2fc4e93](https://github.com/1arley/animesice-back/commit/2fc4e93fb02fa0fe9de0eabba0f3863b360f7ef3))
* validate uploads by magic bytes and strip HTML from external text ([4758e28](https://github.com/1arley/animesice-back/commit/4758e28a9e02100696ef0d11e0eb2aaf8f1ac591))


### Features

* add email verification flow with Cloudflare Worker mailer ([45aa2cc](https://github.com/1arley/animesice-back/commit/45aa2cc3e4a6c2da51bb4e4a1b14b039109e4039))
* add global rate limiting with @nestjs/throttler ([a60678d](https://github.com/1arley/animesice-back/commit/a60678d7a93c9ec2489d12472ebb50c640e2c2d8))
* add password reset flow and harden scrape extraction ([3f8d54c](https://github.com/1arley/animesice-back/commit/3f8d54c33abf9b129c8b26077506f5f753dfed25))
* animefire catalog seed with anilist enrichment ([599ba02](https://github.com/1arley/animesice-back/commit/599ba02f1dbf94d96cea21c4e8012925f8a86fbd))
* **anime:** modelo enriquecido, schedule e filtros (anilist) ([9b81083](https://github.com/1arley/animesice-back/commit/9b8108350a105c8ea7f6e7de020914dbc08003a8))
* **auth:** login de contas não verificadas + VerifiedGuard p/ ações interativas ([a7a8170](https://github.com/1arley/animesice-back/commit/a7a81701fb29147c0f3662fdfcacc67ab25fa859))
* **comment:** likes, edição e status de comentários ([1c591b0](https://github.com/1arley/animesice-back/commit/1c591b0391226defa6e53f3bc2940de6d0fd37cb))
* **community:** pedidos de animes e feedback do site ([faef915](https://github.com/1arley/animesice-back/commit/faef915c7274223a16042f32e8771ef23c080f7c))
* cookie-based auth and account settings ([12a55d5](https://github.com/1arley/animesice-back/commit/12a55d55e8176253ed82f2627631a6c6ca5bc250))
* **embed:** proxy outbound e scraping com xvfb ([35530b5](https://github.com/1arley/animesice-back/commit/35530b5a766a9ce06eb720672ae4be51dc4b9abd))
* **favorite:** favoritos do usuário ([3ce7027](https://github.com/1arley/animesice-back/commit/3ce70278d2f934f59553c1e65d701873a88e29ec))
* harden media/embed proxy against SSRF and XSS ([6ecca34](https://github.com/1arley/animesice-back/commit/6ecca3457cf52ae79ed775fdc9778ff210436b19))
* **mail:** add CF Access service token headers to mail service ([12a5212](https://github.com/1arley/animesice-back/commit/12a5212243c78cabfad957c0affccada23074869))
* **mail:** resend API no lugar do Cloudflare Worker ([58203fe](https://github.com/1arley/animesice-back/commit/58203fe103f7b151b81ae45086f1803ba1bbf4e4))
* **moderation:** pipeline de moderação social ([8d5e39b](https://github.com/1arley/animesice-back/commit/8d5e39bf62822c2b96ad94520aff30851f39b046))
* multi-source scraping and media proxy with anti-hotlinking ([dd38757](https://github.com/1arley/animesice-back/commit/dd38757e2bf55259d56fb56392ef794c9685b4b7))
* **notification:** notificações e preferências ([4f344ff](https://github.com/1arley/animesice-back/commit/4f344ff042e2be71aaf05e161c6ecaa88a91dd4f))
* paginate comments with XSS sanitization and reply caps ([b576aed](https://github.com/1arley/animesice-back/commit/b576aedcc4d3384eb54f1bd03176d35604ca0f00))
* permitir usuarios deslogados assistirem videos (remover JwtAuthGuard de /embed/proxy e /embed/media) ([f3e4d07](https://github.com/1arley/animesice-back/commit/f3e4d07fe5b269b378b8bda0196aef5f391e140d))
* public stream source with re-extraction on cdn 403 ([31365e1](https://github.com/1arley/animesice-back/commit/31365e1a007fd1b5054e4635355f2599f21b34e6))
* **rating:** avaliações de animes ([1f3293a](https://github.com/1arley/animesice-back/commit/1f3293a986cfb724f6e44f71d7c8aef71dfc10ee))
* **recommendation:** recomendações por gêneros assistidos ([0dc7492](https://github.com/1arley/animesice-back/commit/0dc74923ca27cd47a38a8dde0456e57b6e6f69e3))
* role enum with indexes and admin-only user listing ([9c0cdde](https://github.com/1arley/animesice-back/commit/9c0cddeff9b676d5778abfc60573de337cbe7111))
* **room:** salas de watch party (websocket) ([0f3e612](https://github.com/1arley/animesice-back/commit/0f3e612e3ad506b07c3dcda0c89e03d29b1c3a74))
* **user-anime-list:** watchlist do usuário ([4ef12df](https://github.com/1arley/animesice-back/commit/4ef12df5c9c65b82048f18348c943c6839a1367a))
* **user:** perfil público e metadados (avatar/bio) ([4c5849f](https://github.com/1arley/animesice-back/commit/4c5849fcbec9d6222b737d82ee492c4034af53f1))
* **watch-history:** histórico e progresso de visualização ([b471d7e](https://github.com/1arley/animesice-back/commit/b471d7e5911ee1be8badecf352b852e64339869f))
