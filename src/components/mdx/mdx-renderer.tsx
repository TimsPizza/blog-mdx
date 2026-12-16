import {
  generateHeadingId,
  stripMarkdown,
} from "@/components/mdx/heading-utils";
import { mdxComponentRenderers } from "@/components/mdx/mdx-renderer-registry";
import { compileMDX } from "next-mdx-remote/rsc";
import remarkGfm from "remark-gfm";
import rehypePrettyCode from "rehype-pretty-code";
import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { isValidElement } from "react";

interface MdxRenderedProps {
  mdxSourceString: string;
}

const flattenText = (node: ReactNode): string => {
  if (typeof node === "string" || typeof node === "number") {
    return String(node);
  }
  if (Array.isArray(node)) {
    return node.map(flattenText).join("");
  }
  if (isValidElement<{ children?: ReactNode }>(node)) {
    return flattenText(node.props.children);
  }
  return "";
};

const createHeading = (Tag: "h2" | "h3") => {
  return function Heading({ children }: { children: ReactNode }) {
    const rawText = flattenText(children);
    const text = stripMarkdown(rawText);
    const id = generateHeadingId(text);
    return <Tag id={id}>{children}</Tag>;
  };
};

const mdxComponents = {
  ...mdxComponentRenderers,
  a: ({ href, ...props }: ComponentProps<"a">) =>
    href?.startsWith("/") && !href.startsWith("//") && !props.download ? (
      <Link href={href} {...props} />
    ) : (
      <a href={href} {...props} />
    ),
  h2: createHeading("h2"),
  h3: createHeading("h3"),
};

export async function MdxRendered({ mdxSourceString }: MdxRenderedProps) {
  const { content } = await compileMDX({
    source: mdxSourceString,
    components: mdxComponents,
    options: {
      mdxOptions: {
        format: "mdx",
        remarkPlugins: [remarkGfm],
        rehypePlugins: [rehypePrettyCode],
      },
    },
  });
  return content;
}
