import { ImageResponse } from "next/og";

export const alt = "AnimesIce — descubra, assista e colecione animes";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "64px 72px",
          color: "#f4f8ff",
          background:
            "radial-gradient(circle at 82% 42%, rgba(56,232,218,.15), transparent 30%), #080c12",
          fontFamily: "Arial, sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 14, color: "#b8c4d3", fontSize: 22, letterSpacing: 5 }}>
          <span style={{ width: 16, height: 16, border: "1px solid #38e8da", transform: "rotate(45deg)" }} />
          ANIMESICE <span style={{ color: "#38e8da" }}>/ SINAL ABERTO</span>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 18, maxWidth: 850 }}>
          <div style={{ color: "#38e8da", fontSize: 20, letterSpacing: 6 }}>ASSISTA · COLECIONE · COMPARTILHE</div>
          <div style={{ display: "flex", flexDirection: "column", fontSize: 76, fontWeight: 700, lineHeight: 0.98, letterSpacing: -3 }}>
            Histórias que ficam.
            <br />
            Mundos que continuam.
          </div>
          <div style={{ color: "#a9b5c5", fontSize: 25 }}>Descubra seu próximo anime no AnimesIce.</div>
        </div>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", borderTop: "1px solid rgba(255,255,255,.18)", paddingTop: 22, color: "#8f9cac", fontSize: 17, letterSpacing: 3 }}>
          <span>ANIMESICE.APP</span>
          <span style={{ color: "#38e8da" }}>01 — SUA PRÓXIMA HISTÓRIA</span>
        </div>
      </div>
    ),
    size,
  );
}
