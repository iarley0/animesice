# Contrato de Webhooks LivePix

Os endpoints de webhook (`vip`, `donations`, `crystal-purchase` e `gacha-bypass`) são protegidos por `LivePixWebhookGuard` e respondem **HTTP 200** com confirmação mínima após aceitação durável.

## Variáveis de ambiente

- `LIVEPIX_CLIENT_ID`: identificador esperado do destinatário.
- `LIVEPIX_WEBHOOK_SECRET`: segredo compartilhado enviado no cabeçalho `x-livepix-webhook-secret` (comparado em tempo constante).
- `LIVEPIX_REVERSAL_SIGNING_KEY`: chave HMAC-SHA256 (>= 32 caracteres, diferente de `LIVEPIX_WEBHOOK_SECRET`) exigida **apenas** para eventos `payment.reversed`.

## Estornos (`payment.reversed`)

A LivePix não documenta assinatura nativa para estornos. Portanto, eventos `payment.reversed` **são bloqueados** (HTTP 403) se não houver um intermediário confiável enviando:

- `x-animesice-timestamp`: epoch Unix em segundos (10 dígitos), tolerância máxima de ±300s.
- `x-animesice-signature`: HMAC-SHA256 hexadecimal (64 chars) sobre `JSON.stringify([timestamp, path, clientId, event, resource.id, resource.reference])` usando `LIVEPIX_REVERSAL_SIGNING_KEY`, onde `path` é `req.path` incluindo o prefixo global `/api` e sem query string (ex.: `"/api/vip/webhook"`).

## Idempotência

Os eventos são persistidos em `LivePixReceipt` com chave composta `(eventKind, resourceId)` e unicidade por `(eventKind, reference)` (`payment` para confirmações e `reversal` para `payment.reversed`). Reentregas — inclusive concorrentes — com a mesma tupla `(eventKind, resource.id, reference)` são aceitas; tentativas de vincular um `resource.id` ou `reference` já registrado a outro par dentro do mesmo tipo de evento são rejeitadas com HTTP 403. Estornos com `resource.id` distinto do pagamento original não colidem com o recibo de pagamento. No endpoint `gacha-bypass`, estornos verificados cancelam intenções `PENDING`, registram aviso para conciliação manual e respondem HTTP 200.
