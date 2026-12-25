import { VisitsRepository } from "@/lib/db/visits-repo";
import { maxBatches, maxPoints, retryWindowMs, type ReadingBatch } from "@/lib/reading";
import { jsonError } from "@/lib/server/http";
import { getClientIp, isRecord, requireDb, stringValue } from "@/lib/util";
import { AppError } from "@/types/error";
import { errAsync, ResultAsync } from "neverthrow";
import { NextResponse } from "next/server";

function validBatch(batch: unknown): batch is ReadingBatch {
  if (!isRecord(batch)) return false;
  const { sequence, points } = batch;
  if (
    typeof sequence !== "number" ||
    !Number.isInteger(sequence) ||
    sequence < 0 ||
    sequence >= maxBatches ||
    !Array.isArray(points) ||
    !points.length ||
    points.length > maxPoints
  )
    return false;

  let lastAt = 0;
  let lastDuration = 0;
  for (const point of points) {
    if (!isRecord(point) || Object.keys(point).length !== 3) return false;
    const { at, durationMs, progress } = point;
    if (
      typeof at !== "number" ||
      !Number.isSafeInteger(at) ||
      at <= 0 ||
      at > 8640000000000000 ||
      at < lastAt ||
      typeof durationMs !== "number" ||
      !Number.isSafeInteger(durationMs) ||
      durationMs < lastDuration ||
      durationMs > retryWindowMs ||
      (lastAt && durationMs - lastDuration > at - lastAt + 1) ||
      typeof progress !== "number" ||
      !Number.isFinite(progress) ||
      progress < 0 ||
      progress > 100
    )
      return false;
    lastAt = at;
    lastDuration = durationMs;
  }
  return true;
}

export async function POST(request: Request) {
  if (Number(request.headers.get("content-length")) > 32 * 1024) {
    return jsonError(AppError.invalidRequest("Visit payload too large"));
  }
  const result = ResultAsync.fromPromise(request.json() as Promise<unknown>, () =>
    AppError.invalidRequest("Invalid JSON body"),
  ).andThen((body) => {
    const invalid = () =>
      errAsync<void, AppError>(AppError.invalidRequest("Invalid visit payload"));
    if (!isRecord(body)) return invalid();
    const { visitKey, batch, startedAt, completedAt } = body;
    if (
      visitKey !== undefined &&
      (typeof visitKey !== "string" || !/^[a-f0-9]{32}$/.test(visitKey))
    )
      return invalid();
    if (batch !== undefined && (!visitKey || !validBatch(batch))) return invalid();

    const now = Date.now();
    if (
      completedAt !== undefined &&
      (!visitKey ||
        batch !== undefined ||
        typeof completedAt !== "number" ||
        !Number.isSafeInteger(completedAt) ||
        typeof startedAt !== "number" ||
        !Number.isSafeInteger(startedAt) ||
        completedAt < startedAt ||
        completedAt < now - retryWindowMs ||
        completedAt > now + 300_000)
    )
      return invalid();

    // After registration, a batch needs just the opaque key. If registration
    // hasn't been acknowledged yet, the client includes the original visit.
    if (visitKey && batch && body.articlePath === undefined && body.articleUid === undefined) {
      return requireDb().andThen((db) => new VisitsRepository(db).recordReading(visitKey, batch));
    }

    const articlePath = stringValue(body.articlePath);
    const articleUid = stringValue(body.articleUid);
    if (!articlePath || !articleUid) {
      return errAsync<void, AppError>(AppError.invalidRequest("Article path and uid are required"));
    }
    if (visitKey && (articlePath.length > 2048 || articleUid.length > 256)) return invalid();
    const createdAt =
      visitKey &&
      typeof startedAt === "number" &&
      startedAt <= now &&
      startedAt >= now - retryWindowMs
        ? new Date(startedAt).toISOString()
        : undefined;

    return requireDb().andThen((db) => {
      const repo = new VisitsRepository(db);
      const visit = repo.recordVisit({
        visitKey,
        articlePath,
        articleUid,
        createdAt,
        completedAt: completedAt === undefined ? undefined : new Date(completedAt).toISOString(),
        ip: getClientIp(request),
        ua: request.headers.get("user-agent"),
      });
      return visitKey && batch ? visit.andThen(() => repo.recordReading(visitKey, batch)) : visit;
    });
  });

  return result.match(() => NextResponse.json({ ok: true }, { status: 202 }), jsonError);
}
