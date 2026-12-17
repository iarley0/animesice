"use client";

import {
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import Link from "@/runtime/link";
import { updateQuery, usePathname, useRouter, useSearchParams } from "@/runtime/navigation";
import { Modal } from "@/components/common/Modal";
import {
  ApiError,
  request,
  type VipOrderResponse,
  type VipOrderStatus,
  type VipPackageItem,
  type VipPublicData,
} from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { DiscordLinkCard } from "@/features/vip/DiscordLinkCard";
import { VipBadge } from "@/features/vip/VipBadge";
import { canStackVipPackage, formatBrlCents } from "@/features/vip/logic";
import { useVipOrder } from "@/features/vip/useVipOrder";
import { useVipStatus } from "@/features/vip/useVipStatus";

const ORDER_STATUS_LABELS: Record<VipOrderStatus, string> = {
  PENDING: "Aguardando pagamento",
  PAID: "Pagamento confirmado",
  EXPIRED: "PIX expirado",
  CANCELLED: "Cancelado",
  REVERSED: "Estornado",
};

const BENEFITS = [
  {
    title: "Navegação sem anúncios",
    detail:
      "Remove todos os banners do site e oculta o modal de doações e avisos de adblock enquanto o VIP estiver ativo.",
    tag: "Ativo agora",
  },
  {
    title: "Badge evolutivo VIP",
    detail:
      "Selo exclusivo exibido no seu perfil, comentários e salas, evoluindo de Cristal a Lendário conforme seus meses acumulados.",
    tag: "Ativo agora",
  },
  {
    title: "Cargo automático no Discord",
    detail:
      "Vincule seu Discord e receba o cargo VIP automaticamente no servidor, sincronizado com a validade do seu plano.",
    tag: "Ativo agora",
  },
  {
    title: "Perfil estilo Nitro",
    detail:
      "Avatar e capa animados (GIF/WebP até 2 MB), cor/gradiente de nome, moldura de avatar, badge evolutivo e fundos exclusivos VIP.",
    tag: "Ativo agora",
  },
  {
    title: "Vantagens no Gacha VIP",
    detail:
      "Gacha VIP (+25% bônus diário e cristais assistindo, +1 giro/hora, taxa de mercado 5% em vez de 10%).",
    tag: "Ativo agora",
  },
  {
    title: "Prioridade em Pedidos",
    detail:
      'Pedidos de Animes com selo "Pedido VIP" e voto com peso 2x na fila da comunidade.',
    tag: "Ativo agora",
  },
] as const;

function VipPageContent() {
  const { user, loading: authLoading, refreshUser } = useAuth();
  const { isVip, vipExpiresAt, remainingVipDays, vipTier, vipMonths } =
    useVipStatus();
  const userId = user?.id;
  const search = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const orderId = search.get("order");
  const discordResult = search.get("discord");

  const [data, setData] = useState<VipPublicData | null>(null);
  const [loadingData, setLoadingData] = useState(true);
  const [dataError, setDataError] = useState("");
  const [selectedCode, setSelectedCode] = useState<string>("");
  const [checkoutError, setCheckoutError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [copied, setCopied] = useState("");
  const idempotencyRef = useRef<{ code: string; key: string } | null>(null);

  const refreshPublic = useCallback(async () => {
    const result = await request<VipPublicData>("/vip/public");
    setData(result);
    setDataError("");
    setLoadingData(false);
    const activePackages = result.plans.flatMap((plan) => plan.packages);
    if (activePackages.length > 0) {
      setSelectedCode((prev) =>
        activePackages.some((pkg) => pkg.code === prev)
          ? prev
          : activePackages[0]!.code,
      );
    }
    return result;
  }, []);

  const loadPublic = useCallback(async () => {
    setLoadingData(true);
    setDataError("");
    try {
      await refreshPublic();
    } catch {
      setDataError("Não foi possível carregar os planos VIP.");
      setLoadingData(false);
    }
  }, [refreshPublic]);

  useEffect(() => {
    void loadPublic();
  }, [loadPublic, userId]);

  const orderState = useVipOrder({
    orderId,
    userId,
    refreshPublic,
    refreshUser,
  });

  const activeOrder = orderState.order;
  const currentPath = `${pathname}${orderId ? `?order=${encodeURIComponent(orderId)}` : ""}`;
  const packages: VipPackageItem[] = data?.plans.flatMap((p) => p.packages) ?? [];
  const selectedPkg =
    packages.find((pkg) => pkg.code === selectedCode) ?? packages[0] ?? null;
  const maxAccumulatedDays = data?.config.maxAccumulatedDays ?? 365;
  const maxMonths = Math.floor(maxAccumulatedDays / 30);
  const canPurchaseSelected = selectedPkg
    ? canStackVipPackage(user, selectedPkg.durationDays, maxAccumulatedDays)
    : false;

  async function handleCheckout() {
    if (!selectedPkg || !userId || submitting || activeOrder?.status === "PENDING") {
      return;
    }
    setCheckoutError("");
    if (!canPurchaseSelected) {
      setCheckoutError(
        `Você já atingiu o limite máximo de ${maxMonths} meses (${maxAccumulatedDays} dias) de VIP acumulado.`,
      );
      return;
    }
    if (
      !idempotencyRef.current ||
      idempotencyRef.current.code !== selectedPkg.code
    ) {
      idempotencyRef.current = {
        code: selectedPkg.code,
        key: crypto.randomUUID(),
      };
    }

    setSubmitting(true);
    try {
      const created = await request<VipOrderResponse>("/vip/checkout", {
        method: "POST",
        body: JSON.stringify({
          packageCode: selectedPkg.code,
          idempotencyKey: idempotencyRef.current.key,
        }),
      });
      orderState.adoptOrder(created, userId);
      idempotencyRef.current = null;
      updateQuery(`/vip?order=${encodeURIComponent(created.id)}`, true);
    } catch (cause) {
      setCheckoutError(
        cause instanceof ApiError
          ? cause.message
          : "Não foi possível gerar o pagamento PIX. Tente novamente.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function copyCheckoutLink(url: string) {
    try {
      await navigator.clipboard.writeText(url);
      setCopied("Link do checkout copiado!");
    } catch {
      setCopied("Não foi possível copiar o link. Use o botão acima para abrir.");
    }
  }

  const progressPct = Math.min(
    100,
    Math.round((remainingVipDays / Math.max(1, maxAccumulatedDays)) * 100),
  );

  return (
    <div className="mx-auto max-w-6xl space-y-10 px-4 py-12 text-snow sm:px-6">
      <Modal
        open={orderState.successOpen}
        onClose={() => orderState.setSuccessOpen(false)}
        title="AnimeSice VIP"
        hideDefaultFooter
      >
        <div className="space-y-3">
          <VipBadge tier={activeOrder?.tier ?? "BASIC"} months={vipMonths} />
          <h2 className="font-display text-3xl text-snow">
            Seu VIP foi ativado!
          </h2>
          <p className="text-sm text-mist">
            {activeOrder
              ? `Foram adicionados +${activeOrder.durationDays} dias à sua conta. Os anúncios já foram removidos.`
              : "Seu pagamento foi confirmado e seu VIP já está ativo."}
          </p>
          <p className="text-sm text-mist">
            Vincule seu Discord abaixo para receber o cargo VIP automaticamente no
            servidor.
          </p>
          <div className="pt-2">
            <button
              type="button"
              onClick={() => orderState.setSuccessOpen(false)}
              className="min-h-11 bg-ice px-5 font-mono text-xs font-semibold uppercase tracking-wider text-ink"
            >
              Continuar
            </button>
          </div>
        </div>
      </Modal>

      <header className="max-w-3xl">
        <div className="flex flex-wrap items-center gap-3">
          <span className="font-mono text-xs uppercase tracking-[0.2em] text-ice">
            Assinatura Pré-Paga via PIX
          </span>
          <VipBadge />
        </div>
        <h1 className="mt-3 font-display text-5xl uppercase sm:text-7xl">
          AnimeSice VIP
        </h1>
        <p className="mt-4 max-w-2xl text-mist">
          O AnimeSice é mantido por uma equipe pequena e apaixonada. Com o{" "}
          <strong className="text-snow">VIP Básico</strong> você navega{" "}
          <strong className="text-ice">100% sem anúncios</strong>, personaliza
          seu perfil estilo Nitro, ganha bônus no Gacha, prioridade em pedidos e
          recebe cargo automático no Discord.
        </p>
        <div className="mt-6 flex flex-wrap gap-2">
          {[
            "Zero anúncios",
            "Perfil Nitro",
            "Bônus no Gacha",
            "Pedidos 2x",
            "Cargo no Discord",
            `Acumule até ${maxMonths} meses`,
          ].map((item) => (
            <span
              key={item}
              className="rounded-full border border-hairline px-4 py-2 text-sm text-mist"
            >
              {item}
            </span>
          ))}
        </div>
      </header>

      {discordResult === "linked" && (
        <div
          role="status"
          className="border border-emerald-400/40 bg-emerald-400/10 p-4 text-sm text-emerald-200"
        >
          Conta do Discord vinculada com sucesso!
        </div>
      )}
      {discordResult === "conflict" && (
        <div
          role="alert"
          className="border border-signal/50 bg-signal/10 p-4 text-sm text-signal"
        >
          Esta conta do Discord já está vinculada a outro usuário no AnimeSice.
        </div>
      )}
      {discordResult === "error" && (
        <div
          role="alert"
          className="border border-signal/50 bg-signal/10 p-4 text-sm text-signal"
        >
          Não foi possível concluir o vínculo com o Discord. Tente novamente.
        </div>
      )}

      {!authLoading && isVip && (
        <section className="border border-ice/40 bg-ice/10 p-5">
          {vipExpiresAt ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-3">
                  <VipBadge tier={vipTier} months={vipMonths} />
                  <p className="text-sm text-snow">
                    Ativo até{" "}
                    <strong>
                      {new Date(vipExpiresAt).toLocaleDateString("pt-BR")}
                    </strong>{" "}
                    ({remainingVipDays} dias restantes)
                  </p>
                </div>
                <span className="font-mono text-xs text-ice">
                  {remainingVipDays} / {maxAccumulatedDays} dias acumulados
                </span>
              </div>
              <div className="mt-3 h-2 w-full overflow-hidden bg-ink/80">
                <div
                  className="h-full bg-ice transition-all"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
              <p className="mt-2 text-xs text-mist">
                Você pode comprar novos passes para estender sua validade até o
                limite máximo de {maxMonths} meses ({maxAccumulatedDays} dias).
              </p>
            </>
          ) : (
            <div className="flex flex-wrap items-center gap-3">
              <VipBadge tier={vipTier} months={vipMonths} />
              <p className="text-sm text-snow">Seu AnimeSice VIP está ativo.</p>
            </div>
          )}
          <div className="mt-4 flex flex-wrap gap-3">
            <Link
              href="/configuracoes"
              className="inline-flex min-h-11 items-center bg-ice px-5 font-mono text-xs font-semibold uppercase tracking-wider text-ink transition-opacity hover:opacity-90"
            >
              Personalizar perfil VIP
            </Link>
          </div>
        </section>
      )}

      <section aria-label="Benefícios VIP" className="grid gap-4 md:grid-cols-2">
        {BENEFITS.map((benefit) => (
          <article
            key={benefit.title}
            className="border border-hairline bg-panel p-5"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-2xl uppercase text-snow">
                {benefit.title}
              </h2>
              <span className="rounded-full border border-ice/40 px-2.5 py-0.5 font-mono text-[10px] uppercase tracking-wider text-ice">
                {benefit.tag}
              </span>
            </div>
            <p className="mt-2 text-sm text-mist">{benefit.detail}</p>
          </article>
        ))}
      </section>

      <section className="grid gap-8 lg:grid-cols-12">
        <div className="space-y-4 border border-hairline bg-panel p-6 lg:col-span-7">
          <h2 className="font-display text-3xl uppercase">Escolha seu passe</h2>

          {loadingData && (
            <div className="animate-pulse space-y-3" aria-busy="true">
              <div className="h-16 bg-mist/10" />
              <div className="h-11 bg-mist/10" />
            </div>
          )}

          {!loadingData && dataError && (
            <div role="alert" className="space-y-3">
              <p className="text-signal">{dataError}</p>
              <button
                type="button"
                onClick={() => void loadPublic()}
                className="min-h-11 border border-mist/30 px-4"
              >
                Tentar novamente
              </button>
            </div>
          )}

          {!loadingData && !dataError && data && (
            <>
              {packages.length === 0 ? (
                <p className="text-sm text-mist">
                  Nenhum pacote VIP ativo no momento.
                </p>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2">
                  {packages.map((pkg) => {
                    const selected = selectedPkg?.code === pkg.code;
                    const stackAllowed = canStackVipPackage(
                      user,
                      pkg.durationDays,
                      maxAccumulatedDays,
                    );
                    return (
                      <button
                        key={pkg.id}
                        type="button"
                        onClick={() => {
                          idempotencyRef.current = null;
                          setSelectedCode(pkg.code);
                        }}
                        className={`flex min-h-24 flex-col justify-between border p-4 text-left transition-colors ${
                          selected
                            ? "border-ice bg-ice/10 text-snow"
                            : "border-hairline bg-ink/50 text-mist hover:border-ice/50"
                        }`}
                      >
                        <div className="flex w-full items-center justify-between gap-2">
                          <span className="font-mono text-xs uppercase tracking-wider text-ice">
                            {pkg.label}
                          </span>
                          <span className="font-mono text-xs text-mist">
                            +{pkg.durationDays}d
                          </span>
                        </div>
                        <strong className="mt-2 font-display text-3xl text-snow">
                          {formatBrlCents(pkg.priceCents)}
                        </strong>
                        {user && !stackAllowed && (
                          <span className="mt-1 text-xs text-signal">
                            Excede o limite de {maxMonths} meses acumulados
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}

              {!data.config.paymentAvailable && (
                <p className="border border-signal/40 p-4 text-sm text-signal">
                  Pagamento PIX temporariamente indisponível no servidor.
                </p>
              )}

              {data.config.paymentAvailable && !userId && (
                <div className="border border-hairline bg-ink/50 p-4">
                  <p className="text-sm text-mist">
                    Entre na sua conta AnimeSice para ativar ou estender o VIP.
                  </p>
                  <div className="mt-4 flex flex-wrap gap-3">
                    <Link
                      href={`/entrar?next=${encodeURIComponent(currentPath)}`}
                      className="inline-flex min-h-11 items-center border border-ice px-5 font-mono text-xs uppercase text-ice"
                    >
                      Entrar
                    </Link>
                    <Link
                      href="/cadastro"
                      className="inline-flex min-h-11 items-center border border-mist/30 px-5 font-mono text-xs uppercase text-snow"
                    >
                      Criar conta
                    </Link>
                  </div>
                </div>
              )}

              {data.config.paymentAvailable &&
                userId &&
                activeOrder?.status === "PENDING" && (
                  <div className="space-y-3 border border-ice/50 bg-ink/50 p-4">
                    <p className="text-sm">
                      Você já tem um pedido VIP pendente. Conclua o PIX ou
                      inicie um novo pedido.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        idempotencyRef.current = null;
                        orderState.clearOrder();
                        router.replace("/vip");
                      }}
                      className="min-h-11 border border-mist/30 px-4 text-sm"
                    >
                      Iniciar novo pedido
                    </button>
                  </div>
                )}

              {data.config.paymentAvailable &&
                userId &&
                activeOrder?.status !== "PENDING" &&
                selectedPkg && (
                  <div className="space-y-3 pt-2">
                    <p className="text-xs text-mist">
                      Passe acumulável até {maxMonths} meses ({maxAccumulatedDays}{" "}
                      dias). Se você já for VIP, +{selectedPkg.durationDays}{" "}
                      dias são somados à sua data de vencimento atual.
                    </p>
                    {checkoutError && (
                      <p role="alert" className="text-sm text-signal">
                        {checkoutError}
                      </p>
                    )}
                    <button
                      type="button"
                      disabled={
                        submitting ||
                        orderState.loadingOrder ||
                        !canPurchaseSelected
                      }
                      onClick={() => void handleCheckout()}
                      className="min-h-11 w-full bg-ice px-5 font-mono text-xs font-semibold uppercase tracking-wider text-ink transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {submitting
                        ? "Gerando PIX…"
                        : `Pagar ${formatBrlCents(selectedPkg.priceCents)} via PIX`}
                    </button>
                  </div>
                )}
            </>
          )}
        </div>

        <aside className="space-y-4 lg:col-span-5">
          {activeOrder && userId && (
            <article
              className={`border bg-panel p-5 ${
                activeOrder.status === "REVERSED"
                  ? "border-signal/60"
                  : "border-ice/40"
              }`}
            >
              <p className="font-mono text-xs uppercase text-mist">
                Pedido VIP · +{activeOrder.durationDays} dias
              </p>
              <h3 className="mt-1 font-display text-2xl">
                {formatBrlCents(activeOrder.amountCents)}
              </h3>
              <p
                aria-live="polite"
                className={`mt-2 text-sm ${
                  activeOrder.status === "REVERSED" ? "text-signal" : "text-ice"
                }`}
              >
                {ORDER_STATUS_LABELS[activeOrder.status]}
              </p>
              {activeOrder.status === "PENDING" && (
                <div className="mt-4 space-y-3">
                  {activeOrder.checkoutUrl ? (
                    <div className="flex flex-wrap gap-2">
                      <a
                        href={activeOrder.checkoutUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-11 items-center bg-ice px-4 font-mono text-xs font-semibold uppercase text-ink"
                      >
                        Abrir pagamento PIX
                      </a>
                      <button
                        type="button"
                        onClick={() =>
                          void copyCheckoutLink(activeOrder.checkoutUrl!)
                        }
                        className="min-h-11 border border-mist/30 px-4 text-sm"
                      >
                        Copiar link
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void orderState.refreshNow()}
                      className="min-h-11 border border-mist/30 px-4 text-sm"
                    >
                      Atualizar status
                    </button>
                  )}
                  <p className="text-xs text-mist">
                    Esta página verifica o pagamento automaticamente a cada 5s.
                  </p>
                </div>
              )}
              {activeOrder.status === "PAID" && (
                <p className="mt-3 text-sm text-snow">
                  Pagamento confirmado! Seu VIP já está ativo.
                </p>
              )}
            </article>
          )}

          {orderState.error && (
            <div role="alert" className="border border-signal/40 bg-panel p-4 text-sm text-signal">
              <p>{orderState.error}</p>
              {orderState.errorKind === "transient" && (
                <button
                  type="button"
                  onClick={() => void orderState.refreshNow()}
                  className="mt-2 min-h-11 border border-mist/30 px-4 text-snow"
                >
                  Verificar agora
                </button>
              )}
            </div>
          )}

          {copied && (
            <p role="status" aria-live="polite" className="text-sm text-ice">
              {copied}
            </p>
          )}

          <div className="border border-hairline bg-panel p-5">
            <h3 className="font-display text-2xl uppercase">
              Prefere apenas apoiar?
            </h3>
            <p className="mt-2 text-sm text-mist">
              As doações avulsas continuam funcionando com ranking de doadores e
              selo Apoiador VIP temporário.
            </p>
            <Link
              href="/doacoes"
              className="mt-4 inline-flex min-h-11 items-center border border-signal/50 px-4 font-mono text-xs uppercase text-signal hover:bg-signal/10"
            >
              Ir para Doações
            </Link>
          </div>
        </aside>
      </section>

      <DiscordLinkCard
        hasActiveVip={isVip}
        inviteUrlOverride={data?.config.discordInviteUrl}
        onStatusChange={refreshPublic}
      />
    </div>
  );
}

export default function VipPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-6xl px-4 py-12 text-mist">
          Carregando AnimeSice VIP…
        </div>
      }
    >
      <VipPageContent />
    </Suspense>
  );
}
