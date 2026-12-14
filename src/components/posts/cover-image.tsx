"use client";

import { DEFAULT_FRAME, type ImageFrame } from "@/lib/image-frame";
import { cn } from "@/lib/utils";
import { ImageOff } from "lucide-react";
import { type Ref, useState } from "react";

type CoverImageProps = {
  ref?: Ref<HTMLDivElement>;
  src: string;
  alt: string;
  frame?: ImageFrame;
  className?: string;
  priority?: boolean;
  thumbnail?: boolean;
  onLoad?: (width: number, height: number) => void;
};

export function CoverImage({
  ref,
  src,
  alt,
  frame = DEFAULT_FRAME,
  className,
  priority,
  thumbnail,
  onLoad,
}: CoverImageProps) {
  const [failedSrc, setFailedSrc] = useState("");
  return (
    <div
      ref={ref}
      className={cn(
        "bg-muted text-muted-foreground relative mx-auto flex w-full items-center justify-center overflow-hidden rounded-lg",
        className,
      )}
      style={{
        maxWidth: frame.width,
        maxHeight: frame.height,
        // Let narrow screens crop wide covers while allowing tall custom frames.
        aspectRatio: thumbnail ? 1 : Math.min(4 / 3, frame.width / frame.height),
      }}
    >
      {failedSrc === src ? (
        <span
          role="status"
          className="flex flex-col items-center gap-2 text-center text-xs"
        >
          <ImageOff size={16} /> Unavailable
        </span>
      ) : (
        // Use the same CDN resource in the preview and the published article.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={src}
          alt={alt}
          className="absolute inset-0 m-0! size-full! rounded-none!"
          style={{
            objectFit: frame.fit,
            objectPosition: `${frame.x}% ${frame.y}%`,
          }}
          loading={priority ? "eager" : "lazy"}
          onLoad={({ currentTarget }) =>
            onLoad?.(currentTarget.naturalWidth, currentTarget.naturalHeight)
          }
          onError={() => setFailedSrc(src)}
        />
      )}
    </div>
  );
}
