# Blood Browser v0.1.5 — pinned x64 asset with mandatory SHA-256 verification.
# Non-root runtime, minimal attack surface, intended for read_only + tmpfs + cap_drop ALL.
FROM debian:bookworm-slim AS builder

ARG BLOOD_BROWSER_VERSION=v0.1.5
ARG BLOOD_BROWSER_ASSET=blood-browser-linux-x64.gz
ARG BLOOD_BROWSER_SHA256=5d3ba08d47319c514fd0c03e876e7c497ab8a7a3a1da11097b04530f11faa352

RUN apt-get update && apt-get install -y --no-install-recommends \
      ca-certificates curl gzip \
    && rm -rf /var/lib/apt/lists/* \
    && curl -fsSL "https://github.com/context-dot-dev/blood-browser/releases/download/${BLOOD_BROWSER_VERSION}/${BLOOD_BROWSER_ASSET}" \
         -o "/tmp/${BLOOD_BROWSER_ASSET}" \
    && echo "${BLOOD_BROWSER_SHA256}  /tmp/${BLOOD_BROWSER_ASSET}" | sha256sum -c - \
    && gunzip -c "/tmp/${BLOOD_BROWSER_ASSET}" > /usr/local/bin/blood-browser \
    && chmod 0755 /usr/local/bin/blood-browser \
    && rm -f "/tmp/${BLOOD_BROWSER_ASSET}"

FROM debian:bookworm-slim

RUN apt-get update && apt-get install -y --no-install-recommends \
      ca-certificates \
    && rm -rf /var/lib/apt/lists/* \
    && groupadd --system --gid 10001 blood \
    && useradd --system --uid 10001 --gid blood --no-create-home --shell /usr/sbin/nologin blood

COPY --from=builder /usr/local/bin/blood-browser /usr/local/bin/blood-browser

USER 10001:10001
ENV HOME=/tmp/blood-home \
    XDG_CACHE_HOME=/tmp/blood-cache \
    XDG_RUNTIME_DIR=/tmp/blood-run

# No host port published by compose; internal CDP only.
EXPOSE 9222

HEALTHCHECK --interval=15s --timeout=5s --start-period=10s --retries=3 \
  CMD blood-browser --version >/dev/null 2>&1 || exit 1

ENTRYPOINT ["/usr/local/bin/blood-browser"]
# Off-loopback CDP requires BLOOD_BROWSER_TOKEN injected strictly at runtime (never committed).
CMD ["serve", "--cdp", "--host=0.0.0.0", "--port=9222", "--no-first-page"]
