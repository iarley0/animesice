"use client";

import Image, { type ImageProps } from "@/runtime/image";
import { useState } from "react";
import { isOptimizableImageUrl } from "@/lib/url";

type AdaptiveImageProps = Omit<ImageProps, "src" | "onError"> & {
  /** URL pequena e já conhecida; também é o fallback em caso de erro. */
  src: string;
  /** Original de maior resolução; vira o src direto quando não há breakpoint. */
  desktopSrc?: string;
  /** A partir de qual largura o <source> de alta resolução vale (0 = usa direto no <img>). */
  desktopMinWidth?: number;
  onError?: ImageProps["onError"];
};

/**
 * Serve a arte de maior resolução diretamente no <img> para que o preload
 * gerado por `priority` corresponda à URL realmente exibida. Com <picture> +
 * <source media="(min-width: 0px)"> o browser baixava o desktopSrc mas o
 * Next fazia preload do src pequeno — warning "preloaded but not used" e
 * download duplo. O <picture> só é usado quando há breakpoint real
 * (desktopMinWidth > 0); nos demais casos o fallback vira troca de src no
 * onError, que o <source> nunca disparava.
 */
export function AdaptiveImage({
  src,
  desktopSrc,
  desktopMinWidth = 0,
  onError,
  alt,
  priority = false,
  ...imageProps
}: AdaptiveImageProps) {
  const [desktopFailed, setDesktopFailed] = useState(false);
  const hasDesktopCandidate = Boolean(
    desktopSrc && desktopSrc !== src && !desktopFailed,
  );
  const isCandidateOptimizable = isOptimizableImageUrl(desktopSrc);
  const isSrcOptimizable = isOptimizableImageUrl(src);
  const shouldBeUnoptimized =
    imageProps.unoptimized ??
    (!isSrcOptimizable || (hasDesktopCandidate ? !isCandidateOptimizable : false));

  const handleError: ImageProps["onError"] = (event) => {
    if (hasDesktopCandidate) {
      setDesktopFailed(true);
      return;
    }
    onError?.(event);
  };

  if (!hasDesktopCandidate || desktopMinWidth <= 0) {
    return (
      <Image
        {...imageProps}
        key={hasDesktopCandidate ? "preferred" : "fallback"}
        src={hasDesktopCandidate ? (desktopSrc as string) : src}
        alt={alt}
        priority={priority}
        unoptimized={shouldBeUnoptimized}
        onError={handleError}
      />
    );
  }

  return (
    <picture>
      {!priority && (
        <source
          media={`(min-width: ${desktopMinWidth}px)`}
          srcSet={desktopSrc}
          data-image-resolution="desktop"
        />
      )}
      <Image
        {...imageProps}
        priority={false}
        unoptimized={shouldBeUnoptimized}
        loading={priority ? "eager" : imageProps.loading}
        fetchPriority={priority ? "high" : imageProps.fetchPriority}
        key={desktopFailed ? "fallback" : "preferred"}
        src={src}
        alt={alt}
        onError={handleError}
      />
    </picture>
  );
}
