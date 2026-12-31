# Contrato de Webhooks LivePix

Os endpoints de webhook (`vip`, `donations`, `crystal-purchase` e `gacha-bypass`) são protegidos por `LivePixWebhookGuard` e respondem **HTTP 200** com confirmação mínima após aceitação durável.

## Variáveis de ambiente

- `LIVEPIX_CLIENT_ID`: identificador esperado do destinatário.
- `LIVEPIX_WEBHOOK_SECRET`: segredo compartilhado enviado no cabeçalho `x-livepix-webhook-secret` (comparado em tempo constante).
- `LIVEPIX_REVERSAL_SIGNING_KEY`: chave HMAC-SHA256 (>= 32 caracteres, diferente de `LIVEPIX_WEBHOOK_SECRET`) exigida **apenas** para eventos `payment.reversed`.

## Estornos (`payment.reversed`)

A LivePix não documenta assinatura nativa para estornos. Portanto, eventos `payment.reversed` **são bloqueados** (HTTP 403) se não houver um intermediário confiável enviando:

- `x-animesice-timestamp`: epoch Unix em segundos (10 dígitos), tolerância máxima de ±300s.
- `x-animesice-signature`: HMAC-SHA256 hexadecimal (64 chars) sobre `JSON.stringify([timestamp, path, clientId, event, resource.id, resource.reference])` usando `LIVEPIX_REVERSAL_SIGNING_KEY`.

## Idempotência

O `resource.id` é persistido em `LivePixReceipt` vinculado a uma única `reference`. Reentregas com o mesmo par `(resource.id, reference)` são aceitas; tentativas de vincular um `resource.id` existente a outra referência são rejeitadas com HTTP 403.
