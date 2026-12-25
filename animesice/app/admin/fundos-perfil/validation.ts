export const KEY_PATTERN = /^[a-z0-9_-]+$/;

export interface ProfileBackgroundFormState {
  key: string;
  name: string;
  imageUrl: string;
  vipOnly: boolean;
  enabled: boolean;
  sort: string;
}

export function isHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export function validateProfileBackgroundForm(
  form: ProfileBackgroundFormState,
  isEditing: boolean,
): string | null {
  const trimmedKey = form.key.trim();
  const trimmedName = form.name.trim();
  const trimmedUrl = form.imageUrl.trim();
  const trimmedSort = form.sort.trim();

  if (!isEditing) {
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
  if (!isHttpUrl(trimmedUrl)) {
    return "URL da imagem deve usar http:// ou https://.";
  }
  if (!trimmedSort) return "Ordem é obrigatória.";
  const parsedSort = Number(trimmedSort);
  if (!Number.isInteger(parsedSort)) return "Ordem deve ser um número inteiro.";
  return null;
}
