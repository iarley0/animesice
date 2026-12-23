"use client";
import { useEffect, useState } from "react";
import { request } from "@/lib/api";
import { formatDateTime } from "@/lib/time";
import type { FeedbackStatus } from "@/types";

type Session = {
  id: string;
  ip: string | null;
  userAgent: string | null;
  createdAt: string;
  lastActivityAt: string;
  isCurrent: boolean;
};
type Submission = {
  id: string;
  kind: string;
  title: string;
  status: FeedbackStatus;
  adminNote: string | null;
  createdAt: string;
  updatedAt: string;
};
const labels: Record<FeedbackStatus, string> = {
  OPEN: "Aberto",
  ACKNOWLEDGED: "Recebido",
  RESOLVED: "Resolvido",
  COMPLETED: "Concluído",
  REJECTED: "Recusado",
  WONT_FIX: "Sem previsão",
};
export function AccountActivity() {
  const [sessions, setSessions] = useState<Session[]>();
  const [items, setItems] = useState<Submission[]>();
  const [error, setError] = useState("");
  const [pending, setPending] = useState("");
  const busy = !!pending;
  useEffect(() => {
    let live = true;
    request<Session[]>("/auth/sessions")
      .then((rows) => {
        if (live) setSessions(rows);
      })
      .catch(() => {
        if (live) setError("Erro ao consultar sessões.");
      });
    request<Submission[]>("/comunidade/me/envios")
      .then((rows) => {
        if (live) setItems(rows);
      })
      .catch(() => {
        if (live) setError("Erro ao carregar seus envios.");
      });
    return () => {
      live = false;
    };
  }, []);
  useEffect(() => {
    if (items && location.hash.startsWith("#submission-"))
      document.getElementById(location.hash.slice(1))?.scrollIntoView();
  }, [items]);
  async function revoke(id: string) {
    if (
      !confirm(
        id === "all"
          ? "Desconectar de todos os dispositivos, incluindo este?"
          : id === "others"
            ? "Encerrar todas as outras sessões?"
            : "Encerrar esta sessão?",
      )
    )
      return;
    setPending(id);
    try {
      await request("/auth/sessions/" + encodeURIComponent(id), {
        method: "DELETE",
      });
      if (id === "all" || sessions?.some((s) => s.id === id && s.isCurrent)) {
        location.replace("/entrar");
        return;
      }
      setSessions(
        sessions?.filter((s) => (id === "others" ? s.isCurrent : s.id !== id)),
      );
    } catch {
      setError("Falha ao encerrar a sessão. Tente novamente.");
    } finally {
      setPending("");
    }
  }
  return (
    <div className="grid min-w-0 gap-6 md:col-span-2">
      {error && (
        <p role="alert" className="text-signal">
          {error}
        </p>
      )}
      <section className="border border-hairline bg-panel p-5">
        <h2 className="font-display text-2xl">Sessões ativas</h2>
        {!sessions && !error && <p role="status">Verificando dispositivos…</p>}
        {busy && <p role="status">Encerrando sessão…</p>}
        {sessions?.map((s) => (
          <article
            className="my-3 space-y-1 border-b border-hairline py-3 text-sm text-mist"
            key={s.id}
          >
            <strong className="text-ice">
              {s.isCurrent ? "Esta sessão" : "Outro dispositivo"} ·{" "}
              {s.ip || "IP indisponível"}
            </strong>
            <p className="break-all">
              {s.userAgent || "Dispositivo não identificado"}
            </p>
            <p>
              Início {formatDateTime(s.createdAt)} · Última atividade{" "}
              {formatDateTime(s.lastActivityAt)}
            </p>
            <button
              type="button"
              aria-busy={pending === s.id}
              className="btn-ghost"
              disabled={busy}
              onClick={() => revoke(s.id)}
            >
              Encerrar sessão
            </button>
          </article>
        ))}
        <div className="grid gap-2 sm:flex sm:flex-wrap">
          <button
            type="button"
            aria-busy={pending === "others"}
            className="btn-ghost"
            disabled={busy || !sessions || sessions.length < 2}
            onClick={() => revoke("others")}
          >
            Encerrar outras sessões
          </button>
          <button
            type="button"
            aria-busy={pending === "all"}
            className="btn-ghost text-signal"
            disabled={busy}
            onClick={() => revoke("all")}
          >
            Desconectar de todos os dispositivos
          </button>
        </div>
      </section>
      <section id="meus-envios" className="scroll-mt-24 border border-hairline bg-panel p-5">
        <h2 className="font-display text-2xl">Meus pedidos e feedbacks</h2>
        {!items && !error && <p role="status">Carregando…</p>}
        {items?.length === 0 && (
          <p>Seus próximos pedidos e feedbacks aparecerão aqui.</p>
        )}
        {items?.map((item) => (
          <article
            id={"submission-" + item.id}
            key={item.id}
            className="scroll-mt-24 border-b border-hairline py-4 target:text-ice"
          >
            <p className="text-sm text-ice">
              {item.kind} · {labels[item.status]}
            </p>
            <h3 className="font-bold">{item.title}</h3>
            <p className="text-sm text-mist">
              Enviado em {formatDateTime(item.createdAt)} · Atualizado em{" "}
              {formatDateTime(item.updatedAt)}
            </p>
            {item.adminNote && (
              <p className="mt-2">Equipe · {item.adminNote}</p>
            )}
          </article>
        ))}
      </section>
    </div>
  );
}
