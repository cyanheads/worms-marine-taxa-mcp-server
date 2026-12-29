/**
 * @fileoverview Retrieve complete distributions, optionally unioned with synonym records, and apply
 * conjunctive local filters.
 * @module mcp-server/tools/definitions/get-distributions.tool
 */
import { tool, z } from '@cyanheads/mcp-ts-core';
import { JsonRpcErrorCode } from '@cyanheads/mcp-ts-core/errors';
import {
  aphiaIdInputSchema,
  aphiaIdSchema,
  attachDistributionSources,
  attribution,
  attributionSchema,
  blankAsUnset,
  codecTrailer,
  countDistributionValues,
  createPlaceMatcher,
  type DistributionRow,
  distributionSchema,
  formatData,
  getWormsService,
  hasPlaceWordChar,
  itemErrorSchema,
  limitSchema,
  localOffsetSchema,
  localPageFields,
  localSlice,
  matchesDistributionPlace,
  missingTaxonNotice,
  nonPresenceNotice,
  normalizeAphiaId,
  optionalEvidenceTextSchema,
  pastEndNotice,
  QUALITY_STATUS_VALUES,
  resolveLimit,
  statusErrorSchema,
  statusNotice,
  type TaxonRecord,
  unattributedCollisionNotice,
  WormsScope,
} from '../../../services/worms/index.js';

type Row = DistributionRow;
/** Synonyms per union window; it divides the 50-row synonym page, so a window never spans two pages. */
const synonymWindow = 10;
const synonymUnionSchema = z
  .object({
    acceptedAphiaId: aphiaIdSchema
      .nullable()
      .describe(
        'Accepted taxon whose records and synonyms are combined; null when none is linked.',
      ),
    synonymOffset: z.number().int().describe('Zero-based synonym position this window starts at.'),
    synonymAphiaIds: z
      .array(aphiaIdSchema)
      .describe('Synonyms in this window, in upstream order, failed reads included.'),
    nextSynonymOffset: z
      .number()
      .int()
      .nullable()
      .describe(
        'synonymOffset for the next window once nextResultOffset is null; null when the synonym list is consumed. A window ending a full 50-row synonym page has uncertain continuation and can lead to an empty window.',
      ),
    failedSynonyms: z
      .array(
        z
          .object({
            aphiaId: aphiaIdSchema,
            error: itemErrorSchema.describe('Classified distribution-read failure.'),
          })
          .describe('Synonym whose records could not be read.'),
      )
      .describe('Failed synonym reads; their records are absent from this window.'),
  })
  .describe('Synonym union window; present only with includeSynonyms.');

/** Tag each row with the AphiaID it is attached to. */
function tagged(aphiaId: number, rows: Row[], scope: WormsScope): Row[] {
  return rows.map((row, index) => {
    if (!(index % 256)) scope.check();
    return { sourceAphiaId: aphiaId, ...row };
  });
}

/**
 * Accepted-taxon rows (window 0 only), then up to ten synonyms from the one 50-row synonym page
 * holding synonymOffset, read one at a time. A failed synonym read is recorded, never fatal; the
 * synonym-page and accepted-row reads are required.
 */
async function unionWindow(
  aphiaId: number,
  record: TaxonRecord | null,
  synonymOffset: number,
  scope: WormsScope,
) {
  const service = getWormsService();
  const acceptedAphiaId =
    record?.validAphiaId ?? (record?.status === 'accepted' ? record.aphiaId : null);
  if (acceptedAphiaId === null)
    return {
      rows:
        record && synonymOffset === 0
          ? tagged(aphiaId, await service.distributions(aphiaId, scope), scope)
          : [],
      synonymUnion: {
        acceptedAphiaId,
        synonymOffset,
        synonymAphiaIds: [],
        nextSynonymOffset: null,
        failedSynonyms: [],
      },
      statusFragment: record
        ? `WoRMS links no accepted taxon to AphiaID ${aphiaId}, so these are its own rows and no synonyms were read; call worms_get_taxon with aphiaIds: [${aphiaId}] to inspect its status.`
        : undefined,
    };
  const start = synonymOffset % 50;
  const synonymPage = await service.synonyms(acceptedAphiaId, synonymOffset - start + 1, scope);
  const window = synonymPage.slice(start, start + synonymWindow);
  let rows = synonymOffset
    ? []
    : tagged(acceptedAphiaId, await service.distributions(acceptedAphiaId, scope), scope);
  const failedSynonyms: { aphiaId: number; error: z.infer<typeof itemErrorSchema> }[] = [];
  for (const synonym of window) {
    try {
      rows = rows.concat(
        tagged(synonym.aphiaId, await service.distributions(synonym.aphiaId, scope), scope),
      );
    } catch (error) {
      failedSynonyms.push({ aphiaId: synonym.aphiaId, error: scope.optionalError(error) });
    }
  }
  const pageExhausted = start + window.length >= synonymPage.length && synonymPage.length < 50;
  return {
    rows,
    synonymUnion: {
      acceptedAphiaId,
      synonymOffset,
      synonymAphiaIds: window.map((synonym) => synonym.aphiaId),
      nextSynonymOffset: pageExhausted ? null : synonymOffset + window.length,
      failedSynonyms,
    },
    statusFragment:
      acceptedAphiaId === aphiaId
        ? undefined
        : record?.status === 'alternative representation'
          ? `AphiaID ${aphiaId} is an accepted alternative representation; these rows combine preferred AphiaID ${acceptedAphiaId} and its synonyms.`
          : `AphiaID ${aphiaId} is not the accepted name; these rows combine accepted AphiaID ${acceptedAphiaId} and its synonyms.`,
  };
}

const recordStatusValues = ['valid', 'doubtful', 'inaccurate'] as const;

const controlledEnum = <const T extends readonly [string, ...string[]]>(values: T) =>
  z.preprocess(
    (value) => (typeof value === 'string' ? value.trim().toLowerCase() || undefined : value),
    z.enum(values).optional(),
  );

const filtersSchema = z.object({
  recordStatus: controlledEnum(recordStatusValues).describe(
    'Record status valid, doubtful, or inaccurate; ignores case and surrounding whitespace; blank means no filter.',
  ),
  qualityStatus: controlledEnum(QUALITY_STATUS_VALUES).describe(
    'Editorial quality status checked, trusted, or unreviewed; ignores case and surrounding whitespace; blank means no filter.',
  ),
  place: z
    .preprocess(
      blankAsUnset,
      z
        .string()
        .trim()
        .min(1)
        .max(512)
        .refine(hasPlaceWordChar, 'place must contain at least one letter or digit.')
        .optional(),
    )
    .describe(
      'Whole-word phrase matched against locality or higherGeography, ignoring case, accents, whitespace runs, and typographic apostrophes or dashes (≤512 chars, at least one letter or digit); blank omitted. WoRMS stores MarineRegions gazetteer names (mostly English, with local forms such as Türkiye).',
    ),
  establishmentMeans: optionalEvidenceTextSchema.describe(
    'Case-insensitive whole-value establishment filter, ignoring surrounding whitespace, such as Alien; blank omitted. Observed values: worms_list_reference topic: distribution_terms.',
  ),
  invasiveness: optionalEvidenceTextSchema.describe(
    'Case-insensitive whole-value invasiveness filter, ignoring surrounding whitespace, such as Invasive; blank omitted. Observed values and definitions: worms_list_reference topic: distribution_terms.',
  ),
  occurrence: optionalEvidenceTextSchema.describe(
    'Case-insensitive whole-value occurrence filter, ignoring surrounding whitespace, such as Established; blank omitted. Non-presence statuses (Absent, Eradicated, Extirpated, Recorded in error) stay in results and are counted in notice. Observed and WRiMS-published values: worms_list_reference topic: distribution_terms.',
  ),
});

const echoFiltersSchema = z.object({
  recordStatus: z
    .enum(recordStatusValues)
    .optional()
    .describe('Effective recordStatus filter in canonical lowercase.'),
  qualityStatus: z
    .enum(QUALITY_STATUS_VALUES)
    .optional()
    .describe('Effective qualityStatus filter in canonical lowercase.'),
  place: z.string().optional().describe('Effective trimmed place filter.'),
  establishmentMeans: z
    .string()
    .optional()
    .describe('Effective establishmentMeans filter as submitted.'),
  invasiveness: z.string().optional().describe('Effective invasiveness filter as submitted.'),
  occurrence: z.string().optional().describe('Effective occurrence filter as submitted.'),
});

const valueCountEntrySchema = z
  .object({
    value: z.string().nullable().describe('Stored field value, or null when omitted or null.'),
    count: z.number().int().positive().describe('Matching rows before filtering.'),
  })
  .describe('Count of one stored value before filtering.');

const valueCountsSchema = z
  .object({
    recordStatus: z
      .array(valueCountEntrySchema)
      .describe('Pre-filter counts of stored recordStatus values and null.'),
    qualityStatus: z
      .array(valueCountEntrySchema)
      .describe('Pre-filter counts of stored qualityStatus values and null.'),
    establishmentMeans: z
      .array(valueCountEntrySchema)
      .describe('Pre-filter counts of stored establishmentMeans values and null.'),
    invasiveness: z
      .array(valueCountEntrySchema)
      .describe('Pre-filter counts of stored invasiveness values and null.'),
    occurrence: z
      .array(valueCountEntrySchema)
      .describe('Pre-filter counts of stored occurrence values and null.'),
  })
  .describe(
    'Counts of stored values (grouping omitted and null as null) across recordStatus, qualityStatus, establishmentMeans, invasiveness, and occurrence over the complete fetched set or current synonym window before filtering; empty arrays when unfilteredCount is 0.',
  );

export const getDistributionsTool = tool('worms_get_distributions', {
  description:
    "Retrieve recorded distributions for an AphiaID or canonical WoRMS LSID paged by limit (default 25, cap 1000); resume nextResultOffset as resultOffset with unchanged selectors and filters. WoRMS attaches records to individual name usages, so one AphiaID's rows can miss those of its synonyms: includeSynonyms combines the accepted taxon's rows with those of up to 10 synonyms per call, each row tagged sourceAphiaId; consume nextResultOffset before advancing synonymOffset to synonymUnion.nextSynonymOffset with resultOffset 0. Set includeSources: true to attach distributionId, sourceId, and sourceUrl from AphiaRecordFullByAphiaID (at most 1 extra request after REST reads, skipped when found is false or no rows exist; with includeSynonyms, one accepted-taxon call enriches the accepted taxon and all succeeded synonyms in the window). Unique keys and identical-REST duplicate groups pair deterministically; differing-REST duplicate groups omit the three fields and are counted in notice across all matching rows before pagination, while optional source-lookup or join failures settle in sourcesError without discarding REST rows. Filters apply to the complete fetched set before pagination and combine by conjunction: recordStatus and qualityStatus normalize case and surrounding whitespace before exact matching; place matches locality or higherGeography as a whole-word phrase ignoring case, accents, whitespace runs, and typographic apostrophes or dashes; establishmentMeans, invasiveness, and occurrence use case-insensitive whole-value equality ignoring surrounding whitespace. valueCounts summarizes stored values (with omitted and null grouped as null) over the unfiltered fetched set or current synonym window so excluded values stay visible. Non-presence occurrence statuses (Absent, Eradicated, Extirpated, Recorded in error) remain in distributions and are counted in notice across all matching rows before pagination. Rows retain duplicates and source order; no rows or a place filter miss does not prove biological or taxon absence. A notice names the linked accepted ID, distinguishing an accepted alternative representation from its preferred ID.",
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: true },
  input: filtersSchema.extend({
    aphiaId: aphiaIdInputSchema,
    resultOffset: localOffsetSchema,
    limit: limitSchema
      .default(25)
      .describe(
        'Maximum filtered distribution rows to return on this page; default 25, cap 1000. Values above 1000 are clamped.',
      ),
    includeSynonyms: z
      .boolean()
      .default(false)
      .describe(
        "Combine the accepted taxon's records with its synonyms', 10 synonyms per call; rows then carry sourceAphiaId.",
      ),
    synonymOffset: localOffsetSchema.describe(
      'Zero-based synonym position; once nextResultOffset is null, resubmit synonymUnion.nextSynonymOffset here with resultOffset 0. Inactive without includeSynonyms.',
    ),
    includeSources: z
      .boolean()
      .default(false)
      .describe(
        'Attach distributionId, sourceId, and sourceUrl to paired rows via AphiaRecordFullByAphiaID (at most 1 extra request, skipped when found is false or no rows exist); optional failures settle in sourcesError while preserving REST rows.',
      ),
  }),
  output: z.object({
    ...localPageFields,
    aphiaId: aphiaIdSchema,
    found: z
      .boolean()
      .nullable()
      .describe(
        'Whether WoRMS has the submitted taxon record; null when the optional status read failed.',
      ),
    unfilteredCount: z
      .number()
      .int()
      .describe('All recorded rows before filtering; with includeSynonyms, those of this window.'),
    filteredCount: z.number().int().describe('Rows passing every effective filter.'),
    valueCounts: valueCountsSchema,
    distributions: z
      .array(distributionSchema)
      .describe('Whole matching rows on this page, in source order.'),
    synonymUnion: synonymUnionSchema.optional(),
    statusError: statusErrorSchema,
    sourcesError: itemErrorSchema
      .optional()
      .describe(
        'Failed optional source-enrichment read or join when includeSources is true; REST distribution rows and valueCounts are unaffected.',
      ),
    attribution: attributionSchema,
  }),
  enrichment: {
    echo: echoFiltersSchema.describe(
      'Only effective filters; recordStatus and qualityStatus are canonical lowercase, place is trimmed, and other populated values are unchanged.',
    ),
    notice: z
      .string()
      .optional()
      .describe(
        'Linked accepted/preferred-AphiaID, non-presence occurrence counts across all matching rows, unattributed duplicate-key source-collision counts when includeSources is true, empty-evidence, MarineRegions place-miss, past-end offset, and limit-clamp guidance.',
      ),
  },
  enrichmentTrailer: codecTrailer('echo', 'notice'),
  errors: [
    {
      reason: 'upstream_rejected',
      code: JsonRpcErrorCode.ValidationError,
      when: 'HTTP 400/422 rejected the inputs.',
      recovery:
        'Resolve the scientific name with worms_resolve_taxon for a valid AphiaID, then retry the same tool.',
      retryable: false,
      thrownBy: 'service',
    },
    {
      reason: 'upstream_rate_limited',
      code: JsonRpcErrorCode.RateLimited,
      when: 'Upstream rate limit or local queue overflow.',
      recovery:
        'Wait for the stated retry delay, then retry the same tool with fewer concurrent calls.',
      retryable: true,
      thrownBy: 'service',
    },
    {
      reason: 'upstream_access_denied',
      code: JsonRpcErrorCode.ServiceUnavailable,
      when: 'Keyless upstream denies access.',
      recovery: 'Retry the same tool later; the keyless WoRMS service currently refuses access.',
      retryable: false,
      thrownBy: 'service',
    },
    {
      reason: 'upstream_unavailable',
      code: JsonRpcErrorCode.ServiceUnavailable,
      when: 'Network, server, or HTML failure.',
      recovery: 'Retry the same tool later; the WoRMS service is currently unreachable or failing.',
      retryable: true,
      thrownBy: 'service',
    },
    {
      reason: 'upstream_timeout',
      code: JsonRpcErrorCode.Timeout,
      when: 'Request or whole-tool deadline expired.',
      recovery: 'Retry the same tool later; WoRMS did not answer within the time limit.',
      retryable: true,
      thrownBy: 'service',
    },
    {
      reason: 'invalid_upstream_response',
      code: JsonRpcErrorCode.SerializationError,
      when: 'Malformed or incompatible upstream response.',
      recovery: 'Retry the same tool later; use worms_get_taxon to verify a known AphiaID.',
      retryable: false,
      thrownBy: 'service',
    },
    {
      reason: 'response_too_large',
      code: JsonRpcErrorCode.ServiceUnavailable,
      when: 'Upstream response exceeds 8 MiB.',
      recovery:
        'Call worms_get_taxon for the taxon record; this tool cannot return the oversized WoRMS response.',
      retryable: false,
      thrownBy: 'service',
    },
  ],
  async handler(raw, ctx) {
    const input = { ...raw, aphiaId: normalizeAphiaId(raw.aphiaId) };
    using scope = new WormsScope(ctx);
    const service = getWormsService();
    const { record, statusError } = input.includeSynonyms
      ? { record: await service.record(input.aphiaId, scope), statusError: undefined }
      : await service.status(input.aphiaId, scope);
    const found = statusError ? null : record !== null;
    let rows: Row[];
    let synonymUnion: z.infer<typeof synonymUnionSchema> | undefined;
    let statusFragment: string | undefined;
    if (input.includeSynonyms) {
      ({ rows, synonymUnion, statusFragment } = await unionWindow(
        input.aphiaId,
        record,
        input.synonymOffset,
        scope,
      ));
    } else {
      rows = found === false ? [] : await service.distributions(input.aphiaId, scope);
      statusFragment = statusNotice(
        input.aphiaId,
        record,
        (valid) =>
          `Call worms_get_distributions with aphiaId: ${valid}, or with includeSynonyms: true to combine the accepted taxon's records with its synonyms'.`,
      );
    }
    const onTick = () => scope.check();
    let sourcesError: z.infer<typeof itemErrorSchema> | undefined;
    let collidingIndices: Set<number> | undefined;
    if (input.includeSources && found !== false && rows.length > 0) {
      const sourceTargetId = input.includeSynonyms
        ? (synonymUnion?.acceptedAphiaId ?? input.aphiaId)
        : input.aphiaId;
      try {
        const jsonLdRows = await service.fullRecordDistributions(sourceTargetId, scope);
        const attached = attachDistributionSources(rows, input.aphiaId, jsonLdRows, onTick);
        rows = attached.rows;
        collidingIndices = attached.collidingIndices;
      } catch (error) {
        sourcesError = scope.optionalError(error);
      }
    }
    const echo = {
      ...(input.recordStatus !== undefined ? { recordStatus: input.recordStatus } : {}),
      ...(input.qualityStatus !== undefined ? { qualityStatus: input.qualityStatus } : {}),
      ...(input.place !== undefined ? { place: input.place } : {}),
      ...(input.establishmentMeans !== undefined
        ? { establishmentMeans: input.establishmentMeans }
        : {}),
      ...(input.invasiveness !== undefined ? { invasiveness: input.invasiveness } : {}),
      ...(input.occurrence !== undefined ? { occurrence: input.occurrence } : {}),
    };
    const valueCounts = countDistributionValues(rows, onTick);
    const matchPlace = input.place !== undefined ? createPlaceMatcher(input.place) : undefined;
    const textFilters = (['establishmentMeans', 'invasiveness', 'occurrence'] as const)
      .filter((key) => input[key] !== undefined)
      .map((key) => [key, (input[key] as string).trim().toLowerCase()] as const);
    let placeMatchedCount = 0;
    let unattributedCollisionCount = 0;
    const distributions = rows.filter((row, index) => {
      if (!(index % 256)) scope.check();
      const placeMatches = matchPlace ? matchesDistributionPlace(row, matchPlace) : true;
      if (matchPlace && placeMatches) placeMatchedCount++;
      const matched =
        placeMatches &&
        (input.recordStatus === undefined || row.recordStatus === input.recordStatus) &&
        (input.qualityStatus === undefined || row.qualityStatus === input.qualityStatus) &&
        textFilters.every(
          ([key, wanted]) => typeof row[key] === 'string' && row[key].toLowerCase() === wanted,
        );
      if (matched && collidingIndices?.has(index)) unattributedCollisionCount++;
      return matched;
    });
    const nonPresenceFragment = nonPresenceNotice(distributions, onTick);
    const collisionFragment = unattributedCollisionNotice(unattributedCollisionCount);
    const { limit, clampNotice } = resolveLimit(input.limit, 25, 1000);
    const notices = statusFragment ? [statusFragment] : [];
    if (found === false) {
      notices.push(missingTaxonNotice(input.aphiaId));
    } else if (distributions.length === 0) {
      if (rows.length === 0) {
        if (found === null) {
          notices.push('Call worms_get_taxon to check the AphiaID.');
        } else if (!input.includeSynonyms && !statusFragment) {
          notices.push(
            "Call worms_get_distributions with includeSynonyms: true to combine the accepted taxon's records with its synonyms'.",
          );
        }
      } else {
        notices.push(
          found === null
            ? 'Call worms_get_distributions without filters to inspect recorded distributions, or worms_get_taxon to check the AphiaID.'
            : 'Call worms_get_distributions without filters to inspect recorded distributions.',
        );
        if (textFilters.length > 0)
          notices.push(
            'Call worms_list_reference with topic: distribution_terms for observed filter values.',
          );
        if (matchPlace && placeMatchedCount === 0)
          notices.push(
            'WoRMS stores MarineRegions gazetteer names (mostly English, with local forms such as Türkiye); a place filter miss does not prove absence.',
          );
      }
    } else {
      if (nonPresenceFragment) notices.push(nonPresenceFragment);
      if (collisionFragment) notices.push(collisionFragment);
      if (input.resultOffset >= distributions.length) {
        notices.push(pastEndNotice('resultOffset', distributions.length));
      }
    }
    if (clampNotice) notices.push(clampNotice);
    const notice = notices.join(' ');
    const enrichment = { echo, ...(notice ? { notice } : {}) };
    ctx.enrich(enrichment);
    scope.check();
    return localSlice(distributions, input.resultOffset, limit, (segment, pagination) => ({
      aphiaId: input.aphiaId,
      found,
      unfilteredCount: rows.length,
      filteredCount: distributions.length,
      valueCounts,
      distributions: segment,
      ...(synonymUnion ? { synonymUnion } : {}),
      ...(statusError ? { statusError } : {}),
      ...(sourcesError ? { sourcesError } : {}),
      ...pagination,
      attribution: attribution(),
    }));
  },
  format: formatData,
});
