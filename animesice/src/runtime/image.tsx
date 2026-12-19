import { useEffect, useRef, useState, type ImgHTMLAttributes } from "react";
import { isOptimizableImageUrl, optimizedImageSrc } from "@/lib/url";

export type ImageProps = ImgHTMLAttributes<HTMLImageElement> & {
  alt: string;
  src: string;
  fill?: boolean;
  priority?: boolean;
  placeholder?: "blur";
  blurDataURL?: string;
  quality?: number;
  unoptimized?: boolean;
};

const widths = [16, 32, 48, 64, 96, 128, 256, 384, 640, 750, 828, 1080, 1200, 1920, 2048, 3840];

function candidates(src: string, quality: number, width?: number) {
  const url = (size: number) => optimizedImageSrc(src, size, quality);
  if (width) {
    const atLeast = (n: number) => widths.find(w => w >= n) ?? 3840;
    const sizes = [...new Set([atLeast(width), atLeast(width * 2)])];
    return sizes.map((size, i) => `${url(size)} ${i + 1}x`).join(", ");
  }
  return widths.filter(size => size >= 96).map(size => `${url(size)} ${size}w`).join(", ");
}

export default function Image({
  src, alt, fill, priority, placeholder, blurDataURL, quality = 80,
  unoptimized, sizes, style, onError, ...props
}: ImageProps) {
  const [failed, setFailed] = useState<string>();
  const [loadedSrc, setLoadedSrc] = useState<string>();
  const imgRef = useRef<HTMLImageElement>(null);
  const loaded = loadedSrc === src;
  const optimize = !unoptimized && src !== failed && (
    /^\/(images|icons|aeliana|gacha|portal)\/[\w./-]+\.(png|jpe?g|webp)$/i.test(src) ||
    (/^https:\/\//i.test(src) && !/\.(svg|gif|avif)(\?|$)/i.test(src) && isOptimizableImageUrl(src))
  );
  const fixedWidth = !sizes && !fill ? Number(props.width) : undefined;

  useEffect(() => {
    const img = imgRef.current;
    if (img && img.complete && img.naturalWidth > 0) {
      setLoadedSrc(src);
    }
  }, [src]);

  const showBlur = !loaded && placeholder === "blur" && Boolean(blurDataURL);

  return (
    <img
      ref={imgRef}
      loading={priority ? "eager" : "lazy"}
      fetchPriority={priority ? "high" : undefined}
      decoding="async"
      {...props}
      alt={alt}
      style={{
        ...(fill && { position: "absolute", inset: 0, width: "100%", height: "100%" }),
        ...(showBlur && { backgroundImage: `url("${blurDataURL}")`, backgroundSize: "cover" }),
        ...style,
      }}
      onLoad={event => {
        setLoadedSrc(src);
        props.onLoad?.(event);
      }}
      onError={event => {
        if (optimize) setFailed(src);
        else {
          setLoadedSrc(src);
          onError?.(event);
        }
      }}
      sizes={sizes ?? (fill ? "100vw" : undefined)}
      srcSet={optimize ? candidates(src, quality, fixedWidth) : undefined}
      src={src}
    />
  );
}
