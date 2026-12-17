"use client";

import { useEffect, useRef, useState } from "react";
import Image from "@/runtime/image";
import Link from "@/runtime/link";
import { api, ApiError, type ProfileBackgroundOption } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { useVipStatus } from "@/features/vip/useVipStatus";

const MAX_SOURCE_BYTES = 20 * 1024 * 1024;
const MAX_OUTPUT_BYTES = 1024 * 1024;
const MAX_VIP_ANIMATED_BYTES = 2 * 1024 * 1024;
const WIDTH = 1600;
const HEIGHT = 520;
const STATIC_ACCEPT = ["image/jpeg", "image/png"];
const VIP_ACCEPT = ["image/jpeg", "image/png", "image/gif", "image/webp"];
const ANIMATED_TYPES = ["image/gif", "image/webp"];

async function cropCover(file: File, x: number, y: number): Promise<File> {
  const image = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const context = canvas.getContext("2d");
  if (!context) {
    image.close();
    throw new Error("Não foi possível recortar a imagem.");
  }

  const scale = Math.max(WIDTH / image.width, HEIGHT / image.height);
  const scaledWidth = image.width * scale;
  const scaledHeight = image.height * scale;
  context.drawImage(
    image,
    -(scaledWidth - WIDTH) * (x / 100),
    -(scaledHeight - HEIGHT) * (y / 100),
    scaledWidth,
    scaledHeight,
  );
  image.close();

  for (const quality of [0.9, 0.78, 0.66, 0.54, 0.42]) {
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", quality),
    );
    if (blob && blob.size <= MAX_OUTPUT_BYTES) {
      return new File([blob], file.name.replace(/\.[^.]+$/, ".jpg"), {
        type: "image/jpeg",
        lastModified: file.lastModified,
      });
    }
  }
  throw new Error("Não foi possível reduzir a capa para até 1MB.");
}

export function ProfileCoverSettings() {
  const { user, refreshUser } = useAuth();
  const { isVip } = useVipStatus();
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [x, setX] = useState(50);
  const [y, setY] = useState(50);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const [backgrounds, setBackgrounds] = useState<ProfileBackgroundOption[]>([]);
  const [bgLoading, setBgLoading] = useState(true);
  const [selectedBgKey, setSelectedBgKey] = useState<string | null>(
    user?.profileBackground?.key ?? null,
  );
  const [bgBusyKey, setBgBusyKey] = useState<string | null>(null);
  const [bgMessage, setBgMessage] = useState("");
  const [bgError, setBgError] = useState("");

  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview);
    },
    [preview],
  );

  useEffect(() => {
    if (user?.profileBackground !== undefined) {
      setSelectedBgKey(user.profileBackground?.key ?? null);
    }
  }, [user?.profileBackground]);

  const userId = user?.id;
  const userHandle = user?.userName ?? userId;
  const shouldFetchPublicBg =
    user?.profileBackground === undefined && Boolean(userId);

  useEffect(() => {
    let active = true;
    setBgLoading(true);
    Promise.all([
      api.listProfileBackgrounds(),
      shouldFetchPublicBg && userHandle
        ? api.getPublicProfile(userHandle).catch(() => null)
        : Promise.resolve(null),
    ])
      .then(([items, publicProfile]) => {
        if (!active) return;
        setBackgrounds(items);
        if (publicProfile) {
          setSelectedBgKey(publicProfile.profileBackground?.key ?? null);
        }
        setBgError("");
      })
      .catch(() => {
        if (active) {
          setBgError("Não foi possível carregar os fundos da galeria.");
        }
      })
      .finally(() => {
        if (active) setBgLoading(false);
      });
    return () => {
      active = false;
    };
  }, [shouldFetchPublicBg, userHandle]);

  const isAnimatedFile = Boolean(
    file && isVip && ANIMATED_TYPES.includes(file.type.toLowerCase()),
  );

  const activeGalleryBg =
    backgrounds.find(
      (bg) => bg.key === selectedBgKey && (!bg.vipOnly || isVip),
    ) ?? null;

  function cancelCrop() {
    setFile(null);
    setPreview((current) => {
      if (current) URL.revokeObjectURL(current);
      return null;
    });
    if (inputRef.current) inputRef.current.value = "";
  }

  function onFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    setMessage("");
    setError("");
    const next = event.target.files?.[0];
    if (!next) return;
    const mime = next.type.toLowerCase();
    const allowed = isVip ? VIP_ACCEPT : STATIC_ACCEPT;
    if (!allowed.includes(mime)) {
      setError(
        !isVip && ANIMATED_TYPES.includes(mime)
          ? "Capa animada (GIF ou WebP) é exclusiva para assinantes VIP. Formatos padrão: JPG ou PNG."
          : isVip
            ? "Formato inválido. Envie JPG, PNG, GIF ou WebP."
            : "Formato inválido. Envie JPG ou PNG.",
      );
      return;
    }

    if (isVip && ANIMATED_TYPES.includes(mime)) {
      if (next.size > MAX_VIP_ANIMATED_BYTES) {
        setError("Capa animada muito grande. O limite para GIF/WebP é 2MB.");
        return;
      }
      setX(50);
      setY(50);
      setFile(next);
      setPreview(URL.createObjectURL(next));
      return;
    }

    if (next.size > MAX_SOURCE_BYTES) {
      setError("Imagem muito grande. O limite é 20MB.");
      return;
    }
    setX(50);
    setY(50);
    setFile(next);
    setPreview(URL.createObjectURL(next));
  }

  async function saveCover(event: React.FormEvent) {
    event.preventDefault();
    if (!file || busy) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const payload = isAnimatedFile ? file : await cropCover(file, x, y);
      await api.uploadProfileCover(payload);
      await refreshUser();
      cancelCrop();
      setMessage("Capa atualizada.");
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Não foi possível salvar a capa.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function removeCover() {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await api.deleteProfileCover();
      await refreshUser();
      setMessage("Capa removida. O visual padrão foi restaurado.");
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Não foi possível remover a capa.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function selectBackground(key: string | null) {
    if (bgBusyKey !== null) return;
    setBgBusyKey(key ?? "__none__");
    setBgError("");
    setBgMessage("");
    try {
      const res = await api.setProfileBackground(key);
      setSelectedBgKey(res.profileBackground?.key ?? null);
      await refreshUser();
      setBgMessage(
        res.profileBackground
          ? `Fundo "${res.profileBackground.name}" aplicado.`
          : "Fundo da galeria removido.",
      );
    } catch (err) {
      setBgError(
        err instanceof ApiError
          ? err.message
          : "Não foi possível alterar o fundo do perfil.",
      );
    } finally {
      setBgBusyKey(null);
    }
  }

  return (
    <section className="border border-hairline bg-panel p-6">
      <div className="mb-4">
        <h2 className="font-display text-display-lg text-snow">
          Capa do perfil
        </h2>
        <p className="text-body-sm text-mist">
          {isVip
            ? "JPG ou PNG (até 20MB, com recorte), ou GIF/WebP animado até 2MB (VIP)."
            : "JPG ou PNG, até 20MB. Ajuste o recorte antes de salvar."}
        </p>
      </div>

      {message && (
        <p role="status" className="mb-4 text-body-sm text-ice">
          {message}
        </p>
      )}
      {error && (
        <p role="alert" className="mb-4 text-body-sm text-signal">
          {error}
        </p>
      )}

      {preview ? (
        <form onSubmit={saveCover} className="space-y-4">
          <div className="relative aspect-[1600/520] overflow-hidden bg-ink">
            <Image
              src={preview}
              alt="Prévia do recorte da capa"
              fill
              unoptimized
              sizes="(max-width: 768px) 100vw, 700px"
              className="object-cover"
              style={
                isAnimatedFile ? undefined : { objectPosition: `${x}% ${y}%` }
              }
            />
          </div>
          {isAnimatedFile ? (
            <p className="text-caption text-mist">
              Arquivos GIF/WebP animados são enviados diretamente sem recorte
              manual para preservar a animação.
            </p>
          ) : (
            <>
              <label className="block">
                <span className="mb-1 block text-caption text-mist">
                  Enquadramento horizontal
                </span>
                <input
                  type="range"
                  min="0"
                  max="100"
                  value={x}
                  onChange={(event) => setX(Number(event.target.value))}
                  aria-label="Enquadramento horizontal da capa"
                  className="w-full accent-ice"
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-caption text-mist">
                  Enquadramento vertical
                </span>
                <input
                  type="range"
                  min="0"
                  max="100"
                  value={y}
                  onChange={(event) => setY(Number(event.target.value))}
                  aria-label="Enquadramento vertical da capa"
                  className="w-full accent-ice"
                />
              </label>
            </>
          )}
          <div className="flex flex-wrap gap-2">
            <button type="submit" disabled={busy} className="btn-ice">
              {busy ? "Salvando..." : "Salvar capa"}
            </button>
            <button
              type="button"
              onClick={cancelCrop}
              disabled={busy}
              className="btn-ghost"
            >
              Cancelar
            </button>
          </div>
        </form>
      ) : (
        <div className="space-y-3">
          <div className="relative aspect-[1600/520] overflow-hidden bg-ink">
            {user?.profileCover ? (
              <Image
                src={user.profileCover}
                alt="Capa atual do perfil"
                fill
                unoptimized
                sizes="700px"
                className="object-cover"
              />
            ) : activeGalleryBg ? (
              <Image
                src={activeGalleryBg.imageUrl}
                alt={`Fundo atual: ${activeGalleryBg.name}`}
                fill
                unoptimized
                sizes="700px"
                className="object-cover"
              />
            ) : (
              <div className="profile-cover h-full" aria-label="Capa padrão" />
            )}
          </div>
          <input
            ref={inputRef}
            type="file"
            accept={
              isVip
                ? "image/jpeg,image/png,image/gif,image/webp"
                : "image/jpeg,image/png"
            }
            className="hidden"
            onChange={onFileChange}
          />
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="btn-ghost"
            >
              {user?.profileCover ? "Trocar capa" : "Enviar capa"}
            </button>
            {user?.profileCover && (
              <button
                type="button"
                onClick={removeCover}
                disabled={busy}
                className="btn-ghost"
              >
                {busy ? "Removendo..." : "Remover capa"}
              </button>
            )}
          </div>
        </div>
      )}

      {/* ── Fundos pré-definidos da galeria ── */}
      <div className="mt-6 border-t border-hairline pt-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-xl text-snow">
              Fundos pré-definidos da galeria
            </h3>
            <p className="text-caption text-mist">
              Escolha um fundo pronto da galeria caso não esteja usando capa
              própria.
            </p>
          </div>
          {!isVip && backgrounds.some((bg) => bg.vipOnly) && (
            <Link
              href="/vip"
              className="font-mono text-caption uppercase tracking-wider text-ice underline"
            >
              Desbloquear fundos VIP
            </Link>
          )}
        </div>

        {user?.profileCover && (
          <p className="mb-3 text-caption text-mist-soft">
            Sua capa personalizada enviada acima tem prioridade sobre o fundo da
            galeria até ser removida.
          </p>
        )}

        {bgMessage && (
          <p
            role="status"
            aria-live="polite"
            className="mb-3 text-body-sm text-ice"
          >
            {bgMessage}
          </p>
        )}
        {bgError && (
          <p role="alert" className="mb-3 text-body-sm text-signal">
            {bgError}
          </p>
        )}

        {bgLoading ? (
          <div
            className="grid grid-cols-2 gap-3 sm:grid-cols-3"
            aria-busy="true"
          >
            <div className="h-24 animate-pulse bg-mist/10" />
            <div className="h-24 animate-pulse bg-mist/10" />
            <div className="h-24 animate-pulse bg-mist/10" />
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <button
              type="button"
              aria-pressed={selectedBgKey === null}
              disabled={bgBusyKey !== null}
              onClick={() => void selectBackground(null)}
              className={`flex min-h-24 flex-col justify-between border p-2 text-left transition-colors disabled:opacity-60 ${
                selectedBgKey === null
                  ? "border-ice bg-ice/10"
                  : "border-hairline bg-ink/50 hover:border-ice/50"
              }`}
            >
              <div className="profile-cover aspect-[1600/520] w-full" />
              <span className="mt-2 block text-caption font-medium text-snow">
                {bgBusyKey === "__none__" ? "Aplicando..." : "Sem fundo"}
              </span>
            </button>

            {backgrounds.map((bg) => {
              const selected = selectedBgKey === bg.key;
              const locked = Boolean(bg.vipOnly && !isVip);
              const savingThis = bgBusyKey === bg.key;
              return (
                <button
                  key={bg.key}
                  type="button"
                  aria-pressed={selected}
                  disabled={locked || bgBusyKey !== null}
                  onClick={() => {
                    if (!locked) void selectBackground(bg.key);
                  }}
                  title={
                    locked
                      ? `${bg.name} — exclusivo para assinantes VIP`
                      : bg.name
                  }
                  className={`flex min-h-24 flex-col justify-between border p-2 text-left transition-colors ${
                    locked
                      ? "cursor-not-allowed border-hairline bg-ink/40 opacity-60"
                      : selected
                        ? "border-ice bg-ice/10"
                        : "border-hairline bg-ink/50 hover:border-ice/50"
                  }`}
                >
                  <div className="relative aspect-[1600/520] w-full overflow-hidden bg-ink">
                    <Image
                      src={bg.imageUrl}
                      alt={bg.name}
                      fill
                      unoptimized
                      sizes="240px"
                      className="object-cover"
                    />
                    {bg.vipOnly && (
                      <span className="absolute right-1.5 top-1.5 rounded-full border border-ice/50 bg-ink/85 px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider text-ice">
                        VIP
                      </span>
                    )}
                  </div>
                  <span className="mt-2 flex items-center justify-between gap-1 text-caption font-medium text-snow">
                    <span className="truncate">
                      {savingThis ? "Aplicando..." : bg.name}
                    </span>
                    {locked && (
                      <span className="shrink-0 font-mono text-[10px] uppercase text-mist">
                        Bloqueado
                      </span>
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
