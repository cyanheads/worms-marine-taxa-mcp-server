/**
 * @fileoverview Count-based stateless local pagination schemas and helpers.
 * @module services/worms/pagination
 */
import { z } from '@cyanheads/mcp-ts-core';

export const localOffsetSchema = z
  .number()
  .int()
  .nonnegative()
  .max(Number.MAX_SAFE_INTEGER)
  .default(0)
  .describe('Zero-based local position; resubmit unchanged selectors and options.');

export const limitSchema = z
  .number()
  .int()
  .positive()
  .max(Number.MAX_SAFE_INTEGER)
  .describe('Maximum items to return on this page; values above the served cap are clamped.');

export const localPageFields = {
  resultOffset: z
    .number()
    .int()
    .describe('Zero-based starting position in the complete local sequence.'),
  returnedCount: z.number().int().describe('Whole scientific items returned on this page.'),
  totalCount: z.number().int().describe('Known local sequence length before pagination.'),
  nextResultOffset: z
    .number()
    .int()
    .nullable()
    .describe('Next local position; null when consumed.'),
};

export type LocalPage = {
  resultOffset: number;
  returnedCount: number;
  totalCount: number;
  nextResultOffset: number | null;
};

/** Resolve an optional caller limit against a mode default and served cap, disclosing any clamp. */
export function resolveLimit(
  requested: number | undefined,
  defaultLimit: number,
  cap: number,
): { limit: number; clampNotice?: string } {
  if (requested === undefined) return { limit: defaultLimit };
  if (requested > cap) {
    return {
      limit: cap,
      clampNotice: `Requested limit ${requested} exceeds the cap of ${cap}; clamped to ${cap}.`,
    };
  }
  return { limit: requested };
}

/** Guidance for a local offset at or past the end of a non-empty sequence. */
export function pastEndNotice(offsetName: string, total: number): string {
  const noun = total === 1 ? 'item' : 'items';
  return `${offsetName} is past the end of the ${total} ${noun}; resubmit with ${offsetName}: 0 to restart from the beginning.`;
}

/** Page an already normalized complete sequence by caller limit, preserving original indices. */
export function localSlice<T, R extends object>(
  items: T[],
  offset: number,
  limit: number,
  build: (rows: T[], pagination: LocalPage) => R,
): R {
  const rows = items.slice(offset, offset + limit);
  const next = offset + rows.length;
  return build(rows, {
    resultOffset: offset,
    returnedCount: rows.length,
    totalCount: items.length,
    nextResultOffset: next < items.length ? next : null,
  });
}
