export type ArticleBatchOp = "archive" | "unarchive" | "delete";

export async function runArticleBatch(
  op: ArticleBatchOp,
  targets: { path: string }[],
  signal: AbortSignal,
  onStart: (position: number) => void,
) {
  const failed = new Set<string>();
  // Moves write and delete on the same GitHub branch. Serialize them and
  // stop between articles so we don't interrupt a move in progress.
  for (const [index, { path }] of targets.entries()) {
    if (signal.aborted) break;
    onStart(index + 1);
    try {
      const response = await fetch("/api/article", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ v: 1, op, params: { path, message: `chore: ${op} ${path}` } }),
      });
      if (!response.ok) failed.add(path);
    } catch {
      // A lost response can still mean a committed write. Never retry it blindly.
      failed.add(path);
    }
  }
  return failed;
}
