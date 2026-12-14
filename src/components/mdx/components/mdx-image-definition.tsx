"use client";

import { ImageFraming } from "@/components/admin/image-framing";
import { Input } from "@/components/ui/input";
import { type MdxComponentDefinition } from "@/components/mdx/types";
import { isImageUrl } from "@/lib/image-frame";
import {
  GenericJsxEditor,
  type JsxEditorProps,
  useLexicalNodeRemove,
  useMdastNodeUpdater,
} from "@mdxeditor/editor";
import { Trash2 } from "lucide-react";
import {
  IMAGE_COMPONENT_DESCRIPTOR,
  MdxImage,
  getImageFrame,
  type MdxImageProps,
} from "./mdx-image";

function ImageEditor(props: JsxEditorProps) {
  const { attributes } = props.mdastNode;
  const update = useMdastNodeUpdater<typeof props.mdastNode>();
  const remove = useLexicalNodeRemove();
  const fields: Record<string, string> = {};
  for (const attr of attributes) {
    // Leave spreads and computed expressions to the generic editor.
    if (attr.type !== "mdxJsxAttribute" || attr.value == null) {
      return <GenericJsxEditor {...props} />;
    }
    if (
      typeof attr.value !== "string" &&
      !Number.isFinite(Number(attr.value.value))
    ) {
      return <GenericJsxEditor {...props} />;
    }
    fields[attr.name] =
      typeof attr.value === "string" ? attr.value : attr.value.value;
  }

  function patch(changes: Record<string, string | number>) {
    update({
      attributes: [
        ...attributes.filter(
          (attr) =>
            attr.type !== "mdxJsxAttribute" ||
            !Object.hasOwn(changes, attr.name),
        ),
        ...Object.entries(changes).map(([name, value]) => ({
          type: "mdxJsxAttribute" as const,
          name,
          value: String(value),
        })),
      ],
    });
  }

  const src = fields.src?.trim() ?? "";
  const valid = isImageUrl(src);
  return (
    <div className="not-prose text-foreground grid gap-3 rounded-lg border p-3 text-sm">
      <div className="flex items-center justify-between">
        <span>正文图片</span>
        <button
          type="button"
          aria-label="删除图片"
          className="cursor-pointer p-2"
          onClick={remove}
        >
          <Trash2 size={16} />
        </button>
      </div>
      <Input
        aria-label="正文图片 URL"
        placeholder="粘贴 CDN 图片链接"
        value={fields.src ?? ""}
        onChange={(event) => patch({ src: event.target.value })}
      />
      {src && !valid && <p role="alert">请填写有效的图片链接。</p>}
      {valid && (
        <>
          <MdxImage {...fields} src={src} />
          <ImageFraming
            src={src}
            frame={getImageFrame(fields)}
            onChange={patch}
          />
        </>
      )}
      <div className="grid gap-2 sm:grid-cols-2">
        <Input
          aria-label="替代文本"
          placeholder="替代文本"
          value={fields.alt ?? ""}
          onChange={(event) => patch({ alt: event.target.value })}
        />
        <Input
          aria-label="图片说明"
          placeholder="图片说明"
          value={fields.caption ?? ""}
          onChange={(event) => patch({ caption: event.target.value })}
        />
      </div>
    </div>
  );
}

export const ImageDefinition: MdxComponentDefinition<MdxImageProps> = {
  id: "Image",
  label: "Image",
  category: "media",
  descriptor: { ...IMAGE_COMPONENT_DESCRIPTOR, Editor: ImageEditor },
  Renderer: MdxImage,
  defaultProps: { src: "", alt: "", caption: "", fit: "contain" },
};
