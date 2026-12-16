"use client";

import {
  type ArticleEditorProps,
  useArticleEditorController,
} from "@/components/admin/article-editor-controller";
import { CoverImage } from "@/components/posts/cover-image";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { DEFAULT_FRAME, isImageUrl } from "@/lib/image-frame";
import { ArrowLeft, ImagePlus, Save, Trash2, X } from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useState } from "react";
import { actionClass, panelClass, quietClass } from "./admin-workspace";
import { EditorSkeleton } from "./editor-skeleton";
import { ImageFraming } from "./image-framing";

const MDXEditor = dynamic(
  () =>
    import("@/components/mdx/mdx-editor").then(
      (mod) => mod.MdxEditorWithRegistry,
    ),
  {
    ssr: false,
    loading: EditorSkeleton,
  },
);

export function ArticleEditor(props: ArticleEditorProps) {
  const { model, actions } = useArticleEditorController(props);
  const [localImage, setLocalImage] = useState("");
  const [editorKey, setEditorKey] = useState(0);
  const url = model.coverImageUrl.trim();
  const src = url ? (isImageUrl(url) ? url : "") : localImage;

  useEffect(
    () => () => {
      if (localImage) URL.revokeObjectURL(localImage);
    },
    [localImage],
  );

  return (
    <div className="mx-auto w-full max-w-6xl space-y-5 px-4 pt-6 pb-16 sm:space-y-7 sm:px-8 sm:pt-9">
      <header className="space-y-3">
        <Link
          href="/admin/article"
          className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5 text-sm"
        >
          <ArrowLeft size={15} /> Articles
        </Link>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
            {model.isNewArticle ? "新建文章" : "编辑文章"}
          </h1>
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              className={quietClass}
              disabled={model.saving}
              onClick={() => {
                if (!window.confirm("清除本地草稿？未保存的修改将丢失。"))
                  return;
                actions.clearDraft();
                setLocalImage("");
                setEditorKey((key) => key + 1);
              }}
              aria-label="清除本地草稿"
            >
              <Trash2 size={16} />
              <span className="hidden sm:inline">清除本地草稿</span>
            </Button>
            <Button
              className={actionClass}
              onClick={actions.save}
              disabled={model.saving || Boolean(localImage)}
            >
              <Save size={16} />
              {model.saving
                ? "保存中…"
                : model.isNewArticle && !model.lastSavedAt
                  ? "发布文章"
                  : "保存修改"}
            </Button>
          </div>
        </div>
        {model.lastSavedAt && (
          <p role="status" className="text-muted-foreground text-sm">
            已保存于 {new Date(model.lastSavedAt).toLocaleString()}
          </p>
        )}
        {model.saveError && (
          <div
            role="alert"
            className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm"
          >
            {model.saveError}
          </div>
        )}
      </header>

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_19rem]">
        <section
          className={`${panelClass} min-w-0 overflow-visible!`}
          aria-label="文章正文"
        >
          <input
            aria-label="标题"
            className="placeholder:text-muted-foreground/70 block w-full rounded-t-2xl px-5 py-6 text-2xl font-semibold outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring sm:text-3xl"
            value={model.title}
            onChange={(event) => actions.setTitle(event.target.value)}
            placeholder="文章标题"
          />
          <div role="group" aria-label="MDX 内容">
            <MDXEditor
              key={editorKey}
              markdown={model.content}
              onChange={actions.setContent}
              contentEditableClassName="reading-prose max-w-none min-h-[38vh] lg:min-h-[52vh]"
              placeholder="开始写作…"
            />
          </div>
        </section>

        <aside className="min-w-0 space-y-5 text-sm">
          <section className={`${panelClass} flex flex-col gap-4 p-5`}>
            <h2 className="text-base font-semibold">文章信息</h2>
            <label className="flex flex-col gap-2">
              <span>分类</span>
              <Input
                list="category-options"
                value={model.category}
                onChange={(event) => actions.setCategory(event.target.value)}
                placeholder="选择或输入分类"
              />
              <datalist id="category-options">
                {model.categoryOptions.map((item) => (
                  <option key={item} value={item} />
                ))}
              </datalist>
            </label>
            <label className="flex flex-col gap-2">
              <span>摘要</span>
              <Textarea
                value={model.summary}
                onChange={(event) => actions.setSummary(event.target.value)}
                placeholder="在文章列表中显示的简介"
                rows={4}
              />
            </label>
            {model.previewPath && (
              <p className="text-muted-foreground border-t pt-3 font-mono text-xs wrap-anywhere">
                {model.previewPath}
              </p>
            )}
          </section>

          <section className={`${panelClass} space-y-3 p-5`}>
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold">文章封面</h2>
              {(url || localImage) && (
                <button
                  type="button"
                  className="text-muted-foreground hover:text-foreground flex cursor-pointer items-center gap-1 text-xs"
                  onClick={() => {
                    setLocalImage("");
                    actions.setCoverImageUrl("");
                    actions.setCoverFrame(DEFAULT_FRAME);
                  }}
                >
                  <X size={14} /> 移除
                </button>
              )}
            </div>
            {src ? (
              <CoverImage
                key={src}
                src={src}
                alt="封面预览"
                thumbnail
                className="w-32"
                frame={model.coverFrame}
              />
            ) : (
              <label className="bg-muted/30 hover:bg-muted focus-within:ring-ring flex h-28 cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border border-dashed focus-within:ring-2">
                <ImagePlus size={22} />
                选择本地图片试排
                <input
                  type="file"
                  accept="image/*"
                  className="sr-only"
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (!file) return;
                    actions.setCoverImageUrl("");
                    setLocalImage(URL.createObjectURL(file));
                  }}
                />
              </label>
            )}
            <Input
              aria-label="封面图片 URL"
              type="url"
              value={model.coverImageUrl}
              onChange={(event) => {
                actions.setCoverImageUrl(event.target.value);
                if (isImageUrl(event.target.value.trim())) setLocalImage("");
              }}
              placeholder="粘贴 CDN 图片链接"
            />
            {url && !src && <p role="alert">请填写有效的图片链接。</p>}
            <p className="text-muted-foreground text-xs leading-relaxed">
              {localImage
                ? "本地图片仅供预览。发布前请粘贴对应的 CDN 链接，或移除封面。"
                : "只保存图片链接和取景设置，不上传原图。"}
            </p>
            {src && (
              <div className="grid">
                <ImageFraming
                  src={src}
                  title={model.title || "未命名文章"}
                  frame={model.coverFrame}
                  onChange={actions.setCoverFrame}
                />
              </div>
            )}
          </section>
        </aside>
      </div>
    </div>
  );
}

export default ArticleEditor;
