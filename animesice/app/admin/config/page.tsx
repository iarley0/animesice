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

  useEffect(() => {
    if (!isPrivileged(user)) return;
    api
      .adminGetSiteSettings()
      .then((data) => {
        setSettings(data);
      })
      .catch((e) =>
        setError(e instanceof ApiError ? e.message : "Erro ao carregar configurações."),
      )
      .finally(() => setLoading(false));
  }, [user]);

  async function save() {
    if (!settings) return;
    setError(null);
    setSaved(false);
    setSaving(true);
    try {
      const updated = await api.adminUpdateSiteSettings({
        siteName: settings.siteName,
        siteDescription: settings.siteDescription,
        registrationOpen: settings.registrationOpen,
        maintenanceMode: settings.maintenanceMode,
        exoclickPrerollEnabled: settings.exoclickPrerollEnabled,
        exoclickPrerollMobileEnabled: settings.exoclickPrerollMobileEnabled,
        exoclickPrerollVastUrl: settings.exoclickPrerollVastUrl,
        exoclickPrerollSkipAfterSec: settings.exoclickPrerollSkipAfterSec,
        exoclickPrerollTimeoutMs: settings.exoclickPrerollTimeoutMs,
        exoclickPrerollCooldownMin: settings.exoclickPrerollCooldownMin,
        exoclickPopunderDesktopEnabled: settings.exoclickPopunderDesktopEnabled,
        monetagEnabled: settings.monetagEnabled,
      });
      setSettings(updated);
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
              disabled={saving}
              onChange={(e) => setSettings({ ...settings, registrationOpen: e.target.checked })}
              className="h-4 w-4 accent-ice focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ice disabled:cursor-not-allowed disabled:opacity-60"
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
              disabled={saving}
              onChange={(e) => setSettings({ ...settings, maintenanceMode: e.target.checked })}
              className="h-4 w-4 accent-signal focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal disabled:cursor-not-allowed disabled:opacity-60"
            />
            <div>
              <span className="text-body-sm text-snow">Modo de manutenção</span>
              <p className="text-caption text-mist">Bloqueia o acesso ao site para usuários comuns</p>
            </div>
          </label>
        </div>

        <section
          aria-labelledby="config-monetization-heading"
          className="space-y-4 border-t border-white/10 pt-6"
        >
          <div>
            <h2
              id="config-monetization-heading"
              className="font-display text-lg text-snow"
            >
              Monetização (ExoClick &amp; Monetag)
            </h2>
            <p className="mt-0.5 text-caption text-mist">
              Controle de pre-roll VAST, popunder desktop da ExoClick e toggle independente da Monetag.
            </p>
          </div>

          <div className="space-y-3">
            <label className="flex items-center gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={settings.exoclickPrerollEnabled}
                disabled={saving}
                onChange={(e) =>
                  setSettings({ ...settings, exoclickPrerollEnabled: e.target.checked })
                }
                className="h-4 w-4 accent-ice focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ice disabled:cursor-not-allowed disabled:opacity-60"
              />
              <div>
                <span className="text-body-sm text-snow">Pre-roll VAST ExoClick (Desktop/geral)</span>
                <p className="text-caption text-mist">Exibe anúncio em vídeo antes da reprodução</p>
              </div>
            </label>

            <label className="flex items-center gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={settings.exoclickPrerollMobileEnabled}
                disabled={saving}
                onChange={(e) =>
                  setSettings({ ...settings, exoclickPrerollMobileEnabled: e.target.checked })
                }
                className="h-4 w-4 accent-ice focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ice disabled:cursor-not-allowed disabled:opacity-60"
              />
              <div>
                <span className="text-body-sm text-snow">Pre-roll VAST no Mobile</span>
                <p className="text-caption text-mist">Permite exibir pre-roll em dispositivos móveis</p>
              </div>
            </label>

            <label className="flex items-center gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={settings.exoclickPopunderDesktopEnabled}
                disabled={saving}
                onChange={(e) =>
                  setSettings({ ...settings, exoclickPopunderDesktopEnabled: e.target.checked })
                }
                className="h-4 w-4 accent-ice focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ice disabled:cursor-not-allowed disabled:opacity-60"
              />
              <div>
                <span className="text-body-sm text-snow">Popunder Desktop ExoClick</span>
                <p className="text-caption text-mist">Ativa popunder apenas em navegadores desktop</p>
              </div>
            </label>

            <label className="flex items-center gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={settings.monetagEnabled}
                disabled={saving}
                onChange={(e) =>
                  setSettings({ ...settings, monetagEnabled: e.target.checked })
                }
                className="h-4 w-4 accent-ice focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ice disabled:cursor-not-allowed disabled:opacity-60"
              />
              <div>
                <span className="text-body-sm text-snow">Monetag</span>
                <p className="text-caption text-mist">Toggle independente para scripts Monetag</p>
              </div>
            </label>
          </div>

          <div>
            <label
              htmlFor="config-exoclick-vast-url"
              className="mb-1.5 block font-sans text-caption uppercase tracking-wider text-mist"
            >
              URL VAST (HTTPS)
            </label>
            <input
              id="config-exoclick-vast-url"
              type="url"
              disabled={saving}
              value={settings.exoclickPrerollVastUrl}
              onChange={(e) =>
                setSettings({ ...settings, exoclickPrerollVastUrl: e.target.value })
              }
              placeholder="https://s.magsrv.com/v1/vast.php?idz=6157422"
              className="field focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ice disabled:cursor-not-allowed disabled:opacity-60"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label
                htmlFor="config-exoclick-skip-after"
                className="mb-1.5 block font-sans text-caption uppercase tracking-wider text-mist"
              >
                Pular após (seg)
              </label>
              <input
                id="config-exoclick-skip-after"
                type="number"
                min={0}
                max={60}
                step={1}
                disabled={saving}
                value={settings.exoclickPrerollSkipAfterSec}
                onChange={(e) => {
                  const parsed = Number.parseInt(e.target.value, 10);
                  if (!Number.isNaN(parsed)) {
                    setSettings({ ...settings, exoclickPrerollSkipAfterSec: parsed });
                  }
                }}
                className="field focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ice disabled:cursor-not-allowed disabled:opacity-60"
              />
            </div>

            <div>
              <label
                htmlFor="config-exoclick-timeout"
                className="mb-1.5 block font-sans text-caption uppercase tracking-wider text-mist"
              >
                Timeout VAST (ms)
              </label>
              <input
                id="config-exoclick-timeout"
                type="number"
                min={500}
                max={15000}
                step={100}
                disabled={saving}
                value={settings.exoclickPrerollTimeoutMs}
                onChange={(e) => {
                  const parsed = Number.parseInt(e.target.value, 10);
                  if (!Number.isNaN(parsed)) {
                    setSettings({ ...settings, exoclickPrerollTimeoutMs: parsed });
                  }
                }}
                className="field focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ice disabled:cursor-not-allowed disabled:opacity-60"
              />
            </div>

            <div>
              <label
                htmlFor="config-exoclick-cooldown"
                className="mb-1.5 block font-sans text-caption uppercase tracking-wider text-mist"
              >
                Cooldown (min)
              </label>
              <input
                id="config-exoclick-cooldown"
                type="number"
                min={0}
                max={1440}
                step={1}
                disabled={saving}
                value={settings.exoclickPrerollCooldownMin}
                onChange={(e) => {
                  const parsed = Number.parseInt(e.target.value, 10);
                  if (!Number.isNaN(parsed)) {
                    setSettings({ ...settings, exoclickPrerollCooldownMin: parsed });
                  }
                }}
                className="field focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ice disabled:cursor-not-allowed disabled:opacity-60"
              />
            </div>
          </div>
        </section>

        <div className="flex gap-3">
          <button
            onClick={save}
            disabled={saving}
            className="btn-ice cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ice disabled:cursor-not-allowed disabled:opacity-60"
          >
            {saving ? "Salvando..." : "Salvar configurações"}
          </button>
        </div>
      </div>
    </>
  );
}