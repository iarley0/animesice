"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "@/runtime/link";
import { usePathname, useRouter, useSearchParams } from "@/runtime/navigation";
import { request, type DonationCheckoutResponse, type DonationOverviewData, type DonationStatus } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { DonationTabs } from "@/features/donations/DonationTabs";
import { DonationFeedList, DonationLeaderboardList, SupporterVipBadge } from "@/features/donations/DonationLists";
import { DonationFormCard } from "@/features/donations/DonationFormCard";
import { DonationSuccessModal } from "@/features/donations/DonationSuccessModal";
import { useDonationTransaction } from "@/features/donations/useDonationTransaction";
import { formatBrlCents } from "@/features/donations/logic";
import { useSupporterVip } from "@/features/donations/useSupporterVip";

const statusLabels: Record<DonationStatus, string> = {
  PENDING: "Aguardando pagamento",
  PAID: "Pagamento confirmado",
  EXPIRED: "PIX expirado",
  CANCELLED: "Cancelado",
  REVERSED: "Estornado",
};

export default function DonationsPage() {
  const { user, loading: authLoading, refreshUser } = useAuth();
  const userId = user?.id;
  const search = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const txId = search.get("tx");
  const [overview, setOverview] = useState<DonationOverviewData | null>(null);
  const [overviewLoading, setOverviewLoading] = useState(true);
  const [overviewError, setOverviewError] = useState("");
  const [copied, setCopied] = useState("");
  const [selectedAmountBrl, setSelectedAmountBrl] = useState<number | null>(null);

  const refreshOverview = useCallback(async () => {
    const result = await request<DonationOverviewData>("/donations/overview");
    setOverview(result);
    setOverviewError("");
    setOverviewLoading(false);
    return result;
  }, []);

  const loadOverview = useCallback(async () => {
    setOverviewLoading(true);
    setOverviewError("");
    try {
      await refreshOverview();
    } catch {
      setOverviewError("Não foi possível carregar os dados de doações.");
      setOverviewLoading(false);
    }
  }, [refreshOverview]);

  useEffect(() => { void loadOverview(); }, [loadOverview]);

  const transaction = useDonationTransaction({
    txId,
    userId,
    refreshOverview,
    refreshUser,
  });
  const tx = transaction.tx;
  const { vipActive } = useSupporterVip();
  const currentPath = `${pathname}${txId ? `?tx=${encodeURIComponent(txId)}` : ""}`;

  async function copyCheckoutLink(url: string) {
    try {
      await navigator.clipboard.writeText(url);
      setCopied("Link copiado!");
    } catch {
      setCopied("Não foi possível copiar o link. Abra o pagamento pelo botão acima.");
    }
  }

  const leaderboardTabs = overview ? [
    { label: "Semana", content: <DonationLeaderboardList entries={overview.leaderboards.week} /> },
    { label: "Mês", content: <DonationLeaderboardList entries={overview.leaderboards.month} /> },
    { label: "Ano", content: <DonationLeaderboardList entries={overview.leaderboards.year} /> },
  ] : [];

  return (
    <div className="mx-auto max-w-6xl px-4 py-12 text-snow sm:px-6">
      <DonationSuccessModal open={transaction.successOpen} onClose={() => transaction.setSuccessOpen(false)} transaction={tx} />
      <header className="mb-10 max-w-3xl">
        <span className="font-mono text-xs uppercase tracking-[.2em] text-signal">Apoie o projeto</span>
        <h1 className="mt-3 font-display text-5xl uppercase sm:text-7xl">Apoie o AnimesIce</h1>
        <p className="mt-4 max-w-2xl text-mist">Sua contribuição ajuda a manter o projeto vivo e libera o selo <SupporterVipBadge /> para celebrar quem caminha com a comunidade.</p>
        <div className="mt-6 flex flex-wrap gap-2">{["Pagamento instantâneo via PIX", "Confirmação em tempo real", "VIP automático"].map((item) => <span key={item} className="rounded-full border border-hairline px-4 py-2 text-sm text-mist">{item}</span>)}</div>
      </header>
      {!authLoading && vipActive && user?.supporterVipUntil && <p className="mb-6 border border-signal/40 bg-signal/10 p-4">Seu Apoiador VIP está ativo até {new Date(user.supporterVipUntil).toLocaleDateString("pt-BR")}.</p>}
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4 border border-ice/30 bg-ice/5 p-5">
        <div>
          <p className="font-mono text-xs uppercase text-ice">AnimeSice VIP</p>
          <p className="mt-1 text-sm text-mist">Quer assinatura com zero anúncios, badge exclusivo e cargo automático no Discord?</p>
        </div>
        <Link href="/vip" className="inline-flex min-h-11 items-center border border-ice px-5 font-mono text-xs uppercase text-ice hover:bg-ice/10">Conhecer VIP Básico</Link>
      </div>
      {overview?.config && <div className="mb-8 flex flex-wrap items-center justify-between gap-4 border border-hairline bg-panel p-5"><div><p className="font-mono text-xs uppercase text-mist">Sugestão de valor</p><strong className="font-display text-3xl text-signal">{formatBrlCents(overview.config.featuredAmountCents)}</strong></div><button className="min-h-11 border border-signal px-5 text-signal disabled:opacity-50" disabled={!userId || !overview.config.livePixAvailable || transaction.loadingTx || tx?.status === "PENDING"} onClick={() => { setSelectedAmountBrl(overview.config.featuredAmountCents / 100); document.getElementById("donation-value")?.focus(); }}>Escolher valor</button></div>}
      <div className="grid min-w-0 gap-8 lg:grid-cols-12">
        <section className="min-w-0 space-y-4 lg:col-span-7">
          <DonationFormCard overview={overview} overviewLoading={overviewLoading} overviewError={overviewError} onRetry={() => void loadOverview()} userId={userId} currentPath={currentPath} activeTxId={txId} pendingTransaction={tx?.status === "PENDING"} resolvingTransaction={transaction.loadingTx || Boolean(txId && userId && transaction.errorKind === "transient")} selectedAmountBrl={selectedAmountBrl} onSelectedAmountChange={setSelectedAmountBrl} onStartNewDonation={transaction.clearTransaction} onTransaction={(checkout, ownerId) => { if (user?.id !== ownerId) return false; transaction.adoptTransaction(checkout, ownerId); return true; }} />
          {tx && userId && <article className={`min-w-0 break-words border bg-panel p-5 ${tx.status === "REVERSED" ? "border-red-400/70" : "border-ice/40"}`}>
            <h2 className="break-words font-display text-2xl">Doação {formatBrlCents(tx.amountCents)}</h2>
            <p aria-live="polite" className={`mt-2 ${tx.status === "REVERSED" ? "text-red-300" : "text-ice"}`}>{statusLabels[tx.status]}</p>
            {tx.status === "PENDING" && <div className="mt-4 space-y-3">{tx.checkoutUrl ? <><a className="inline-flex min-h-11 items-center bg-signal px-4 text-ink" href={tx.checkoutUrl} target="_blank" rel="noopener noreferrer">Abrir pagamento PIX</a><button className="ml-3 min-h-11 border border-mist/30 px-3" onClick={() => void copyCheckoutLink(tx.checkoutUrl!)}>Copiar link do checkout</button></> : <><p>O link PIX ainda não está disponível.</p><button className="min-h-11 border border-mist/30 px-4" onClick={() => void transaction.refreshNow()}>Atualizar status</button></>}<p>Conclua o pagamento ou use a ação de iniciar nova doação acima.</p></div>}
            {tx.status === "PAID" && <p className="mt-3">Obrigado por apoiar! Seu VIP está ativo.</p>}
          </article>}
          {transaction.error && <div role="alert" className="space-y-2 break-words text-signal"><p>{transaction.error}</p>{transaction.error.includes("sessão") && <a className="inline-flex min-h-11 items-center underline" href={`/entrar?next=${encodeURIComponent(currentPath)}`}>Entrar novamente</a>}{transaction.error.includes("encontrada") && <button className="min-h-11 underline" onClick={() => router.replace("/doacoes")}>Iniciar nova doação</button>}</div>}
          {transaction.errorKind === "transient" && <div role="status" className="flex flex-wrap items-center gap-3"><p>Não foi possível verificar o pagamento agora. Sua cobrança permanece pendente.</p><button className="min-h-11 border border-mist/30 px-4" onClick={() => void transaction.refreshNow()}>Verificar agora</button></div>}
          {copied && <p role="status" aria-live="polite">{copied}</p>}
        </section>
        <aside className="min-w-0 border border-hairline bg-panel p-6 lg:col-span-5"><h2 className="mb-4 font-display text-3xl uppercase">Últimas doações</h2><DonationFeedList entries={overview?.latest ?? []} /></aside>
      </div>
      <section className="mt-12 border-t border-hairline pt-8"><h2 className="mb-5 font-display text-4xl uppercase">Top doadores</h2>{overview && <DonationTabs label="Período do ranking" tabs={leaderboardTabs} />}</section>
    </div>
  );
}
