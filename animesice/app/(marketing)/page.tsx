import type { Metadata } from "next";
import Link from "next/link";
import { Wordmark } from "@/components/common/Wordmark";
import { serverFetchJson } from "@/lib/api-server";
import { safeImageSrc, upgradeImageUrl } from "@/lib/url";
import type { Anime } from "@/types";
import { Portal } from "./Portal";
import { SectionLink } from "./SectionLink";
import { Showcase } from "./Showcase";
import s from "./page.module.css";

const title = "AnimesIce — Descubra e assista a animes online";
const description =
  "Encontre animes dublados e legendados, explore os mais bem avaliados pela comunidade e acompanhe a programação semanal.";
const images = ["/portal/og.webp"];

export const metadata: Metadata = {
  title: { absolute: title },
  description,
  openGraph: {
    title,
    description,
    images,
    type: "website",
    locale: "pt_BR",
    siteName: "AnimesIce",
    url: "/",
  },
  twitter: { title, description, images, card: "summary_large_image" },
};

const paths = [
  ["Gêneros", "Explore o catálogo por gênero", "/generos"],
  ["Lançamentos", "As séries em exibição", "/lancamentos"],
  ["Top animes", "Os mais bem avaliados pela comunidade", "/top"],
  ["Calendário", "A programação de episódios da semana", "/calendario"],
  ["Biblioteca", "Seus favoritos, listas e histórico", "/biblioteca"],
];

function Arrow() {
  return (
    <svg
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      aria-hidden="true"
    >
      <path d="M5 19 19 5M5 5h14v14" />
    </svg>
  );
}

export default async function DiscoverPage() {
  const trending = await serverFetchJson<Anime[]>("/anime/trending?limit=12", {
    cache: "force-cache",
    next: { revalidate: 300, tags: ["animes"] },
  });
  const picks = (trending ?? []).flatMap(({ title, slug, coverImage }) => {
    const src = safeImageSrc(coverImage, slug);
    return src && slug && title ? [{ title, slug, src, desktopSrc: upgradeImageUrl(src) }] : [];
  });

  return (
    <div className={s.page}>
      <SectionLink href="#conteudo" className={s.skip}>
        Pular para o conteúdo
      </SectionLink>
      <header className={s.header}>
        <Wordmark className={s.logo} />
        <nav aria-label="Principal">
          <Link href="/animes">Catálogo</Link>
          <Link href="/lancamentos">Lançamentos</Link>
          <Link href="/calendario">Calendário</Link>
        </nav>
        <Link className={s.login} href="/entrar">
          Entrar <Arrow />
        </Link>
      </header>
      <main id="conteudo" tabIndex={-1}>
        <Portal />
        <section className={s.discover} id="descobrir" tabIndex={-1} aria-labelledby="busca">
          <p className={s.chapter}>
            <span aria-hidden="true" lang="ja">
              発見
            </span>{" "}
            Descobrir
          </p>
          <h2 id="busca">O que assistir hoje?</h2>
          <form action="/buscar" role="search">
            <input
              type="search"
              name="q"
              aria-label="Buscar anime por título"
              placeholder="Buscar anime por título"
              required
            />
            <button aria-label="Buscar">
              <svg
                width="22"
                height="22"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                aria-hidden="true"
              >
                <circle cx="10" cy="10" r="7" />
                <path d="m15 15 6 6" />
              </svg>
            </button>
          </form>
          {picks.length > 1 && <Showcase picks={picks} />}
        </section>
        <section className={s.directory} aria-labelledby="explorar">
          <div className={s.index}>
            <h2 id="explorar" className={s.chapter}>
              <span aria-hidden="true" lang="ja">
                探索
              </span>{" "}
              Explorar
            </h2>
            {paths.map(([name, detail, href], index) => (
              <Link href={href} key={href} className={s.path}>
                <span aria-hidden="true">0{index + 1}</span>
                <h3>{name}</h3>
                <p>{detail}</p>
                <Arrow />
              </Link>
            ))}
          </div>
          <div className={s.finish}>
            <h2>Hora do play.</h2>
            <Link href="/animes" className={s.primary}>
              Ver todos os animes <Arrow />
            </Link>
          </div>
        </section>
      </main>
      <footer className={s.footer}>
        <Wordmark className={s.logo} />
        <Link href="/sobre">Sobre</Link>
        <Link href="/privacidade">Privacidade</Link>
        <Link href="/cadastro">
          Criar conta <Arrow />
        </Link>
      </footer>
    </div>
  );
}
