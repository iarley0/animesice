"use client";

import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from "react";
import Link from "@/runtime/link";
import { updateQuery, useRouter } from "@/runtime/navigation";
import { ApiError, request, type DonationCheckoutResponse, type DonationOverviewData } from "@/lib/api";
import { formatBrlCents, validateDonationMessage } from "./logic";

export function DonationFormCard({
  overview,
  overviewLoading,
  overviewError,
  onRetry,
  userId,
  currentPath,
  activeTxId,
  pendingTransaction,
  resolvingTransaction,
  selectedAmountBrl,
  onSelectedAmountChange,
  onTransaction,
  onStartNewDonation,
}: {
  overview: DonationOverviewData | null;
  overviewLoading: boolean;
  overviewError: string;
  onRetry: () => void;
  userId: string | undefined;
  currentPath: string;
  activeTxId: string | null;
  pendingTransaction: boolean;
  resolvingTransaction: boolean;
  selectedAmountBrl: number | null;
  onSelectedAmountChange: (amount: number | null) => void;
  onTransaction: (transaction: DonationCheckoutResponse, ownerId: string) => boolean;
  onStartNewDonation: () => void;
}) {
  const router = useRouter();
  const [amount, setAmount] = useState(2000);
  const [message, setMessage] = useState("");
  const [anonymous, setAnonymous] = useState(false);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const idempotencyRef = useRef<{ fingerprint: string; key: string } | null>(null);
  const userIdRef = useRef(userId);
  const submitGenRef = useRef(0);
  const mountedRef = useRef(true);
  const config = overview?.config;

  useLayoutEffect(() => {
    if (userIdRef.current === userId) return;
    userIdRef.current = userId;
    submitGenRef.current += 1;
    idempotencyRef.current = null;
    setAmount(2000);
    setMessage("");
    setAnonymous(false);
    setError("");
    setSubmitting(false);
  }, [userId]);

  useEffect(() => {
    submitGenRef.current += 1;
    setSubmitting(false);
  }, [activeTxId]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      submitGenRef.current += 1;
    };
  }, []);

  useEffect(() => {
    if (selectedAmountBrl === null) return;
    idempotencyRef.current = null;
    setAmount(Math.round(selectedAmountBrl * 100));
    onSelectedAmountChange(null);
    document.getElementById("donation-value")?.focus();
  }, [selectedAmountBrl, onSelectedAmountChange]);

  function startNewDonation() {
    idempotencyRef.current = null;
    onStartNewDonation();
    router.replace("/doacoes");
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!config || !userId || submitting || pendingTransaction || resolvingTransaction) return;
    const currentUserId = userId;
    const gen = ++submitGenRef.current;
    const validationError = validateDonationMessage(message);
    if (validationError) {
      setError(validationError);
      return;
    }
    setError("");
    const fingerprint = JSON.stringify([amount, message, anonymous]);
    if (!idempotencyRef.current || idempotencyRef.current.fingerprint !== fingerprint) {
      idempotencyRef.current = { fingerprint, key: crypto.randomUUID() };
    }
    setSubmitting(true);
    try {
      const idempotencyKey = idempotencyRef.current.key;
      const transaction = await request<DonationCheckoutResponse>("/donations/checkout", {
        method: "POST",
        body: JSON.stringify({
          amountCents: amount,
          message: message || undefined,
          anonymous,
          idempotencyKey,
        }),
      });
      if (!mountedRef.current || submitGenRef.current !== gen || userIdRef.current !== currentUserId) return;
      if (!onTransaction(transaction, currentUserId)) return;
      idempotencyRef.current = null;
      updateQuery(`/doacoes?tx=${encodeURIComponent(transaction.id)}`, true);
    } catch (cause) {
      if (submitGenRef.current === gen) setError(cause instanceof ApiError ? cause.message : "Não foi possível gerar o PIX. Tente novamente.");
    } finally {
      if (submitGenRef.current === gen) setSubmitting(false);
    }
  }

  return (
    <section className="min-w-0 space-y-4 border border-hairline bg-panel p-5 sm:p-6">
      <h2 className="font-display text-3xl uppercase">Fazer uma doação</h2>
      {overviewLoading && <div aria-label="Carregando configuração" className="animate-pulse space-y-3" aria-busy="true"><div className="h-5 w-2/3 bg-mist/10" /><div className="h-11 w-full bg-mist/10" /><div className="h-11 w-full bg-mist/10" /></div>}
      {!overviewLoading && overviewError && <div role="alert" className="space-y-3"><p>{overviewError}</p><button className="min-h-11 border border-mist/30 px-4" onClick={onRetry}>Tentar novamente</button></div>}
      {!overviewLoading && !overviewError && config && !config.livePixAvailable && <p className="border border-signal/40 p-4 text-signal">PIX temporariamente indisponível. Você pode consultar o histórico e os rankings.</p>}
      {!overviewLoading && !overviewError && config?.livePixAvailable && !userId && <div><p>Para doar, você precisa entrar na sua conta.</p><div className="mt-4 flex gap-3"><Link className="inline-flex min-h-11 items-center border border-ice px-4" href={`/entrar?next=${encodeURIComponent(currentPath)}`}>Entrar</Link><Link className="inline-flex min-h-11 items-center border border-mist/30 px-4" href="/cadastro">Criar conta</Link></div></div>}
      {!overviewLoading && !overviewError && config?.livePixAvailable && userId && pendingTransaction && <div className="space-y-3 border border-ice/50 p-4"><p>Você já tem um PIX pendente. Conclua o pagamento ou escolha iniciar outra doação.</p><button type="button" className="min-h-11 border border-mist/30 px-4" onClick={startNewDonation}>Iniciar nova doação</button></div>}
      {!overviewLoading && !overviewError && config?.livePixAvailable && userId && resolvingTransaction && <p role="status" className="border border-ice/30 p-4">Verificando cobrança PIX...</p>}
      {!overviewLoading && !overviewError && config?.livePixAvailable && userId && !pendingTransaction && !resolvingTransaction && <>
        <p className="text-sm text-mist">Cada doação confirmada concede {config.vipDays} dias cumulativos de VIP, oculta anúncios e ativa seu selo.</p>
        <form onSubmit={(event) => void submit(event)} className="space-y-4">
          <div className="flex flex-wrap gap-2">{config.suggestedAmountsCents.map((value) => <button key={value} type="button" className={`min-h-11 border px-4 ${amount === value ? "border-signal text-signal" : "border-mist/30 text-mist"}`} onClick={() => { idempotencyRef.current = null; setAmount(value); }}>{formatBrlCents(value)}</button>)}</div>
          <label className="block text-sm">Valor em reais<input id="donation-value" className="mt-2 block min-h-11 w-full border border-mist/30 bg-ink px-3 focus:border-ice" type="number" min={config.minAmountCents / 100} max={config.maxAmountCents / 100} step="0.01" value={amount / 100} onChange={(event) => { idempotencyRef.current = null; setAmount(Math.round(Number(event.target.value) * 100)); }} /></label>
          <label className="block text-sm">Mensagem pública (opcional)<textarea className="mt-2 block min-h-24 w-full border border-mist/30 bg-ink p-3 focus:border-ice" maxLength={60} value={message} onChange={(event) => { idempotencyRef.current = null; setMessage(event.target.value); }} /><span className="text-xs text-mist" aria-live="polite">{message.length}/60 · Sem HTML ou links</span></label>
          <label className="flex min-h-11 items-center gap-3"><input type="checkbox" checked={anonymous} onChange={(event) => { idempotencyRef.current = null; setAnonymous(event.target.checked); }} />Manter meu nome oculto (aparecer como Anônimo)</label>
          {error && <p role="alert" className="break-words text-signal">{error}</p>}
          <button className="min-h-11 w-full bg-signal px-5 font-mono uppercase text-ink disabled:opacity-50" disabled={submitting || amount < config.minAmountCents || amount > config.maxAmountCents}>{submitting ? "Gerando PIX…" : "Gerar PIX"}</button>
        </form>
      </>}
    </section>
  );
}
