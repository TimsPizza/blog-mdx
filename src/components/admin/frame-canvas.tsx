"use client";

import {
  FRAME_LIMITS,
  frameImageSize,
  moveFrame,
  type FrameGrip,
  type ImageFrame,
} from "@/lib/image-frame";
import { type PointerEvent, useRef, useState } from "react";

const grips = [
  ["n", "top-0 left-1/2 w-full h-5"],
  ["s", "top-full left-1/2 w-full h-5"],
  ["w", "top-1/2 left-0 h-full w-5"],
  ["e", "top-1/2 left-full h-full w-5"],
  ["nw", "top-0 left-0 size-7"],
  ["ne", "top-0 left-full size-7"],
  ["se", "top-full left-full size-7"],
  ["sw", "top-full left-0 size-7"],
] as const;

type Drag = {
  pointerId: number;
  grip: FrameGrip;
  startX: number;
  startY: number;
  scale: number;
  frame: ImageFrame;
};

type Props = {
  src: string;
  frame: ImageFrame;
  onChange: (frame: ImageFrame) => void;
  onLoad: (width: number, height: number) => void;
};

export function FrameCanvas({ src, frame, onChange, onLoad }: Props) {
  const drag = useRef<Drag | null>(null);
  const [natural, setNatural] = useState<{ width: number; height: number }>();
  const [failed, setFailed] = useState(false);
  const image = natural && frameImageSize(frame, natural);

  function start(event: PointerEvent<HTMLDivElement>) {
    if (!event.isPrimary || event.button !== 0 || drag.current) return;
    const target = event.target as HTMLElement;
    const grip =
      grips.find(([name]) => name === target.dataset.grip)?.[0] ?? "pan";
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = {
      pointerId: event.pointerId,
      grip,
      startX: event.clientX,
      startY: event.clientY,
      scale: event.currentTarget.getBoundingClientRect().width / frame.width,
      frame,
    };
  }

  function move(event: PointerEvent<HTMLDivElement>) {
    const initial = drag.current;
    if (!initial || initial.pointerId !== event.pointerId || !natural) return;
    onChange(
      moveFrame(
        initial.frame,
        natural,
        initial.grip,
        (event.clientX - initial.startX) / initial.scale,
        (event.clientY - initial.startY) / initial.scale,
      ),
    );
  }

  return (
    <div className="grid place-items-center overflow-hidden rounded-xl bg-neutral-800 p-5">
      <div className="relative grid aspect-4/3 w-full max-w-[min(800px,64dvh)] place-items-center">
        <div
          className="bg-muted relative touch-none select-none"
          style={{
            width: `${(frame.width / FRAME_LIMITS.width.max) * 100}%`,
            height: `${(frame.height / FRAME_LIMITS.height.max) * 100}%`,
          }}
        >
          {failed ? (
            <p role="alert" className="text-center text-sm text-foreground">
              图片加载失败，请检查链接。
            </p>
          ) : (
            // Show the part of the original that will be cropped under the mask.
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={src}
              alt="取景预览"
              draggable={false}
              className="pointer-events-none absolute max-w-none"
              style={
                image
                  ? {
                      width: `${(image.width / frame.width) * 100}%`,
                      height: `${(image.height / frame.height) * 100}%`,
                      left: `${(1 - image.width / frame.width) * frame.x}%`,
                      top: `${(1 - image.height / frame.height) * frame.y}%`,
                    }
                  : { visibility: "hidden" }
              }
              onLoad={({ currentTarget }) => {
                const { naturalWidth: width, naturalHeight: height } =
                  currentTarget;
                setNatural({ width, height });
                onLoad(width, height);
              }}
              onError={() => setFailed(true)}
            />
          )}
          {image && (
            <div
              aria-hidden
              className="absolute inset-0 cursor-grab touch-none outline-1 outline-white active:cursor-grabbing"
              style={{ boxShadow: "0 0 0 100vmax rgb(0 0 0 / 63%)" }}
              onPointerDown={start}
              onPointerMove={move}
              onLostPointerCapture={() => {
                drag.current = null;
              }}
            >
              <div className="pointer-events-none absolute inset-x-1/3 inset-y-0 border-x border-white/45" />
              <div className="pointer-events-none absolute inset-x-0 inset-y-1/3 border-y border-white/45" />
              {grips.map(([grip, position]) => (
                <span
                  key={grip}
                  data-grip={grip}
                  className={`absolute grid -translate-1/2 touch-none place-items-center ${position}`}
                  style={{ cursor: `${grip}-resize` }}
                >
                  <span className="pointer-events-none size-3 rounded-[3px] border border-neutral-700 bg-white shadow" />
                </span>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
