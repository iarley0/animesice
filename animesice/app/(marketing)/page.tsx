import Link from "next/link";
import type { Metadata } from "next";
import { Wordmark } from "@/components/common/Wordmark";
import { DISCORD_INVITE_URL } from "@/components/common/DiscordIcon";
import { CollectionPreview } from "./CollectionPreview";
import { SeasonPreview } from "./SeasonPreview";
import "./landing.css";
import { TrendingHeroSection } from "@/components/home/HomeSections";

const emptyHighlights = (
  <div className="landing-showcase__empty">
    <p className="landing-showcase__empty-title">Novos destaques em breve.</p>
    <p>Enquanto isso, explore o catálogo ou veja a programação.</p>
    <div className="landing-showcase__empty-links">
      <Link href="/animes">Abrir catálogo <Arrow /></Link>
      <Link href="/calendario">Ver calendário <Arrow /></Link>
    </div>
  </div>
);
const unavailableHighlights = (
  <div className="landing-showcase__empty" role="status">
    <p className="landing-showcase__empty-title">Os destaques estão indisponíveis agora.</p>
    <p>Tente novamente mais tarde ou siga por outro caminho.</p>
    <div className="landing-showcase__empty-links">
      <Link href="/animes">Abrir catálogo <Arrow /></Link>
      <Link href="/calendario">Ver calendário <Arrow /></Link>
    </div>
  </div>
);

export const revalidate = 60;

function Arrow({ down = false }: { down?: boolean }) {
  return (
    <svg className="landing-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
      <path d={down ? "M12 4v16m-7-7 7 7 7-7" : "M5 19 19 5M5 5h14v14"} />
    </svg>
  );
}

function WatchActions() {
  return (
    <div className="landing-actions">
      <Link className="landing-button" href="/animes">
        <span className="landing-play" aria-hidden="true" />
        Explorar animes
      </Link>
      <Link className="landing-text-link" href="/calendario">
        <svg className="landing-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
          <rect x="3" y="5" width="18" height="16" rx="2" />
          <path d="M7 2v6m10-6v6M3 11h18m-14 5h3m4 0h3" />
        </svg>
        Calendário
      </Link>
    </div>
  );
}

const description =
  "Descubra animes, acompanhe episódios, colecione cartas e converse com quem compartilha a mesma paixão. Entre no universo AnimesIce.";

export const metadata: Metadata = {
  title: "AnimesIce — Descubra, assista e colecione",
  description,
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    locale: "pt_BR",
    url: "/",
    siteName: "AnimesIce",
    title: "AnimesIce — Descubra, assista e colecione",
    description,
  },
  twitter: {
    card: "summary_large_image",
    title: "AnimesIce — Descubra, assista e colecione",
    description,
  },
};

export default function LandingPage() {
  return (
    <div className="ice-landing">
      <a className="landing-skip" href="#landing-content">
        Pular para conteúdo
      </a>

      <header className="landing-header">
        <div className="landing-header__inner">
          <Wordmark className="text-xl" />
          <nav aria-label="Navegação principal" className="landing-nav">
            <Link href="/calendario">Calendário</Link>
            <Link href="/lancamentos">Lançamentos</Link>
          </nav>
          <Link className="landing-header__cta" href="/animes">
            <span className="landing-header__cta-full">Explorar animes</span>
            <span className="landing-header__cta-short">Catálogo</span>
            <Arrow />
          </Link>
        </div>
      </header>

      <main id="landing-content" tabIndex={-1}>
        <section className="landing-hero" aria-labelledby="landing-title">
          <div className="landing-cover">
            <div className="landing-station" aria-hidden="true" />
            <div className="landing-hero__inner landing-wrap">
              <div className="landing-hero__copy">
                <h1 id="landing-title">
                  <span className="landing-title-line">O que assistir</span>{" "}
                  <span className="landing-title-line">hoje?</span>
                </h1>
                <p className="landing-hero__summary">
                  Escolha um anime no catálogo ou confira o dia do próximo episódio.
                </p>
                <WatchActions />
              </div>
            </div>
          </div>
          <nav
            className="landing-index landing-wrap"
            aria-label="Atalhos da landing"
          >
            <a href="#experiencia">
              Descobrir destaques <Arrow down />
            </a>
            <a href="#colecionaveis">
              Colecionar <Arrow down />
            </a>
            <a href="#comunidade">
              Comunidade <Arrow down />
            </a>
          </nav>
        </section>

        <section
          id="experiencia"
          className="landing-section landing-wrap landing-watch"
          aria-labelledby="experience-title"
        >
          <div className="landing-section__heading">
            <h2 id="experience-title">Animes em destaque</h2>
            <p>
              Escolha um título para assistir legendado ou dublado. O AnimesIce reúne vídeos incorporados de fontes
              externas não afiliadas.
            </p>
          </div>
          <div className="landing-showcase">
            <TrendingHeroSection
              belowFold
              emptyState={{
                unavailable: unavailableHighlights,
                empty: emptyHighlights,
              }}
            />
          </div>
          <nav
            className="landing-feature-line"
            aria-label="Explorar o catálogo"
          >
            <Link href="/animes">
              Catálogo completo <Arrow />
            </Link>
            <Link href="/lancamentos">
              Últimos episódios <Arrow />
            </Link>
            <Link href="/calendario">
              Calendário <Arrow />
            </Link>
            <Link href="/biblioteca">
              Sua biblioteca <Arrow />
            </Link>
          </nav>
          <SeasonPreview />
        </section>

        <section
          id="colecionaveis"
          className="landing-collection"
          aria-labelledby="collection-title"
        >
          <div className="landing-collection__inner landing-wrap">
            <div className="landing-collection__copy">
              <h2 id="collection-title">Sua coleção de cartas</h2>
              <p>
                Da comum à mítica, cada carta tem sua raridade. Experimente os
                acabamentos de Aeliana e veja como a mesma arte muda com a luz.
              </p>
              <ul className="landing-collection__list">
                <li>
                  Cartas e acabamentos colecionáveis
                </li>
                <li>
                  Fragmentos, forja e aprimoramentos
                </li>
                <li>
                  Recompensas e recursos para evoluir
                </li>
              </ul>
              <div className="landing-actions">
                <Link className="landing-button" href="/gacha">
                  Entrar no gacha <Arrow />
                </Link>
                <Link className="landing-text-link" href="/gacha/cartas">
                  Ver coleção de cartas <Arrow />
                </Link>
              </div>
            </div>

            <CollectionPreview />
          </div>
        </section>

        <section
          id="comunidade"
          className="landing-section landing-wrap landing-community"
          aria-labelledby="community-title"
        >
          <div className="landing-community__intro">
            <h2 id="community-title">
              Depois dos créditos
            </h2>
            <p>
              Encontre pessoas com os mesmos interesses, comente o que está
              assistindo e ajude a escolher o que vem a seguir.
            </p>
          </div>
          <div className="landing-community__links">
            <Link href="/comunidade/feed" className="landing-community__link">
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
                <path d="M3 4h18v13H9l-6 4z M7 9h10M7 13h6" />
              </svg>
              <span>
                <strong>Feed da comunidade</strong>
                <small>Atividades, conversas e comentários</small>
              </span>
              <Arrow />
            </Link>
            <Link
              href="/comunidade/usuarios"
              className="landing-community__link"
            >
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
                <path d="M14 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0M2 21a8 7 0 0 1 16 0M17 5q6 3 0 6m1 3q4 1 4 7" />
              </svg>
              <span>
                <strong>Perfis para conhecer</strong>
                <small>Siga quem acompanha os mesmos animes</small>
              </span>
              <Arrow />
            </Link>
            <Link
              href="/comunidade/pedidos"
              className="landing-community__link"
            >
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
                <path d="M14 5l5 5M3 21l5-1L21 7l-5-5L3 15z" />
              </svg>
              <span>
                <strong>Pedidos & sugestões</strong>
                <small>Compartilhe o que gostaria de ver</small>
              </span>
              <Arrow />
            </Link>
            <a
              className="landing-community__discord"
              href={DISCORD_INVITE_URL}
              target="_blank"
              rel="noopener noreferrer"
            >
              Conversar no Discord <Arrow />
              <span className="sr-only"> (abre em uma nova aba)</span>
            </a>
          </div>
        </section>

        <section
          className="landing-finale"
          aria-labelledby="finale-title"
        >
          <h2 id="finale-title">Qual vai ser o próximo?</h2>
          <WatchActions />
        </section>
      </main>

      <footer className="landing-footer landing-wrap">
        <div className="landing-footer__signature" aria-hidden="true">AnimesIce</div>
        <Wordmark className="text-lg" />
        <p>Um lugar para assistir, colecionar e compartilhar anime.</p>
        <nav aria-label="Links institucionais">
          <Link href="/sobre">Sobre</Link>
          <Link href="/privacidade">Privacidade</Link>
          <Link href="/dmca">DMCA</Link>
        </nav>
        <span>© {new Date().getFullYear()} AnimesIce</span>
      </footer>
    </div>
  );
}
