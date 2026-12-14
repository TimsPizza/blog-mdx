"use client";
import {
  BlockTypeSelect,
  BoldItalicUnderlineToggles,
  CodeMirrorEditor,
  CodeToggle,
  CreateLink,
  InsertCodeBlock,
  InsertTable,
  InsertThematicBreak,
  ListsToggle,
  MDXEditor,
  Separator,
  UndoRedo,
  codeBlockPlugin,
  codeMirrorPlugin,
  headingsPlugin,
  insertJsx$,
  insertMarkdown$,
  jsxPlugin,
  linkDialogPlugin,
  linkPlugin,
  listsPlugin,
  markdownShortcutPlugin,
  quotePlugin,
  tablePlugin,
  thematicBreakPlugin,
  toolbarPlugin,
  type CodeBlockEditorDescriptor,
  type ExpressionValue,
  type JsxComponentDescriptor,
  type JsxProperties,
} from "@mdxeditor/editor";
import "@mdxeditor/editor/style.css";
import { usePublisher } from "@mdxeditor/gurx";
import { useMemo, useState } from "react";
import {
  AVAILABLE_MDX_COMPONENTS,
  MDX_COMPONENT_REGISTRY,
} from "./mdx-component-registry";

type InsertableJsxComponent = {
  name: string;
  label: string;
  kind: "flow" | "text";
  descriptor: JsxComponentDescriptor;
  defaultProps?: Record<string, unknown>;
};

type InsertableMarkdownItem = {
  name: string;
  label: string;
  markdown: string;
};

type InsertableComponent = InsertableJsxComponent | InsertableMarkdownItem;

const CODE_BLOCK_INSERT: InsertableMarkdownItem = {
  name: "__code_block__",
  label: "code block",
  markdown: "```ts\n\n```\n",
};

// Pasted <pre> blocks can have no language, an unknown language, or metadata.
const FALLBACK_CODE_BLOCK_EDITOR: CodeBlockEditorDescriptor = {
  priority: 0,
  match: () => true,
  Editor: CodeMirrorEditor,
};

const JSX_INSERTABLE_COMPONENTS = Object.values(MDX_COMPONENT_REGISTRY).flatMap(
  (definition): InsertableJsxComponent[] => {
    if (definition.id === "Table") return [];
    const name = definition.descriptor.name ?? definition.id;
    if (!name) return [];
    return [
      {
        name,
        label: definition.label,
        kind: definition.descriptor.kind,
        descriptor: definition.descriptor,
        defaultProps: definition.defaultProps,
      },
    ];
  },
);

const INSERTABLE_COMPONENTS: InsertableComponent[] = [
  CODE_BLOCK_INSERT,
  ...JSX_INSERTABLE_COMPONENTS,
];

const buildJsxProps = (entry: InsertableJsxComponent): JsxProperties => {
  const defaults = entry.defaultProps;
  if (!defaults) return {};
  const props: JsxProperties = {};
  for (const prop of entry.descriptor.props) {
    if (!(prop.name in defaults)) continue;
    const raw = defaults[prop.name];
    if (raw === undefined) continue;
    if (prop.type === "string") {
      props[prop.name] = String(raw);
      continue;
    }
    const serialized = JSON.stringify(raw);
    if (serialized === undefined) continue;
    props[prop.name] = {
      type: "expression",
      value: serialized,
    } satisfies ExpressionValue;
  }
  return props;
};

const InsertMdxComponent = () => {
  const insertJsx = usePublisher(insertJsx$);
  const insertMarkdown = usePublisher(insertMarkdown$);
  const [selectedName, setSelectedName] = useState(
    () => INSERTABLE_COMPONENTS[0]?.name ?? "",
  );
  const selectedComponent = useMemo(
    () => INSERTABLE_COMPONENTS.find((entry) => entry.name === selectedName),
    [selectedName],
  );

  if (INSERTABLE_COMPONENTS.length === 0) {
    return null;
  }

  return (
    <div className="flex items-center gap-1">
      <select
        aria-label="MDX 组件"
        className="border-border text-foreground bg-background h-7 rounded-md border px-2 text-xs"
        value={selectedName}
        onChange={(event) => setSelectedName(event.target.value)}
      >
        {INSERTABLE_COMPONENTS.map((entry) => (
          <option key={entry.name} value={entry.name}>
            {entry.label}
          </option>
        ))}
      </select>
      <button
        type="button"
        className="border-border text-foreground h-7 rounded-md border px-2 text-xs"
        onClick={() => {
          if (!selectedComponent) return;
          if ("markdown" in selectedComponent) {
            insertMarkdown(selectedComponent.markdown);
            return;
          }
          insertJsx({
            kind: selectedComponent.kind,
            name: selectedComponent.name,
            props: buildJsxProps(selectedComponent),
          });
        }}
      >
        插入
      </button>
    </div>
  );
};

interface MdxEditorWithRegistryProps {
  markdown: string;
  onChange: (value: string) => void;
  contentEditableClassName?: string;
  placeholder?: string;
}

// Thin wrapper to wire the registry into MDXEditor instantiation.
export function MdxEditorWithRegistry({
  markdown,
  onChange,
  contentEditableClassName,
  placeholder,
}: MdxEditorWithRegistryProps) {
  return (
    <MDXEditor
      className="article-mdx"
      markdown={markdown}
      onChange={onChange}
      contentEditableClassName={contentEditableClassName}
      placeholder={placeholder}
      plugins={[
        toolbarPlugin({
          toolbarContents: () => (
            <>
              <UndoRedo />
              <Separator />
              <BlockTypeSelect />
              <Separator />
              <BoldItalicUnderlineToggles />
              <CodeToggle />
              <Separator />
              <ListsToggle />
              <Separator />
              <CreateLink />
              <InsertCodeBlock />
              <InsertTable />
              <InsertThematicBreak />
              <Separator />
              <InsertMdxComponent />
            </>
          ),
        }),
        headingsPlugin(),
        listsPlugin(),
        quotePlugin(),
        linkPlugin(),
        linkDialogPlugin(),
        tablePlugin(),
        thematicBreakPlugin(),
        codeBlockPlugin({
          codeBlockEditorDescriptors: [FALLBACK_CODE_BLOCK_EDITOR],
        }),
        codeMirrorPlugin({
          codeBlockLanguages: {
            "": "Plain text",
            js: "JavaScript",
            ts: "TypeScript",
            jsx: "JSX",
            tsx: "TSX",
            json: "JSON",
            css: "CSS",
            html: "HTML",
            md: "Markdown",
            bash: "Bash",
            shell: "Shell",
            rust: "Rust",
            python: "Python",
          },
        }),
        markdownShortcutPlugin(),
        jsxPlugin({
          jsxComponentDescriptors: AVAILABLE_MDX_COMPONENTS,
        }),
      ]}
    />
  );
}
