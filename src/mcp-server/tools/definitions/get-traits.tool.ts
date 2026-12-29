/**
 * @fileoverview Retrieve sparse trait evidence with complete tree topology, optionally narrowed to
 * one measurement type with its subtrees and ancestors.
 * @module mcp-server/tools/definitions/get-traits.tool
 */
import { tool, z } from '@cyanheads/mcp-ts-core';
import { JsonRpcErrorCode } from '@cyanheads/mcp-ts-core/errors';
import {
  aphiaIdInputSchema,
  aphiaIdSchema,
  attribution,
  attributionSchema,
  codecTrailer,
  formatData,
  getWormsService,
  limitSchema,
  localOffsetSchema,
  localPageFields,
  localSlice,
  missingTaxonNotice,
  normalizeAphiaId,
  optionalEvidenceTextSchema,
  pastEndNotice,
  resolveLimit,
  statusErrorSchema,
  statusNotice,
  traitReferenceSchema,
  traitSchema,
  WormsScope,
} from '../../../services/worms/index.js';

type Trait = z.infer<typeof traitSchema>;
/**
 * Nodes whose measurementType equals `type` case-insensitively, each with its whole subtree and its
 * ancestor chain, once each in preorder. Preorder puts a parent before its children, so one forward
 * pass marks subtrees; an ancestor walk stops at the first node already kept.
 */
function selectType(tree: Trait[], type: string, scope: WormsScope): Trait[] {
  const wanted = type.trim().toLowerCase();
  const inMatch = new Uint8Array(tree.length);
  const kept = new Uint8Array(tree.length);
  for (const [index, node] of tree.entries()) {
    if (!(index % 256)) scope.check();
    const matched = node.measurementType?.toLowerCase() === wanted;
    if (!matched && (node.parentIndex === null || !inMatch[node.parentIndex])) continue;
    inMatch[index] = 1;
    kept[index] = 1;
    if (matched)
      for (let at = node.parentIndex; at !== null && !kept[at]; at = tree[at]?.parentIndex ?? null)
        kept[at] = 1;
  }
  return tree.filter((_, index) => kept[index]);
}

type TraitReference = z.infer<typeof traitReferenceSchema>;

/**
 * Deduplicate non-empty citations by type-preserving sourceId on one returned page.
 * A key lifts into references[] (in first-use order) only when every node carrying that key on
 * this page has the same non-empty string reference; null/omitted sourceId, empty/null/omitted
 * reference, or any disagreement keeps every affected node's reference inline.
 */
function liftPageReferences(segment: Trait[]): { references: TraitReference[]; traits: Trait[] } {
  type Candidate =
    { status: 'consistent'; sourceId: number | string; reference: string } | { status: 'conflict' };
  const candidates = new Map<string, Candidate>();

  for (const node of segment) {
    const id = node.sourceId;
    if (id == null) continue;
    const key = `${typeof id}:${id}`;
    const ref = node.reference;
    const validRef = typeof ref === 'string' && ref.length > 0 ? ref : undefined;
    const existing = candidates.get(key);
    if (existing === undefined) {
      candidates.set(
        key,
        validRef !== undefined
          ? { status: 'consistent', sourceId: id, reference: validRef }
          : { status: 'conflict' },
      );
    } else if (existing.status === 'consistent' && existing.reference !== validRef) {
      candidates.set(key, { status: 'conflict' });
    }
  }

  const references: TraitReference[] = [];
  for (const entry of candidates.values()) {
    if (entry.status === 'consistent') {
      references.push({ sourceId: entry.sourceId, reference: entry.reference });
    }
  }

  if (references.length === 0) {
    return { references, traits: segment };
  }

  const traits = segment.map((node) => {
    const id = node.sourceId;
    if (id == null) return node;
    if (candidates.get(`${typeof id}:${id}`)?.status !== 'consistent') return node;
    const { reference: _lifted, ...rest } = node;
    return rest;
  });

  return { references, traits };
}

export const getTraitsTool = tool('worms_get_traits', {
  description:
    'Retrieve recorded attributes for an AphiaID or canonical WoRMS LSID, including inherited attributes by default, paged by limit (default 25, cap 1000). Resume nextResultOffset as resultOffset with unchanged selectors and options. Whole rows retain original preorder nodeIndex and parentIndex across pages; parents may be on earlier pages. measurementType keeps each matching node with its subtree and ancestors, indices unchanged; totalCount counts that set and unfilteredCount the whole tree. Values, references, and inheritance markers remain unchanged; consistent non-empty citations are lifted once per page into references[] (retaining sourceId on each node, while sourceless, empty, or conflicting citations stay inline). On an accepted taxon WoRMS also returns attributes recorded on its synonyms whatever includeInherited is set to, marked by inheritedFrom. A notice names the linked accepted ID, distinguishing an accepted alternative representation from its preferred ID. Missing traits do not prove biological absence; IUCN list membership is not a threat category. For the Red List category WoRMS records, call worms_get_traits with measurementType: "IUCN Red List Category", quote it with its Year Assessed (and Criteria when present) since the IUCN may have reassessed the species since, and treat an empty result as WoRMS recording no category rather than proving the species is unassessed.',
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: true },
  input: z.object({
    resultOffset: localOffsetSchema,
    limit: limitSchema
      .default(25)
      .describe(
        'Maximum filtered trait nodes to return on this page; default 25, cap 1000. Values above 1000 are clamped.',
      ),
    aphiaId: aphiaIdInputSchema,
    includeInherited: z
      .boolean()
      .default(true)
      .describe('Include attributes inherited from higher taxa; default true.'),
    measurementType: optionalEvidenceTextSchema.describe(
      'Case-insensitive whole-value measurement type, ignoring surrounding whitespace, e.g. Body size; blank means no filter. Names come from worms_list_reference with topic: trait_types.',
    ),
  }),
  output: z.object({
    ...localPageFields,
    aphiaId: aphiaIdSchema,
    found: z
      .boolean()
      .nullable()
      .describe('Whether WoRMS has the submitted taxon record; null when the status read failed.'),
    unfilteredCount: z
      .number()
      .int()
      .describe('Nodes in the complete tree before the measurementType filter.'),
    references: z
      .array(traitReferenceSchema)
      .describe(
        'Unique citations lifted once per page in first-use order; empty when no trait node qualifies.',
      ),
    traits: z
      .array(traitSchema)
      .describe('This preorder page; indices refer to the complete original tree.'),
    statusError: statusErrorSchema,
    attribution: attributionSchema,
  }),
  enrichment: {
    echo: z
      .object({
        includeInherited: z.boolean().describe('Effective inheritance option.'),
        measurementType: z
          .string()
          .optional()
          .describe('Effective measurementType filter with its original value.'),
      })
      .describe('Effective options.'),
    notice: z
      .string()
      .optional()
      .describe(
        'Linked accepted/preferred-AphiaID, absent-attribute, past-end offset, and limit-clamp guidance.',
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
    const { record, statusError } = await service.status(input.aphiaId, scope);
    const found = statusError ? null : record !== null;
    const tree =
      found === false ? [] : await service.traits(input.aphiaId, input.includeInherited, scope);
    const traits =
      input.measurementType === undefined ? tree : selectType(tree, input.measurementType, scope);
    const statusFragment = statusNotice(
      input.aphiaId,
      record,
      (valid) =>
        `Call worms_get_traits with aphiaId: ${valid} for the accepted taxon's attributes.`,
    );
    let emptyNotice: string | undefined;
    if (found === false) {
      emptyNotice = missingTaxonNotice(input.aphiaId);
    } else if (tree.length === 0) {
      emptyNotice = input.includeInherited
        ? 'No attributes were returned with inheritance enabled; call worms_list_reference with topic: trait_types to inspect definitions.'
        : 'Call worms_get_traits with includeInherited: true to include higher-rank attributes; call worms_list_reference with topic: trait_types to inspect definitions.';
    } else if (traits.length === 0) {
      emptyNotice =
        'No attribute matched measurementType; call worms_get_traits without measurementType to list every recorded attribute, or worms_list_reference with topic: trait_types to inspect type names.';
    }
    const { limit, clampNotice } = resolveLimit(input.limit, 25, 1000);
    const notice = [
      statusFragment,
      emptyNotice,
      traits.length > 0 && input.resultOffset >= traits.length
        ? pastEndNotice('resultOffset', traits.length)
        : undefined,
      clampNotice,
    ]
      .filter(Boolean)
      .join(' ');
    const enrichment = {
      echo: {
        includeInherited: input.includeInherited,
        ...(input.measurementType !== undefined ? { measurementType: input.measurementType } : {}),
      },
      ...(notice ? { notice } : {}),
    };
    ctx.enrich(enrichment);
    scope.check();
    return localSlice(traits, input.resultOffset, limit, (segment, pagination) => {
      const { references, traits: pageTraits } = liftPageReferences(segment);
      return {
        aphiaId: input.aphiaId,
        found,
        unfilteredCount: tree.length,
        references,
        traits: pageTraits,
        ...(statusError ? { statusError } : {}),
        attribution: attribution(),
        ...pagination,
      };
    });
  },
  format: formatData,
});
