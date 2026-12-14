"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError, request, type VipOrderResponse } from "@/lib/api";

type CheckResult = "PENDING" | "TERMINAL" | "TRANSIENT" | "STALE";
type OwnedOrder = {
  ownerId: string;
  order: VipOrderResponse;
  adoptedFromOrderId?: string | null;
};

function scheduleNextCheck(
  timerRef: { current: ReturnType<typeof setTimeout> | null },
  generationRef: { current: number },
  generation: number,
  runCheck: (generation: number) => Promise<CheckResult>,
) {
  timerRef.current = setTimeout(() => {
    void runCheck(generation).then((result) => {
      if (
        generation === generationRef.current &&
        (result === "PENDING" || result === "TRANSIENT")
      ) {
        scheduleNextCheck(timerRef, generationRef, generation, runCheck);
      }
    });
  }, 5000);
}

export function useVipOrder({
  orderId,
  userId,
  refreshPublic,
  refreshUser,
}: {
  orderId: string | null;
  userId: string | undefined;
  refreshPublic: () => Promise<unknown>;
  refreshUser: () => Promise<unknown>;
}) {
  const [ownedOrder, setOwnedOrder] = useState<OwnedOrder | null>(null);
  const [successOpen, setSuccessOpen] = useState(false);
  const [error, setError] = useState("");
  const [errorKind, setErrorKind] = useState<"transient" | "definitive" | null>(
    null,
  );
  const [loadingOrder, setLoadingOrder] = useState(Boolean(orderId && userId));
  const generationRef = useRef(0);
  const requestSeqRef = useRef(0);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const controllerRef = useRef<AbortController | null>(null);
  const handledPaidIdsRef = useRef(new Set<string>());
  const latestPairRef = useRef({ orderId, userId });

  latestPairRef.current = { orderId, userId };

  const handlePaid = useCallback(
    (order: VipOrderResponse) => {
      if (order.status !== "PAID" || handledPaidIdsRef.current.has(order.id)) {
        return;
      }
      handledPaidIdsRef.current.add(order.id);
      setSuccessOpen(true);
      void Promise.allSettled([refreshPublic(), refreshUser()]);
    },
    [refreshPublic, refreshUser],
  );

  const runCheck = useCallback(
    async (generation: number): Promise<CheckResult> => {
      const pair = latestPairRef.current;
      if (!pair.orderId || !pair.userId || generation !== generationRef.current) {
        return "STALE";
      }
      const seq = ++requestSeqRef.current;
      const controller = new AbortController();
      controllerRef.current = controller;
      try {
        const result = await request<VipOrderResponse>(
          `/vip/orders/${encodeURIComponent(pair.orderId)}`,
          { signal: controller.signal },
        );
        if (
          seq !== requestSeqRef.current ||
          generation !== generationRef.current ||
          controller.signal.aborted
        ) {
          return "STALE";
        }
        setOwnedOrder({ ownerId: pair.userId, order: result });
        setError("");
        setErrorKind(null);
        handlePaid(result);
        return result.status === "PENDING" ? "PENDING" : "TERMINAL";
      } catch (cause) {
        if (
          seq !== requestSeqRef.current ||
          generation !== generationRef.current ||
          controller.signal.aborted
        ) {
          return "STALE";
        }
        if (
          cause instanceof ApiError &&
          (cause.statusCode === 401 || cause.statusCode === 403)
        ) {
          setOwnedOrder(null);
          setError("Sua sessão expirou. Entre novamente para consultar o pedido.");
          setErrorKind("definitive");
          return "TERMINAL";
        }
        if (cause instanceof ApiError && cause.statusCode === 404) {
          setOwnedOrder(null);
          setError("Este pedido VIP não foi encontrado.");
          setErrorKind("definitive");
          return "TERMINAL";
        }
        setError("Falha temporária ao verificar o pagamento.");
        setErrorKind("transient");
        return "TRANSIENT";
      } finally {
        if (seq === requestSeqRef.current && generation === generationRef.current) {
          setLoadingOrder(false);
        }
      }
    },
    [handlePaid],
  );

  const refreshNow = useCallback(async () => {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = null;
    controllerRef.current?.abort();
    const generation = ++generationRef.current;
    setLoadingOrder(
      Boolean(latestPairRef.current.orderId && latestPairRef.current.userId),
    );
    const result = await runCheck(generation);
    if (
      generation === generationRef.current &&
      (result === "PENDING" || result === "TRANSIENT")
    ) {
      scheduleNextCheck(timerRef, generationRef, generation, runCheck);
    }
  }, [runCheck]);

  useEffect(() => {
    const generation = ++generationRef.current;
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = null;
    controllerRef.current?.abort();
    requestSeqRef.current += 1;
    setOwnedOrder((current) => {
      if (!current || current.ownerId !== userId) return null;
      if (current.order.id === orderId) {
        return { ...current, adoptedFromOrderId: undefined };
      }
      if (
        current.adoptedFromOrderId !== undefined &&
        current.adoptedFromOrderId === orderId
      ) {
        return current;
      }
      return null;
    });
    setError("");
    setErrorKind(null);
    setSuccessOpen(false);
    setLoadingOrder(Boolean(orderId && userId));
    if (!orderId || !userId) {
      setLoadingOrder(false);
      return;
    }
    void runCheck(generation).then((result) => {
      if (
        generation === generationRef.current &&
        (result === "PENDING" || result === "TRANSIENT")
      ) {
        scheduleNextCheck(timerRef, generationRef, generation, runCheck);
      }
    });
    return () => {
      generationRef.current += 1;
      if (timerRef.current) clearTimeout(timerRef.current);
      controllerRef.current?.abort();
    };
  }, [orderId, userId, runCheck]);

  const adoptOrder = useCallback(
    (order: VipOrderResponse, ownerId: string) => {
      if (!userId || ownerId !== userId) return;
      setOwnedOrder({ ownerId, order, adoptedFromOrderId: orderId });
      handlePaid(order);
    },
    [userId, orderId, handlePaid],
  );

  const clearOrder = useCallback(() => {
    setOwnedOrder(null);
    setError("");
    setErrorKind(null);
    setSuccessOpen(false);
  }, []);

  const order =
    ownedOrder &&
    ownedOrder.ownerId === userId &&
    (ownedOrder.order.id === orderId ||
      (ownedOrder.adoptedFromOrderId !== undefined &&
        ownedOrder.adoptedFromOrderId === orderId))
      ? ownedOrder.order
      : null;

  return {
    order,
    loadingOrder,
    successOpen,
    setSuccessOpen,
    error,
    errorKind,
    refreshNow,
    adoptOrder,
    clearOrder,
  };
}
