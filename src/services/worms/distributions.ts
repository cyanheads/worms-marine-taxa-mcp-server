/**
 * @fileoverview Local distribution place matching, pre-filter value counting, non-presence notices,
 * and JSON-LD record/source attribution.
 * @module services/worms/distributions
 */
import type { DistributionRow } from './schemas.js';
import { failure } from './transport.js';

/** Canonical non-presence occurrence values from WoRMS/WRiMS, in deterministic notice order. */
export const NON_PRESENCE_OCCURRENCE_VALUES = [
  'Absent',
  'Eradicated',
  'Extirpated',
  'Recorded in error',
] as const;

export type NonPresenceOccurrenceValue = (typeof NON_PRESENCE_OCCURRENCE_VALUES)[number];

/** Controlled WoRMS editorial qualityStatus values accepted as input filters. */
export const QUALITY_STATUS_VALUES = ['checked', 'trusted', 'unreviewed'] as const;

/** Stored distribution fields summarized by pre-filter valueCounts. */
export const VALUE_COUNT_FIELDS = [
  'recordStatus',
  'qualityStatus',
  'establishmentMeans',
  'invasiveness',
  'occurrence',
] as const;

export type ValueCountField = (typeof VALUE_COUNT_FIELDS)[number];

export type ValueCountEntry = {
  value: string | null;
  count: number;
};

export type DistributionValueCounts = Record<ValueCountField, ValueCountEntry[]>;

export type DistributionFilterRow = {
  locality?: string | null | undefined;
  higherGeography?: string | null | undefined;
  recordStatus?: string | null | undefined;
  qualityStatus?: string | null | undefined;
  establishmentMeans?: string | null | undefined;
  invasiveness?: string | null | undefined;
  occurrence?: string | null | undefined;
};

const NON_PRESENCE_BY_LOWER = new Map<string, NonPresenceOccurrenceValue>(
  NON_PRESENCE_OCCURRENCE_VALUES.map((value) => [value.toLowerCase(), value]),
);

const HAS_WORD_CHAR = /[\p{L}\p{N}]/u;
const WORD_CHAR = /^[\p{L}\p{N}]$/u;
const COMBINING_MARKS = /\p{Mn}+/gu;
const CURLY_APOSTROPHE = /[\u2018\u2019\u02BC]/g;
const TYPOGRAPHIC_DASH = /[\u2010-\u2015\u2212]/g;
const WHITESPACE_RUN = /\s+/g;

/** Whether text carries at least one Unicode letter or digit (`\p{L}` or `\p{N}`). */
export function hasPlaceWordChar(text: string): boolean {
  return HAS_WORD_CHAR.test(text);
}

/**
 * Normalize a MarineRegions locality/higherGeography string or caller place query:
 * NFD + strip combining marks, fold typographic apostrophes and dashes, collapse whitespace runs,
 * trim, and lowercase.
 */
export function normalizePlace(text: string): string {
  return text
    .normalize('NFD')
    .replace(COMBINING_MARKS, '')
    .replace(CURLY_APOSTROPHE, "'")
    .replace(TYPOGRAPHIC_DASH, '-')
    .replace(WHITESPACE_RUN, ' ')
    .trim()
    .toLowerCase();
}

function isWordCharCodePoint(codePoint: number): boolean {
  if (codePoint < 0x80) {
    return (
      (codePoint >= 0x30 && codePoint <= 0x39) ||
      (codePoint >= 0x41 && codePoint <= 0x5a) ||
      (codePoint >= 0x61 && codePoint <= 0x7a)
    );
  }
  return WORD_CHAR.test(String.fromCodePoint(codePoint));
}

function hasLeftBoundary(text: string, start: number): boolean {
  if (start <= 0) return true;
  const prevUnit = text.charCodeAt(start - 1);
  if (
    prevUnit >= 0xdc00 &&
    prevUnit <= 0xdfff &&
    start >= 2 &&
    text.charCodeAt(start - 2) >= 0xd800 &&
    text.charCodeAt(start - 2) <= 0xdbff
  ) {
    return !isWordCharCodePoint(text.codePointAt(start - 2) as number);
  }
  return !isWordCharCodePoint(prevUnit);
}

function hasRightBoundary(text: string, end: number): boolean {
  if (end >= text.length) return true;
  return !isWordCharCodePoint(text.codePointAt(end) as number);
}

/** Precompute Knuth-Morris-Pratt longest-prefix-suffix fallback table in O(m). */
function buildLps(pattern: string): Int32Array {
  const lps = new Int32Array(pattern.length);
  let len = 0;
  for (let i = 1; i < pattern.length; ) {
    if (pattern.charCodeAt(i) === pattern.charCodeAt(len)) {
      lps[i] = ++len;
      i++;
    } else if (len > 0) {
      len = lps[len - 1] as number;
    } else {
      lps[i] = 0;
      i++;
    }
  }
  return lps;
}

/** Scan haystack for needle bounded by `[^\p{L}\p{N}]` in strictly O(n) time without dynamic regexes. */
function containsBoundedPhrase(haystack: string, needle: string, lps: Int32Array): boolean {
  const m = needle.length;
  if (m === 0 || haystack.length < m) return false;
  let j = 0;
  for (let i = 0; i < haystack.length; ) {
    if (haystack.charCodeAt(i) === needle.charCodeAt(j)) {
      i++;
      j++;
      if (j === m) {
        const start = i - m;
        if (hasLeftBoundary(haystack, start) && hasRightBoundary(haystack, i)) return true;
        j = lps[j - 1] as number;
      }
    } else if (j > 0) {
      j = lps[j - 1] as number;
    } else {
      i++;
    }
  }
  return false;
}

/**
 * Compile a linear-time whole-word phrase matcher for one caller `place` string.
 * Returns a predicate matching any candidate string whose normalized form contains the normalized
 * place bounded on both sides by start/end of string or `[^\p{L}\p{N}]`.
 */
export function createPlaceMatcher(place: string): (candidate: string) => boolean {
  const needle = normalizePlace(place);
  if (!needle || !HAS_WORD_CHAR.test(needle)) return () => false;
  const lps = buildLps(needle);
  return (candidate: string) => {
    if (!candidate) return false;
    return containsBoundedPhrase(normalizePlace(candidate), needle, lps);
  };
}

/** Match a distribution row when either `locality` or `higherGeography` satisfies `matchPlace`. */
export function matchesDistributionPlace(
  row: Pick<DistributionFilterRow, 'locality' | 'higherGeography'>,
  matchPlace: (candidate: string) => boolean,
): boolean {
  return (
    (typeof row.locality === 'string' && matchPlace(row.locality)) ||
    (typeof row.higherGeography === 'string' && matchPlace(row.higherGeography))
  );
}

function compareValueCount(a: ValueCountEntry, b: ValueCountEntry): number {
  if (a.count !== b.count) return b.count - a.count;
  if (a.value === b.value) return 0;
  if (a.value === null) return 1;
  if (b.value === null) return -1;
  return a.value < b.value ? -1 : 1;
}

function sortValueCounts(counts: Map<string | null, number>): ValueCountEntry[] {
  return Array.from(counts, ([value, count]) => ({ value, count })).sort(compareValueCount);
}

/**
 * Count stored values (grouping omitted `undefined` and `null` together as `null`) across the five
 * controlled/vocabulary distribution fields over the complete fetched set or current synonym window
 * before filtering.
 */
export function countDistributionValues(
  rows: readonly DistributionFilterRow[],
  onTick?: () => void,
): DistributionValueCounts {
  const maps: Record<ValueCountField, Map<string | null, number>> = {
    recordStatus: new Map(),
    qualityStatus: new Map(),
    establishmentMeans: new Map(),
    invasiveness: new Map(),
    occurrence: new Map(),
  };
  let index = 0;
  for (const row of rows) {
    if (!(index++ % 256)) onTick?.();
    for (const field of VALUE_COUNT_FIELDS) {
      const value = row[field] ?? null;
      const counts = maps[field];
      counts.set(value, (counts.get(value) ?? 0) + 1);
    }
  }
  return {
    recordStatus: sortValueCounts(maps.recordStatus),
    qualityStatus: sortValueCounts(maps.qualityStatus),
    establishmentMeans: sortValueCounts(maps.establishmentMeans),
    invasiveness: sortValueCounts(maps.invasiveness),
    occurrence: sortValueCounts(maps.occurrence),
  };
}

/**
 * Fixed-template notice counting matching filtered rows carrying non-presence occurrence values
 * (case-insensitive whole-value match), in deterministic canonical order, before pagination.
 */
export function nonPresenceNotice(
  rows: readonly Pick<DistributionFilterRow, 'occurrence'>[],
  onTick?: () => void,
): string | undefined {
  const counts = new Map<NonPresenceOccurrenceValue, number>();
  let total = 0;
  for (let index = 0; index < rows.length; index++) {
    if (!(index % 256)) onTick?.();
    const occurrence = rows[index]?.occurrence;
    if (typeof occurrence !== 'string') continue;
    const canonical = NON_PRESENCE_BY_LOWER.get(occurrence.toLowerCase());
    if (!canonical) continue;
    counts.set(canonical, (counts.get(canonical) ?? 0) + 1);
    total++;
  }
  if (total === 0) return undefined;
  const parts: string[] = [];
  for (const label of NON_PRESENCE_OCCURRENCE_VALUES) {
    const count = counts.get(label);
    if (count) parts.push(`${count} ${label}`);
  }
  const noun = total === 1 ? 'record' : 'records';
  return `Matching rows include ${total} non-presence occurrence ${noun} (${parts.join(', ')}); inspect occurrence rather than treating all matching rows as current presence.`;
}

const DISTRIBUTION_TYPE = 'https://aphia.org/ns/distribution/Distribution';
const IS_DISTRIBUTION_OF = 'https://aphia.org/ns/distribution/isDistributionOf';
const IS_DENOTED_BY = 'https://aphia.org/ns/taxon-name/isDenotedBy';
const HAS_AREA = 'https://aphia.org/ns/distribution/hasArea';
const DWC_LOCALITY = 'http://rs.tdwg.org/dwc/terms/locality';
const HAS_ORIGIN = 'https://aphia.org/ns/distribution/hasOrigin';
const HAS_INVASIVENESS = 'https://aphia.org/ns/distribution/hasInvasiveness';
const HAS_OCCURRENCE = 'https://aphia.org/ns/distribution/hasOccurrence';
const DC_SOURCE = 'http://purl.org/dc/terms/source';
const SKOS_PREF_LABEL = 'http://www.w3.org/2004/02/skos/core#prefLabel';
const DISTRIBUTION_ID_RE = /^https?:\/\/aphia\.org\/id\/distribution\/(\d+)$/;
const TAXNAME_ID_RE = /^https?:\/\/aphia\.org\/id\/taxname\/(\d+)$/;
const MRGID_RE = /^https?:\/\/marineregions\.org\/mrgid\/(\d+)$/;
const SOURCE_ID_RE = /^https?:\/\/aphia\.org\/id\/source\/(\d+)$/;
const SOURCE_URL_PREFIX = 'https://www.marinespecies.org/aphia.php?p=sourcedetails&id=';

const REST_IDENTITY_FIELDS = [
  'locality',
  'locationId',
  'higherGeography',
  'higherGeographyId',
  'recordStatus',
  'qualityStatus',
  'typeStatus',
  'establishmentMeans',
  'invasiveness',
  'occurrence',
  'latitude',
  'longitude',
] as const;

export type FullRecordDistribution = {
  distributionId: number;
  sourceAphiaId: number;
  mrgid: string;
  establishmentMeans: string | null;
  invasiveness: string | null;
  occurrence: string | null;
  sourceId?: number;
  sourceUrl?: string;
};

export type AttachedDistributions = {
  rows: DistributionRow[];
  collidingIndices: Set<number>;
};

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function parsePositiveSafeInt(digits: string): number {
  const parsed = Number(digits);
  if (!Number.isSafeInteger(parsed) || parsed <= 0)
    throw failure(
      'invalid_upstream_response',
      'WoRMS JSON-LD contained an out-of-range numeric identifier.',
    );
  return parsed;
}

function extractSingleIri(
  node: Record<string, unknown>,
  predicate: string,
  multiMessage = 'WoRMS JSON-LD property carried multiple values.',
): string | undefined {
  if (!Object.hasOwn(node, predicate)) return undefined;
  const entries = node[predicate];
  if (entries === undefined) return undefined;
  if (!Array.isArray(entries))
    throw failure('invalid_upstream_response', 'WoRMS JSON-LD property must be an array.');
  if (entries.length === 0) return undefined;
  if (entries.length > 1) throw failure('invalid_upstream_response', multiMessage);
  const first = entries[0];
  if (
    !isPlainObject(first) ||
    !Object.hasOwn(first, '@id') ||
    typeof first['@id'] !== 'string' ||
    first['@id'].length === 0
  )
    throw failure('invalid_upstream_response', 'WoRMS JSON-LD reference must carry a string @id.');
  return first['@id'];
}

function parseMrgid(iri: string, context: string): string {
  const match = MRGID_RE.exec(iri);
  if (!match?.[1])
    throw failure('invalid_upstream_response', `WoRMS ${context} carried an invalid MRGID.`);
  return match[1];
}

function extractConceptLabel(
  node: Record<string, unknown>,
  predicate: string,
  nodesById: Map<string, Record<string, unknown>>,
): string | null {
  const iri = extractSingleIri(node, predicate);
  if (iri === undefined) return null;
  const concept = nodesById.get(iri);
  if (!concept)
    throw failure('invalid_upstream_response', 'WoRMS JSON-LD concept node is missing.');
  const labels = Object.hasOwn(concept, SKOS_PREF_LABEL) ? concept[SKOS_PREF_LABEL] : undefined;
  if (!Array.isArray(labels) || labels.length === 0)
    throw failure('invalid_upstream_response', 'WoRMS JSON-LD concept is missing skos:prefLabel.');
  let rawLabel: string | undefined;
  if (labels.length === 1) {
    const entry = labels[0];
    if (!isPlainObject(entry) || typeof entry['@value'] !== 'string')
      throw failure(
        'invalid_upstream_response',
        'WoRMS JSON-LD concept skos:prefLabel has an invalid entry.',
      );
    rawLabel = entry['@value'];
  } else {
    const english = labels.filter(
      (entry): entry is Record<string, unknown> & { '@value': string } =>
        isPlainObject(entry) && entry['@language'] === 'en' && typeof entry['@value'] === 'string',
    );
    if (english.length !== 1)
      throw failure(
        'invalid_upstream_response',
        'WoRMS JSON-LD concept skos:prefLabel is ambiguous.',
      );
    rawLabel = english[0]?.['@value'];
  }
  const normalized = rawLabel?.trim().toLowerCase() ?? '';
  if (!normalized)
    throw failure('invalid_upstream_response', 'WoRMS JSON-LD concept skos:prefLabel is empty.');
  return normalized;
}

/**
 * Iteratively parse distribution nodes from an expanded WoRMS AphiaRecordFullByAphiaID JSON-LD
 * top-level array, resolving taxon IDs, MRGIDs, optional single source IDs, and concept skos:prefLabels.
 */
export function parseFullRecordDistributions(
  data: unknown,
  onTick?: () => void,
): FullRecordDistribution[] {
  if (!Array.isArray(data))
    throw failure(
      'invalid_upstream_response',
      'WoRMS full record JSON-LD must be a top-level array.',
    );
  const nodesById = new Map<string, Record<string, unknown>>();
  for (let index = 0; index < data.length; index++) {
    if (!(index % 256)) onTick?.();
    const raw = data[index];
    if (!isPlainObject(raw))
      throw failure(
        'invalid_upstream_response',
        'WoRMS full record JSON-LD array contains a non-object node.',
      );
    if (Object.hasOwn(raw, '@id') && typeof raw['@id'] === 'string' && raw['@id'].length > 0) {
      nodesById.set(raw['@id'], raw);
    }
  }
  const distributions: FullRecordDistribution[] = [];
  const seenDistributionIds = new Set<number>();
  for (let index = 0; index < data.length; index++) {
    if (!(index % 256)) onTick?.();
    const raw = data[index] as Record<string, unknown>;
    const types = Object.hasOwn(raw, '@type') ? raw['@type'] : undefined;
    if (!Array.isArray(types) || !types.some((entry) => entry === DISTRIBUTION_TYPE)) continue;

    const rawId = Object.hasOwn(raw, '@id') ? raw['@id'] : undefined;
    if (typeof rawId !== 'string')
      throw failure('invalid_upstream_response', 'WoRMS JSON-LD distribution is missing @id.');
    const distMatch = DISTRIBUTION_ID_RE.exec(rawId);
    if (!distMatch?.[1])
      throw failure(
        'invalid_upstream_response',
        'WoRMS JSON-LD distribution @id has an unexpected format.',
      );
    const distributionId = parsePositiveSafeInt(distMatch[1]);
    if (seenDistributionIds.has(distributionId))
      throw failure(
        'invalid_upstream_response',
        'WoRMS JSON-LD contained duplicate distribution IDs.',
      );
    seenDistributionIds.add(distributionId);

    const blankId = extractSingleIri(raw, IS_DISTRIBUTION_OF);
    if (!blankId)
      throw failure(
        'invalid_upstream_response',
        'WoRMS JSON-LD distribution is missing isDistributionOf.',
      );
    const taxonNode = nodesById.get(blankId);
    if (!taxonNode)
      throw failure(
        'invalid_upstream_response',
        'WoRMS JSON-LD distribution taxon blank node is missing.',
      );
    const taxnameIri = extractSingleIri(taxonNode, IS_DENOTED_BY);
    if (!taxnameIri)
      throw failure(
        'invalid_upstream_response',
        'WoRMS JSON-LD distribution taxon node is missing isDenotedBy.',
      );
    const taxnameMatch = TAXNAME_ID_RE.exec(taxnameIri);
    if (!taxnameMatch?.[1])
      throw failure(
        'invalid_upstream_response',
        'WoRMS JSON-LD taxon identifier has an unexpected format.',
      );
    const sourceAphiaId = parsePositiveSafeInt(taxnameMatch[1]);

    const hasAreaIri = extractSingleIri(raw, HAS_AREA);
    const dwcLocalityIri = extractSingleIri(raw, DWC_LOCALITY);
    const hasAreaMrgid = hasAreaIri ? parseMrgid(hasAreaIri, 'JSON-LD hasArea') : undefined;
    const dwcLocalityMrgid = dwcLocalityIri
      ? parseMrgid(dwcLocalityIri, 'JSON-LD dwc:locality')
      : undefined;
    if (hasAreaMrgid && dwcLocalityMrgid && hasAreaMrgid !== dwcLocalityMrgid)
      throw failure(
        'invalid_upstream_response',
        'WoRMS JSON-LD distribution has conflicting MRGID area links.',
      );
    const mrgid = hasAreaMrgid ?? dwcLocalityMrgid;
    if (!mrgid)
      throw failure(
        'invalid_upstream_response',
        'WoRMS JSON-LD distribution is missing an MRGID area link.',
      );

    const sourceIri = extractSingleIri(
      raw,
      DC_SOURCE,
      'WoRMS JSON-LD distribution carries multiple sources.',
    );
    let sourceId: number | undefined;
    let sourceUrl: string | undefined;
    if (sourceIri !== undefined) {
      const sourceMatch = SOURCE_ID_RE.exec(sourceIri);
      if (!sourceMatch?.[1])
        throw failure(
          'invalid_upstream_response',
          'WoRMS JSON-LD source @id has an unexpected format.',
        );
      sourceId = parsePositiveSafeInt(sourceMatch[1]);
      sourceUrl = `${SOURCE_URL_PREFIX}${sourceId}`;
    }

    const establishmentMeans = extractConceptLabel(raw, HAS_ORIGIN, nodesById);
    const invasiveness = extractConceptLabel(raw, HAS_INVASIVENESS, nodesById);
    const occurrence = extractConceptLabel(raw, HAS_OCCURRENCE, nodesById);

    distributions.push({
      distributionId,
      sourceAphiaId,
      mrgid,
      establishmentMeans,
      invasiveness,
      occurrence,
      ...(sourceId !== undefined && sourceUrl !== undefined ? { sourceId, sourceUrl } : {}),
    });
  }
  return distributions;
}

function normalizeRestLabel(value: string | null | undefined): string | null {
  if (typeof value !== 'string') return null;
  const normalized = value.trim().toLowerCase();
  return normalized.length > 0 ? normalized : null;
}

function distributionJoinKey(
  mrgid: string,
  establishmentMeans: string | null,
  invasiveness: string | null,
  occurrence: string | null,
): string {
  return JSON.stringify([mrgid, establishmentMeans, invasiveness, occurrence]);
}

function restRowsIdentical(a: DistributionRow, b: DistributionRow): boolean {
  for (const field of REST_IDENTITY_FIELDS) {
    if (a[field] !== b[field]) return false;
  }
  return true;
}

function pushGrouped<T>(
  byTaxon: Map<number, Map<string, T[]>>,
  taxonId: number,
  key: string,
  value: T,
): void {
  let groups = byTaxon.get(taxonId);
  if (!groups) {
    groups = new Map();
    byTaxon.set(taxonId, groups);
  }
  const bucket = groups.get(key);
  if (bucket) bucket.push(value);
  else groups.set(key, [value]);
}

function withDistributionSource(
  row: DistributionRow,
  entry: FullRecordDistribution,
): DistributionRow {
  return {
    ...row,
    distributionId: entry.distributionId,
    ...(entry.sourceId !== undefined && entry.sourceUrl !== undefined
      ? { sourceId: entry.sourceId, sourceUrl: entry.sourceUrl }
      : {}),
  };
}

/**
 * Join REST distribution rows against parsed JSON-LD distribution nodes per succeeded `sourceAphiaId`.
 * Requires exact key-multiset parity per taxon present in `rows`. Pairs unique keys and identical-REST
 * duplicate groups (sorted by ascending distributionId), and leaves differing-REST duplicate groups
 * unattributed while recording their row indices.
 */
export function attachDistributionSources(
  rows: readonly DistributionRow[],
  defaultAphiaId: number,
  jsonLdRows: readonly FullRecordDistribution[],
  onTick?: () => void,
): AttachedDistributions {
  const restByTaxon = new Map<number, Map<string, { index: number; row: DistributionRow }[]>>();
  let rowIndex = 0;
  for (const row of rows) {
    const index = rowIndex++;
    if (!(index % 256)) onTick?.();
    if (typeof row.locationId !== 'string')
      throw failure(
        'invalid_upstream_response',
        'WoRMS REST distribution row is missing a MarineRegions locationId.',
      );
    const key = distributionJoinKey(
      parseMrgid(row.locationId, 'REST locationId'),
      normalizeRestLabel(row.establishmentMeans),
      normalizeRestLabel(row.invasiveness),
      normalizeRestLabel(row.occurrence),
    );
    pushGrouped(restByTaxon, row.sourceAphiaId ?? defaultAphiaId, key, { index, row });
  }

  const ldByTaxon = new Map<number, Map<string, FullRecordDistribution[]>>();
  let ldIndex = 0;
  for (const entry of jsonLdRows) {
    if (!(ldIndex++ % 256)) onTick?.();
    if (!restByTaxon.has(entry.sourceAphiaId)) continue;
    const key = distributionJoinKey(
      entry.mrgid,
      entry.establishmentMeans,
      entry.invasiveness,
      entry.occurrence,
    );
    pushGrouped(ldByTaxon, entry.sourceAphiaId, key, entry);
  }

  const attached = rows.slice();
  const collidingIndices = new Set<number>();
  let checkedGroups = 0;
  for (const [taxonId, restGroups] of restByTaxon) {
    const ldGroups = ldByTaxon.get(taxonId);
    if (!ldGroups || ldGroups.size !== restGroups.size)
      throw failure(
        'invalid_upstream_response',
        'WoRMS full record distributions did not match REST distribution keys.',
      );
    for (const [key, restBucket] of restGroups) {
      if (!(checkedGroups++ % 256)) onTick?.();
      const ldEntries = ldGroups.get(key);
      if (!ldEntries || ldEntries.length !== restBucket.length)
        throw failure(
          'invalid_upstream_response',
          'WoRMS full record distributions did not match REST distribution multiplicity.',
        );
      const first = restBucket[0];
      if (!first) continue;
      if (
        restBucket.length > 1 &&
        restBucket.some((item, i) => i > 0 && !restRowsIdentical(first.row, item.row))
      ) {
        for (const item of restBucket) collidingIndices.add(item.index);
        continue;
      }
      const paired =
        ldEntries.length === 1
          ? ldEntries
          : ldEntries.toSorted((a, b) => a.distributionId - b.distributionId);
      let i = 0;
      for (const item of restBucket) {
        const entry = paired[i++];
        if (entry) attached[item.index] = withDistributionSource(item.row, entry);
      }
    }
  }
  return { rows: attached, collidingIndices };
}

/**
 * Fixed-template notice counting matching filtered rows left without distributionId/sourceId/sourceUrl
 * because duplicate join keys differed on REST-only fields, before pagination.
 */
export function unattributedCollisionNotice(count: number): string | undefined {
  if (count <= 0) return undefined;
  const noun = count === 1 ? 'row' : 'rows';
  return `${count} matching ${noun} omitted distributionId, sourceId, and sourceUrl because duplicate join keys differed on REST-only fields.`;
}
