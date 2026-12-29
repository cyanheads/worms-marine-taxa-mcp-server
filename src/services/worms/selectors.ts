/**
 * @fileoverview Shared WoRMS selector validation, normalization, and vernacular retry helpers.
 * @module services/worms/selectors
 */

export type SelectorResult = { ok: true; value: string } | { ok: false; message: string };

const EXTERNAL_ID_FORBIDDEN = ['%', '_', '/', '\\'] as const;
const VERNACULAR_FORBIDDEN = ['%', '/', '\\'] as const;
const CURLY_APOSTROPHE = /[\u2018\u2019\u02BC]/g;
const TYPOGRAPHIC_DASH = /[\u2010-\u2015\u2212]/g;

/** Replace underscores with spaces, collapse whitespace runs to single ASCII spaces, and trim. */
export function normalizeSelectorSpaces(text: string): string {
  return text.replaceAll('_', ' ').replace(/\s+/g, ' ').trim();
}

function listChars(chars: readonly string[]): string {
  return chars.map((ch) => JSON.stringify(ch)).join(', ');
}

/**
 * Trim edge whitespace on an externalId, then reject empty, dot-only ("." / ".."),
 * and characters WoRMS evaluates as SQL LIKE wildcards or Apache rejects in URL paths.
 */
export function prepareExternalId(raw: string): SelectorResult {
  const value = raw.trim();
  if (!value) return { ok: false, message: 'externalId cannot be empty.' };
  if (value === '.' || value === '..')
    return { ok: false, message: 'externalId cannot be . or ..' };
  const found = EXTERNAL_ID_FORBIDDEN.filter((ch) => value.includes(ch));
  if (found.length) return { ok: false, message: `externalId cannot contain ${listChars(found)}.` };
  return { ok: true, value };
}

/**
 * Normalize a scientific name (`_` to space, collapse whitespace runs, trim), reject empty,
 * and in exact mode escape `\` before `%` so `%` is never evaluated as a SQL LIKE wildcard.
 */
export function prepareScientificName(raw: string, fuzzy: boolean): SelectorResult {
  const normalized = normalizeSelectorSpaces(raw);
  if (!normalized)
    return {
      ok: false,
      message: 'Scientific names cannot be empty after replacing "_" with spaces.',
    };
  const value = fuzzy ? normalized : normalized.replaceAll('\\', '\\\\').replaceAll('%', '\\%');
  return { ok: true, value };
}

/**
 * Reject `%`, `/`, and `\` before replacing `_` with space and collapsing whitespace runs,
 * then reject empty or dot-only ("." / "..") normalized values.
 */
export function prepareVernacular(raw: string): SelectorResult {
  const found = VERNACULAR_FORBIDDEN.filter((ch) => raw.includes(ch));
  if (found.length) {
    const slashNote = found.includes('/')
      ? ' For "/", search the common name on one side of it.'
      : '';
    return {
      ok: false,
      message: `vernacular cannot contain ${listChars(found)}.${slashNote}`,
    };
  }
  const value = normalizeSelectorSpaces(raw);
  if (!value)
    return {
      ok: false,
      message: 'vernacular cannot be empty after replacing "_" with spaces.',
    };
  if (value === '.' || value === '..')
    return { ok: false, message: 'vernacular cannot be . or ..' };
  return { ok: true, value };
}

/**
 * Compute the single punctuation-variant retry query for an empty offset-1 vernacular search.
 * Maps curly/modifier apostrophes to `'` and typographic dashes to `-` first; when unchanged and
 * the query contains `'`, retries once with `’` (U+2019). Plain ASCII `-` never retries.
 */
export function vernacularRetryQuery(normalized: string): string | undefined {
  const ascii = normalized.replace(CURLY_APOSTROPHE, "'").replace(TYPOGRAPHIC_DASH, '-');
  if (ascii !== normalized) return ascii;
  if (normalized.includes("'")) return normalized.replaceAll("'", '\u2019');
  return undefined;
}
