"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError, request, type DonationCheckoutResponse } from "@/lib/api";

type CheckResult = "PENDING" | "TERMINAL" | "TRANSIENT" | "STALE";
type OwnedTransaction = { ownerId: string; tx: DonationCheckoutResponse; adoptedFromTxId?: string | null };

function scheduleNextCheck(
  timerRef: { current: ReturnType<typeof setTimeout> | null },
  generationRef: { current: number },
  generation: number,
  runCheck: (generation: number) => Promise<CheckResult>,
) {
  timerRef.current = setTimeout(() => {
    void runCheck(generation).then((result) => {
      if (generation === generationRef.current && (result === "PENDING" || result === "TRANSIENT")) {
        scheduleNextCheck(timerRef, generationRef, generation, runCheck);
      }
    });
  }, 5000);
}

export function useDonationTransaction({
  txId,
  userId,
  refreshOverview,
  refreshUser,
}: {
  txId: string | null;
  userId: string | undefined;
  refreshOverview: () => Promise<unknown>;
  refreshUser: () => Promise<unknown>;
}) {
  const [ownedTx, setOwnedTx] = useState<OwnedTransaction | null>(null);
  const [successOpen, setSuccessOpen] = useState(false);
  const [error, setError] = useState("");
  const [errorKind, setErrorKind] = useState<"transient" | "definitive" | null>(null);
  const [transientFailures, setTransientFailures] = useState(0);
  const [loadingTx, setLoadingTx] = useState(Boolean(txId && userId));
  const generationRef = useRef(0);
  const requestSeqRef = useRef(0);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const controllerRef = useRef<AbortController | null>(null);
  const handledPaidIdsRef = useRef(new Set<string>());
  const latestPairRef = useRef({ txId, userId });

  latestPairRef.current = { txId, userId };

  const handlePaid = useCallback((tx: DonationCheckoutResponse, ownerId: string) => {
    if (tx.status !== "PAID" || handledPaidIdsRef.current.has(tx.id)) return;
    handledPaidIdsRef.current.add(tx.id);
    setSuccessOpen(true);
    void Promise.allSettled([refreshOverview(), refreshUser()]);
  }, [refreshOverview, refreshUser]);

  const runCheck = useCallback(async (generation: number): Promise<CheckResult> => {
    const pair = latestPairRef.current;
    if (!pair.txId || !pair.userId || generation !== generationRef.current) return "STALE";
    const seq = ++requestSeqRef.current;
    const controller = new AbortController();
    controllerRef.current = controller;
    try {
      const result = await request<DonationCheckoutResponse>(`/donations/tx/${encodeURIComponent(pair.txId)}`, { signal: controller.signal });
      if (seq !== requestSeqRef.current || generation !== generationRef.current || controller.signal.aborted) return "STALE";
      setOwnedTx({ ownerId: pair.userId, tx: result });
      setError("");
      setErrorKind(null);
      setTransientFailures(0);
      handlePaid(result, pair.userId);
      return result.status === "PENDING" ? "PENDING" : "TERMINAL";
    } catch (cause) {
      if (seq !== requestSeqRef.current || generation !== generationRef.current || controller.signal.aborted) return "STALE";
      if (cause instanceof ApiError && (cause.statusCode === 401 || cause.statusCode === 403)) {
        setOwnedTx(null);
        setError("Sua sessão expirou. Entre novamente para consultar o pagamento.");
        setErrorKind("definitive");
        return "TERMINAL";
      }
      if (cause instanceof ApiError && cause.statusCode === 404) {
        setOwnedTx(null);
        setError("Esta transação não foi encontrada.");
        setErrorKind("definitive");
        return "TERMINAL";
      }
      setError("Falha temporária ao verificar o pagamento.");
      setErrorKind("transient");
      setTransientFailures((count) => count + 1);
      return "TRANSIENT";
    } finally {
      if (seq === requestSeqRef.current && generation === generationRef.current) setLoadingTx(false);
    }
  }, [handlePaid]);

  const refreshNow = useCallback(async () => {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = null;
    controllerRef.current?.abort();
    const generation = ++generationRef.current;
    setLoadingTx(Boolean(latestPairRef.current.txId && latestPairRef.current.userId));
    const result = await runCheck(generation);
    if (generation === generationRef.current && (result === "PENDING" || result === "TRANSIENT")) {
      scheduleNextCheck(timerRef, generationRef, generation, runCheck);
    }
  }, [runCheck]);

  useEffect(() => {
    const generation = ++generationRef.current;
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = null;
    controllerRef.current?.abort();
    requestSeqRef.current += 1;
    setOwnedTx((current) => {
      if (!current || current.ownerId !== userId) return null;
      if (current.tx.id === txId) return { ...current, adoptedFromTxId: undefined };
      if (current.adoptedFromTxId !== undefined && current.adoptedFromTxId === txId) return current;
      return null;
    });
    setError("");
    setErrorKind(null);
    setSuccessOpen(false);
    setTransientFailures(0);
    setLoadingTx(Boolean(txId && userId));
    if (!txId || !userId) {
      setLoadingTx(false);
      return;
    }
    void runCheck(generation).then((result) => {
      if (generation === generationRef.current && (result === "PENDING" || result === "TRANSIENT")) {
        scheduleNextCheck(timerRef, generationRef, generation, runCheck);
      }
    });
    return () => {
      generationRef.current += 1;
      if (timerRef.current) clearTimeout(timerRef.current);
      controllerRef.current?.abort();
    };
  }, [txId, userId, runCheck]);

  const adoptTransaction = useCallback((tx: DonationCheckoutResponse, ownerId: string) => {
    if (!userId || ownerId !== userId) return;
    setOwnedTx({ ownerId, tx, adoptedFromTxId: txId });
    handlePaid(tx, ownerId);
  }, [userId, txId, handlePaid]);

  const clearTransaction = useCallback(() => {
    setOwnedTx(null);
    setError("");
    setErrorKind(null);
    setSuccessOpen(false);
    setTransientFailures(0);
  }, []);

  return {
    tx: ownedTx && ownedTx.ownerId === userId && (ownedTx.tx.id === txId || (ownedTx.adoptedFromTxId !== undefined && ownedTx.adoptedFromTxId === txId)) ? ownedTx.tx : null,
    loadingTx,
    successOpen,
    setSuccessOpen,
    error,
    errorKind,
    transientFailures,
    refreshNow,
    adoptTransaction,
    clearTransaction,
  };
}
