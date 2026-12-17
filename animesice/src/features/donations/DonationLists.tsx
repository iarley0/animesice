import Link from "@/runtime/link";
import { Avatar } from "@/components/common/Avatar";
import type { PublicDonationItem, PublicLeaderboardEntry } from "@/lib/api";
import { formatBrlCents } from "./logic";

export function SupporterVipBadge() {
  return (
    <span className="inline-flex rounded-full border border-signal/40 bg-signal/10 px-2 py-1 font-mono text-[10px] uppercase tracking-wider text-signal">
      Apoiador VIP
    </span>
  );
}

function LeaderboardCard({ entry, place, className = "" }: { entry: PublicLeaderboardEntry; place: number; className?: string }) {
  const colors = ["border-amber-300/60 bg-amber-300/10", "border-slate-300/50 bg-slate-300/10", "border-orange-500/50 bg-orange-500/10"];
  return (
    <li className={`${className} min-w-0 break-words rounded border p-4 motion-safe:transition-transform motion-safe:hover:-translate-y-1 ${colors[place - 1]}`}>
      <p className="font-mono text-xs uppercase text-mist">{place === 1 ? "🥇 1º lugar" : place === 2 ? "🥈 2º lugar" : "🥉 3º lugar"}</p>
      <div className="mt-3 flex min-w-0 items-center gap-3">
        <Avatar src={entry.avatar} name={entry.displayName} size={40} />
        <div className="min-w-0 flex-1 break-words">
          {entry.userName ? <Link className="break-words font-medium hover:text-ice" href={`/usuarios/${entry.userName}`}>{entry.displayName}</Link> : <span>{entry.displayName}</span>}
          {entry.isVip && <span className="ml-2"><SupporterVipBadge /></span>}
          <p className="break-words text-xs text-mist">{entry.donationCount} {entry.donationCount === 1 ? "doação" : "doações"}</p>
        </div>
        <strong className="min-w-0 break-words text-right font-mono text-sm text-ice">{formatBrlCents(entry.totalAmountCents)}</strong>
      </div>
      {entry.latestMessage && <p className="mt-3 break-words text-sm text-mist">“{entry.latestMessage}”</p>}
    </li>
  );
}

export function DonationLeaderboardList({ entries, variant = "page" }: { entries: PublicLeaderboardEntry[]; variant?: "page" | "compact" }) {
  if (!entries.length) return <p className="text-sm text-mist">Ainda não há doações neste período.</p>;
  const podium = entries.slice(0, 3);
  const podiumOrder = variant === "page" && podium.length === 3 ? [podium[1], podium[0], podium[2]] : podium;
  return (
    <div className="space-y-4">
      <ol className={`grid min-w-0 gap-3 ${variant === "compact" ? "grid-cols-1" : "md:grid-cols-3"}`}>
        {podiumOrder.map((entry) => <LeaderboardCard key={entry.rank} entry={entry} place={entry.rank} className={variant === "compact" ? "" : entry.rank === 1 ? "order-1 md:order-2" : entry.rank === 2 ? "order-2 md:order-1" : "order-3 md:order-3"} />)}
      </ol>
      {entries.length > 3 && (
        <ol start={4} className="space-y-2">
          {entries.slice(3, 10).map((entry) => (
            <li key={entry.rank} className="flex min-w-0 items-center gap-3 break-words rounded border border-hairline bg-panel p-3">
              <span className="w-8 shrink-0 text-center font-mono">#{entry.rank}</span>
              <Avatar src={entry.avatar} name={entry.displayName} size={36} />
              <div className="min-w-0 flex-1 break-words">
                {entry.userName ? <Link href={`/usuarios/${entry.userName}`} className="break-words hover:text-ice">{entry.displayName}</Link> : entry.displayName}
                {entry.isVip && <span className="ml-2"><SupporterVipBadge /></span>}
                {entry.latestMessage && <p className="break-words text-xs text-mist">“{entry.latestMessage}”</p>}
              </div>
              <strong className="min-w-0 break-words text-right font-mono text-sm text-ice">{formatBrlCents(entry.totalAmountCents)}</strong>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

export function DonationFeedList({ entries }: { entries: PublicDonationItem[] }) {
  if (!entries.length) return <p className="rounded border border-hairline bg-panel p-6 text-sm text-mist">As novas contribuições aparecerão aqui. Cada gesto ajuda o AnimeSice a seguir no ar.</p>;
  return (
    <ul className="space-y-3">
      {entries.map((item) => (
        <li key={item.id} className="flex min-w-0 gap-3 border-b border-hairline py-3">
          <Avatar src={item.avatar} name={item.initial} size={36} />
          <div className="min-w-0 flex-1 break-words">
            <p className="break-words text-sm">{item.userName ? <Link href={`/usuarios/${item.userName}`} className="hover:text-ice">{item.displayName}</Link> : item.displayName} {item.isVip && <SupporterVipBadge />}</p>
            {item.message && <p className="mt-1 break-words text-sm text-mist">{item.message}</p>}
            <time className="text-xs text-mist">{item.timeLabel}</time>
          </div>
          <strong className="min-w-0 break-words text-right font-mono text-sm text-ice">{formatBrlCents(item.amountCents)}</strong>
        </li>
      ))}
    </ul>
  );
}
