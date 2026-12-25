"use client";

import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/lib/auth-context";
import { api, ApiError, type AdminProfileBackground } from "@/lib/api";
import { isPrivileged } from "@/lib/role";
import { SearchField } from "@/components/ui/SearchField";

const KEY_PATTERN = /^[a-z0-9_-]+$/;

interface FormState {
  key: string;
  name: string;
  imageUrl: string;
  vipOnly: boolean;
  enabled: boolean;
  sort: string;
}

const EMPTY_FORM: FormState = {
  key: "",
  name: "",
  imageUrl: "",
  vipOnly: false,
  enabled: true,
  sort: "0",
};

function sortBackgrounds(items: AdminProfileBackground[]) {
  return [...items].sort((a, b) => a.sort - b.sort || a.name.localeCompare(b.name));
}

export default function AdminFundosPerfilPage() {
  const { user } = useAuth();
  const [items, setItems] = useState<AdminProfileBackground[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const loadBackgrounds = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.adminListProfileBackgrounds();
      setItems(data);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Erro ao carregar fundos de perfil.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isPrivileged(user)) return;
    loadBackgrounds();
  }, [user, loadBackgrounds]);

  function startEdit(item: AdminProfileBackground) {
    setEditingId(item.id);
    setForm({
      key: item.key,
      name: item.name,
      imageUrl: item.imageUrl,
      vipOnly: item.vipOnly,
      enabled: item.enabled,
      sort: String(item.sort),
    });
    setError(null);
    setSuccess(null);
  }

  function cancelEdit() {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setError(null);
  }

  function validateForm(): string | null {
    const trimmedKey = form.key.trim();
    const trimmedName = form.name.trim();
    const trimmedUrl = form.imageUrl.trim();
    const parsedSort = Number(form.sort);

    if (!editingId) {
      if (!trimmedKey) return "Key é obrigatória.";
      if (trimmedKey.length > 60) return "Key deve ter no máximo 60 caracteres.";
      if (!KEY_PATTERN.test(trimmedKey)) {
        return "key deve usar apenas minúsculas, números, _ ou -.";
      }
    }
    if (!trimmedName) return "Nome é obrigatório.";
    if (trimmedName.length > 80) return "Nome deve ter no máximo 80 caracteres.";
    if (!trimmedUrl) return "URL da imagem é obrigatória.";
    if (trimmedUrl.length > 500) return "URL da imagem deve ter no máximo 500 caracteres.";
    if (!Number.isInteger(parsedSort)) return "Ordem deve ser um número inteiro.";
    return null;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const validationError = validateForm();
    if (validationError) {
      setError(validationError);
      setSuccess(null);
      return;
    }

    setSaving(true);
    setError(null);
    setSuccess(null);

    const parsedSort = Number(form.sort);
    try {
      if (editingId) {
        const updated = await api.adminUpdateProfileBackground(editingId, {
          name: form.name.trim(),
          imageUrl: form.imageUrl.trim(),
          vipOnly: form.vipOnly,
          enabled: form.enabled,
          sort: parsedSort,
        });
        setItems((prev) =>
          sortBackgrounds(prev.map((item) => (item.id === editingId ? updated : item))),
        );
        setSuccess(`Fundo "${updated.name}" atualizado.`);
        setEditingId(null);
        setForm(EMPTY_FORM);
      } else {
        const created = await api.adminCreateProfileBackground({
          key: form.key.trim(),
          name: form.name.trim(),
          imageUrl: form.imageUrl.trim(),
          vipOnly: form.vipOnly,
          sort: parsedSort,
        });
        setItems((prev) => sortBackgrounds([...prev, created]));
        setSuccess(`Fundo "${created.name}" criado.`);
        setForm(EMPTY_FORM);
      }
    } catch (e) {
      setError(
        e instanceof ApiError
          ? e.message
          : editingId
            ? "Erro ao atualizar fundo de perfil."
            : "Erro ao criar fundo de perfil.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(item: AdminProfileBackground) {
    if (deletingId) return;
    const confirmed = window.confirm(
      `Excluir o fundo "${item.name}"? Se estiver em uso por perfis, ele será desabilitado em vez de removido.`,
    );
    if (!confirmed) return;

    setDeletingId(item.id);
    setError(null);
    setSuccess(null);
    try {
      const result = await api.adminDeleteProfileBackground(item.id);
      if (result.disabled) {
        setItems((prev) =>
          prev.map((row) => (row.id === item.id ? { ...row, enabled: false } : row)),
        );
        setSuccess(
          result.message ?? "Fundo em uso por perfis: desabilitado em vez de excluído.",
        );
      } else {
        setItems((prev) => prev.filter((row) => row.id !== item.id));
        if (editingId === item.id) {
          setEditingId(null);
          setForm(EMPTY_FORM);
        }
        setSuccess(`Fundo "${item.name}" excluído.`);
      }
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Erro ao excluir fundo de perfil.");
    } finally {
      setDeletingId(null);
    }
  }

  const normalizedSearch = search.trim().toLowerCase();
  const filteredItems = normalizedSearch
    ? items.filter(
        (item) =>
          item.name.toLowerCase().includes(normalizedSearch) ||
          item.key.toLowerCase().includes(normalizedSearch),
      )
    : items;

  return (
    <>
      <div className="mb-2 flex items-center gap-3">
        <h1 className="font-display text-display-xl text-snow">Fundos de perfil</h1>
        <span className="badge badge-muted">
          <span className="badge-dot bg-ice" />
          {items.length} total
        </span>
      </div>
      <p className="text-body-sm text-mist">
        Gerenciar os fundos disponíveis na galeria de personalização de perfil.
      </p>

      {error && (
        <div
          role="alert"
          className="mt-4 border border-signal/40 bg-signal/10 p-3 text-body-sm text-signal"
        >
          {error}
        </div>
      )}

      {success && (
        <div
          role="status"
          className="mt-4 border border-ice/40 bg-ice/10 p-3 text-body-sm text-ice"
        >
          {success}
        </div>
      )}

      <section className="mt-6 admin-card p-5">
        <h2 className="shelf-label">
          {editingId ? "Editar fundo de perfil" : "Novo fundo de perfil"}
        </h2>
        <form onSubmit={handleSubmit} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label
              htmlFor="bg-key"
              className="mb-1.5 block font-mono text-caption uppercase tracking-wider text-mist"
            >
              Key
            </label>
            <input
              id="bg-key"
              type="text"
              value={form.key}
              onChange={(e) => setForm((prev) => ({ ...prev, key: e.target.value }))}
              placeholder="aurora"
              maxLength={60}
              disabled={Boolean(editingId)}
              className="field font-mono"
            />
          </div>
          <div>
            <label
              htmlFor="bg-name"
              className="mb-1.5 block font-mono text-caption uppercase tracking-wider text-mist"
            >
              Nome
            </label>
            <input
              id="bg-name"
              type="text"
              value={form.name}
              onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))}
              placeholder="Aurora"
              maxLength={80}
              className="field"
            />
          </div>
          <div className="sm:col-span-2">
            <label
              htmlFor="bg-image-url"
              className="mb-1.5 block font-mono text-caption uppercase tracking-wider text-mist"
            >
              URL da imagem
            </label>
            <input
              id="bg-image-url"
              type="url"
              value={form.imageUrl}
              onChange={(e) => setForm((prev) => ({ ...prev, imageUrl: e.target.value }))}
              placeholder="https://cdn.exemplo.com/fundos/aurora.jpg"
              maxLength={500}
              className="field"
            />
          </div>
          <div>
            <label
              htmlFor="bg-sort"
              className="mb-1.5 block font-mono text-caption uppercase tracking-wider text-mist"
            >
              Ordem
            </label>
            <input
              id="bg-sort"
              type="number"
              step={1}
              value={form.sort}
              onChange={(e) => setForm((prev) => ({ ...prev, sort: e.target.value }))}
              className="field font-mono"
            />
          </div>
          <div className="flex items-end gap-4 pb-2">
            <label htmlFor="bg-vip-only" className="flex items-center gap-2 text-body-sm text-snow">
              <input
                id="bg-vip-only"
                type="checkbox"
                checked={form.vipOnly}
                onChange={(e) => setForm((prev) => ({ ...prev, vipOnly: e.target.checked }))}
              />
              Exclusivo VIP
            </label>
            {editingId && (
              <label htmlFor="bg-enabled" className="flex items-center gap-2 text-body-sm text-snow">
                <input
                  id="bg-enabled"
                  type="checkbox"
                  checked={form.enabled}
                  onChange={(e) => setForm((prev) => ({ ...prev, enabled: e.target.checked }))}
                />
                Habilitado
              </label>
            )}
          </div>
          <div className="flex items-end gap-2 sm:col-span-2">
            <button type="submit" disabled={saving} className="btn-ice">
              {saving ? "Salvando..." : editingId ? "Salvar alterações" : "Criar"}
            </button>
            {editingId && (
              <button
                type="button"
                onClick={cancelEdit}
                disabled={saving}
                className="btn-ghost"
              >
                Cancelar
              </button>
            )}
          </div>
        </form>
      </section>

      <section className="mt-6">
        <div className="flex flex-col items-stretch gap-3 sm:flex-row sm:items-center">
          <h2 className="shelf-label">Lista</h2>
          <SearchField
            placeholder="Filtrar..."
            aria-label="Filtrar fundos de perfil"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            containerClassName="w-full sm:ml-auto sm:max-w-xs"
          />
        </div>

        {loading ? (
          <div className="admin-empty mt-4">Carregando...</div>
        ) : filteredItems.length === 0 ? (
          <div className="admin-empty mt-4">
            {search
              ? `Nenhum fundo encontrado para "${search}".`
              : "Nenhum fundo de perfil cadastrado."}
          </div>
        ) : (
          <div className="mt-4 border border-hairline md:overflow-x-auto">
            <table className="admin-table admin-table-responsive">
              <thead>
                <tr>
                  <th>Prévia</th>
                  <th>Nome</th>
                  <th>Key</th>
                  <th>Ordem</th>
                  <th>Acesso</th>
                  <th>Status</th>
                  <th>Ações</th>
                </tr>
              </thead>
              <tbody>
                {filteredItems.map((item) => (
                  <tr key={item.id}>
                    <td data-label="Prévia">
                      <img
                        src={item.imageUrl}
                        alt={`Prévia de ${item.name}`}
                        className="h-10 w-16 rounded object-cover border border-hairline"
                        loading="lazy"
                      />
                    </td>
                    <td data-label="Nome" className="text-snow">
                      {item.name}
                    </td>
                    <td data-label="Key">
                      <code className="text-mist">{item.key}</code>
                    </td>
                    <td data-label="Ordem" className="font-mono text-mist">
                      {item.sort}
                    </td>
                    <td data-label="Acesso">
                      {item.vipOnly ? (
                        <span className="badge badge-muted">VIP</span>
                      ) : (
                        <span className="text-body-sm text-mist">Todos</span>
                      )}
                    </td>
                    <td data-label="Status">
                      {item.enabled ? (
                        <span className="badge badge-muted">
                          <span className="badge-dot bg-ice" />
                          Ativo
                        </span>
                      ) : (
                        <span className="badge badge-muted">
                          <span className="badge-dot bg-signal" />
                          Desabilitado
                        </span>
                      )}
                    </td>
                    <td data-label="Ações">
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => startEdit(item)}
                          disabled={saving || deletingId === item.id}
                          className="admin-tab"
                          aria-label={`Editar ${item.name}`}
                        >
                          Editar
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(item)}
                          disabled={deletingId === item.id}
                          className="admin-tab text-signal"
                          aria-label={`Excluir ${item.name}`}
                        >
                          {deletingId === item.id ? "Excluindo..." : "Excluir"}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
