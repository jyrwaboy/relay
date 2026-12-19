import { Prisma } from "@/src/shared/database/prisma/generated/client";
import { MAX_LOGS_BYTES, type LogEntry } from "@/src/modules/logs/types";
import { prisma } from "@/src/shared/database/prisma/client";

/** Advisory-lock key serializing log cap trimming across connections/instances. */
const LOG_APPEND_LOCK_ID = 742001;

/** Returns the UTF-8 byte length of a string. */
function byteLength(value: string): number {
  return new TextEncoder().encode(value).byteLength;
}

/** Maps an optional content value to Prisma JSON input, keeping "absent" distinct from JSON null. */
function toJsonContent(
  content: unknown,
): Prisma.InputJsonValue | typeof Prisma.DbNull | typeof Prisma.JsonNull {
  if (content === undefined) return Prisma.DbNull;
  if (content === null) return Prisma.JsonNull;
  return content as Prisma.InputJsonValue;
}

/** Maps a stored row back to the public entry shape. */
function toLogEntry(row: {
  app: string;
  type: string;
  message: string;
  content: Prisma.JsonValue | null;
  timestamp: string;
}): LogEntry {
  return {
    app: row.app,
    type: row.type as LogEntry["type"],
    message: row.message,
    ...(row.content !== null ? { content: row.content } : {}),
    timestamp: row.timestamp,
  };
}

/**
 * Appends entries and evicts the oldest rows until stored bytes fit the cap.
 *
 * Each row stores its compact JSON byte length in `sizeBytes`. The insert and
 * trim run in one transaction guarded by a Postgres advisory lock, so
 * concurrent appends (in this process or another instance) cannot race the cap.
 *
 * @param entries - Fully-formed entries (timestamps already stamped).
 * @returns `{ stored, dropped }` — appended and evicted counts.
 */
export async function appendLogEntries(
  entries: LogEntry[],
): Promise<{ stored: number; dropped: number }> {
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(${LOG_APPEND_LOCK_ID})`;

    await tx.logEntry.createMany({
      data: entries.map((entry) => ({
        app: entry.app,
        type: entry.type,
        message: entry.message,
        content: toJsonContent(entry.content),
        timestamp: entry.timestamp,
        sizeBytes: byteLength(JSON.stringify(entry)),
      })),
    });

    const total =
      (await tx.logEntry.aggregate({ _sum: { sizeBytes: true } }))._sum
        .sizeBytes ?? 0;
    if (total <= MAX_LOGS_BYTES) {
      return { stored: entries.length, dropped: 0 };
    }

    const rows = await tx.logEntry.findMany({
      select: { id: true, sizeBytes: true },
      orderBy: { id: "asc" },
    });

    let remaining = total;
    const evict: number[] = [];
    for (const row of rows) {
      if (remaining <= MAX_LOGS_BYTES) break;
      remaining -= row.sizeBytes;
      evict.push(row.id);
    }
    if (evict.length > 0) {
      await tx.logEntry.deleteMany({ where: { id: { in: evict } } });
    }

    return { stored: entries.length, dropped: evict.length };
  });
}

/**
 * Returns every stored log entry in insertion order.
 *
 * Reads straight from Postgres on each call.
 *
 * @returns The stored entries, or `[]` when empty.
 */
export async function readLogEntries(): Promise<LogEntry[]> {
  const rows = await prisma.logEntry.findMany({ orderBy: { id: "asc" } });
  return rows.map(toLogEntry);
}

/**
 * Deletes every stored log entry and returns how many existed before.
 *
 * Idempotent: clearing an empty store returns `0` without throwing. Count and
 * delete run in one transaction.
 *
 * @returns The number of entries removed.
 */
export async function clearLogStore(): Promise<number> {
  const [cleared] = await prisma.$transaction([
    prisma.logEntry.count(),
    prisma.logEntry.deleteMany(),
  ]);
  return cleared;
}
