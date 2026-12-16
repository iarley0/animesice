"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { PointerEvent as ReactPointerEvent, RefObject } from "react";
import { GachaCard, gachaConditionLabel } from "./GachaCard";
import { api } from "@/lib/api";
import { useRollAudio } from "@/lib/use-roll-audio";
import { usePrefersReducedMotion } from "@/lib/use-prefers-reduced-motion";
import { safeImageSrc } from "@/lib/url";
import { svgDataUrl } from "@/lib/cosmetic-svg";
import {
  GACHA_RARITY_COLORS,
  GACHA_RARITY_LABELS,
  GACHA_TIERS,
  getTradeUpNextRarity,
  type GachaTier,
} from "./trade-up-helpers";
import { TRADE_UP_RARITY_PALETTE } from "./trade-up-shaders";
import type {
  GachaPull,
  GachaTradeUpCardResult,
  GachaTradeUpCardsResponse,
  SocialUser,
} from "@/types";
import type {
  TradeUpAnimation,
  TradeUpCardVisual,
  TradeUpPhase,
  TradeUpResultVisual,
} from "./trade-up-animation";

interface GachaTradeUpThreeStageProps {
  sourceCards: GachaPull[];
  cardResult: GachaTradeUpCardResult | null;
  request: Promise<GachaTradeUpCardsResponse>;
  error: string;
  currentUser: {
    id: string;
    name: string | null;
    userName: string | null;
    avatar: string | null;
  };
  onClose: () => void;
  onReset: () => void;
  returnFocusRef: RefObject<HTMLButtonElement | null>;
}

function isGachaTier(value: string): value is GachaTier {
  return GACHA_TIERS.includes(value as GachaTier);
}

function toTradeUpVisual(pull: GachaPull): TradeUpCardVisual {
  return {
    imagem: safeImageSrc(pull.card.image) ?? null,
    nome: pull.card.name,
    raridade: isGachaTier(pull.card.rarity) ? pull.card.rarity : "RARA",
    condicao: pull.conditionLabel ?? gachaConditionLabel(pull.condition),
    foil: pull.foil,
    imagemOculta: pull.card.imageHidden,
  };
}

function createResultPull(
  result: GachaTradeUpCardResult,
  currentUser: GachaTradeUpThreeStageProps["currentUser"],
): GachaPull {
  const author: SocialUser = {
    id: currentUser.id,
    name: currentUser.name,
    userName: currentUser.userName,
    avatar: currentUser.avatar,
  };
  return {
    id: result.id,
    condition: result.condition,
    conditionLabel: result.conditionLabel ?? gachaConditionLabel(result.condition),
    foil: result.foil,
    edition: result.edition,
    value: result.value,
    obtainedAt: new Date().toISOString(),
    user: author,
    card: {
      id: result.card.id,
      name: result.card.name,
      rarity: result.card.rarity,
      image: result.card.image ?? null,
      imageHidden: result.card.imageHidden ?? false,
      favourites: 0,
      animeId: result.card.animeId,
      animeTitle: null,
      anime: null,
    },
  };
}

function toResultVisual(result: GachaTradeUpCardResult): TradeUpResultVisual {
  return {
    imagem: safeImageSrc(result.card.image) ?? null,
    nome: result.card.name,
    condicao: result.conditionLabel ?? gachaConditionLabel(result.condition),
    foil: result.foil,
    edicao: result.edition,
    imagemOculta: result.card.imageHidden,
  };
}

interface ResultMetaProps {
  conditionLabel: string;
  cardResult: GachaTradeUpCardResult;
  variant: "hud" | "fallback";
  accentColor: string;
  continueButtonRef: RefObject<HTMLButtonElement | null>;
  onFinish: (reset: boolean) => void;
}

function ResultDetailsAndActions({
  conditionLabel,
  cardResult,
  variant,
  accentColor,
  continueButtonRef,
  onFinish,
}: ResultMetaProps) {
  const pillClass =
    variant === "hud"
      ? "rounded border border-white/15 bg-[#070a14]/80 px-2.5 py-0.5 text-mist backdrop-blur-sm"
      : "border border-hairline bg-panel px-2.5 py-1 text-mist";
  const valuePillClass =
    variant === "hud"
      ? "rounded border border-white/15 bg-[#070a14]/80 px-2.5 py-0.5 text-ice backdrop-blur-sm"
      : "border border-hairline bg-panel px-2.5 py-1 text-ice";

  return (
    <>
      <div
        className={`flex flex-wrap justify-center font-mono text-caption ${
          variant === "hud" ? "mt-2.5 gap-1.5" : "mt-2 gap-2"
        }`}
      >
        <span className={pillClass}>
          Condição: <strong className="text-snow">{conditionLabel}</strong>
        </span>
        <span className={pillClass}>
          Foil: <strong className="text-snow">{cardResult.foil}</strong>
        </span>
        <span className={pillClass}>
          Edição: <strong className="text-snow">#{cardResult.edition}</strong>
        </span>
        <span className={valuePillClass}>
          {cardResult.value.toLocaleString("pt-BR")} crystals
        </span>
      </div>
      <p
        className={
          variant === "hud"
            ? "mt-2 text-caption text-mist/85"
            : "mt-3 text-caption text-mist"
        }
      >
        A carta foi adicionada ao seu inventário.
      </p>
      <div
        className={`flex flex-wrap justify-center gap-3 ${
          variant === "hud" ? "pointer-events-auto mt-4" : "mt-5"
        }`}
      >
        <button
          type="button"
          onClick={() => onFinish(true)}
          className="btn-ice min-h-11 px-6 text-caption font-bold"
        >
          Fazer outro Trade-up
        </button>
        <button
          ref={continueButtonRef}
          type="button"
          onClick={() => onFinish(false)}
          style={
            variant === "hud"
              ? {
                  borderColor: accentColor,
                  boxShadow: `0 0 18px -4px ${accentColor}`,
                }
              : undefined
          }
          className={
            variant === "hud"
              ? "btn-ghost min-h-11 rounded border bg-[#0a0c18]/85 px-6 text-caption font-bold text-snow backdrop-blur-sm transition hover:bg-panel"
              : "btn-ghost min-h-11 rounded border border-hairline bg-panel/80 px-5 text-caption text-snow"
          }
        >
          Continuar
        </button>
      </div>
    </>
  );
}

export function GachaTradeUpThreeStage({
  sourceCards,
  cardResult,
  request,
  error,
  currentUser,
  onClose,
  onReset,
  returnFocusRef,
}: GachaTradeUpThreeStageProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const sceneRef = useRef<HTMLDivElement>(null);
  const animationRef = useRef<TradeUpAnimation | null>(null);
  const skipRequestedRef = useRef(false);
  const closingRef = useRef(false);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const continueButtonRef = useRef<HTMLButtonElement>(null);
  const reduceMotion = usePrefersReducedMotion();
  const { enabled, toggle, sfx } = useRollAudio();
  const sfxRef = useRef(sfx);
  sfxRef.current = sfx;

  const [phase, setPhase] = useState<TradeUpPhase>("entrada");
  const [animationFailed, setAnimationFailed] = useState(false);
  const [skipRequested, setSkipRequested] = useState(false);
  const [backTexture, setBackTexture] = useState<string | null>(null);
  const [backTextureLoaded, setBackTextureLoaded] = useState(
    () => !sourceCards[0]?.user?.gachaCardBack,
  );

  const sourceRarity = sourceCards[0]?.card.rarity ?? "RARA";
  const sourceRarityId: GachaTier = isGachaTier(sourceRarity) ? sourceRarity : "RARA";
  const expectedTargetRarity = getTradeUpNextRarity(sourceRarityId);
  const resultRarity = cardResult?.card.rarity;
  const resultRarityId: GachaTier =
    resultRarity && isGachaTier(resultRarity)
      ? resultRarity
      : expectedTargetRarity && isGachaTier(expectedTargetRarity)
        ? expectedTargetRarity
        : "INCOMUM";
  const palette = TRADE_UP_RARITY_PALETTE[resultRarityId];

  const sourceVisuals = useMemo(
    () => sourceCards.map(toTradeUpVisual),
    [sourceCards],
  );
  const resultVisualPromise = useMemo(() => {
    const promise = request.then((response) => toResultVisual(response.result));
    void promise.catch(() => {});
    return promise;
  }, [request]);
  const synthesizedPull = useMemo(
    () => (cardResult ? createResultPull(cardResult, currentUser) : null),
    [cardResult, currentUser],
  );

  const close = useCallback(() => {
    closingRef.current = true;
    animationRef.current?.dispose();
    animationRef.current = null;
    onClose();
  }, [onClose]);

  const finish = useCallback(
    (reset: boolean) => {
      closingRef.current = true;
      animationRef.current?.continuar();
      animationRef.current?.dispose();
      animationRef.current = null;
      if (reset) onReset();
      else onClose();
    },
    [onClose, onReset],
  );

  const skip = useCallback(() => {
    skipRequestedRef.current = true;
    setSkipRequested(true);
    sfxRef.current.silence();
    animationRef.current?.pular();
  }, []);

  const handlePhase = useCallback(
    (
      nextPhase: TradeUpPhase,
      info: { origem: GachaTier; destino: GachaTier },
    ) => {
      setPhase(nextPhase);
      const power = GACHA_TIERS.indexOf(info.destino) / (GACHA_TIERS.length - 1);
      if (nextPhase === "entrada") sfxRef.current.tick(1);
      if (nextPhase === "carga") sfxRef.current.charge(2.4);
      if (nextPhase === "fusao") sfxRef.current.tick(3);
      if (nextPhase === "suspense") sfxRef.current.tick(4);
      if (nextPhase === "revelacao") sfxRef.current.impact(power);
      if (nextPhase === "final") {
        if (info.destino === "GALACTICA") sfxRef.current.galacticChime();
        else sfxRef.current.chime(power);
      }
    },
    [],
  );

  const handlePointerMove = useCallback(
    (event: ReactPointerEvent<HTMLDialogElement>) => {
      const container = sceneRef.current;
      const animation = animationRef.current;
      if (!container || !animation) return;
      const rect = container.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const nx = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      const ny = ((event.clientY - rect.top) / rect.height) * 2 - 1;
      animation.setPointer(nx, ny);
    },
    [],
  );

  const handlePointerLeave = useCallback(() => {
    animationRef.current?.resetPointer();
  }, []);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const returnFocusTarget = returnFocusRef.current;
    dialog.showModal();
    closeButtonRef.current?.focus({ preventScroll: true });
    return () => {
      if (dialog.open) dialog.close();
      returnFocusTarget?.focus({ preventScroll: true });
    };
  }, [returnFocusRef]);

  useEffect(() => {
    const key = sourceCards[0]?.user?.gachaCardBack;
    if (!key) {
      setBackTexture(null);
      setBackTextureLoaded(true);
      return;
    }
    let active = true;
    void api
      .gachaCardBackSvg(key)
      .then((response) => {
        if (!active) return;
        if (response.svg) {
          setBackTexture(svgDataUrl(response.svg));
        } else {
          setBackTexture(safeImageSrc(response.previewUrl) ?? null);
        }
      })
      .catch(() => {
        if (active) setBackTexture(null);
      })
      .finally(() => {
        if (active) setBackTextureLoaded(true);
      });
    return () => {
      active = false;
    };
  }, [sourceCards]);

  useEffect(() => {
    const container = sceneRef.current;
    if (!container || !backTextureLoaded) return;
    let cancelled = false;
    let animation: TradeUpAnimation | null = null;

    void import("./trade-up-animation")
      .then(({ TradeUpAnimation: Animation }) => {
        if (cancelled) return;
        animation = new Animation({
          container,
          movimentoReduzido: reduceMotion,
          aoMudarFase: handlePhase,
        });
        animationRef.current = animation;
        const playback = animation.play({
          raridade: sourceRarityId,
          cartas: sourceVisuals,
          resultado: resultVisualPromise,
          verso: backTexture,
        });
        if (skipRequestedRef.current) animation.pular();
        return playback;
      })
      .then(() => {
        if (!cancelled) setPhase("final");
      })
      .catch(() => {
        if (!cancelled && !closingRef.current) setAnimationFailed(true);
      });

    return () => {
      cancelled = true;
      animation?.dispose();
      if (animationRef.current === animation) animationRef.current = null;
    };
  }, [
    backTexture,
    handlePhase,
    reduceMotion,
    resultVisualPromise,
    backTextureLoaded,
    sourceRarityId,
    sourceVisuals,
  ]);

  useEffect(() => {
    if (error) sfxRef.current.dupe();
  }, [error]);

  const revealed = phase === "final" || animationFailed;
  const showInteractiveReveal =
    revealed && !error && !animationFailed && Boolean(cardResult);

  useEffect(() => {
    if (showInteractiveReveal) {
      continueButtonRef.current?.focus({ preventScroll: true });
    }
  }, [showInteractiveReveal]);

  const phaseLabel: Record<TradeUpPhase, string> = {
    entrada: "Preparando as quatro cartas para a fusão.",
    carga: "Energia acumulando enquanto o servidor conclui a troca.",
    fusao: "As cartas estão convergindo.",
    suspense: "A fusão está prestes a revelar o resultado.",
    revelacao: "A nova carta está sendo revelada.",
    final: cardResult
      ? `Carta obtida: ${cardResult.card.name}, raridade ${cardResult.card.rarity}.`
      : "Trade-up concluído.",
  };

  const resultCondition = cardResult
    ? (cardResult.conditionLabel ?? gachaConditionLabel(cardResult.condition))
    : "";

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="trade-up-reveal-title"
      aria-describedby="trade-up-reveal-status"
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      onCancel={(event) => {
        event.preventDefault();
        if (revealed || error) close();
        else skip();
      }}
      onKeyDown={(event) => {
        if (
          event.key === " " &&
          !revealed &&
          !error &&
          event.target === dialogRef.current
        ) {
          event.preventDefault();
          skip();
        }
      }}
      className="fixed inset-0 z-50 m-0 h-dvh w-screen max-h-none max-w-none overflow-hidden border-none bg-[#03040a] p-0 text-snow backdrop:bg-ink/85"
    >
      <h2 id="trade-up-reveal-title" className="sr-only">
        Resultado do Trade-up de cartas
      </h2>
      <p
        id="trade-up-reveal-status"
        className="sr-only"
        aria-live="polite"
        aria-atomic="true"
      >
        {error ? `Falha no Trade-up: ${error}` : phaseLabel[phase]}
      </p>

      <div ref={sceneRef} className="absolute inset-0" aria-hidden="true" />

      <header className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-center justify-between p-4 sm:p-6">
        <button
          type="button"
          onClick={toggle}
          aria-label={enabled ? "Desativar áudio da forja" : "Ativar áudio da forja"}
          className="btn-ghost pointer-events-auto inline-flex min-h-11 items-center rounded border border-hairline bg-panel/80 px-3 text-caption font-bold text-mist backdrop-blur-sm hover:text-snow"
        >
          {enabled ? "Som: ligado" : "Som: desligado"}
        </button>
        <div className="pointer-events-auto flex items-center gap-2">
          {!revealed && !error && !skipRequested && (
            <button
              type="button"
              onClick={skip}
              className="btn-ghost min-h-11 rounded border border-hairline bg-panel/80 px-4 text-caption font-bold text-snow backdrop-blur-sm"
            >
              Pular animação
            </button>
          )}
          <button
            ref={closeButtonRef}
            type="button"
            onClick={close}
            aria-label="Fechar animação do Trade-up"
            className="btn-ghost flex min-h-11 min-w-11 items-center justify-center rounded border border-hairline bg-panel/80 text-snow backdrop-blur-sm"
          >
            <span aria-hidden="true">✕</span>
          </button>
        </div>
      </header>

      {error ? (
        <section
          role="alert"
          className="absolute left-1/2 top-1/2 z-20 w-[min(90vw,28rem)] -translate-x-1/2 -translate-y-1/2 rounded border border-rose-500/40 bg-panel/95 p-6 text-center shadow-2xl"
        >
          <h3 className="font-display text-body-lg font-bold text-snow">
            Não foi possível realizar o Trade-up
          </h3>
          <p className="mt-2 text-body-sm text-rose-200">{error}</p>
          <button
            type="button"
            onClick={close}
            className="btn-ice mt-5 min-h-11 px-6 text-caption font-bold"
          >
            Voltar à seleção
          </button>
        </section>
      ) : revealed && !animationFailed && cardResult ? (
        <section
          aria-label="Resultado do Trade-up"
          className={`pointer-events-none absolute inset-x-0 bottom-0 z-10 flex flex-col items-center bg-gradient-to-t from-[#03040a]/95 via-[#03040a]/75 to-transparent px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-14 text-center ${
            reduceMotion ? "" : "animate-fade"
          }`}
        >
          <p className="font-mono text-caption font-bold uppercase tracking-[0.2em] text-mist">
            Trade-up concluído
          </p>
          <h3
            className="mt-1 font-display text-[clamp(1.75rem,5.2vmin,3.25rem)] font-black uppercase leading-none tracking-[0.16em]"
            style={{
              color: palette.cor2,
              textShadow: `0 0 14px ${palette.cor}, 0 0 34px ${palette.cor}, 0 2px 4px #000`,
            }}
          >
            {GACHA_RARITY_LABELS[resultRarityId]}
          </h3>
          <h4 className="mt-1.5 font-display text-body-lg font-bold text-snow drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)]">
            {cardResult.card.name}
          </h4>
          <ResultDetailsAndActions
            conditionLabel={resultCondition}
            cardResult={cardResult}
            variant="hud"
            accentColor={palette.cor}
            continueButtonRef={continueButtonRef}
            onFinish={finish}
          />
        </section>
      ) : revealed && animationFailed && cardResult && synthesizedPull ? (
        <section className="absolute inset-0 z-10 flex flex-col items-center justify-center overflow-y-auto px-4 pb-8 pt-20 text-center">
          <p className="mb-3 rounded border border-ice/30 bg-panel/80 px-3 py-2 text-caption text-mist">
            A animação não ficou disponível; o resultado foi preservado.
          </p>
          <p className="font-mono text-caption font-bold uppercase tracking-[0.18em] text-ice">
            Trade-up concluído
          </p>
          <h3
            className="mt-2 font-display text-display-md sm:text-display-lg"
            style={{ color: GACHA_RARITY_COLORS[resultRarityId] }}
          >
            {GACHA_RARITY_LABELS[resultRarityId]}
          </h3>
          <div className="mt-4 w-[min(56vw,17rem)]">
            <GachaCard
              pull={synthesizedPull}
              preview={false}
              linkAnime={false}
              showInfo={false}
            />
          </div>
          <h4 className="mt-4 font-display text-body-lg font-bold text-snow">
            {cardResult.card.name}
          </h4>
          <ResultDetailsAndActions
            conditionLabel={resultCondition}
            cardResult={cardResult}
            variant="fallback"
            accentColor={GACHA_RARITY_COLORS[resultRarityId]}
            continueButtonRef={continueButtonRef}
            onFinish={finish}
          />
        </section>
      ) : !cardResult ? (
        <div className="pointer-events-none absolute inset-x-4 bottom-8 z-10 text-center">
          <p className="font-mono text-caption uppercase tracking-[0.16em] text-mist">
            {phase === "carga" || skipRequested
              ? "Aguardando a resposta segura do servidor…"
              : "Preparando o resultado…"}
          </p>
        </div>
      ) : null}
    </dialog>
  );
}
