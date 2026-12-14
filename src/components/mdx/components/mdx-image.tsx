"use client";
import { mdxPropsValidator } from "@/components/mdx/prop-validate";
import type { JsxComponentDescriptor } from "@mdxeditor/editor";
import { CoverImage } from "@/components/posts/cover-image";
import { DEFAULT_FRAME, isImageUrl, normalizeFrame } from "@/lib/image-frame";
import type { FC } from "react";

export const IMAGE_COMPONENT_DESCRIPTOR: Omit<
  JsxComponentDescriptor,
  "Editor"
> = {
  name: "Image",
  kind: "flow",
  props: [
    {
      name: "src",
      type: "string",
      required: true,
    },
    {
      name: "alt",
      type: "string",
    },
    {
      name: "caption",
      type: "string",
    },
    {
      name: "width",
      type: "number",
    },
    {
      name: "height",
      type: "number",
    },
    { name: "fit", type: "string" },
    { name: "x", type: "number" },
    { name: "y", type: "number" },
  ],
  hasChildren: false,
  source: "@/components/mdx/components/mdx-image",
  defaultExport: true,
};

export interface MdxImageProps {
  src: string;
  alt?: string;
  caption?: string;
  width?: number | string;
  height?: number | string;
  fit?: string;
  x?: number | string;
  y?: number | string;
}

export function getImageFrame(props: Partial<MdxImageProps>) {
  return normalizeFrame({
    width: Number(props.width ?? (props.fit ? DEFAULT_FRAME.width : 400)),
    height: Number(props.height ?? (props.fit ? DEFAULT_FRAME.height : 300)),
    fit: props.fit ?? "contain",
    x: Number(props.x),
    y: Number(props.y),
  });
}

export const MdxImage: FC<MdxImageProps> = (props) => {
  const result = mdxPropsValidator(IMAGE_COMPONENT_DESCRIPTOR, props);
  if (!result.isValid) return result.errJsx;
  const { src, alt, caption } = props;
  if (!src || !isImageUrl(src)) return null;

  return (
    <figure className="my-4 flex flex-col gap-2">
      <CoverImage src={src} alt={alt ?? ""} frame={getImageFrame(props)} />
      {caption ? (
        <figcaption className="text-muted-foreground text-center text-sm">
          {caption}
        </figcaption>
      ) : null}
    </figure>
  );
};

export default MdxImage;
