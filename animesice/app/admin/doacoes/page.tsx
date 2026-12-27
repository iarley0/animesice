"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { ApiError, request, type AdminDonationItem, type AdminDonationSummary, type DonationAdminConfig, type DonationStatus } from "@/lib/api";
import { formatBrlCents, formatSuggestedAmountsBrl, parseSuggestedAmountsBrl } from "@/features/donations/logic";

type ListResult = { data: AdminDonationItem[]; meta: { total: number; page: number; limit: number; totalPages: number } };
const statuses: Array<"" | DonationStatus> = ["", "PENDING", "PAID", "EXPIRED", "CANCELLED", "REVERSED"];

export default function AdminDonationsPage() {
  const [summary, setSummary] = useState<AdminDonationSummary | null>(null);
  const [draft, setDraft] = useState<DonationAdminConfig | null>(null);
  const [suggestedText, setSuggestedText] = useState("");
  const [list, setList] = useState<ListResult | null>(null);
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<"" | DonationStatus>("");
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [listLoading, setListLoading] = useState(true);
  const [moderatingId, setModeratingId] = useState<string | null>(null);
  const [savingConfig, setSavingConfig] = useState(false);
  const sequence = useRef(0);
  const listAbortRef = useRef<AbortController | null>(null);
  const draftVersionRef = useRef(0);

  const loadSummary = useCallback(async () => {
    const [result, config] = await Promise.all([
      request<AdminDonationSummary>("/donations/admin/summary"),
      request<DonationAdminConfig>("/donations/admin/config"),
    ]);
    setSummary(result);
    setDraft(config);
    setSuggestedText(formatSuggestedAmountsBrl(config.suggestedAmountsCents));
  }, []);

  useEffect(() => { void loadSummary().catch(() => setError("Não foi possível carregar o resumo e a configuração.")); }, [loadSummary]);
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search), 300);
    return () => clearTimeout(timer);
  }, [search]);

  const loadList = useCallback(async () => {
    const currentSequence = ++sequence.current;
    listAbortRef.current?.abort();
    const controller = new AbortController();
    listAbortRef.current = controller;
    setListLoading(true);
    setError("");
    const query = new URLSearchParams({ page: String(page), limit: "20", search: debouncedSearch });
    if (status) query.set("status", status);
    try {
      const result = await request<ListResult>(`/donations/admin/list?${query}`, { signal: controller.signal });
      if (currentSequence === sequence.current) setList(result);
    } catch {
      if (currentSequence === sequence.current) setError("Não foi possível carregar as transações.");
    } finally {
      if (currentSequence === sequence.current) setListLoading(false);
    }
  }, [page, status, debouncedSearch]);
  useEffect(() => { void loadList(); return () => { sequence.current += 1; }; }, [loadList]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft) return;
    const suggestedAmountsCents = parseSuggestedAmountsBrl(suggestedText);
    if (!suggestedAmountsCents) {
      setError("Informe valores válidos separados por ponto e vírgula, por exemplo: 5; 10; 20; 50.");
      return;
    }
    const versionAtSave = draftVersionRef.current;
    setSavingConfig(true);
    try {
      const saved = await request<DonationAdminConfig>("/donations/admin/config", { method: "PATCH", body: JSON.stringify({ ...draft, suggestedAmountsCents }) });
      if (draftVersionRef.current === versionAtSave) {
        setDraft(saved);
        setSuggestedText(formatSuggestedAmountsBrl(saved.suggestedAmountsCents));
      }
      setNotice("Configuração salva.");
      setError("");
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : "Não foi possível salvar a configuração.");
    } finally {
      setSavingConfig(false);
    }
  }

  async function moderate(id: string, patch: { messageHidden?: boolean; nameHidden?: boolean }) {
    sequence.current += 1;
    listAbortRef.current?.abort();
    setListLoading(false);
    setModeratingId(id);
    setError("");
    try {
      const updated = await request<AdminDonationItem>(`/donations/admin/${id}/moderation`, { method: "PATCH", body: JSON.stringify(patch) });
      sequence.current += 1;
      listAbortRef.current?.abort();
      setListLoading(false);
      setList((previous) => previous ? { ...previous, data: previous.data.map((row) => row.id === updated.id ? updated : row) } : previous);
      setNotice("Moderação atualizada.");
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : "Não foi possível atualizar a moderação.");
    } finally {
      setModeratingId(null);
    }
  }

  function updateDraft<K extends keyof DonationAdminConfig>(key: K, value: DonationAdminConfig[K]) {
    draftVersionRef.current += 1;
    setDraft((current) => current ? { ...current, [key]: value } : current);
  }

  return (
    <div className="mx-auto max-w-7xl space-y-8 px-4 py-8 text-snow">
      <header><p className="font-mono text-xs uppercase text-signal">Administração</p><h1 className="font-display text-4xl uppercase">Doações</h1></header>
      {error && <p role="alert" className="border border-signal/40 p-3 text-signal">{error}</p>}
      {summary && <><p className="border border-hairline p-4">{summary.livePixAvailable ? "LivePix configurado (env)" : "LivePix indisponível (env)"}</p><section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{[
        ["Doações confirmadas", summary.totals.confirmedCount], ["Total confirmado", formatBrlCents(summary.totals.confirmedAmountCents)], ["Hoje", formatBrlCents(summary.recentPeriod.todayAmountCents)], ["Este mês", formatBrlCents(summary.recentPeriod.monthAmountCents)], ["Pendentes", summary.totals.pendingCount], ["Doadores únicos", summary.totals.uniqueDonors], ["VIPs ativos", summary.totals.activeVipUsers],
      ].map(([label, value]) => <article key={String(label)} className="border border-hairline bg-panel p-4"><p className="text-sm text-mist">{label}</p><strong className="mt-2 block font-display text-2xl">{value}</strong></article>)}</section></>}
      {draft && <form onSubmit={(event) => void save(event)} className="space-y-4 border border-hairline bg-panel p-5"><h2 className="font-display text-2xl uppercase">Configuração</h2><p className="text-sm text-mist">O convite de apoio é exibido como um aviso discreto no canto da tela, com fechamento imediato, sem contagem regressiva e sem limite diário. Por padrão usa atraso de 12s (12000 ms) e pausa de 7 dias (10080 min) ao dispensar — ambos podem ser ajustados para valores menores ou maiores — e aparece no máximo uma vez por sessão.</p><fieldset disabled={savingConfig} className="space-y-4"><label className="flex min-h-11 items-center gap-3"><input type="checkbox" checked={draft.modalEnabled} onChange={(event) => updateDraft("modalEnabled", event.target.checked)} />Aviso discreto de apoio ativo</label><label>Valores sugeridos (R$) — separe com ponto e vírgula<input placeholder="Ex.: 5; 10; 20; 50" className="mt-1 block min-h-11 w-full border border-mist/30 bg-ink px-3 focus:border-ice" value={suggestedText} onChange={(event) => { draftVersionRef.current += 1; setSuggestedText(event.target.value); }} /></label><div className="grid gap-4 sm:grid-cols-3">{([ ["Mínimo (centavos)", "minAmountCents"], ["Máximo (centavos)", "maxAmountCents"], ["Valor destaque (centavos)", "featuredAmountCents"], ["Dias VIP", "vipDays"], ["Atraso (ms)", "modalDelayMs"], ["Fechar após (s, legado)", "modalCloseSeconds"], ["Pausa ao dispensar (min)", "snoozeMinutes"], ["Limite diário (legado)", "snoozeDailyLimit"] ] as const).map(([label, key]) => <label key={key}>{label}<input className="mt-1 block min-h-11 w-full border border-mist/30 bg-ink px-3 focus:border-ice" type="number" value={draft[key]} onChange={(event) => updateDraft(key, Number(event.target.value))} /></label>)}</div></fieldset><button disabled={savingConfig} className="min-h-11 bg-signal px-5 text-ink disabled:opacity-50">{savingConfig ? "Salvando…" : "Salvar configuração"}</button><span aria-live="polite" className="ml-3 text-sm text-mist">{notice}</span></form>}
      <section className="space-y-4"><h2 className="font-display text-2xl uppercase">Transações</h2><div className="flex flex-wrap gap-3"><label>Status <select className="min-h-11 border border-mist/30 bg-panel px-3" value={status} onChange={(event) => { setPage(1); setStatus(event.target.value as typeof status); }}>{statuses.map((value) => <option key={value} value={value}>{value || "Todos"}</option>)}</select></label><label>Busca <input className="min-h-11 border border-mist/30 bg-panel px-3" value={search} onChange={(event) => { setPage(1); setSearch(event.target.value); }} placeholder="Nome, usuário ou email" /></label></div>
        {listLoading && <p aria-live="polite">Carregando transações…</p>}
        {!listLoading && list?.data.length === 0 && <p className="border border-hairline p-5 text-mist">Nenhuma transação encontrada.</p>}
        {list && list.data.length > 0 && <div className="overflow-x-auto border border-hairline"><table className="w-full min-w-[900px] text-left text-sm"><thead className="bg-panel text-mist"><tr>{["Usuário", "Valor", "Status", "Data", "Mensagem", "Moderação"].map((heading) => <th key={heading} className="p-3">{heading}</th>)}</tr></thead><tbody>{list.data.map((item) => <tr key={item.id} className="border-t border-hairline"><td className="break-words p-3">{item.user.name || item.user.userName || item.user.email}{item.anonymous && <span className="ml-2 rounded border px-2">Anônimo (usuário)</span>}{item.nameHidden && <span className="ml-2 rounded border px-2">Nome ocultado (admin)</span>}</td><td className="p-3">{formatBrlCents(item.amountCents)}</td><td className="p-3">{item.status}</td><td className="p-3">{new Date(item.confirmedAt || item.createdAt).toLocaleString("pt-BR")}</td><td className="break-words p-3">{item.messageHidden ? <span className="rounded border px-2">Mensagem ocultada (admin)</span> : item.message || "—"}</td><td className="space-y-1 p-3"><button className="min-h-11 px-2 underline disabled:opacity-50" disabled={moderatingId === item.id} onClick={() => void moderate(item.id, { messageHidden: !item.messageHidden })}>{item.messageHidden ? "Exibir" : "Ocultar"} mensagem</button><button className="min-h-11 px-2 underline disabled:opacity-50" disabled={moderatingId === item.id} onClick={() => void moderate(item.id, { nameHidden: !item.nameHidden })}>{item.nameHidden ? "Exibir" : "Ocultar"} nome</button></td></tr>)}</tbody></table></div>}
        <div className="flex items-center gap-4"><button className="min-h-11 border border-hairline px-4 disabled:opacity-40" disabled={page <= 1} onClick={() => setPage(page - 1)}>Anterior</button><span>Página {list?.meta.page ?? page} de {list?.meta.totalPages ?? 1}</span><button className="min-h-11 border border-hairline px-4 disabled:opacity-40" disabled={!list || page >= list.meta.totalPages} onClick={() => setPage(page + 1)}>Próxima</button></div>
      </section>
    </div>
  );
}
