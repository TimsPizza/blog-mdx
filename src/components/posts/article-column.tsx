import type { ReactNode } from "react";

// Container queries keep the reader and the scaled preview on the same layout.
export function ArticleColumn({ children }: { children: ReactNode }) {
  return (
    <div className="@container">
      <div className="mx-auto flex max-w-[864px] flex-col gap-8 [&>*]:min-w-0 p-6 @min-[640px]:p-8">
        {children}
      </div>
    </div>
  );
}
