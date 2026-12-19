"use client";

import { useEffect, useState } from "react";
import Link from "@/runtime/link";
import { Avatar } from "@/components/common/Avatar";
import {
  VIP_AVATAR_FRAME_OPTIONS,
  VIP_NAME_STYLE_OPTIONS,
  vipFrameClass,
  vipNameClass,
} from "@/features/vip/cosmetics";
import { VipBadge } from "@/features/vip/VipBadge";
import { useVipStatus } from "@/features/vip/useVipStatus";
import {
  ApiError,
  request,
  type VipAvatarFrame,
  type VipNameStyle,
} from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { displayName } from "@/lib/displayName";

export function VipCosmeticsCard() {
  const { user, refreshUser } = useAuth();
  const { isVip, vipMonths } = useVipStatus();

  const [vipNameStyle, setVipNameStyle] = useState<VipNameStyle | null>(
    user?.vipNameStyle ?? null,
  );
  const [vipAvatarFrame, setVipAvatarFrame] = useState<VipAvatarFrame | null>(
    user?.vipAvatarFrame ?? null,
  );
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    setVipNameStyle(user?.vipNameStyle ?? null);
    setVipAvatarFrame(user?.vipAvatarFrame ?? null);
  }, [user?.vipNameStyle, user?.vipAvatarFrame]);

  if (!user) return null;

  const userDisplayName = displayName(user);
  const previewNameClass = vipNameClass(vipNameStyle, isVip);
  const previewFrameClass = vipFrameClass(vipAvatarFrame, isVip);
  const hadPriorVip = Boolean(
    user.vipNameStyle ||
      user.vipAvatarFrame ||
      user.vipExpiresAt ||
      vipMonths > 0,
  );

  async function handleSave(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!isVip || saving) return;
    setSaving(true);
    setMessage("");
    setError("");
    try {
      await request("/vip/cosmetics", {
        method: "PATCH",
        body: JSON.stringify({ vipNameStyle, vipAvatarFrame }),
      });
      await refreshUser();
      setMessage("Personalização VIP salva com sucesso.");
    } catch (cause) {
      setError(
        cause instanceof ApiError
          ? cause.message
          : "Não foi possível salvar a personalização VIP.",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="min-w-0 border border-hairline bg-panel p-5 sm:p-6">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl uppercase text-snow">
            Personalização VIP
          </h2>
          <p className="text-body-sm text-mist">
            Cor e gradiente do nome, moldura do avatar e badge evolutivo no
            perfil, comentários e salas.
          </p>
        </div>
        <VipBadge months={vipMonths} />
      </div>

      {/* Prévia ao vivo */}
      <div className="mb-5 border border-hairline bg-ink/60 p-4">
        <p className="mb-3 font-mono text-caption uppercase tracking-wider text-mist">
          Prévia ao vivo
        </p>
        <div className="flex flex-wrap items-center gap-4">
          <div
            className={`rounded-full ${
              previewFrameClass
                ? `${previewFrameClass} ring-offset-2 ring-offset-ink`
                : "ring-2 ring-hairline"
            }`}
          >
            <Avatar name={userDisplayName} src={user.avatar} size={56} />
          </div>
          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <span
                className={`inline-block font-display text-display-lg ${
                  previewNameClass || "text-snow"
                }`}
              >
                {userDisplayName}
              </span>
              <VipBadge months={vipMonths} />
            </div>
            <p className="font-mono text-caption text-mist-soft">
              @{user.userName ?? user.id}
            </p>
          </div>
        </div>
      </div>

      {!isVip && (
        <div className="mb-5 border border-ice/35 bg-ice/10 p-4">
          <p className="text-body-sm text-snow">
            A personalização estilo Nitro (cores e gradientes no nome, molduras
            de avatar, avatar/capa animados e fundos da galeria) é desbloqueada
            com o <strong>AnimeSice VIP</strong>.
          </p>
          <p className="mt-1.5 text-caption text-mist">
            {hadPriorVip
              ? "Suas preferências VIP anteriores permanecem salvas e pausadas até você renovar o plano."
              : "Caso você já possua preferências salvas anteriormente, elas permanecem pausadas até a renovação."}
          </p>
          <Link href="/vip" className="btn-ice mt-3">
            {hadPriorVip ? "Renovar AnimeSice VIP" : "Desbloquear com VIP"}
          </Link>
        </div>
      )}

      {message && (
        <p
          role="status"
          aria-live="polite"
          className="mb-4 border border-ice/40 bg-ice/10 p-3 text-body-sm text-ice"
        >
          {message}
        </p>
      )}
      {error && (
        <p
          role="alert"
          className="mb-4 border border-signal/40 bg-signal/10 p-3 text-body-sm text-signal"
        >
          {error}
        </p>
      )}

      <form onSubmit={handleSave} className="space-y-5">
        <fieldset disabled={!isVip || saving} className="space-y-5">
          <div>
            <p className="mb-2 font-mono text-caption uppercase tracking-wider text-mist">
              Estilo do nome
            </p>
            <div className="grid gap-2 sm:grid-cols-2">
              <button
                type="button"
                aria-pressed={vipNameStyle === null}
                onClick={() => setVipNameStyle(null)}
                className={`min-h-11 border p-3 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                  vipNameStyle === null
                    ? "border-ice bg-ice/10"
                    : "border-hairline bg-ink/50 hover:border-ice/50"
                }`}
              >
                <span className="block font-display text-body font-semibold text-snow">
                  Padrão
                </span>
                <span className="mt-0.5 block text-caption text-mist">
                  Cor padrão sem efeito especial.
                </span>
              </button>

              {VIP_NAME_STYLE_OPTIONS.map((option) => {
                const selected = vipNameStyle === option.key;
                return (
                  <button
                    key={option.key}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setVipNameStyle(option.key)}
                    className={`min-h-11 border p-3 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                      selected
                        ? "border-ice bg-ice/10"
                        : "border-hairline bg-ink/50 hover:border-ice/50"
                    }`}
                  >
                    <span
                      className={`inline-block font-display text-body font-semibold ${option.textClass}`}
                    >
                      {option.label}
                    </span>
                    <span className="mt-0.5 block text-caption text-mist">
                      {option.description}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <p className="mb-2 font-mono text-caption uppercase tracking-wider text-mist">
              Moldura do avatar
            </p>
            <div className="grid gap-2 sm:grid-cols-2">
              <button
                type="button"
                aria-pressed={vipAvatarFrame === null}
                onClick={() => setVipAvatarFrame(null)}
                className={`flex min-h-11 items-center gap-3 border p-3 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                  vipAvatarFrame === null
                    ? "border-ice bg-ice/10"
                    : "border-hairline bg-ink/50 hover:border-ice/50"
                }`}
              >
                <span
                  aria-hidden="true"
                  className="h-7 w-7 shrink-0 rounded-full bg-panel ring-2 ring-hairline"
                />
                <span className="min-w-0">
                  <span className="block font-display text-body font-semibold text-snow">
                    Padrão
                  </span>
                  <span className="block text-caption text-mist">
                    Sem moldura luminosa.
                  </span>
                </span>
              </button>

              {VIP_AVATAR_FRAME_OPTIONS.map((option) => {
                const selected = vipAvatarFrame === option.key;
                return (
                  <button
                    key={option.key}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setVipAvatarFrame(option.key)}
                    className={`flex min-h-11 items-center gap-3 border p-3 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                      selected
                        ? "border-ice bg-ice/10"
                        : "border-hairline bg-ink/50 hover:border-ice/50"
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`h-7 w-7 shrink-0 rounded-full bg-panel ${option.ringClass}`}
                    />
                    <span className="min-w-0">
                      <span className="block font-display text-body font-semibold text-snow">
                        {option.label}
                      </span>
                      <span className="block text-caption text-mist">
                        {option.description}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </fieldset>

        <button
          type="submit"
          disabled={!isVip || saving}
          className="btn-ice w-full justify-center sm:w-auto"
        >
          {saving ? "Salvando..." : "Salvar personalização"}
        </button>
      </form>
    </section>
  );
}
