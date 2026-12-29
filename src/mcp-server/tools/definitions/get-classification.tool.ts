/**
 * @fileoverview Retrieve full root-to-tip classification and optional children.
 * @module mcp-server/tools/definitions/get-classification.tool
 */
import { tool, z } from '@cyanheads/mcp-ts-core';
import { JsonRpcErrorCode } from '@cyanheads/mcp-ts-core/errors';
import {
  aphiaIdInputSchema,
  aphiaIdSchema,
  attribution,
  attributionSchema,
  childSchema,
  codecTrailer,
  formatData,
  getWormsService,
  itemErrorSchema,
  limitSchema,
  localOffsetSchema,
  localPageFields,
  localSlice,
  normalizeAphiaId,
  offsetSchema,
  optionalTextSchema,
  page,
  pageSchema,
  pastEndNotice,
  rankNodeSchema,
  resolveLimit,
  resolveTaxonRank,
  segmentPage,
  statusErrorSchema,
  statusNotice,
  WormsScope,
} from '../../../services/worms/index.js';

const outputSchema = z.object({
  ...localPageFields,
  aphiaId: aphiaIdSchema,
  found: z.boolean().describe('Whether classification exists.'),
  ranks: z.array(rankNodeSchema).describe('This page of the root-to-tip lineage.'),
  children: z
    .array(childSchema)
    .optional()
    .describe(
      'One page of direct children, or descendants at descendantRank, when requested and retrieved.',
    ),
  filteredOutChildrenCount: z
    .number()
    .int()
    .nonnegative()
    .optional()
    .describe(
      'Rows removed locally by marineOnly or extantOnly from the fetched descendant page; present whenever descendantRank succeeds, including 0.',
    ),
  page: pageSchema.optional().describe('Children or descendant pagination only.'),
  childrenError: itemErrorSchema
    .optional()
    .describe('Optional children or descendant retrieval failure.'),
  statusError: statusErrorSchema,
  guidance: z.string().nullable().describe('Next step for absent classification.'),
  attribution: attributionSchema,
});
export const getClassificationTool = tool('worms_get_classification', {
  description:
    'Retrieve root-to-tip classification and optional direct children, or descendants at a chosen descendantRank (such as Species or Genus), for an AphiaID or canonical WoRMS LSID. resultOffset and limit (default 25, cap 1000) page lineage followed by fetched children; consume nextResultOffset with unchanged options and upstream offset before advancing page.nextOffset and resetting resultOffset to zero. Missing ranks remain unknown; descendantRank, offset, and filters are inactive without includeChildren (unknown descendantRank names are still rejected). With descendantRank, rows include every taxonomic status (follow validAphiaId for accepted names), marineOnly and extantOnly filter each fetched page locally with the removed count reported in filteredOutChildrenCount, and page continuation follows the raw fetched count so a filtered page can be short or empty while page.nextOffset stays set. A full fetched 50-row page has uncertain continuation and can lead to an empty page. The submitted ID keeps its own recorded lineage; a notice names its linked accepted ID, distinguishing an accepted alternative representation from its preferred ID.',
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: true },
  input: z.object({
    resultOffset: localOffsetSchema.describe(
      'Zero-based position in lineage followed by fetched children or descendants; keep upstream offset unchanged until nextResultOffset is null.',
    ),
    limit: limitSchema
      .default(25)
      .describe(
        'Maximum combined lineage ranks and fetched children or descendants to return on this page; default 25, cap 1000. Values above 1000 are clamped.',
      ),
    aphiaId: aphiaIdInputSchema,
    includeChildren: z
      .boolean()
      .default(false)
      .describe(
        'Also fetch one page of direct children, or descendants at descendantRank when supplied.',
      ),
    descendantRank: optionalTextSchema.describe(
      'Optional taxonomic rank name (e.g. Species, Genus, Phylum (Division)) to list descendants at that rank in place of direct children when includeChildren is true; case-insensitive, blanks omitted. Valid names come from worms_list_reference with topic: ranks. Inactive without includeChildren, though unknown names are rejected.',
    ),
    offset: offsetSchema,
    marineOnly: z
      .boolean()
      .default(true)
      .describe(
        'Marine or brackish children or descendants only; inactive without includeChildren.',
      ),
    extantOnly: z
      .boolean()
      .default(true)
      .describe('Extant children or descendants only; inactive without includeChildren.'),
  }),
  output: outputSchema,
  enrichment: {
    notice: z
      .string()
      .optional()
      .describe(
        'Linked accepted/preferred-AphiaID, empty-children-page, past-end offset, and limit-clamp guidance.',
      ),
    echo: z
      .object({
        includeChildren: z.boolean().describe('Whether children or descendants requested.'),
        marineOnly: z.boolean().describe('Child or descendant marine filter.'),
        extantOnly: z.boolean().describe('Child or descendant extant filter.'),
        offset: z.number().describe('Child or descendant starting offset.'),
        descendantRank: z
          .string()
          .optional()
          .describe(
            'Canonical descendant rank name; present only when includeChildren is true and descendantRank is set.',
          ),
      })
      .describe('Effective options; child-only options inactive when includeChildren is false.'),
  },
  enrichmentTrailer: codecTrailer('notice', 'echo'),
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
    {
      reason: 'invalid_rank',
      code: JsonRpcErrorCode.ValidationError,
      when: 'descendantRank does not match any taxonomic rank name in WoRMS.',
      recovery:
        'Call worms_list_reference with topic: ranks to inspect valid rank names, then retry worms_get_classification with a supported descendantRank.',
      retryable: false,
    },
  ],
  async handler(raw, ctx) {
    const resolvedRank =
      raw.descendantRank === undefined ? undefined : resolveTaxonRank(raw.descendantRank);
    if (raw.descendantRank !== undefined && resolvedRank === undefined) {
      throw ctx.fail('invalid_rank', `Unrecognized descendantRank "${raw.descendantRank}".`);
    }
    const input = { ...raw, aphiaId: normalizeAphiaId(raw.aphiaId) };
    using scope = new WormsScope(ctx);
    const service = getWormsService();
    const { record, statusError } = await service.status(input.aphiaId, scope);
    const ranks = await service.classification(input.aphiaId, scope);
    const result: Omit<z.infer<typeof outputSchema>, keyof typeof localPageFields> = {
      aphiaId: input.aphiaId,
      found: ranks !== null,
      ranks: ranks ?? [],
      ...(statusError ? { statusError } : {}),
      guidance:
        ranks === null
          ? 'Call worms_resolve_taxon with a scientific name to find an AphiaID.'
          : null,
      attribution: attribution(),
    };
    let fetchedChildrenCount: number | undefined;
    if (ranks !== null && input.includeChildren) {
      try {
        if (resolvedRank) {
          const rawDescendants = await service.descendants(
            resolvedRank.id,
            input.aphiaId,
            input.offset,
            scope,
          );
          fetchedChildrenCount = rawDescendants.length;
          const kept = rawDescendants.filter(
            (row) =>
              (!input.marineOnly || row.isMarine === true || row.isBrackish === true) &&
              (!input.extantOnly || row.isExtinct !== true),
          );
          result.children = kept.map((row) => childSchema.parse(row));
          result.filteredOutChildrenCount = fetchedChildrenCount - kept.length;
        } else {
          const children = await service.children(
            input.aphiaId,
            input.offset,
            input.marineOnly,
            input.extantOnly,
            scope,
          );
          fetchedChildrenCount = children.length;
          result.children = children;
        }
        result.page = page(input.offset, fetchedChildrenCount);
      } catch (error) {
        result.childrenError = scope.optionalError(error);
      }
    }
    const broader =
      result.children?.length === 0
        ? [
            ...(input.marineOnly ? ['marineOnly: false'] : []),
            ...(input.extantOnly ? ['extantOnly: false'] : []),
          ]
        : [];
    const { limit, clampNotice } = resolveLimit(input.limit, 25, 1000);
    const sequence = [
      ...result.ranks.map((row) => ({ kind: 'rank' as const, row })),
      ...(result.children ?? []).map((row) => ({ kind: 'child' as const, row })),
    ];
    const localConsumed = input.resultOffset + limit >= sequence.length;
    let emptyChildrenNotice: string | undefined;
    if (broader.length > 0) {
      if (!resolvedRank) {
        emptyChildrenNotice = `To broaden the children search, call worms_get_classification with ${broader.join(' or ')}.`;
      } else if (fetchedChildrenCount !== undefined && fetchedChildrenCount > 0) {
        const continuation =
          result.page?.nextOffset != null
            ? localConsumed
              ? ', or continue with page.nextOffset to inspect the next fetched page'
              : `, or consume nextResultOffset first before advancing to offset: ${result.page.nextOffset} with resultOffset: 0 to inspect the next fetched page`
            : '';
        emptyChildrenNotice = `All ${fetchedChildrenCount} fetched descendants on this page were filtered out; call worms_get_classification with ${broader.join(' or ')} to include them${continuation}.`;
      }
    }
    const notice = [
      statusNotice(
        input.aphiaId,
        record,
        (valid) =>
          `This is the lineage WoRMS records for AphiaID ${input.aphiaId}; call worms_get_classification with aphiaId: ${valid} for the accepted lineage.`,
      ),
      emptyChildrenNotice,
      fetchedChildrenCount === 0 && input.offset > 1
        ? 'Call worms_get_classification with offset: 1 to return to the first children page.'
        : undefined,
      sequence.length > 0 && input.resultOffset >= sequence.length
        ? pastEndNotice('resultOffset', sequence.length)
        : undefined,
      clampNotice,
    ]
      .filter(Boolean)
      .join(' ');
    const enrichment = {
      echo: {
        includeChildren: input.includeChildren,
        marineOnly: input.marineOnly,
        extantOnly: input.extantOnly,
        offset: input.offset,
        ...(input.includeChildren && resolvedRank
          ? { descendantRank: resolvedRank.canonicalName }
          : {}),
      },
      ...(notice ? { notice } : {}),
    };
    ctx.enrich(enrichment);
    scope.check();
    return localSlice(sequence, input.resultOffset, limit, (segment, pagination) => {
      const children = segment.filter((entry) => entry.kind === 'child').map((entry) => entry.row);
      return {
        ...result,
        ...pagination,
        ranks: segment.filter((entry) => entry.kind === 'rank').map((entry) => entry.row),
        ...(result.children !== undefined ? { children } : {}),
        ...(result.page
          ? {
              page: segmentPage(result.page, children.length, pagination.nextResultOffset === null),
            }
          : {}),
      };
    });
  },
  format: formatData,
});
