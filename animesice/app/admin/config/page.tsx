"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/lib/auth-context";
import { api, ApiError } from "@/lib/api";
import { isPrivileged } from "@/lib/role";
import type { SiteSettings } from "@/lib/api";

export default function AdminConfigPage() {
  const { user } = useAuth();
  const [settings, setSettings] = useState<SiteSettings | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [cooldownInput, setCooldownInput] = useState("120");
  const [delayInput, setDelayInput] = useState("1200");

  const hydrateSettings = (data: SiteSettings): SiteSettings => ({
    ...data,
    monetagZone: data.monetagZone ?? "12367722",
    monetagCooldownSeconds: data.monetagCooldownSeconds ?? 120,
    monetagDelayMs: data.monetagDelayMs ?? 1200,
    monetagEnabledInStandalone: data.monetagEnabledInStandalone ?? true,
  });

  useEffect(() => {
    if (!isPrivileged(user)) return;
    api
      .adminGetSiteSettings()
      .then((data) => {
        const hydrated = hydrateSettings(data);
        setSettings(hydrated);
        setCooldownInput(String(hydrated.monetagCooldownSeconds));
        setDelayInput(String(hydrated.monetagDelayMs));
      })
      .catch((e) =>
        setError(e instanceof ApiError ? e.message : "Erro ao carregar configurações."),
      )
      .finally(() => setLoading(false));
  }, [user]);

  const parseBounded = (raw: string, max: number, fallback: number) => {
    const trimmed = raw.trim();
    if (!trimmed) return fallback;
    const n = Number(trimmed);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(max, Math.max(0, Math.trunc(n)));
  };

  async function save() {
    if (!settings) return;
    setError(null);
    setSaved(false);
    const trimmedZone = (settings.monetagZone ?? "").trim();
    if (!/^\d{1,16}$/.test(trimmedZone)) {
      setError("Zone ID do Monetag deve conter de 1 a 16 dígitos.");
      return;
    }
    const safeCooldown = parseBounded(cooldownInput, 3600, 120);
    const safeDelay = parseBounded(delayInput, 10000, 1200);
    setCooldownInput(String(safeCooldown));
    setDelayInput(String(safeDelay));
    setSaving(true);
    try {
      const updated = hydrateSettings(
        await api.adminUpdateSiteSettings({
          siteName: settings.siteName,
          siteDescription: settings.siteDescription,
          registrationOpen: settings.registrationOpen,
          maintenanceMode: settings.maintenanceMode,
          monetagZone: trimmedZone,
          monetagCooldownSeconds: safeCooldown,
          monetagDelayMs: safeDelay,
          monetagEnabledInStandalone: settings.monetagEnabledInStandalone,
        }),
      );
      setSettings(updated);
      setCooldownInput(String(updated.monetagCooldownSeconds));
      setDelayInput(String(updated.monetagDelayMs));
      setSaved(true);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Erro ao salvar configurações.");
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return <p className="text-body-sm text-mist">Carregando configurações...</p>;
  }

  if (error && !settings) {
    return (
      <div className="border border-signal/40 bg-signal/10 p-3 text-body-sm text-signal">
        {error}
      </div>
    );
  }

  if (!settings) return null;

  return (
    <>
      <h1 className="font-display text-display-xl text-snow">Configurações do Site</h1>
      <p className="mt-1 text-body-sm text-mist">
        Configurações globais do site — nome, descrição, registro e manutenção.
      </p>

      {error && (
        <div className="mt-4 border border-signal/40 bg-signal/10 p-3 text-body-sm text-signal">
          {error}
        </div>
      )}

      {saved && (
        <div className="mt-4 border border-ice/40 bg-ice/10 p-3 text-body-sm text-ice">
          Configurações salvas com sucesso.
        </div>
      )}

      <div className="mt-6 max-w-lg space-y-5">
        <div>
          <label htmlFor="config-site-name" className="mb-1.5 block font-sans text-caption uppercase tracking-wider text-mist">
            Nome do site
          </label>
          <input
            id="config-site-name"
            type="text"
            value={settings.siteName}
            onChange={(e) => setSettings({ ...settings, siteName: e.target.value })}
            className="field"
          />
        </div>

        <div>
          <label htmlFor="config-site-description" className="mb-1.5 block font-sans text-caption uppercase tracking-wider text-mist">
            Descrição do site
          </label>
          <textarea
            id="config-site-description"
            value={settings.siteDescription}
            onChange={(e) => setSettings({ ...settings, siteDescription: e.target.value })}
            rows={3}
            className="field"
          />
        </div>

        <div className="space-y-3">
          <label className="flex items-center gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={settings.registrationOpen}
              onChange={(e) => setSettings({ ...settings, registrationOpen: e.target.checked })}
              className="h-4 w-4 accent-ice"
            />
            <div>
              <span className="text-body-sm text-snow">Registro aberto</span>
              <p className="text-caption text-mist">Permitir novos cadastros de usuários</p>
            </div>
          </label>

          <label className="flex items-center gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={settings.maintenanceMode}
              onChange={(e) => setSettings({ ...settings, maintenanceMode: e.target.checked })}
              className="h-4 w-4 accent-signal"
            />
            <div>
              <span className="text-body-sm text-snow">Modo de manutenção</span>
              <p className="text-caption text-mist">Bloqueia o acesso ao site para usuários comuns</p>
            </div>
          </label>
        </div>

        <div className="border-t border-line/60 pt-5 space-y-4">
          <div>
            <h2 className="font-display text-display-sm text-snow">Monetag</h2>
            <p className="mt-0.5 text-caption text-mist">
              Controle de ritmo e zona do tag principal sem precisar de novo deploy. O cookie{" "}
              <code className="font-mono text-snow/80">animesice_adfree=1</code> continua tendo prioridade.
            </p>
          </div>

          <div>
            <label htmlFor="config-monetag-zone" className="mb-1.5 block font-sans text-caption uppercase tracking-wider text-mist">
              Zone ID
            </label>
            <input
              id="config-monetag-zone"
              type="text"
              inputMode="numeric"
              pattern="\d+"
              maxLength={16}
              value={settings.monetagZone}
              onChange={(e) =>
                setSettings({ ...settings, monetagZone: e.target.value.replace(/\D/g, "") })
              }
              className="field"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="config-monetag-cooldown" className="mb-1.5 block font-sans text-caption uppercase tracking-wider text-mist">
                Cooldown (segundos)
              </label>
              <input
                id="config-monetag-cooldown"
                type="number"
                min={0}
                max={3600}
                value={cooldownInput}
                onChange={(e) => setCooldownInput(e.target.value)}
                onBlur={() => {
                  const safe = parseBounded(cooldownInput, 3600, 120);
                  setCooldownInput(String(safe));
                  setSettings({ ...settings, monetagCooldownSeconds: safe });
                }}
                className="field"
              />
              <p className="mt-1 text-caption text-mist">Intervalo mínimo entre injeções (0–3600s).</p>
            </div>

            <div>
              <label htmlFor="config-monetag-delay" className="mb-1.5 block font-sans text-caption uppercase tracking-wider text-mist">
                Atraso inicial (ms)
              </label>
              <input
                id="config-monetag-delay"
                type="number"
                min={0}
                max={10000}
                step={100}
                value={delayInput}
                onChange={(e) => setDelayInput(e.target.value)}
                onBlur={() => {
                  const safe = parseBounded(delayInput, 10000, 1200);
                  setDelayInput(String(safe));
                  setSettings({ ...settings, monetagDelayMs: safe });
                }}
                className="field"
              />
              <p className="mt-1 text-caption text-mist">Espera após o carregamento (0–10000ms).</p>
            </div>
          </div>

          <label className="flex items-center gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={settings.monetagEnabledInStandalone}
              onChange={(e) =>
                setSettings({ ...settings, monetagEnabledInStandalone: e.target.checked })
              }
              className="h-4 w-4 accent-ice"
            />
            <div>
              <span className="text-body-sm text-snow">Ativo no modo app (PWA / standalone)</span>
              <p className="text-caption text-mist">Carrega o Monetag quando instalado na tela inicial ou WebView</p>
            </div>
          </label>
        </div>

        <div className="flex gap-3">
          <button onClick={save} disabled={saving} className="btn-ice">
            {saving ? "Salvando..." : "Salvar configurações"}
          </button>
        </div>
      </div>
    </>
  );
}