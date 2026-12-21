"use client";

import { useCallback, useEffect, useState, useRef } from "react";
import Link from "@/runtime/link";
import { useRouter } from "@/runtime/navigation";
import { api, ApiError, isProxyEmbed, type RoomInfo, type RoomMessageItem, type StreamSource } from "@/lib/api";
import { resolveAsyncSource } from "@/lib/resolve-async-source";
import { useAuth } from "@/lib/auth-context";
import type { Episode, Anime } from "@/types";
import { SyncedVideoPlayer } from "@/components/common/SyncedVideoPlayer";
import { EpisodeLoadingState } from "@/components/common/EpisodeLoadingState";
import { Avatar } from "@/components/common/Avatar";
import { UserProfilePreview } from "@/features/social/identity";
import { VipBadge } from "@/features/vip/VipBadge";
import { vipFrameClass, vipNameClass } from "@/features/vip/cosmetics";
import { io, Socket } from "socket.io-client";

interface Participant {
  userId: string;
  userName: string | null;
  name: string | null;
  avatar: string | null;
  isHost: boolean;
  isVip?: boolean;
  vipTier?: string | null;
  vipMonths?: number;
  vipNameStyle?: string | null;
  vipAvatarFrame?: string | null;
}

function mergeMessages(
  current: RoomMessageItem[],
  incoming: RoomMessageItem[],
): RoomMessageItem[] {
  const unique = new Map(current.map((message) => [message.id, message]));
  for (const message of incoming) unique.set(message.id, message);
  return Array.from(unique.values()).sort(
    (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
  );
}

export default function RoomPage({
  params,
}: {
  params: { slug: string };
}) {
  const { slug } = params;
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();
  const [room, setRoom] = useState<RoomInfo | null>(null);
  const [episode, setEpisode] = useState<(Episode & { anime: Anime }) | null>(null);
  const [source, setSource] = useState<StreamSource | null>(null);
  const [sourceError, setSourceError] = useState<string | null>(null);
  const [loadingSource, setLoadingSource] = useState(false);
  const [messages, setMessages] = useState<RoomMessageItem[]>([]);
  const [input, setInput] = useState("");
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [realtimeError, setRealtimeError] = useState<string | null>(null);
  const [joined, setJoined] = useState(false);
  const [loading, setLoading] = useState(true);
  const [deleting, setDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [isHost, setIsHost] = useState(false);
  const [queue, setQueue] = useState<number[]>([]);
  const [copied, setCopied] = useState(false);
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [socket, setSocket] = useState<Socket | null>(null);
  const [unreadMessages, setUnreadMessages] = useState(0);
  const socketRef = useRef<Socket | null>(null);
  const messagesRef = useRef<HTMLDivElement | null>(null);
  const shouldStickToBottomRef = useRef(true);

  const scrollChatToBottom = useCallback((behavior: ScrollBehavior = "smooth") => {
    const element = messagesRef.current;
    element?.scrollTo({ top: element.scrollHeight, behavior });
    shouldStickToBottomRef.current = true;
    setUnreadMessages(0);
  }, []);

  useEffect(() => {
    if (!slug) return;
    // Reset de estado da sala anterior (navegação client-side entre salas).
    setLoading(true);
    setRoom(null);
    setEpisode(null);
    setSource(null);
    setSourceError(null);
    setMessages([]);
    setParticipants([]);
    setJoined(false);
    setConnected(false);
    setError(null);
    setRealtimeError(null);
    let gotRoom = false;
    let cancelled = false;
    const ac = new AbortController();

    api
      .getRoom(slug)
      .then(async (r) => {
        if (cancelled) return;
        gotRoom = true;
        setRoom(r);
        setQueue(r.queue ?? []);
        setLoadingSource(true);

        // Busca episódio em paralelo com source async
        const [ep, srcRes] = await Promise.all([
          api.getEpisode(r.animeSlug, r.episodeNumber),
          api.streamSourceAsync(r.animeSlug, r.episodeNumber).catch(() => null),
        ]);

        if (cancelled) return;
        setEpisode(ep);

        // Source direto (vídeo já existia no cache)
        if (srcRes && "src" in srcRes) {
          const src = srcRes as StreamSource;
          setSource(src);
          api._sourceCache.set(r.animeSlug, r.episodeNumber, src);
          return;
        }

        // Extração assíncrona em andamento — SSE + polling (src compartilhado com WatchClient)
        if (srcRes && "jobId" in srcRes) {
          const jobId = (srcRes as { jobId: string }).jobId;
          const result = await resolveAsyncSource(
            r.animeSlug, r.episodeNumber, jobId, ac.signal,
          );

          if (cancelled) return;

          if (result.type === "source") {
            setSource(result.source);
            api._sourceCache.set(r.animeSlug, r.episodeNumber, result.source);
          } else if (result.type === "failed") {
            setSourceError(result.error);
          } else {
            // Esgotou tentativas — fallback síncrono
            try {
              const src = await api.streamSource(r.animeSlug, r.episodeNumber);
              if (!cancelled) {
                setSource(src);
                api._sourceCache.set(r.animeSlug, r.episodeNumber, src);
              }
            } catch {
              if (!cancelled) setSourceError("Não foi possível obter o vídeo.");
            }
          }
        }
      })
      .catch((e) => {
        if (cancelled) return;
        const msg = e instanceof ApiError ? e.message : "Sala não encontrada ou expirada.";
        if (gotRoom) {
          setSourceError(msg);
        } else {
          setError(msg);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
          setLoadingSource(false);
        }
      });

    return () => {
      cancelled = true;
      ac.abort();
    };
  }, [slug]);

  useEffect(() => {
    if (!slug || !user || !room) return;

    const apiUrl = process.env.PUBLIC_API_URL || "http://localhost:3001";
    const origin = apiUrl.replace(/\/api\/?$/, "");
    const socket = io(`${origin}/room`, {
      withCredentials: true,
      reconnection: true,
      reconnectionAttempts: Infinity,
    });
    socketRef.current = socket;
    setSocket(socket);

    let historyReceived = false;

    socket.on("connect", () => {
      setConnected(true);
      setRealtimeError(null);
      socket.emit("joinRoom", { slug });
    });

    socket.on("disconnect", () => {
      setConnected(false);
      setJoined(false);
    });

    socket.on("connect_error", () => {
      setConnected(false);
      setRealtimeError("Conexão com a sala interrompida. Tentando reconectar...");
    });

    socket.on("joinedRoom", (data: { roomId: string; isHost: boolean }) => {
      setIsHost(data.isHost);
      setJoined(true);
      setRealtimeError(null);
      socket.emit("loadHistory", { slug });
    });

    socket.on("newMessage", (msg: RoomMessageItem) => {
      setMessages((prev) => mergeMessages(prev, [msg]));
      if (!shouldStickToBottomRef.current) {
        setUnreadMessages((count) => count + 1);
      }
    });

    socket.on("messageHistory", (msgs: RoomMessageItem[]) => {
      historyReceived = true;
      setMessages((prev) => mergeMessages(prev, msgs));
    });

    socket.on("removed", () => { socket.disconnect(); setError("Você foi removido pelo host."); });
    socket.on("queueChanged", (v: {queue: number[]; episodeNumber: number}) => {
      setQueue(v.queue);
      if (room.episodeNumber !== v.episodeNumber) window.location.reload();
    });
    socket.on("participantList", (list: Participant[]) => {
      setParticipants(list);
    });

    const fallbackTimer = setTimeout(() => {
      if (!historyReceived) {
        api.getRoomMessages(slug)
          .then((msgs) => setMessages((prev) => mergeMessages(prev, msgs)))
          .catch(() => {});
      }
    }, 3000);

    socket.on("roomFull", () => {
      setError("Sala cheia.");
      socket.disconnect();
    });

    socket.on("error", (data: { message: string }) => {
      setRealtimeError(data.message);
    });
    socket.on("rateLimited", (data: { message: string }) => {
      setRealtimeError(data.message);
    });
    socket.on("duplicate", (data: { message: string }) => {
      setRealtimeError(data.message);
    });
    socket.on("suspended", (data: { message: string }) => {
      setError(data.message);
    });

    return () => {
      clearTimeout(fallbackTimer);
      socket.emit("leaveRoom", { slug });
      socket.disconnect();
      socketRef.current = null;
      setSocket(null);
    };
  }, [slug, user, room]);

  useEffect(() => {
    if (shouldStickToBottomRef.current) {
      const element = messagesRef.current;
      element?.scrollTo({ top: element.scrollHeight, behavior: "auto" });
    }
  }, [messages]);

  function handleChatScroll() {
    const element = messagesRef.current;
    if (!element) return;
    const isNearBottom = element.scrollHeight - element.scrollTop - element.clientHeight < 48;
    shouldStickToBottomRef.current = isNearBottom;
    if (isNearBottom) setUnreadMessages(0);
  }

  function sendMessage(e: React.FormEvent) {
    e.preventDefault();
    if (!input.trim() || !socketRef.current?.connected || !slug) return;
    setRealtimeError(null);
    socketRef.current.emit("sendMessage", { slug, content: input });
    setInput("");
  }

  async function handleDeleteRoom() {
    if (!slug) return;
    setDeleting(true);
    try {
      await api.deleteRoom(slug);
      router.push("/inicio");
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Erro ao deletar sala.");
      setConfirmDelete(false);
    } finally {
      setDeleting(false);
    }
  }

  if (authLoading) {
    return (
      <div className="mx-auto max-w-shelf px-4 py-6">
        <p className="text-body-sm text-mist">Carregando...</p>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-shelf px-4 py-6">
        <p className="text-body-sm text-mist">
          <Link href="/login" className="text-ice underline">
            Entre
          </Link>{" "}
          para participar da watch party.
        </p>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-shelf px-4 py-6">
        <p className="text-body-sm text-mist">Carregando sala...</p>
      </div>
    );
  }

  if (error || !room) {
    return (
      <div className="mx-auto max-w-shelf px-4 py-6">
        <p className="mb-3 text-body-sm text-signal">
          {error ?? "Sala não encontrada."}
        </p>
        <Link href="/inicio" className="btn-ghost">
          Voltar ao inicio
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-shelf px-4 py-6">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <Link
          href={`/animes/${room.animeSlug}/${room.episodeNumber}`}
          className="inline-flex min-h-11 items-center text-body-sm text-mist transition-colors hover:text-ice"
        >
          ← Voltar ao episódio
        </Link>
        <button type="button" aria-live="polite" data-selected={copied} className="btn-ghost" onClick={()=>navigator.clipboard.writeText(location.href).then(()=>setCopied(true)).catch(()=>setRealtimeError("Copie o endereço desta sala."))}>{copied?"Copiado":"Copiar convite"}</button>
        {isHost && (confirmDelete ? (
          <div className="flex gap-2">
            <button
              onClick={handleDeleteRoom}
              disabled={deleting}
              className="btn-danger btn-sm"
            >
              {deleting ? "Deletando..." : "Confirmar?"}
            </button>
            <button
              onClick={() => setConfirmDelete(false)}
              className="btn-ghost btn-sm"
            >
              Cancelar
            </button>
          </div>
        ) : (
          <button
            onClick={() => setConfirmDelete(true)}
            className="btn-ghost btn-sm text-signal"
          >
            Deletar sala
          </button>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
        <div>
          <h1 className="font-display text-display-lg text-snow">
            {episode ? episode.anime.title : "Carregando..."}
          </h1>
          <p className="mt-1 font-display text-body-sm font-medium text-ice tabular-nums">
            EP {room.episodeNumber} · Watch Party {isHost && "· Host"}
          </p>

          {realtimeError && (
            <p role="status" className="mt-2 text-caption text-signal">
              {realtimeError}
            </p>
          )}
          <details className="my-2 border border-hairline p-3">
            <summary className="min-h-11 py-2 hover:text-ice">Fila de episódios ({queue.length}) · Código {slug}</summary>
            {room.scheduledAt && <p>Agendada para {new Date(room.scheduledAt).toLocaleString("pt-BR")}</p>}
            {queue.map(n => <p key={n} className="mb-2 flex flex-wrap items-center justify-between gap-2">Episódio {n} {isHost && <button type="button" aria-label={`Remover episódio ${n}`} className="btn-ghost" onClick={()=>socket?.emit("hostAction",{slug, action:"remove",episode:n})}>Remover</button>}</p>)}
            {isHost && <form className="flex flex-wrap gap-2" onSubmit={e=>{e.preventDefault();socket?.emit("hostAction",{slug,action:"add",episode:Number(new FormData(e.currentTarget).get("episode"))})}}>
              <input className="field w-24" aria-label="Episódio" name="episode" type="number" min={1} defaultValue={room.episodeNumber+1} required />
              <button type="submit" className="btn-ice">Adicionar</button>
              <button type="button" disabled={!queue.length} className="btn-ghost" onClick={()=>socket?.emit("hostAction",{slug,action:"next"})}>Próximo episódio</button>
            </form>}
          </details>
          {joined && participants.length > 0 && !participants.some((p) => p.isHost) && (
            <p role="status" className="mt-2 text-caption text-mist">
              O host saiu. A reprodução ficará pausada até ele voltar.
            </p>
          )}

          <div className="mt-4">
            {episode && source && isProxyEmbed(source.src) ? (
              <SyncedVideoPlayer
                src={""}
                embedUrl={source.src}
                posterUrl={source.thumbnailUrl ?? episode.thumbnailUrl ?? undefined}
                animeSlug={room.animeSlug}
                episodeNumber={room.episodeNumber}
                socket={socket}
                roomSlug={slug}
                isHost={isHost}
              />
            ) : sourceError ? (
              <p className="text-body-sm text-signal">{sourceError}</p>
            ) : loadingSource ? (
              <EpisodeLoadingState />
            ) : source ? (
              <SyncedVideoPlayer
                src={source.src}
                posterUrl={source.thumbnailUrl ?? episode?.thumbnailUrl ?? undefined}
                animeSlug={room.animeSlug}
                episodeNumber={room.episodeNumber}
                socket={socket}
                roomSlug={slug}
                isHost={isHost}
              />
            ) : (
              <p className="text-body-sm text-mist">
                Vídeo não disponível para esta sala.
              </p>
            )}
          </div>

          {!isHost && source && !isProxyEmbed(source.src) && (
            <p className="mt-2 text-caption text-mist">
              O host controla a reprodução. Seu player sincroniza automaticamente.
            </p>
          )}
        </div>

        <div className="flex h-[600px] flex-col border border-hairline bg-panel">
          <div className="flex items-center justify-between border-b border-hairline px-3 py-2">
            <span className="font-mono text-body-sm font-medium text-ice">
              Chat da sala
            </span>
            <div className="flex items-center gap-2">
              <span
                className={`h-2 w-2 rounded-full ${connected ? "bg-ice" : "bg-signal"}`}
              />
              <span className="text-caption text-mist">
                {participants.length}/{room.maxParticipants} online
              </span>
            </div>
          </div>

          {participants.length > 0 && (
            <div className="flex flex-wrap gap-1 border-b border-hairline px-3 py-2">
              {participants.map((p) => {
                const participantFrameClass = p.isVip
                  ? vipFrameClass(p.vipAvatarFrame, true)
                  : "";
                const participantNameStyle = p.isVip
                  ? vipNameClass(p.vipNameStyle, true)
                  : "";
                return (
                  <span
                    key={p.userId}
                    className="inline-flex max-w-full flex-wrap items-center gap-1 rounded bg-hairline/30 px-1.5 py-0.5 text-caption"
                  >
                    <UserProfilePreview
                      user={{
                        id: p.userId,
                        userName: p.userName,
                        name: p.name,
                        avatar: p.avatar,
                      }}
                      className={`inline-flex min-h-8 items-center gap-1 ${
                        p.isHost ? "font-medium" : ""
                      }`}
                    >
                      {p.avatar && (
                        <Avatar
                          name={p.userName ?? p.name}
                          src={p.avatar}
                          size={16}
                          className={participantFrameClass}
                        />
                      )}
                      <span
                        className={
                          participantNameStyle ||
                          (p.isHost ? "text-ice" : "text-mist")
                        }
                      >
                        {p.userName ?? p.name ?? "Anônimo"}
                      </span>
                    </UserProfilePreview>
                    {p.isVip && (
                      <VipBadge
                        size="sm"
                        tier={p.vipTier}
                        months={p.vipMonths}
                      />
                    )}
                    {isHost && !p.isHost && <button type="button" aria-label={`Remover ${p.userName ?? p.name ?? "participante"} da sala`} className="btn-ghost" onClick={()=>socket?.emit("hostAction",{slug,action:"kick", userId:p.userId})}>Remover</button>}
                    {p.isHost && <span className="text-ice">★</span>}
                  </span>
                );
              })}
            </div>
          )}

          <div className="relative min-h-0 flex-1">
            <div
              ref={messagesRef}
              onScroll={handleChatScroll}
              className="h-full overflow-y-auto p-3 space-y-2"
            >
              {messages.length === 0 && (
                <p className="text-caption text-mist">
                  Nenhuma mensagem ainda. Diga olá!
                </p>
              )}
              {messages.map((msg) => {
                const msgNameStyle = msg.user?.isVip
                  ? vipNameClass(msg.user.vipNameStyle, true)
                  : "";
                return (
                  <div key={msg.id} className="text-body-sm">
                    <UserProfilePreview
                      user={msg.user}
                      className={`font-sans font-medium ${msgNameStyle || "text-ice"}`}
                    >
                      {msg.user.userName ?? msg.user.name ?? "Anônimo"}
                    </UserProfilePreview>
                    {msg.user?.isVip && (
                      <>
                        {" "}
                        <VipBadge
                          size="sm"
                          tier={msg.user.vipTier}
                          months={msg.user.vipMonths}
                          className="align-middle"
                        />
                      </>
                    )}
                    :{" "}
                    <span className="text-mist">{msg.content}</span>
                  </div>
                );
              })}
            </div>
            {unreadMessages > 0 && (
              <button
                type="button"
                onClick={() => scrollChatToBottom()}
                className="absolute bottom-2 left-1/2 -translate-x-1/2 rounded-full bg-ice px-3 py-1 text-caption font-medium text-ink shadow-lg"
              >
                {unreadMessages} {unreadMessages === 1 ? "nova mensagem" : "novas mensagens"} ↓
              </button>
            )}
          </div>

          <form onSubmit={sendMessage} className="border-t border-hairline p-2">
            <div className="flex gap-2">
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Mensagem..."
                aria-label="Mensagem"
                maxLength={500}
                className="field flex-1"
              />
              <button
                type="submit"
                disabled={!input.trim() || !connected}
                aria-label="Enviar mensagem"
                className="btn-ice"
              >
                →
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
