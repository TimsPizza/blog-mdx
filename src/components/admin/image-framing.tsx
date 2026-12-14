"use client";

import { ArticleColumn } from "@/components/posts/article-column";
import { CoverImage } from "@/components/posts/cover-image";
import { Button } from "@/components/ui/button";
import {
  DEFAULT_FRAME,
  FRAME_LIMITS,
  type ImageFrame,
} from "@/lib/image-frame";
import * as Dialog from "@radix-ui/react-dialog";
import { Crop, Monitor, RotateCcw, Smartphone, Tablet, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { actionClass, quietClass } from "./admin-workspace";
import { FrameCanvas } from "./frame-canvas";

const devices = [
  { width: 0, icon: Crop, name: "取景" },
  { width: 390, icon: Smartphone, name: "手机" },
  { width: 768, icon: Tablet, name: "平板" },
  { width: 1440, icon: Monitor, name: "桌面" },
];

const controls = [
  { key: "width", label: "最大宽度", unit: "px" },
  { key: "height", label: "最大高度", unit: "px" },
  { key: "x", label: "水平位置", unit: "%" },
  { key: "y", label: "垂直位置", unit: "%" },
] as const;

type Props = {
  src: string;
  frame: ImageFrame;
  onChange: (frame: ImageFrame) => void;
  title?: string;
};

function FrameControls({ src, frame, onChange, title }: Props) {
  const [draft, setDraft] = useState(frame);
  const [viewport, setViewport] = useState(0);
  const [available, setAvailable] = useState(0);
  const [original, setOriginal] = useState("");
  const stage = useRef<HTMLDivElement>(null);
  const [displaySize, setDisplaySize] = useState("");
  const [preview, setPreview] = useState<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!preview) return;
    const observer = new ResizeObserver(([{ contentRect }]) => {
      setDisplaySize(
        `${Math.round(contentRect.width)} × ${Math.round(contentRect.height)} px`,
      );
    });
    observer.observe(preview);
    return () => observer.disconnect();
  }, [preview]);

  useEffect(() => {
    const observer = new ResizeObserver(([entry]) =>
      setAvailable(entry.contentRect.width),
    );
    if (stage.current) observer.observe(stage.current);
    return () => observer.disconnect();
  }, []);

  const scale = viewport ? Math.min(1, available / viewport) : 1;
  const recordSize = (w: number, h: number) => setOriginal(`${w} × ${h} px`);
  return (
    <>
      <div className="flex items-center justify-between border-b px-5 py-4">
        <div>
          <Dialog.Title className="text-lg font-semibold">
            图片取景
          </Dialog.Title>
          <Dialog.Description className="text-muted-foreground text-xs">
            仅调整显示方式，保留 CDN 原图{original && ` · ${original}`}
          </Dialog.Description>
        </div>
        <Dialog.Close asChild>
          <Button
            variant="ghost"
            size="icon"
            aria-label="关闭预览"
            className={quietClass}
          >
            <X size={18} />
          </Button>
        </Dialog.Close>
      </div>
      <div className="grid min-h-0 overflow-y-auto md:grid-cols-[minmax(0,1fr)_17rem]">
        <div className="bg-muted/50 min-w-0 space-y-4 p-3 sm:p-5">
          <div
            className="flex justify-center gap-1"
            role="group"
            aria-label="取景和设备预览"
          >
            {devices.map(({ width, icon: Icon, name }) => (
              <button
                key={width}
                type="button"
                aria-pressed={viewport === width}
                aria-label={width ? `${name} ${width}px` : name}
                onClick={() => setViewport(width)}
                className="text-muted-foreground aria-pressed:bg-background aria-pressed:text-foreground flex cursor-pointer items-center gap-1.5 rounded-lg px-1.5 py-2 text-sm tabular-nums sm:px-3"
              >
                <Icon size={16} /> {width || name}
              </button>
            ))}
          </div>
          <div ref={stage}>
            {viewport === 0 ? (
              <FrameCanvas
                src={src}
                frame={draft}
                onChange={setDraft}
                onLoad={recordSize}
              />
            ) : (
              available > 0 && (
                <div className="flex justify-center overflow-hidden">
                  <div
                    className="bg-background shrink-0 rounded-xl"
                    style={{ width: viewport, zoom: scale }}
                  >
                    <ArticleColumn>
                      {title && (
                        <h1 className="text-4xl font-bold wrap-anywhere">
                          {title}
                        </h1>
                      )}
                      <CoverImage
                        ref={setPreview}
                        src={src}
                        alt="取景预览"
                        frame={draft}
                        priority
                        onLoad={recordSize}
                      />
                    </ArticleColumn>
                  </div>
                </div>
              )
            )}
          </div>
          <p className="text-muted-foreground text-center text-xs tabular-nums">
            {viewport
              ? `显示 ${displaySize} · 缩放 ${Math.round(scale * 100)}%`
              : `${draft.width} × ${draft.height} px · 拖动边框调整大小，拖动图片调整位置`}
          </p>
        </div>
        <div className="grid grid-cols-2 gap-3 p-4 text-sm md:grid-cols-1 md:gap-5 md:p-5">
          <div className="bg-muted col-span-full flex rounded-lg p-1">
            {(["cover", "contain"] as const).map((fit) => (
              <button
                type="button"
                key={fit}
                aria-pressed={draft.fit === fit}
                className="aria-pressed:bg-background flex-1 cursor-pointer rounded-md py-2"
                onClick={() => setDraft({ ...draft, fit })}
              >
                {fit === "cover" ? "裁切填满" : "完整显示"}
              </button>
            ))}
          </div>
          {controls.map(({ key, label, unit }) => (
            <label key={key} className="block">
              <span className="flex justify-between">
                {label}
                <span className="text-muted-foreground tabular-nums">
                  {draft[key]} {unit}
                </span>
              </span>
              <input
                type="range"
                aria-label={label}
                {...FRAME_LIMITS[key]}
                value={draft[key]}
                onChange={(event) =>
                  setDraft({ ...draft, [key]: event.target.valueAsNumber })
                }
                className="accent-primary mt-1 h-5 w-full cursor-pointer"
              />
            </label>
          ))}
          <p className="text-muted-foreground col-span-full text-xs leading-relaxed">
            图片随正文宽度缩小。只有存在裁切或留白的方向才能移动。
          </p>
        </div>
      </div>
      <div className="flex items-center justify-between border-t p-4">
        <Button
          variant="ghost"
          className={quietClass}
          onClick={() => setDraft(DEFAULT_FRAME)}
        >
          <RotateCcw size={15} /> 重置
        </Button>
        <Dialog.Close asChild>
          <Button className={actionClass} onClick={() => onChange(draft)}>
            应用取景
          </Button>
        </Dialog.Close>
      </div>
    </>
  );
}

export function ImageFraming(props: Props) {
  return (
    <Dialog.Root>
      <Dialog.Trigger asChild>
        <Button type="button" className={quietClass} variant="outline">
          <Crop size={16} /> 取景与预览
        </Button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-60 bg-black/50" />
        <Dialog.Content className="bg-background fixed top-1/2 left-1/2 z-60 flex max-h-[94dvh] w-[96vw] max-w-6xl -translate-1/2 flex-col overflow-hidden rounded-2xl border shadow-xl">
          <FrameControls {...props} />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
