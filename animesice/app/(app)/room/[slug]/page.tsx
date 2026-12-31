"use client";

import { useCallback, useEffect, useState, useRef } from "react";
import Link from "@/runtime/link";
import { updateQuery, useRouter } from "@/runtime/navigation";
import {
  api,
  ApiError,
  isProxyEmbed,
  type RoomInfo,
  type RoomMessageItem,
  type RoomQueueItem,
  type RoomStatus,
  type StreamSource,
} from "@/lib/api";
import { resolveAsyncSource } from "@/lib/resolve-async-source";
import { useAuth } from "@/lib/auth-context";
import type { Episode, Anime } from "@/types";
import { SyncedVideoPlayer } from "@/components/common/SyncedVideoPlayer";
import { EpisodeLoadingState } from "@/components/common/EpisodeLoadingState";
import { Avatar } from "@/components/common/Avatar";
import { UserProfilePreview } from "@/features/social/identity";
import { VipBadge } from "@/features/vip/VipBadge";
import { vipFrameClass, vipNameClass } from "@/features/vip/cosmetics";
import { formatDateTime } from "@/lib/time";
import {
  buildRoomShareUrl,
  formatPlaybackTime,
  normalizeRoomStatus,
  reorderQueueIds,
  resolveRoomResumeAtSec,
  roomStatusLabel,
  shouldApplyJoinedResume,
  stripResumeQueryParam,
} from "@/lib/watch2gether";
import { io, Socket } from "socket.io-client";

interface Participant {
  userId: string;
  userName: string | null;
  name: string | null;
  avatar: string | null;
  isHost: boolean;
  isGuest?: boolean;
  isVip?: boolean;
  vipTier?: string | null;
  vipMonths?: number;
  vipNameStyle?: string | null;
  vipAvatarFrame?: string | null;
}

const QUEUE_STATUS_LABEL: Record<RoomQueueItem["status"], string> = {
  PLAYING: "Tocando",
  PENDING: "Na fila",
  WATCHED: "Assistido",
  SKIPPED: "Pulado",
};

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
  const [roomStatus, setRoomStatus] = useState<RoomStatus>("LIVE");
  const [controlLocked, setControlLocked] = useState(true);
  const [isPublic, setIsPublic] = useState(false);
  const [inviteToken, setInviteToken] = useState<string | null>(null);
  const [generatedInviteToken, setGeneratedInviteToken] = useState<
    string | null
  >(null);
  const [resumeAtSec, setResumeAtSec] = useState(0);
  const [episode, setEpisode] = useState<(Episode & { anime: Anime }) | null>(
    null,
  );
  const [source, setSource] = useState<StreamSource | null>(null);
  const [sourceError, setSourceError] = useState<string | null>(null);
  const [loadingSource, setLoadingSource] = useState(false);
  const [messages, setMessages] = useState<RoomMessageItem[]>([]);
  const [input, setInput] = useState("");
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [realtimeError, setRealtimeError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [joined, setJoined] = useState(false);
  const [loading, setLoading] = useState(true);
  const [deleting, setDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [hostMenuOpen, setHostMenuOpen] = useState(false);
  const [confirmMemberAction, setConfirmMemberAction] = useState<{
    type: "kick" | "transferHost";
    userId: string;
  } | null>(null);
  const [isHost, setIsHost] = useState(false);
  const [queueItems, setQueueItems] = useState<RoomQueueItem[]>([]);
  const [copied, setCopied] = useState(false);
  const [busyHostAction, setBusyHostAction] = useState(false);
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [socket, setSocket] = useState<Socket | null>(null);
  const [unreadMessages, setUnreadMessages] = useState(0);
  const [guestToken, setGuestToken] = useState<string | null>(null);
  const [guestName, setGuestName] = useState<string | null>(null);
  const [guestNickname, setGuestNickname] = useState("");
  const [guestJoining, setGuestJoining] = useState(false);
  const [guestError, setGuestError] = useState<string | null>(null);
  const [recentReactions, setRecentReactions] = useState<
    Array<{ id: string; emoji: string; userName: string | null }>
  >([]);
  const [episodeTarget, setEpisodeTarget] = useState<{
    animeSlug: string;
    episodeNumber: number;
  } | null>(null);
  const socketRef = useRef<Socket | null>(null);
  const messagesRef = useRef<HTMLDivElement | null>(null);
  const shouldStickToBottomRef = useRef(true);
  const inviteTokenRef = useRef<string | null>(null);
  const episodeAdvancedRef = useRef(false);
  const initialResumeEpisodeRef = useRef<number | null>(null);
  const currentEpisodeRef = useRef<{ animeSlug: string; episodeNumber: number } | null>(
    null,
  );
  const roomLoaded = Boolean(room);
  const [sourceRetryKey, setSourceRetryKey] = useState(0);
  const handleRefreshSource = useCallback(
    async (currentTime: number) => {
      if (!episodeTarget) return;
      if (currentTime > 0) setResumeAtSec(Math.floor(currentTime));
      try {
        const refreshed = await api.streamSource(
          episodeTarget.animeSlug,
          episodeTarget.episodeNumber,
          true,
        );
        setSource(refreshed);
        setSourceError(null);
        api._sourceCache.set(
          episodeTarget.animeSlug,
          episodeTarget.episodeNumber,
          refreshed,
        );
      } catch {
        setSourceError("A fonte expirou e não pôde ser recarregada.");
      }
    },
    [episodeTarget],
  );

  const scrollChatToBottom = useCallback(
    (behavior: ScrollBehavior = "smooth") => {
      const element = messagesRef.current;
      element?.scrollTo({ top: element.scrollHeight, behavior });
      shouldStickToBottomRef.current = true;
      setUnreadMessages(0);
    },
    [],
  );

  useEffect(() => {
    inviteTokenRef.current = inviteToken;
  }, [inviteToken]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const sp = new URLSearchParams(window.location.search);
    const inv = sp.get("invite");
    if (inv) {
      inviteTokenRef.current = inv;
      setInviteToken(inv);
    }
    const t = Number(sp.get("t"));
    if (Number.isFinite(t) && t > 0) setResumeAtSec(Math.floor(t));
  }, [slug]);

  useEffect(() => {
    if (!slug || authLoading) return;
    const sp =
      typeof window !== "undefined"
        ? new URLSearchParams(window.location.search)
        : null;
    const urlInvite = sp?.get("invite") ?? undefined;
    const urlResume = Number(sp?.get("t"));

    setLoading(true);
    setRoom(null);
    setEpisodeTarget(null);
    setEpisode(null);
    setSource(null);
    setSourceError(null);
    setMessages([]);
    setParticipants([]);
    setJoined(false);
    setConnected(false);
    setError(null);
    setRealtimeError(null);
    episodeAdvancedRef.current = false;
    initialResumeEpisodeRef.current = null;
    let cancelled = false;

    api
      .getRoom(slug, urlInvite)
      .then((r) => {
        if (cancelled) return;
        setRoom(r);
        setRoomStatus(normalizeRoomStatus(r.status));
        setControlLocked(r.controlLocked ?? true);
        setIsPublic(Boolean(r.isPublic));
        setIsHost(Boolean(r.isHost));
        setQueueItems(r.queueItems ?? []);
        currentEpisodeRef.current = {
          animeSlug: r.animeSlug,
          episodeNumber: r.episodeNumber,
        };
        initialResumeEpisodeRef.current = r.resume?.episodeNumber ?? null;
        setResumeAtSec(
          resolveRoomResumeAtSec({
            urlResumeSec: urlResume,
            roomEpisodeNumber: r.episodeNumber,
            resume: r.resume,
          }),
        );
        setEpisodeTarget({
          animeSlug: r.animeSlug,
          episodeNumber: r.episodeNumber,
        });
      })
      .catch((e) => {
        if (cancelled) return;
        const msg =
          e instanceof ApiError ? e.message : "Sala não encontrada ou expirada.";
        setError(msg);
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [slug, authLoading, user?.id]);

  useEffect(() => {
    if (!episodeTarget) return;
    const { animeSlug, episodeNumber } = episodeTarget;
    let cancelled = false;
    const ac = new AbortController();

    setEpisode(null);
    setSource(null);
    setSourceError(null);
    setLoadingSource(true);

    Promise.all([
      api.getEpisode(animeSlug, episodeNumber),
      api.streamSourceAsync(animeSlug, episodeNumber).catch(() => null),
    ])
      .then(async ([ep, srcRes]) => {
        if (cancelled) return;
        setEpisode(ep);

        if (srcRes && "src" in srcRes) {
          const src = srcRes as StreamSource;
          setSource(src);
          api._sourceCache.set(animeSlug, episodeNumber, src);
          return;
        }

        if (srcRes && "jobId" in srcRes) {
          const jobId = (srcRes as { jobId: string }).jobId;
          const result = await resolveAsyncSource(
            animeSlug,
            episodeNumber,
            jobId,
            ac.signal,
          );

          if (cancelled) return;

          if (result.type === "source") {
            setSource(result.source);
            api._sourceCache.set(animeSlug, episodeNumber, result.source);
          } else if (result.type === "failed") {
            setSourceError(result.error);
          } else {
            try {
              const src = await api.streamSource(animeSlug, episodeNumber);
              if (!cancelled) {
                setSource(src);
                api._sourceCache.set(animeSlug, episodeNumber, src);
              }
            } catch {
              if (!cancelled) setSourceError("Não foi possível obter o vídeo.");
            }
          }
        } else if (!srcRes) {
          setSourceError("Não foi possível obter o vídeo.");
        }
      })
      .catch((e) => {
        if (cancelled) return;
        const msg =
          e instanceof ApiError ? e.message : "Não foi possível obter o vídeo.";
        setSourceError(msg);
      })
      .finally(() => {
        if (!cancelled) {
          setLoadingSource(false);
        }
      });

    return () => {
      cancelled = true;
      ac.abort();
    };
  }, [episodeTarget, sourceRetryKey]);

  const userId = user?.id ?? null;
  const guestStorageKey = `animesice:room:guest:${slug}`;
  const effectiveGuestToken = userId ? null : guestToken;
  const canJoin = Boolean(userId || effectiveGuestToken);

  useEffect(() => {
    if (!slug || userId || typeof window === "undefined") return;
    try {
      const raw = window.sessionStorage.getItem(guestStorageKey);
      if (!raw) return;
      const parsed = JSON.parse(raw) as {
        guestToken?: string;
        guestName?: string;
        expiresAt?: number;
      };
      if (
        typeof parsed.expiresAt === "number" &&
        parsed.expiresAt <= Date.now()
      ) {
        window.sessionStorage.removeItem(guestStorageKey);
        return;
      }
      if (typeof parsed.guestToken === "string" && parsed.guestToken) {
        setGuestToken((prev) => prev ?? parsed.guestToken!);
      }
      if (typeof parsed.guestName === "string" && parsed.guestName) {
        setGuestName((prev) => prev ?? parsed.guestName!);
      }
    } catch {
      window.sessionStorage.removeItem(guestStorageKey);
    }
  }, [guestStorageKey, slug, userId]);

  useEffect(() => {
    if (!slug || !canJoin || !roomLoaded) return;

    const apiUrl = process.env.PUBLIC_API_URL || "http://localhost:3001";
    const origin = apiUrl.replace(/\/api\/?$/, "");
    const nextSocket = io(`${origin}/room`, {
      withCredentials: !effectiveGuestToken,
      auth: effectiveGuestToken ? { guestToken: effectiveGuestToken } : undefined,
      reconnection: true,
      reconnectionAttempts: Infinity,
    });
    socketRef.current = nextSocket;
    setSocket(nextSocket);

    let historyReceived = false;

    nextSocket.on("connect", () => {
      setConnected(true);
      setRealtimeError(null);
      const token = inviteTokenRef.current;
      nextSocket.emit("joinRoom", {
        slug,
        ...(token ? { inviteToken: token } : {}),
      });
    });

    nextSocket.on("disconnect", () => {
      setConnected(false);
      setJoined(false);
    });

    nextSocket.on("connect_error", () => {
      setConnected(false);
      setRealtimeError(
        "Conexão com a sala interrompida. Tentando reconectar...",
      );
    });

    nextSocket.on(
      "joinedRoom",
      (data: {
        roomId: string;
        isHost: boolean;
        status?: RoomStatus;
        controlLocked?: boolean;
        queueItems?: RoomQueueItem[];
        episodeNumber?: number;
        resumeEpisodeNumber?: number;
        resumeAtSec?: number;
      }) => {
        setIsHost(data.isHost);
        if (data.status) setRoomStatus(normalizeRoomStatus(data.status));
        if (typeof data.controlLocked === "boolean") {
          setControlLocked(data.controlLocked);
        }
        if (Array.isArray(data.queueItems)) setQueueItems(data.queueItems);
        if (
          shouldApplyJoinedResume({
            joinedEpisodeNumber: data.episodeNumber,
            joinedResumeEpisodeNumber: data.resumeEpisodeNumber,
            joinedResumeAtSec: data.resumeAtSec,
            currentEpisodeNumber: currentEpisodeRef.current?.episodeNumber,
            initialResumeEpisodeNumber: initialResumeEpisodeRef.current,
            episodeAdvanced: episodeAdvancedRef.current,
          })
        ) {
          setResumeAtSec((prev) => (prev > 0 ? prev : data.resumeAtSec!));
        }
        setJoined(true);
        setRealtimeError(null);
        nextSocket.emit("loadHistory", { slug });
      },
    );

    nextSocket.on("newMessage", (msg: RoomMessageItem) => {
      setMessages((prev) => mergeMessages(prev, [msg]));
      if (!shouldStickToBottomRef.current) {
        setUnreadMessages((count) => count + 1);
      }
    });

    const reactionTimers = new Set<number>();
    nextSocket.on(
      "chatReaction",
      (reaction: {
        emoji: string;
        userId: string;
        userName?: string | null;
        createdAt: string;
      }) => {
        const id = `${reaction.userId}-${reaction.createdAt}-${Math.random()}`;
        setRecentReactions((prev) => [
          ...prev.slice(-4),
          { id, emoji: reaction.emoji, userName: reaction.userName ?? null },
        ]);
        const timerId = window.setTimeout(() => {
          reactionTimers.delete(timerId);
          setRecentReactions((prev) => prev.filter((item) => item.id !== id));
        }, 3500);
        reactionTimers.add(timerId);
      },
    );

    nextSocket.on("messageHistory", (msgs: RoomMessageItem[]) => {
      historyReceived = true;
      setMessages((prev) => mergeMessages(prev, msgs));
    });

    nextSocket.on("removed", () => {
      if (effectiveGuestToken && typeof window !== "undefined") {
        window.sessionStorage.removeItem(guestStorageKey);
        setGuestToken(null);
        setGuestName(null);
      }
      nextSocket.disconnect();
      setError("Você foi removido pelo host.");
    });

    nextSocket.on("inviteInvalid", (data: { message?: string }) => {
      if (effectiveGuestToken && typeof window !== "undefined") {
        window.sessionStorage.removeItem(guestStorageKey);
        setGuestToken(null);
        setGuestName(null);
      }
      nextSocket.disconnect();
      setError(data?.message ?? "Convite inválido ou expirado.");
    });

    nextSocket.on("roomEnded", (data: { message?: string }) => {
      if (effectiveGuestToken && typeof window !== "undefined") {
        window.sessionStorage.removeItem(guestStorageKey);
      }
      setRoomStatus("ENDED");
      setNotice(data?.message ?? "Esta sala foi encerrada.");
    });

    nextSocket.on(
      "roomStatusChanged",
      (event: { status: RoomStatus; startedAt?: string; endedAt?: string }) => {
        const nextStatus = normalizeRoomStatus(event.status);
        setRoomStatus(nextStatus);
        if (nextStatus === "LIVE") {
          setNotice("A sala está ao vivo agora!");
        } else if (nextStatus === "ENDED") {
          setNotice("O host encerrou esta sala.");
        }
      },
    );

    nextSocket.on("roomLockChanged", (event: { controlLocked: boolean }) => {
      setControlLocked(event.controlLocked);
      setNotice(
        event.controlLocked
          ? "O host travou os controles do player."
          : "O host destravou os controles do player.",
      );
    });

    nextSocket.on(
      "hostChanged",
      (event: {
        newHostId: string;
        host?: { userName: string | null; name: string | null } | null;
      }) => {
        const amIHost = event.newHostId === userId;
        setIsHost(amIHost);
        const hostName =
          event.host?.userName ?? event.host?.name ?? "outro participante";
        setNotice(
          amIHost
            ? "Você agora é o host desta sala."
            : `Host transferido para ${hostName}.`,
        );
      },
    );

    nextSocket.on("permissionDenied", (event: { message?: string }) => {
      setRealtimeError(
        event?.message ?? "Apenas o host pode executar esta ação.",
      );
    });

    const advanceToEpisode = (animeSlug: string, episodeNumber: number) => {
      currentEpisodeRef.current = { animeSlug, episodeNumber };
      episodeAdvancedRef.current = true;
      setRoom((prev) =>
        prev ? { ...prev, animeSlug, episodeNumber } : prev,
      );
      setResumeAtSec(0);
      if (typeof window !== "undefined") {
        const nextUrl = stripResumeQueryParam(window.location.href);
        if (nextUrl !== window.location.href) {
          updateQuery(nextUrl, true);
        }
      }
      setEpisodeTarget({ animeSlug, episodeNumber });
    };

    nextSocket.on(
      "queueUpdated",
      (event: {
        animeSlug: string;
        episodeNumber: number;
        queueItems: RoomQueueItem[];
        reason: string;
      }) => {
        setQueueItems(event.queueItems ?? []);
        const prevEp = currentEpisodeRef.current;
        if (
          prevEp &&
          (prevEp.animeSlug !== event.animeSlug ||
            prevEp.episodeNumber !== event.episodeNumber)
        ) {
          setNotice(
            event.reason === "auto-next"
              ? `Avançando automaticamente para o episódio ${event.episodeNumber}.`
              : `Reproduzindo episódio ${event.episodeNumber}.`,
          );
          advanceToEpisode(event.animeSlug, event.episodeNumber);
        }
      },
    );

    nextSocket.on(
      "queueChanged",
      (v: { queue: number[]; episodeNumber: number; animeSlug?: string }) => {
        const prevEp = currentEpisodeRef.current;
        if (prevEp && prevEp.episodeNumber !== v.episodeNumber) {
          advanceToEpisode(v.animeSlug ?? prevEp.animeSlug, v.episodeNumber);
        }
      },
    );

    nextSocket.on("participantList", (list: Participant[]) => {
      setParticipants(list);
    });

    const fallbackTimer = setTimeout(() => {
      if (!historyReceived) {
        api
          .getRoomMessages(slug, inviteTokenRef.current ?? undefined)
          .then((msgs) => setMessages((prev) => mergeMessages(prev, msgs)))
          .catch(() => {});
      }
    }, 3000);

    nextSocket.on("roomFull", () => {
      setError("Sala cheia.");
      nextSocket.disconnect();
    });

    nextSocket.on("error", (data: { message: string }) => {
      setRealtimeError(data.message);
    });
    nextSocket.on("rateLimited", (data: { message: string }) => {
      setRealtimeError(data.message);
    });
    nextSocket.on("duplicate", (data: { message: string }) => {
      setRealtimeError(data.message);
    });
    nextSocket.on("suspended", (data: { message: string }) => {
      setError(data.message);
    });

    return () => {
      clearTimeout(fallbackTimer);
      reactionTimers.forEach((timerId) => window.clearTimeout(timerId));
      reactionTimers.clear();
      setRecentReactions([]);
      nextSocket.emit("leaveRoom", { slug });
      nextSocket.disconnect();
      socketRef.current = null;
      setSocket(null);
    };
  }, [slug, userId, effectiveGuestToken, guestStorageKey, canJoin, roomLoaded]);

  useEffect(() => {
    if (shouldStickToBottomRef.current) {
      const element = messagesRef.current;
      element?.scrollTo({ top: element.scrollHeight, behavior: "auto" });
    }
  }, [messages]);

  function handleChatScroll() {
    const element = messagesRef.current;
    if (!element) return;
    const isNearBottom =
      element.scrollHeight - element.scrollTop - element.clientHeight < 48;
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

  async function handleCopyInvite() {
    const token = generatedInviteToken ?? inviteToken;
    const url = buildRoomShareUrl(window.location.origin, slug, token);
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setNotice("Link de convite copiado.");
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setRealtimeError("Copie o endereço desta sala manualmente.");
    }
  }

  async function handleGenerateInvite() {
    setBusyHostAction(true);
    setRealtimeError(null);
    try {
      const res = await api.createRoomInvite(slug, 24);
      setGeneratedInviteToken(res.token);
      const url = buildRoomShareUrl(window.location.origin, slug, res.token);
      await navigator.clipboard.writeText(url).catch(() => undefined);
      setNotice("Novo link de convite gerado (expira em 24h).");
    } catch (e) {
      setRealtimeError(
        e instanceof ApiError ? e.message : "Erro ao gerar link de convite.",
      );
    } finally {
      setBusyHostAction(false);
    }
  }

  async function handleRevokeInvite() {
    setBusyHostAction(true);
    setRealtimeError(null);
    try {
      await api.revokeRoomInvite(slug);
      setGeneratedInviteToken(null);
      setInviteToken(null);
      setNotice("Convite anterior revogado.");
    } catch (e) {
      setRealtimeError(
        e instanceof ApiError ? e.message : "Erro ao revogar convite.",
      );
    } finally {
      setBusyHostAction(false);
    }
  }

  async function handleToggleVisibility() {
    setBusyHostAction(true);
    setRealtimeError(null);
    try {
      const nextPublic = !isPublic;
      await api.updateRoomVisibility(slug, nextPublic);
      setIsPublic(nextPublic);
      setNotice(
        nextPublic
          ? "Sala agora está pública no lobby."
          : "Sala agora aceita apenas convidados com link válido.",
      );
    } catch (e) {
      setRealtimeError(
        e instanceof ApiError ? e.message : "Erro ao alterar visibilidade.",
      );
    } finally {
      setBusyHostAction(false);
    }
  }

  async function handleDeleteRoom() {
    if (!slug) return;
    setDeleting(true);
    try {
      await api.deleteRoom(slug);
      router.push("/sala");
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Erro ao deletar sala.");
      setConfirmDelete(false);
    } finally {
      setDeleting(false);
    }
  }

  function moveQueueItem(index: number, delta: -1 | 1) {
    const orderedIds = reorderQueueIds(queueItems, index, index + delta);
    if (!orderedIds || !socket) return;
    socket.emit("hostAction", { slug, action: "reorder", orderedIds });
  }

  async function handleGuestJoin(e: React.FormEvent) {
    e.preventDefault();
    const nick = guestNickname.trim();
    if (!nick || nick.length < 2) {
      setGuestError("Escolha um apelido com pelo menos 2 caracteres.");
      return;
    }
    setGuestJoining(true);
    setGuestError(null);
    try {
      const res = await api.createRoomGuestSession(slug, nick, inviteTokenRef.current ?? undefined);
      setGuestToken(res.guestToken);
      setGuestName(res.guest.name);
      if (typeof window !== "undefined") {
        window.sessionStorage.setItem(
          guestStorageKey,
          JSON.stringify({
            guestToken: res.guestToken,
            guestName: res.guest.name,
            expiresAt: Date.now() + res.expiresInMs,
          }),
        );
      }
    } catch (err) {
      setGuestError(err instanceof ApiError ? err.message : "Não foi possível entrar como convidado.");
    } finally {
      setGuestJoining(false);
    }
  }

  const pendingCount = queueItems.filter((i) => i.status === "PENDING").length;

  if (authLoading && !guestToken) {
    return (
      <div className="mx-auto max-w-shelf px-4 py-6">
        <p className="text-body-sm text-mist">Carregando...</p>
      </div>
    );
  }

  if (!user && !guestToken) {
    return (
      <div className="mx-auto max-w-shelf px-4 py-6 space-y-4">
        <p className="text-body text-snow">Entre na sala com um apelido temporário.</p>
        <form onSubmit={handleGuestJoin} className="max-w-sm space-y-3">
          <label className="block text-body-sm text-mist">
            Seu apelido
            <input
              className="field mt-1 min-h-11 w-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ice"
              value={guestNickname}
              onChange={(e) => setGuestNickname(e.target.value)}
              maxLength={24}
              minLength={2}
              required
              placeholder="ex.: ana"
              aria-label="Apelido para entrar na sala"
            />
          </label>
          {guestError && <p role="alert" className="text-body-sm text-signal">{guestError}</p>}
          <button type="submit" disabled={guestJoining} className="btn-ice min-h-11 w-full">
            {guestJoining ? "Entrando..." : "Entrar na sala"}
          </button>
        </form>
        <p className="text-caption text-mist">
          Prefere salvar histórico e avatar?{" "}
          <Link href="/entrar" className="text-ice underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ice">
            Criar conta / entrar
          </Link>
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
        <p role="alert" className="mb-3 text-body-sm text-signal">
          {error ?? "Sala não encontrada."}
        </p>
        <Link
          href="/sala"
          className="btn-ghost min-h-11 inline-flex items-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ice"
        >
          Voltar às salas
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-shelf space-y-3 px-4 py-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-3">
          <Link
            href="/sala"
            className="inline-flex min-h-11 items-center text-body-sm text-mist motion-safe:transition-colors hover:text-ice focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ice"
          >
            ← Salas
          </Link>
          <span className="rounded border border-ice/40 bg-ice/10 px-2 py-0.5 font-mono text-caption uppercase tracking-wider text-ice">
            {roomStatusLabel(roomStatus)}
          </span>
          <span className="rounded border border-hairline bg-panel px-2 py-0.5 font-mono text-caption text-mist">
            {isPublic ? "Pública" : "Somente convite"}
          </span>
          {isHost && (
            <span className="rounded border border-ice bg-ice/20 px-2 py-0.5 font-mono text-caption font-semibold text-ice">
              ★ Você é o Host
            </span>
          )}
          {!user && guestName && (
            <span className="rounded border border-hairline bg-carbon/40 px-2 py-0.5 font-mono text-caption text-mist">
              Convidado: {guestName} ·{" "}
              <Link href="/entrar" className="text-ice underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ice">
                criar conta
              </Link>
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            aria-live="polite"
            aria-label="Copiar link de convite da sala"
            data-selected={copied}
            className="btn-ghost min-h-11 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ice"
            onClick={() => void handleCopyInvite()}
          >
            {copied ? "Convite copiado" : "Copiar convite"}
          </button>
          {isHost &&
            (confirmDelete ? (
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => void handleDeleteRoom()}
                  disabled={deleting}
                  className="btn-danger min-h-11 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ice"
                >
                  {deleting ? "Deletando..." : "Confirmar exclusão"}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="btn-ghost min-h-11 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ice"
                >
                  Cancelar
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="btn-ghost min-h-11 text-signal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ice"
              >
                Deletar sala
              </button>
            ))}
        </div>
      </div>

      {notice && (
        <div
          role="status"
          aria-live="polite"
          className="flex items-center justify-between gap-2 rounded border border-ice/40 bg-ice/10 px-3 py-2 text-body-sm text-ice"
        >
          <span>{notice}</span>
          <button
            type="button"
            aria-label="Fechar aviso"
            onClick={() => setNotice(null)}
            className="min-h-11 min-w-11 shrink-0 rounded text-ice hover:bg-ice/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ice"
          >
            ×
          </button>
        </div>
      )}
      {realtimeError && (
        <p
          role="alert"
          className="rounded border border-signal/40 bg-signal/10 px-3 py-2 text-body-sm text-signal"
        >
          {realtimeError}
        </p>
      )}

      <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
        <div className="min-w-0 space-y-4">
          <div>
            <h1 className="font-display text-display-lg text-snow">
              {episode ? episode.anime.title : room.animeSlug}
            </h1>
            <p className="mt-1 font-display text-body-sm font-medium text-ice tabular-nums">
              EP {room.episodeNumber} · Código {slug}
              {resumeAtSec > 0
                ? ` · Retomada em ${formatPlaybackTime(resumeAtSec)}`
                : ""}
            </p>
            {room.scheduledAt && roomStatus === "SCHEDULED" && (
              <p className="mt-1 text-body-sm text-mist">
                Agendada para {formatDateTime(room.scheduledAt)}
              </p>
            )}
          </div>

          {isHost && (
            <section
              aria-label="Controles exclusivos do host"
              className="flex flex-wrap items-center gap-2 rounded-md border border-ice/30 bg-panel p-3"
            >
              <span className="mr-1 font-mono text-caption uppercase tracking-wider text-ice">
                Host:
              </span>
              <button
                type="button"
                aria-pressed={controlLocked}
                aria-label={
                  controlLocked
                    ? "Destravar controles do player para convidados"
                    : "Travar controles do player somente para o host"
                }
                onClick={() =>
                  socket?.emit("hostAction", {
                    slug,
                    action: "toggleLock",
                    locked: !controlLocked,
                  })
                }
                className="btn-ghost min-h-11 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ice"
              >
                {controlLocked ? "Player travado" : "Player destravado"}
              </button>
              <button
                type="button"
                aria-expanded={hostMenuOpen}
                onClick={() => setHostMenuOpen((open) => !open)}
                className="btn-ghost min-h-11 sm:hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ice"
              >
                {hostMenuOpen ? "Ocultar ações" : "Mais controles"}
              </button>
              <div
                className={`${hostMenuOpen ? "flex" : "hidden"} w-full flex-wrap items-center gap-2 sm:flex sm:w-auto`}
              >
                {roomStatus === "SCHEDULED" && (
                  <button
                    type="button"
                    onClick={() =>
                      socket?.emit("hostAction", { slug, action: "startRoom" })
                    }
                    className="btn-ice min-h-11 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ice"
                  >
                    Iniciar sala agora
                  </button>
                )}
                <button
                  type="button"
                  disabled={busyHostAction}
                  onClick={() => void handleToggleVisibility()}
                  className="btn-ghost min-h-11 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ice"
                >
                  {isPublic ? "Tornar somente convite" : "Tornar pública"}
                </button>
                <button
                  type="button"
                  disabled={busyHostAction}
                  onClick={() => void handleGenerateInvite()}
                  className="btn-ghost min-h-11 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ice"
                >
                  Gerar novo convite
                </button>
                <button
                  type="button"
                  disabled={busyHostAction}
                  onClick={() => void handleRevokeInvite()}
                  className="btn-ghost min-h-11 text-signal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ice"
                >
                  Revogar convite
                </button>
                {roomStatus !== "ENDED" && (
                  <button
                    type="button"
                    onClick={() =>
                      socket?.emit("hostAction", { slug, action: "endRoom" })
                    }
                    className="btn-ghost min-h-11 text-signal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ice"
                  >
                    Encerrar sala
                  </button>
                )}
              </div>
            </section>
          )}

          {joined &&
            participants.length > 0 &&
            !participants.some((p) => p.isHost) && (
              <p role="status" className="text-caption text-mist">
                O host saiu. A reprodução ficará pausada até ele voltar.
              </p>
            )}

          <div className="w-full overflow-hidden rounded-md border border-hairline bg-black">
            {roomStatus === "ENDED" ? (
              <div className="flex aspect-video w-full max-h-[70dvh] flex-col items-center justify-center gap-3 p-4 text-center">
                <p className="text-body-sm font-medium text-snow">
                  Esta sala foi encerrada.
                </p>
                <Link href="/sala" className="btn-ghost min-h-11 inline-flex items-center">
                  Voltar às salas
                </Link>
              </div>
            ) : sourceError ? (
              <div className="flex aspect-video w-full max-h-[70dvh] flex-col items-center justify-center gap-3 p-4 text-center">
                <p className="text-body-sm text-signal">{sourceError}</p>
                <button
                  type="button"
                  onClick={() => setSourceRetryKey((k) => k + 1)}
                  className="btn-ghost min-h-11"
                >
                  Tentar novamente
                </button>
              </div>
            ) : loadingSource ? (
              <EpisodeLoadingState />
            ) : source ? (
              <SyncedVideoPlayer
                src={isProxyEmbed(source.src) ? "" : source.src}
                embedUrl={
                  source.embedUrl ??
                  (isProxyEmbed(source.src) ? source.src : null)
                }
                posterUrl={
                  source.thumbnailUrl ?? episode?.thumbnailUrl ?? undefined
                }
                animeSlug={room.animeSlug}
                episodeNumber={room.episodeNumber}
                animeTitle={episode?.anime.title}
                socket={socket}
                roomSlug={slug}
                isHost={isHost}
                currentUserId={userId ?? undefined}
                controlLocked={controlLocked || Boolean(effectiveGuestToken)}
                resumeAtSec={resumeAtSec}
                onPlaybackError={(t) => void handleRefreshSource(t)}
              />
            ) : (
              <div className="flex aspect-video w-full max-h-[70dvh] flex-col items-center justify-center gap-3 p-4 text-center">
                <p className="text-body-sm text-mist">
                  Vídeo não disponível para esta sala.
                </p>
                <button
                  type="button"
                  onClick={() => setSourceRetryKey((k) => k + 1)}
                  className="btn-ghost min-h-11"
                >
                  Tentar novamente
                </button>
              </div>
            )}
          </div>

          {!isHost && (
            <p className="text-caption text-mist">
              {effectiveGuestToken
                ? "Modo convidado · controles sincronizados pelo host. Crie uma conta para recursos completos."
                : controlLocked
                  ? "Player travado pelo host. Toque no vídeo para ver os controles de áudio e tela cheia."
                  : "Player destravado pelo host · controles sincronizados com a sala."}
            </p>
          )}

          <section
            aria-labelledby="queue-heading"
            className="rounded-md border border-hairline bg-panel p-4 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2
                id="queue-heading"
                className="font-display text-lg text-snow"
              >
                Fila de episódios ({pendingCount} pendentes)
              </h2>
              {isHost ? (
                <button
                  type="button"
                  disabled={!pendingCount || roomStatus === "ENDED"}
                  aria-label="Pular para o próximo episódio da fila"
                  onClick={() =>
                    socket?.emit("hostAction", { slug, action: "skip" })
                  }
                  className="btn-ice min-h-11 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ice disabled:opacity-50"
                >
                  Próximo episódio →
                </button>
              ) : (
                <span className="font-mono text-caption text-mist">
                  Somente leitura
                </span>
              )}
            </div>

            {queueItems.length === 0 ? (
              <p className="text-body-sm text-mist">
                Nenhum episódio na fila ainda.
              </p>
            ) : (
              <ol className="space-y-2">
                {queueItems.map((item, idx) => (
                  <li
                    key={item.id}
                    className={`flex flex-wrap items-center justify-between gap-2 rounded border px-3 py-2 ${
                      item.status === "PLAYING"
                        ? "border-ice/50 bg-ice/10"
                        : "border-hairline bg-ink/40"
                    }`}
                  >
                    <div className="min-w-0">
                      <span className="font-sans text-body-sm font-medium text-snow">
                        {item.animeSlug} · EP {item.episodeNumber}
                      </span>
                      <span className="ml-2 rounded bg-hairline/40 px-1.5 py-0.5 font-mono text-caption text-mist">
                        {QUEUE_STATUS_LABEL[item.status]}
                      </span>
                    </div>
                    {isHost && roomStatus !== "ENDED" && (
                      <div className="flex flex-wrap items-center gap-1">
                        <button
                          type="button"
                          disabled={idx === 0}
                          aria-label={`Mover episódio ${item.episodeNumber} para cima`}
                          onClick={() => moveQueueItem(idx, -1)}
                          className="btn-ghost min-h-11 min-w-11 px-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ice disabled:opacity-40"
                        >
                          ↑
                        </button>
                        <button
                          type="button"
                          disabled={idx === queueItems.length - 1}
                          aria-label={`Mover episódio ${item.episodeNumber} para baixo`}
                          onClick={() => moveQueueItem(idx, 1)}
                          className="btn-ghost min-h-11 min-w-11 px-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ice disabled:opacity-40"
                        >
                          ↓
                        </button>
                        {item.status !== "PLAYING" && (
                          <button
                            type="button"
                            aria-label={`Remover episódio ${item.episodeNumber} da fila`}
                            onClick={() =>
                              socket?.emit("hostAction", {
                                slug,
                                action: "remove",
                                itemId: item.id,
                              })
                            }
                            className="btn-ghost min-h-11 px-3 text-signal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ice"
                          >
                            Remover
                          </button>
                        )}
                      </div>
                    )}
                  </li>
                ))}
              </ol>
            )}

            {isHost && roomStatus !== "ENDED" && (
              <form
                className="flex flex-wrap items-end gap-2 pt-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  const form = e.currentTarget;
                  const epNum = Number(new FormData(form).get("episode"));
                  if (Number.isInteger(epNum) && epNum >= 1) {
                    socket?.emit("hostAction", {
                      slug,
                      action: "add",
                      episode: epNum,
                    });
                    form.reset();
                  }
                }}
              >
                <label className="text-caption text-mist">
                  Adicionar episódio
                  <input
                    className="field mt-1 block min-h-11 w-28 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ice"
                    aria-label="Número do episódio para adicionar"
                    name="episode"
                    type="number"
                    min={1}
                    defaultValue={room.episodeNumber + 1}
                    required
                  />
                </label>
                <button
                  type="submit"
                  className="btn-ice min-h-11 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ice"
                >
                  Adicionar à fila
                </button>
              </form>
            )}
          </section>
        </div>

        <aside
          aria-label="Participantes e chat da sala"
          className="flex h-[560px] flex-col rounded-md border border-hairline bg-panel lg:h-[640px]"
        >
          <div className="flex items-center justify-between border-b border-hairline px-3 py-2">
            <span className="font-mono text-body-sm font-medium text-ice">
              Chat da sala
            </span>
            <div className="flex items-center gap-2">
              <span
                className={`h-2 w-2 rounded-full ${connected ? "bg-ice" : "bg-signal"}`}
              />
              <span className="text-caption text-mist tabular-nums">
                {participants.length}/{room.maxParticipants} online
              </span>
            </div>
          </div>

          {participants.length > 0 && (
            <div className="max-h-40 space-y-1.5 overflow-y-auto border-b border-hairline px-3 py-2">
              {participants.map((p) => {
                const displayName = p.userName ?? p.name ?? "Anônimo";
                const participantFrameClass = p.isVip
                  ? vipFrameClass(p.vipAvatarFrame, true)
                  : "";
                const participantNameStyle = p.isVip
                  ? vipNameClass(p.vipNameStyle, true)
                  : "";
                return (
                  <div
                    key={p.userId}
                    className="flex flex-wrap items-center justify-between gap-1 rounded bg-hairline/25 px-2 py-1 text-caption"
                  >
                    <div className="inline-flex min-w-0 items-center gap-1">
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
                            name={displayName}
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
                          {displayName}
                        </span>
                      </UserProfilePreview>
                      {p.isVip && (
                        <VipBadge
                          size="sm"
                          tier={p.vipTier}
                          months={p.vipMonths}
                        />
                      )}
                      {p.isHost && (
                        <span
                          aria-label="Host"
                          className="font-mono text-ice"
                        >
                          ★ Host
                        </span>
                      )}
                    </div>

                    {isHost && !p.isHost && (
                      <div className="flex flex-wrap items-center gap-1">
                        {confirmMemberAction?.userId === p.userId ? (
                          <>
                            <button
                              type="button"
                              aria-label={
                                confirmMemberAction.type === "kick"
                                  ? `Confirmar remoção de ${displayName}`
                                  : `Confirmar transferência de host para ${displayName}`
                              }
                              className={`min-h-11 px-2 text-caption focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ice ${
                                confirmMemberAction.type === "kick"
                                  ? "btn-danger"
                                  : "btn-ice"
                              }`}
                              onClick={() => {
                                socket?.emit("hostAction", {
                                  slug,
                                  action: confirmMemberAction.type,
                                  userId: p.userId,
                                });
                                setConfirmMemberAction(null);
                              }}
                            >
                              {confirmMemberAction.type === "kick"
                                ? "Confirmar expulsão"
                                : "Confirmar host"}
                            </button>
                            <button
                              type="button"
                              className="btn-ghost min-h-11 px-2 text-caption focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ice"
                              onClick={() => setConfirmMemberAction(null)}
                            >
                              Cancelar
                            </button>
                          </>
                        ) : (
                          <>
                            {!p.isGuest && (
                              <button
                                type="button"
                                aria-label={`Transferir host para ${displayName}`}
                                className="btn-ghost min-h-11 px-2 text-caption focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ice"
                                onClick={() =>
                                  setConfirmMemberAction({
                                    type: "transferHost",
                                    userId: p.userId,
                                  })
                                }
                              >
                                Passar host
                              </button>
                            )}
                            <button
                              type="button"
                              aria-label={`Remover ${displayName} da sala`}
                              className="btn-ghost min-h-11 px-2 text-caption text-signal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ice"
                              onClick={() =>
                                setConfirmMemberAction({
                                  type: "kick",
                                  userId: p.userId,
                                })
                              }
                            >
                              Expulsar
                            </button>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          <div className="relative min-h-0 flex-1">
            <div
              ref={messagesRef}
              onScroll={handleChatScroll}
              className="h-full space-y-2 overflow-y-auto p-3"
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
                    {msg.user?.isGuest ? (
                      <span className="font-sans font-medium text-mist">
                        {msg.user.name ?? "Convidado"}{" "}
                        <span className="font-mono text-[10px] uppercase text-ice/70">
                          convidado
                        </span>
                      </span>
                    ) : (
                      <UserProfilePreview
                        user={msg.user}
                        className={`font-sans font-medium ${msgNameStyle || "text-ice"}`}
                      >
                        {msg.user.userName ?? msg.user.name ?? "Anônimo"}
                      </UserProfilePreview>
                    )}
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
                    : <span className="text-mist">{msg.content}</span>
                  </div>
                );
              })}
            </div>
            {unreadMessages > 0 && (
              <button
                type="button"
                onClick={() => scrollChatToBottom()}
                className="absolute bottom-2 left-1/2 -translate-x-1/2 rounded-full bg-ice px-3 py-1 text-caption font-medium text-ink shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-snow"
              >
                {unreadMessages}{" "}
                {unreadMessages === 1 ? "nova mensagem" : "novas mensagens"} ↓
              </button>
            )}
          </div>

          <form onSubmit={sendMessage} className="border-t border-hairline p-2">
            <div
              aria-live="polite"
              className={
                recentReactions.length > 0
                  ? "mb-1.5 flex flex-wrap gap-1.5"
                  : "sr-only"
              }
            >
              {recentReactions.map((reaction) => (
                <span
                  key={reaction.id}
                  className="inline-flex items-center gap-1 rounded-full border border-ice/30 bg-ice/10 px-2 py-0.5 text-caption text-snow"
                >
                  <span>{reaction.emoji}</span>
                  {reaction.userName && (
                    <span className="max-w-20 truncate text-mist">
                      {reaction.userName}
                    </span>
                  )}
                </span>
              ))}
            </div>
            <div className="mb-1.5 flex items-center gap-1.5">
              {["🔥", "😂", "👏", "😭", "❤️", "😮"].map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  aria-label={`Reagir com ${emoji}`}
                  disabled={!connected || roomStatus === "ENDED"}
                  onClick={() =>
                    socketRef.current?.emit("chatReaction", { slug, emoji })
                  }
                  className="inline-flex min-h-9 min-w-9 items-center justify-center rounded border border-hairline bg-carbon/40 text-sm transition-colors hover:border-ice/50 hover:bg-ice/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ice disabled:opacity-40"
                >
                  {emoji}
                </button>
              ))}
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder={
                  roomStatus === "ENDED" ? "Sala encerrada" : "Mensagem..."
                }
                aria-label="Mensagem"
                maxLength={500}
                disabled={roomStatus === "ENDED"}
                className="field min-h-11 flex-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ice disabled:opacity-50"
              />
              <button
                type="submit"
                disabled={!input.trim() || !connected || roomStatus === "ENDED"}
                aria-label="Enviar mensagem"
                className="btn-ice min-h-11 min-w-11 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ice"
              >
                →
              </button>
            </div>
          </form>
        </aside>
      </div>
    </div>
  );
}
