import Image from "next/image";
import Link from "next/link";
import { getCalendar } from "@/lib/calendar";
import { safeImageSrc } from "@/lib/url";

const seasons: Record<string, string> = {
  WINTER: "Inverno",
  SPRING: "Primavera",
  SUMMER: "Verão",
  FALL: "Outono",
};

export async function SeasonPreview() {
  const calendar = await getCalendar();
  const days = calendar?.byDay?.flatMap(({ day, label, animes }) => {
    const anime = animes.find((item) => item.title && safeImageSrc(item.coverImage));
    const cover = safeImageSrc(anime?.coverImage);
    return anime && cover ? [{ day, label, title: anime.title, cover }] : [];
  });
  if (!calendar || !days || days.length < 2) return null;

  return (
    <section className="landing-season" aria-labelledby="season-title">
      <div className="landing-season__art" aria-hidden="true">
        {days.slice(3, 5).map(({ day, cover }) => (
          <Image key={day} data-inteiro="" src={cover} alt="" width={240} height={360} />
        ))}
      </div>
      <div>
        <p>{seasons[calendar.season] ?? calendar.season} {calendar.year} · MyAnimeList</p>
        <h2 id="season-title">Na programação</h2>
        <ul>
          {days.slice(0, 3).map(({ day, label, title, cover }) => (
            <li key={day}>
              <Image data-inteiro="" src={cover} alt="" width={240} height={360} />
              <div>
                <strong>{label}</strong>
                <span>{title}</span>
              </div>
            </li>
          ))}
        </ul>
        <Link className="landing-text-link" href="/calendario">Ver calendário completo</Link>
      </div>
    </section>
  );
}
