import type { ReadingBatch, ReadingPoint } from "@/lib/reading";
import { readingBatches, visits, type Visit } from "@/lib/db/schema";
import { AppError } from "@/types/error";
import { and, desc, eq, getTableColumns, gte, isNull, like, lte, sql, type SQL } from "drizzle-orm";
import { ResultAsync } from "neverthrow";
import type { DrizzleDb } from "./d1";

type VisitFilters = {
  articlePath?: string;
  exactPath?: boolean;
  articleUid?: string;
  ip?: string;
  exactIp?: boolean;
  ua?: string;
  from?: string;
  to?: string;
  limit?: number;
  offset?: number;
};

export class VisitsRepository {
  constructor(private readonly db: DrizzleDb) {}

  recordVisit(params: {
    articlePath: string;
    articleUid: string;
    visitKey?: string;
    createdAt?: string;
    completedAt?: string;
    ip: string | null;
    ua: string | null;
  }): ResultAsync<void, AppError> {
    const insert = this.db.insert(visits).values(params);
    // Completion may arrive before registration. Whichever arrives first creates the visit.
    const query = params.completedAt
      ? insert.onConflictDoUpdate({
          target: visits.visitKey,
          set: { completedAt: params.completedAt },
          setWhere: and(
            isNull(visits.completedAt),
            eq(visits.articleUid, params.articleUid),
            eq(visits.articlePath, params.articlePath),
          ),
        })
      : insert.onConflictDoNothing({ target: visits.visitKey });
    return ResultAsync.fromPromise(query, (error) =>
      AppError.fromUnknown(error, {
        tag: "DB",
        message: "Failed to save visit",
      }),
    ).map(() => undefined);
  }

  recordReading(visitKey: string, batch: ReadingBatch): ResultAsync<void, AppError> {
    const points = JSON.stringify(batch.points);
    const durationMs = batch.points[batch.points.length - 1].durationMs;
    return ResultAsync.fromPromise(
      this.db
        .insert(readingBatches)
        .values({ visitKey, sequence: batch.sequence, points, durationMs })
        .onConflictDoUpdate({
          target: [readingBatches.visitKey, readingBatches.sequence],
          set: { points, durationMs },
          // A different tab may have replayed a partial checkpoint first.
          setWhere: sql`json_array_length(${readingBatches.points}) < ${batch.points.length}`,
        }),
      (error) => AppError.fromUnknown(error, { tag: "DB", message: "Failed to save reading" }),
    ).map(() => undefined);
  }

  readingForVisit(id: number): ResultAsync<ReadingPoint[], AppError> {
    return ResultAsync.fromPromise(
      this.db
        .select({ points: readingBatches.points })
        .from(visits)
        .innerJoin(readingBatches, eq(readingBatches.visitKey, visits.visitKey))
        .where(eq(visits.id, id))
        .orderBy(readingBatches.sequence),
      (error) => AppError.fromUnknown(error, { tag: "DB", message: "Failed to load reading" }),
    ).map((rows) => rows.flatMap(({ points }) => JSON.parse(points) as ReadingPoint[]));
  }

  countByArticleUid(articleUid: string): ResultAsync<number, AppError> {
    return ResultAsync.fromPromise(
      this.db
        .select({ count: sql<number>`count(*)` })
        .from(visits)
        .where(eq(visits.articleUid, articleUid))
        .get(),
      (error) =>
        AppError.fromUnknown(error, {
          tag: "DB",
          message: "Failed to count visits",
        }),
    ).map((row) => Number(row?.count ?? 0));
  }

  list(
    filters: VisitFilters = {},
  ): ResultAsync<(Visit & { durationMs: number | null })[], AppError> {
    const conditions: SQL<unknown>[] = [];
    if (filters.articlePath) {
      conditions.push(
        filters.exactPath
          ? eq(visits.articlePath, filters.articlePath)
          : like(visits.articlePath, `%${filters.articlePath}%`),
      );
    }
    if (filters.articleUid) {
      conditions.push(eq(visits.articleUid, filters.articleUid));
    }
    if (filters.ip) {
      conditions.push(
        filters.exactIp ? eq(visits.ip, filters.ip) : like(visits.ip, `%${filters.ip}%`),
      );
    }
    if (filters.ua) {
      conditions.push(like(visits.ua, `%${filters.ua}%`));
    }
    if (filters.from) {
      conditions.push(gte(visits.createdAt, filters.from));
    }
    if (filters.to) {
      conditions.push(lte(visits.createdAt, filters.to));
    }

    let query = this.db
      .select({
        ...getTableColumns(visits),
        durationMs: sql<number | null>`(
        select duration_ms from reading_batches
        where visit_key = "visits"."visit_key"
        order by sequence desc limit 1
      )`,
      })
      .from(visits)
      .$dynamic();
    if (conditions.length > 0) {
      query = query.where(and(...conditions));
    }
    query = query.orderBy(desc(visits.createdAt), desc(visits.id));
    if (typeof filters.limit === "number") {
      query = query.limit(filters.limit);
    }
    if (typeof filters.offset === "number" && filters.offset > 0) {
      query = query.offset(filters.offset);
    }

    return ResultAsync.fromPromise(query, (error) =>
      AppError.fromUnknown(error, {
        tag: "DB",
        message: "Failed to load visits",
      }),
    );
  }
}
