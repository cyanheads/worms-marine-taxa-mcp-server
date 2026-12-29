/**
 * @fileoverview Resolve exact, fuzzy, or common names with positional results.
 * @module mcp-server/tools/definitions/resolve-taxon.tool
 */
import { tool, z } from '@cyanheads/mcp-ts-core';
import { JsonRpcErrorCode } from '@cyanheads/mcp-ts-core/errors';
import {
  attribution,
  attributionSchema,
  codecTrailer,
  formatData,
  getWormsService,
  limitSchema,
  localOffsetSchema,
  localPageFields,
  localSlice,
  matchSchema,
  offsetSchema,
  optionalTextSchema,
  page,
  pageSchema,
  pastEndNotice,
  prepareScientificName,
  prepareVernacular,
  resolveLimit,
  segmentPage,
  textSchema,
  vernacularRetryQuery,
  WormsScope,
} from '../../../services/worms/index.js';

export const resolveTaxonTool = tool('worms_resolve_taxon', {
  description:
    'Resolve exact or explicitly fuzzy scientific names, or search one vernacular name as a whole recorded common name or, with vernacularMatch: "contains", as part of one, paged locally by limit (default 25, cap 1000; counts scientific match units where each miss counts as 1, or vernacular matches). Names default to marine-or-brackish and extant taxa; vernacular cannot filter. Resume scientific pages with nextInputOffset and nextMatchOffset against unchanged names and options; inputIndex preserves duplicates and partialGroup identifies split groups. For vernacular, consume nextResultOffset within the same upstream offset before advancing page.nextOffset and resetting resultOffset to zero. Full 50-match upstream groups remain completeness-unknown; accepted-name fields do not choose an ambiguous match.',
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: true },
  input: z.object({
    inputOffset: localOffsetSchema.describe(
      'Zero-based original scientific names position; inactive for vernacular.',
    ),
    matchOffset: localOffsetSchema.describe(
      'Zero-based match within the scientific-name group at inputOffset; inactive for vernacular.',
    ),
    resultOffset: localOffsetSchema.describe(
      'Zero-based match within the fetched vernacular page; keep upstream offset until consumed. Inactive for scientific names.',
    ),
    limit: limitSchema
      .default(25)
      .describe(
        'Maximum match units to return on this page (each scientific-name miss counts as 1); default 25, cap 1000. Values above 1000 are clamped.',
      ),
    names: z
      .array(textSchema)
      .min(1)
      .optional()
      .describe(
        'Nonempty original scientific-name list, with no total-input ceiling; at most 50 positions fetched per call. Underscores and whitespace runs normalize to single spaces before lookup (underscore-only entries are rejected); exact mode escapes % literally. Resubmit unchanged with continuation offsets, preserving duplicates.',
      ),
    vernacular: optionalTextSchema.describe(
      'Common name, mutually exclusive with names; blank means unset. Letter case is ignored while accents must match. Underscores and whitespace runs normalize to single spaces; rejects "%", "/", and "\\" (for "/", search one side of it) and values normalizing to empty, ".", or "..".',
    ),
    vernacularMatch: z
      .preprocess(
        (value) => (typeof value === 'string' ? value.trim().toLowerCase() || undefined : value),
        z.enum(['exact', 'contains']).default('exact'),
      )
      .describe(
        'Vernacular only: exact matches a whole recorded common name; contains matches every recorded common name containing the text, such as grouper in Nassau grouper. Ignores case and surrounding whitespace; names accept only exact; blank means exact.',
      ),
    fuzzy: z
      .boolean()
      .default(false)
      .describe('Explicit fuzzy scientific-name matching; unavailable for vernacular.'),
    matchAuthority: z
      .boolean()
      .optional()
      .describe(
        'Fuzzy scientific names only. Require WoRMS to match supplied authorship; incomplete or differing authorship may miss. Default false when fuzzy; omit in other modes.',
      ),
    marineOnly: z
      .boolean()
      .default(true)
      .describe(
        'Filter scientific names to taxa WoRMS flags marine or brackish; false also admits freshwater-only and terrestrial taxa. Vernacular cannot filter and rejects false.',
      ),
    extantOnly: z
      .boolean()
      .default(true)
      .describe(
        'Filter scientific names to extant taxa; vernacular cannot filter and rejects false.',
      ),
    offset: offsetSchema.describe(
      'Vernacular only: one-based upstream starting record, advancing by 50; default 1. Scientific names accept only 1.',
    ),
  }),
  output: z.object({
    nextInputOffset: z
      .number()
      .int()
      .nullable()
      .describe('Next original names position; resubmit unchanged names and options.'),
    nextMatchOffset: z
      .number()
      .int()
      .nullable()
      .describe('Next match position at nextInputOffset; null when names consumed.'),
    deferredCount: z.number().int().describe('Original input positions not fully consumed.'),
    resultOffset: localPageFields.resultOffset.optional(),
    returnedCount: localPageFields.returnedCount.optional(),
    totalCount: localPageFields.totalCount.optional(),
    nextResultOffset: localPageFields.nextResultOffset.optional(),
    mode: z.enum(['exact', 'fuzzy', 'vernacular']).describe('Matching mode.'),
    results: z
      .array(
        z
          .object({
            inputIndex: z.number().int().describe('Original zero-based input position.'),
            matchOffset: z
              .number()
              .int()
              .describe('Starting match position in the original group.'),
            partialGroup: z
              .boolean()
              .describe('This page does not contain the entire fetched group.'),
            input: z.string().describe('Submitted name.'),
            matches: z.array(matchSchema).describe('All returned matches in source order.'),
            guidance: z.string().nullable().describe('Recovery guidance for a miss.'),
          })
          .describe('Positional name result.'),
      )
      .describe('One result per processed input.'),
    page: pageSchema.optional().describe('Vernacular page only.'),
    attribution: attributionSchema,
  }),
  enrichment: {
    notice: z
      .string()
      .optional()
      .describe(
        'Empty vernacular-page, punctuation-retry matched vernacular, 50-match completeness, past-end offset, and limit-clamp guidance.',
      ),
    echo: z
      .object({
        marineOnly: z
          .boolean()
          .nullable()
          .describe('Effective marine filter, null when unsupported.'),
        extantOnly: z
          .boolean()
          .nullable()
          .describe('Effective extant filter, null when unsupported.'),
        fuzzy: z.boolean().describe('Effective fuzzy mode.'),
        offset: z.number().optional().describe('Vernacular offset.'),
        vernacularMatch: z
          .enum(['exact', 'contains'])
          .optional()
          .describe('Effective vernacular match mode.'),
        matchAuthority: z
          .boolean()
          .optional()
          .describe('Effective authority matching in fuzzy mode only.'),
      })
      .describe('Effective matching options.'),
  },
  enrichmentTrailer: codecTrailer('notice', 'echo'),
  errors: [
    {
      reason: 'upstream_rejected',
      code: JsonRpcErrorCode.ValidationError,
      when: 'HTTP 400/422 rejected the inputs.',
      recovery: 'Correct the submitted names or vernacular, then retry the same tool.',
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
      recovery: 'Retry the same tool later; WoRMS returned a response this server cannot read.',
      retryable: false,
      thrownBy: 'service',
    },
    {
      reason: 'response_too_large',
      code: JsonRpcErrorCode.ServiceUnavailable,
      when: 'Upstream response exceeds 8 MiB.',
      recovery:
        'If several names were submitted, submit fewer per call; for one name or a vernacular, submit a more specific one, or use exact matching if fuzzy: true or vernacularMatch: "contains" was set. For an exact scientific-name retry, omit fuzzy and matchAuthority.',
      retryable: false,
      thrownBy: 'service',
    },
    {
      reason: 'invalid_selector',
      code: JsonRpcErrorCode.ValidationError,
      when: 'Both or neither selector was supplied, a scientific name normalizes to empty, or vernacular contains "%", "/", or "\\" or normalizes to empty, ".", or "..".',
      recovery:
        'Call worms_resolve_taxon with either names or vernacular, never both. Vernacular cannot contain "%", "/", or "\\" (for "/", search the name on one side of it) and cannot normalize to empty, ".", or ".."; scientific names cannot normalize to empty.',
    },
    {
      reason: 'unsupported_mode_options',
      code: JsonRpcErrorCode.ValidationError,
      when: 'Options cannot apply to the selected matching mode.',
      recovery:
        'Use matchAuthority only with names and fuzzy: true. For common names, use vernacular, vernacularMatch, offset, and resultOffset.',
    },
  ],
  async handler(input, ctx) {
    if (Boolean(input.names) === Boolean(input.vernacular)) throw ctx.fail('invalid_selector');
    let preparedVernacular: string | undefined;
    if (input.vernacular !== undefined) {
      const prepared = prepareVernacular(input.vernacular);
      if (!prepared.ok) throw ctx.fail('invalid_selector', prepared.message);
      preparedVernacular = prepared.value;
    }
    if (input.names !== undefined) {
      for (const name of input.names) {
        const prepared = prepareScientificName(name, input.fuzzy);
        if (!prepared.ok) throw ctx.fail('invalid_selector', prepared.message);
      }
    }
    if (
      (input.matchAuthority !== undefined && !input.fuzzy) ||
      (input.names && (input.offset !== 1 || input.vernacularMatch !== 'exact')) ||
      (input.vernacular && (input.fuzzy || !input.marineOnly || !input.extantOnly))
    )
      throw ctx.fail('unsupported_mode_options');
    using scope = new WormsScope(ctx);
    const service = getWormsService();
    const { limit, clampNotice } = resolveLimit(input.limit, 25, 1000);
    if (input.vernacular !== undefined && preparedVernacular !== undefined) {
      const vernacular = input.vernacular;
      const contains = input.vernacularMatch === 'contains';
      let matches = await service.vernacularSearch(
        preparedVernacular,
        contains,
        input.offset,
        scope,
      );
      let matchedQuery: string | undefined;
      if (matches.length === 0 && input.offset === 1) {
        const retryQuery = vernacularRetryQuery(preparedVernacular);
        if (retryQuery !== undefined) {
          matches = await service.vernacularSearch(retryQuery, contains, input.offset, scope);
          if (matches.length > 0) matchedQuery = retryQuery;
        }
      }
      const broader =
        input.offset > 1 ? 'a broader vernacular or offset: 1' : 'a broader vernacular';
      const notice = [
        matchedQuery !== undefined
          ? `Matched vernacular ${JSON.stringify(matchedQuery)} after punctuation normalization; use ${JSON.stringify(matchedQuery)} when requesting further pages (offset > 1).`
          : undefined,
        matches.length === 0
          ? contains
            ? `Call worms_resolve_taxon with ${broader}.`
            : `Call worms_resolve_taxon with vernacularMatch: "contains" to match part of a recorded common name, or with ${broader}.`
          : input.resultOffset >= matches.length
            ? pastEndNotice('resultOffset', matches.length)
            : undefined,
        clampNotice,
      ]
        .filter(Boolean)
        .join(' ');
      const enrichment = {
        ...(notice ? { notice } : {}),
        echo: {
          marineOnly: null,
          extantOnly: null,
          fuzzy: false,
          offset: input.offset,
          vernacularMatch: input.vernacularMatch,
        },
      };
      ctx.enrich(enrichment);
      scope.check();
      return localSlice(matches, input.resultOffset, limit, (segment, pagination) => ({
        mode: 'vernacular' as const,
        results: [
          {
            input: vernacular,
            inputIndex: 0,
            matchOffset: input.resultOffset,
            partialGroup: segment.length !== matches.length,
            matches: segment,
            guidance: null,
          },
        ],
        ...pagination,
        nextInputOffset: null,
        nextMatchOffset: null,
        deferredCount: 0,
        page: segmentPage(
          page(input.offset, matches.length),
          segment.length,
          pagination.nextResultOffset === null,
        ),
        attribution: attribution(),
      }));
    }
    const names = input.names ?? [];
    const batchSize = Math.min(50, limit + (input.matchOffset > 0 ? 1 : 0));
    const processed = names.slice(input.inputOffset, input.inputOffset + batchSize);
    const options = {
      fuzzy: input.fuzzy,
      marineOnly: input.marineOnly,
      extantOnly: input.extantOnly,
      matchAuthority: input.matchAuthority ?? false,
    };
    const groups = processed.length ? await service.names(processed, options, scope) : [];
    const results = processed.map((name, index) => {
      const matches = groups[index] ?? [];
      const guidance = matches.length
        ? null
        : [
            input.fuzzy
              ? 'Check spelling and call worms_resolve_taxon with corrected names.'
              : 'Call worms_resolve_taxon with the same names and fuzzy: true.',
            ...(options.matchAuthority
              ? [
                  'Call worms_resolve_taxon with matchAuthority: false to relax authorship matching.',
                ]
              : []),
            ...(input.marineOnly
              ? ['Call worms_resolve_taxon with marineOnly: false to include non-marine taxa.']
              : []),
            ...(input.extantOnly
              ? ['Call worms_resolve_taxon with extantOnly: false to include extinct taxa.']
              : []),
          ].join(' ');
      return { input: name, inputIndex: input.inputOffset + index, matches, guidance };
    });
    const echo = {
      marineOnly: input.marineOnly,
      extantOnly: input.extantOnly,
      fuzzy: input.fuzzy,
      ...(input.fuzzy ? { matchAuthority: options.matchAuthority } : {}),
    };
    scope.check();
    const units = results.flatMap<{
      group: (typeof results)[number];
      match: z.infer<typeof matchSchema> | null;
      matchIndex: number;
    }>((group) => {
      const start = group.inputIndex === input.inputOffset ? input.matchOffset : 0;
      if (!group.matches.length) return [{ group, match: null, matchIndex: 0 }];
      return group.matches
        .slice(start)
        .map((match, index) => ({ group, match, matchIndex: start + index }));
    });
    const selected = units.slice(0, limit);
    const emitted: {
      input: string;
      inputIndex: number;
      matches: z.infer<typeof matchSchema>[];
      guidance: string | null;
      matchOffset: number;
      partialGroup: boolean;
    }[] = [];
    for (const unit of selected) {
      const previous = emitted.at(-1);
      const entry =
        previous?.inputIndex === unit.group.inputIndex
          ? previous
          : { ...unit.group, matches: [], matchOffset: unit.matchIndex, partialGroup: false };
      if (entry !== previous) emitted.push(entry);
      if (unit.match) entry.matches.push(unit.match);
      entry.partialGroup =
        entry.matchOffset > 0 || entry.matches.length < unit.group.matches.length;
    }
    const last = selected.at(-1);
    const moreMatches = last !== undefined && last.matchIndex + 1 < last.group.matches.length;
    const next = last
      ? moreMatches
        ? last.group.inputIndex
        : last.group.inputIndex + 1
      : Math.min(names.length, input.inputOffset + 1);
    const full = emitted
      .map((row) => row.inputIndex)
      .filter((inputIndex) => groups[inputIndex - input.inputOffset]?.length === 50);
    const firstMatches = results[0]?.matches.length ?? 0;
    const pastEnd =
      input.inputOffset >= names.length
        ? pastEndNotice('inputOffset', names.length)
        : units.length === 0 && firstMatches > 0
          ? pastEndNotice('matchOffset', firstMatches)
          : undefined;
    const notice = [
      full.length ? fiftyMatchNotice(full, input.fuzzy) : undefined,
      pastEnd,
      clampNotice,
    ]
      .filter(Boolean)
      .join(' ');
    ctx.enrich({ echo, ...(notice ? { notice } : {}) });
    return {
      mode: input.fuzzy ? ('fuzzy' as const) : ('exact' as const),
      results: emitted,
      nextInputOffset: next < names.length ? next : null,
      nextMatchOffset: next < names.length ? (moreMatches && last ? last.matchIndex + 1 : 0) : null,
      deferredCount: Math.max(0, names.length - next),
      attribution: attribution(),
    };
  },
  format: formatData,
});

/**
 * Completeness notice naming each returned 50-match group by its numeric inputIndex only, with the
 * change that narrows it: a fuller name, or exact matching after a fuzzy call.
 */
function fiftyMatchNotice(indices: number[], fuzzy: boolean) {
  const one = indices.length === 1;
  const groups = one
    ? `The scientific-name group at inputIndex ${indices[0]} returned 50 matches;`
    : `The scientific-name groups at inputIndex ${indices.join(', ')} returned 50 matches each;`;
  const names = one ? 'a fuller name for that group' : 'fuller names for those groups';
  const change = fuzzy ? `fuzzy: false and omit matchAuthority, or retry with ${names}` : names;
  return `${groups} completeness is unknown. Call worms_resolve_taxon with ${change}, such as genus plus species epithet.`;
}
