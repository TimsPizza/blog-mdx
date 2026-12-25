import { VisitsRepository } from "@/lib/db/visits-repo";
import { requireAdminResult } from "@/lib/server/admin-auth";
import { jsonError } from "@/lib/server/http";
import { requireDb } from "@/lib/util";
import { AppError } from "@/types/error";
import { NextResponse } from "next/server";

export async function GET(request: Request) {
  const id = Number(new URL(request.url).searchParams.get("id"));
  if (!Number.isSafeInteger(id) || id < 1) {
    return jsonError(AppError.invalidRequest("Invalid visit ID"));
  }

  const result = requireAdminResult()
    .andThen(() => requireDb())
    .andThen((db) => new VisitsRepository(db).readingForVisit(id));

  return result.match(
    (points) =>
      NextResponse.json(
        { ok: true, data: { points } },
        {
          headers: { "Cache-Control": "private, no-store" },
        },
      ),
    jsonError,
  );
}
