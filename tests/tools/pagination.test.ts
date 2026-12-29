/**
 * @fileoverview Caller-set limit pagination, cap clamping, past-end notices, and real WoRMS fixtures.
 * @module tests/tools/pagination.test
 */
import { readFileSync } from 'node:fs';
import { z } from '@cyanheads/mcp-ts-core';
import { runToolContract } from '@cyanheads/mcp-ts-core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { crosswalkIdTool } from '@/mcp-server/tools/definitions/crosswalk-id.tool.js';
import { getClassificationTool } from '@/mcp-server/tools/definitions/get-classification.tool.js';
import { getDistributionsTool } from '@/mcp-server/tools/definitions/get-distributions.tool.js';
import { getSynonymsTool } from '@/mcp-server/tools/definitions/get-synonyms.tool.js';
import { getTaxonTool } from '@/mcp-server/tools/definitions/get-taxon.tool.js';
import { getTraitsTool } from '@/mcp-server/tools/definitions/get-traits.tool.js';
import { listReferenceTool } from '@/mcp-server/tools/definitions/list-reference.tool.js';
import { resolveTaxonTool } from '@/mcp-server/tools/definitions/resolve-taxon.tool.js';
import {
  contentText,
  expectParity,
  fakeFetch,
  offline,
  record,
  settle,
  setupWorms,
  withStatus,
} from '../helpers/worms.js';

function loadFixture<T>(name: string): T {
  return JSON.parse(readFileSync(new URL(`../fixtures/${name}`, import.meta.url), 'utf8')) as T;
}

const removedBudgetKeys = [
  'byteBudget',
  'budgetLimited',
  'oversizedItem',
  'requiredBytes',
] as const;

beforeEach(setupWorms);
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('preserved pagination invariants (characterization)', () => {
  it('makes zero upstream requests when inputOffset is past the end on batch tools', async () => {
    offline();
    const taxon = await settle(
      runToolContract(getTaxonTool, { aphiaIds: [126436, 107381], inputOffset: 2 }),
    );
    expectParity(taxon);
    expect(taxon.structuredContent).toMatchObject({
      results: [],
      nextInputOffset: null,
      deferredCount: 0,
    });
    const resolved = await settle(
      runToolContract(resolveTaxonTool, { names: ['Gadus morhua'], inputOffset: 5 }),
    );
    expectParity(resolved);
    expect(resolved.structuredContent).toMatchObject({
      results: [],
      nextInputOffset: null,
      nextMatchOffset: null,
      deferredCount: 0,
    });
  });

  it('keeps reverse worms_crosswalk_id unaffected by resultOffset', async () => {
    const network = fakeFetch(() =>
      Response.json(record(126436, { scientificname: 'Gadus morhua' })),
    );
    const result = await settle(
      runToolContract(crosswalkIdTool, { externalId: '164712', type: 'tsn', resultOffset: 10 }),
    );
    expectParity(result);
    expect(result.structuredContent).toMatchObject({
      direction: 'reverse',
      found: true,
      aphiaId: 126436,
      returnedCount: 1,
      totalCount: 1,
      nextResultOffset: null,
    });
    expect(result.structuredContent).not.toHaveProperty('notice');
    expect(network.calls).toHaveLength(1);
  });

  it('keeps existing empty-result notices instead of pointing to offset 0 when total is zero', async () => {
    fakeFetch(
      withStatus(record(1, { status: 'accepted' }), () => new Response(null, { status: 204 })),
    );
    const dist = await settle(
      runToolContract(getDistributionsTool, { aphiaId: 1, resultOffset: 5 }),
    );
    expectParity(dist);
    expect(dist.structuredContent).toMatchObject({
      distributions: [],
      totalCount: 0,
      notice: expect.stringContaining('includeSynonyms: true'),
    });
    expect(contentText(dist)).not.toContain('resultOffset: 0');

    const traits = await settle(runToolContract(getTraitsTool, { aphiaId: 1, resultOffset: 5 }));
    expectParity(traits);
    expect(traits.structuredContent).toMatchObject({
      traits: [],
      totalCount: 0,
      notice: expect.stringContaining('inheritance enabled'),
    });
    expect(contentText(traits)).not.toContain('resultOffset: 0');

    const ranks = await settle(
      runToolContract(listReferenceTool, { topic: 'ranks', resultOffset: 5 }),
    );
    expectParity(ranks);
    expect(ranks.structuredContent).toMatchObject({
      entries: [],
      totalCount: 0,
      notice: expect.stringContaining('worms_list_reference'),
    });
    expect(contentText(ranks)).not.toContain('resultOffset: 0');
  });
});

describe('limit-based pagination (#36)', () => {
  const allTools = [
    { tool: listReferenceTool, base: { topic: 'external_id_types' } },
    { tool: resolveTaxonTool, base: { names: ['Gadus morhua'] } },
    { tool: getTaxonTool, base: { aphiaIds: [126436] } },
    { tool: getClassificationTool, base: { aphiaId: 126436 } },
    { tool: getSynonymsTool, base: { aphiaId: 126436 } },
    { tool: getDistributionsTool, base: { aphiaId: 126436 } },
    { tool: getTraitsTool, base: { aphiaId: 126436 } },
    { tool: crosswalkIdTool, base: { aphiaId: 126436, type: 'tsn' } },
  ] as const;

  it('declares limit with no schema default on worms_get_taxon and default 25 on the other seven tools', () => {
    for (const { tool } of allTools) {
      const inputJson = z.toJSONSchema(tool.input, { io: 'input' }) as {
        properties?: Record<string, Record<string, unknown>>;
      };
      const limitProp = inputJson.properties?.limit;
      expect(limitProp, `${tool.name} inputSchema.properties.limit`).toBeDefined();
      expect(limitProp?.type).toBe('integer');
      expect(limitProp?.maximum).toBe(Number.MAX_SAFE_INTEGER);
      if (tool === getTaxonTool) {
        expect(limitProp).not.toHaveProperty('default');
      } else {
        expect(limitProp?.default).toBe(25);
      }

      const outputJson = z.toJSONSchema(tool.output, { io: 'output' }) as {
        properties?: Record<string, unknown>;
      };
      for (const removed of removedBudgetKeys) {
        expect(
          outputJson.properties,
          `${tool.name} output must omit ${removed}`,
        ).not.toHaveProperty(removed);
      }
    }
  });

  it.each(
    allTools.flatMap(({ tool, base }) =>
      [0, -1, 1.5, Number.MAX_SAFE_INTEGER + 1].map((limit) => ({
        name: tool.name,
        tool,
        base,
        limit,
      })),
    ),
  )(
    '$name rejects invalid limit $limit with InvalidParams before fetching',
    async ({ tool, base, limit }) => {
      offline();
      const result = await settle(
        runToolContract(tool as typeof listReferenceTool, { ...base, limit } as never),
      );
      expect(result.isError).toBe(true);
      expect(result.structuredContent).toMatchObject({ error: { code: -32602 } });
      expect(contentText(result)).toContain('limit');
    },
  );

  it('pages real 107381 distributions fixture: default 25, all 180 and all 78 Alien in 1 call, and past-end notice', async () => {
    const fixture = loadFixture<Record<string, unknown>[]>(
      'AphiaDistributionsByAphiaID_107381.json',
    );
    expect(fixture).toHaveLength(180);
    const network = fakeFetch(
      withStatus(record(107381, { status: 'accepted', valid_AphiaID: 107381 }), () =>
        Response.json(fixture),
      ),
    );

    const def = await settle(runToolContract(getDistributionsTool, { aphiaId: 107381 }));
    expectParity(def);
    expect(def.structuredContent).toMatchObject({
      returnedCount: 25,
      totalCount: 180,
      unfilteredCount: 180,
      filteredCount: 180,
      nextResultOffset: 25,
    });
    for (const removed of removedBudgetKeys) {
      expect(def.structuredContent).not.toHaveProperty(removed);
      expect(contentText(def)).not.toContain(removed);
    }

    const beforeAll = network.calls.length;
    const all = await settle(
      runToolContract(getDistributionsTool, { aphiaId: 107381, limit: 200 }),
    );
    expectParity(all);
    expect(network.calls.length - beforeAll).toBe(2);
    expect(all.structuredContent).toMatchObject({
      returnedCount: 180,
      totalCount: 180,
      nextResultOffset: null,
    });
    expect((all.structuredContent as { distributions: unknown[] }).distributions).toHaveLength(180);

    const beforeAlien = network.calls.length;
    const alien = await settle(
      runToolContract(getDistributionsTool, {
        aphiaId: 107381,
        establishmentMeans: 'Alien',
        limit: 100,
      }),
    );
    expectParity(alien);
    expect(network.calls.length - beforeAlien).toBe(2);
    expect(alien.structuredContent).toMatchObject({
      unfilteredCount: 180,
      filteredCount: 78,
      totalCount: 78,
      returnedCount: 78,
      nextResultOffset: null,
    });
    expect(alien.structuredContent).not.toHaveProperty('notice');

    const past = await settle(
      runToolContract(getDistributionsTool, { aphiaId: 107381, resultOffset: 500 }),
    );
    expectParity(past);
    expect(past.structuredContent).toMatchObject({
      distributions: [],
      resultOffset: 500,
      returnedCount: 0,
      totalCount: 180,
      nextResultOffset: null,
      notice: expect.stringMatching(/180.*resultOffset: 0/),
    });
  });

  it('pages real 217 ranks and 112 trait_types fixtures in 1 call with limit, and pages static statuses at default 25', async () => {
    const ranksFixture = loadFixture<Record<string, unknown>[]>('AphiaTaxonRanksByID_-1.json');
    const keysFixture = loadFixture<Record<string, unknown>[]>('AphiaAttributeKeysByID_0.json');
    const network = fakeFetch((url) =>
      url.pathname === '/rest/AphiaTaxonRanksByID/-1'
        ? Response.json(ranksFixture)
        : Response.json(keysFixture),
    );

    const ranksDef = await settle(runToolContract(listReferenceTool, { topic: 'ranks' }));
    expectParity(ranksDef);
    expect(ranksDef.structuredContent).toMatchObject({
      returnedCount: 25,
      totalCount: 217,
      nextResultOffset: 25,
    });

    const ranksAll = await settle(
      runToolContract(listReferenceTool, { topic: 'ranks', limit: 300 }),
    );
    expectParity(ranksAll);
    expect(ranksAll.structuredContent).toMatchObject({
      returnedCount: 217,
      totalCount: 217,
      nextResultOffset: null,
    });
    expect(ranksAll.structuredContent).not.toHaveProperty('notice');

    const keysAll = await settle(
      runToolContract(listReferenceTool, { topic: 'trait_types', limit: 150 }),
    );
    expectParity(keysAll);
    expect(keysAll.structuredContent).toMatchObject({
      returnedCount: 112,
      totalCount: 112,
      nextResultOffset: null,
    });
    expect(network.calls).toHaveLength(3);

    const statusesDef = await settle(runToolContract(listReferenceTool, { topic: 'statuses' }));
    expectParity(statusesDef);
    expect(statusesDef.structuredContent).toMatchObject({
      returnedCount: 25,
      totalCount: 28,
      nextResultOffset: 25,
    });
    const statusesPage2 = await settle(
      runToolContract(listReferenceTool, { topic: 'statuses', resultOffset: 25 }),
    );
    expectParity(statusesPage2);
    expect(statusesPage2.structuredContent).toMatchObject({
      returnedCount: 3,
      totalCount: 28,
      nextResultOffset: null,
    });
    const statusesAll = await settle(
      runToolContract(listReferenceTool, { topic: 'statuses', limit: 50 }),
    );
    expectParity(statusesAll);
    expect(statusesAll.structuredContent).toMatchObject({
      returnedCount: 28,
      totalCount: 28,
      nextResultOffset: null,
    });
    const statusesPast = await settle(
      runToolContract(listReferenceTool, { topic: 'statuses', resultOffset: 28 }),
    );
    expectParity(statusesPast);
    expect(statusesPast.structuredContent).toMatchObject({
      entries: [],
      returnedCount: 0,
      totalCount: 28,
      nextResultOffset: null,
      notice: expect.stringMatching(/28.*resultOffset: 0/),
    });
  });

  it('pages real 126436 traits fixture and preserves tree topology across limit slices', async () => {
    const traitsFixture = loadFixture<Record<string, unknown>[]>(
      'AphiaAttributesByAphiaID_126436.json',
    );
    fakeFetch(
      withStatus(record(126436, { status: 'accepted', valid_AphiaID: 126436 }), () =>
        Response.json(traitsFixture),
      ),
    );

    const def = await settle(runToolContract(getTraitsTool, { aphiaId: 126436 }));
    expectParity(def);
    expect(def.structuredContent).toMatchObject({
      unfilteredCount: 73,
      totalCount: 73,
      returnedCount: 25,
      nextResultOffset: 25,
    });

    const all = await settle(runToolContract(getTraitsTool, { aphiaId: 126436, limit: 100 }));
    expectParity(all);
    expect(all.structuredContent).toMatchObject({
      unfilteredCount: 73,
      totalCount: 73,
      returnedCount: 73,
      nextResultOffset: null,
    });
    const nodes = (
      all.structuredContent as {
        traits: { nodeIndex: number; parentIndex: number | null; depth: number }[];
      }
    ).traits;
    expect(nodes.some((n) => n.depth >= 2 && n.parentIndex !== null)).toBe(true);

    const past = await settle(
      runToolContract(getTraitsTool, { aphiaId: 126436, resultOffset: 73 }),
    );
    expectParity(past);
    expect(past.structuredContent).toMatchObject({
      traits: [],
      returnedCount: 0,
      totalCount: 73,
      nextResultOffset: null,
      notice: expect.stringMatching(/73.*resultOffset: 0/),
    });
  });

  it('pages real 12-record worms_get_taxon fixture at default 10, cap 50, and clamps over-cap records', async () => {
    const recordsFixture = loadFixture<{ AphiaID: number }[]>('AphiaRecordsByAphiaIDs_12.json');
    const ids = recordsFixture.map((row) => row.AphiaID);
    const byId = new Map(recordsFixture.map((row) => [row.AphiaID, row]));
    const network = fakeFetch((url) =>
      Response.json(
        url.searchParams.getAll('aphiaids[]').map((id) => byId.get(Number(id)) ?? null),
      ),
    );

    const def = await settle(runToolContract(getTaxonTool, { aphiaIds: ids }));
    expectParity(def);
    expect(def.structuredContent).toMatchObject({
      nextInputOffset: 10,
      deferredCount: 2,
      nextVernacularOffset: null,
      nextSourceOffset: null,
    });
    expect((def.structuredContent as { results: unknown[] }).results).toHaveLength(10);
    expect(def.structuredContent).not.toHaveProperty('notice');
    expect(network.calls[0]?.searchParams.getAll('aphiaids[]')).toHaveLength(10);

    const all = await settle(runToolContract(getTaxonTool, { aphiaIds: ids, limit: 50 }));
    expectParity(all);
    expect(all.structuredContent).toMatchObject({
      nextInputOffset: null,
      deferredCount: 0,
    });
    expect((all.structuredContent as { results: unknown[] }).results).toHaveLength(12);
    expect(all.structuredContent).not.toHaveProperty('notice');

    const clamped = await settle(
      runToolContract(getTaxonTool, { aphiaIds: ids.slice(0, 2), limit: 100 }),
    );
    expectParity(clamped);
    expect(clamped.structuredContent).toMatchObject({
      nextInputOffset: null,
      deferredCount: 0,
      notice: expect.stringMatching(/100.*50/),
    });
    expect((clamped.structuredContent as { results: unknown[] }).results).toHaveLength(2);
  });

  it('keys worms_get_taxon cap (1000) on requested enrichment mode even when record is missing or optional read fails', async () => {
    for (const mode of ['includeSources', 'includeVernaculars'] as const) {
      fakeFetch(() => Response.json([null]));
      const missing = await settle(
        runToolContract(getTaxonTool, { aphiaIds: [999999999], [mode]: true, limit: 200 }),
      );
      expectParity(missing);
      expect(missing.structuredContent).toMatchObject({
        results: [{ found: false, record: null }],
      });
      expect(missing.structuredContent).not.toHaveProperty('notice');

      fakeFetch((url) =>
        url.pathname === '/rest/AphiaRecordsByAphiaIDs'
          ? Response.json([record(1)])
          : new Response(null, { status: 403 }),
      );
      const failed = await settle(
        runToolContract(getTaxonTool, { aphiaIds: [1], [mode]: true, limit: 200 }),
      );
      expectParity(failed);
      expect(failed.structuredContent).toMatchObject({
        results: [{ found: true, record: { aphiaId: 1 } }],
      });
      expect(failed.structuredContent).not.toHaveProperty('notice');
    }
  });

  it('clamps worms_get_taxon nested vernaculars and sources at 1000 while keeping primary record intact, and emits past-end notices', async () => {
    const manyVernaculars = Array.from({ length: 1050 }, (_, i) => ({ vernacular: `Name ${i}` }));
    fakeFetch((url) =>
      Response.json(
        url.pathname === '/rest/AphiaRecordsByAphiaIDs' ? [record(1)] : manyVernaculars,
      ),
    );

    const exactCap = await settle(
      runToolContract(getTaxonTool, { aphiaIds: [1], includeVernaculars: true, limit: 1000 }),
    );
    expectParity(exactCap);
    expect(exactCap.structuredContent).toMatchObject({
      results: [{ record: { aphiaId: 1 } }],
      nextInputOffset: 0,
      deferredCount: 1,
      nextVernacularOffset: 1000,
    });
    expect(
      (exactCap.structuredContent as { results: { vernaculars: unknown[] }[] }).results[0]
        ?.vernaculars,
    ).toHaveLength(1000);
    expect(exactCap.structuredContent).not.toHaveProperty('notice');

    const overCap = await settle(
      runToolContract(getTaxonTool, { aphiaIds: [1], includeVernaculars: true, limit: 1500 }),
    );
    expectParity(overCap);
    expect(overCap.structuredContent).toMatchObject({
      nextVernacularOffset: 1000,
      notice: expect.stringMatching(/1500.*1000/),
    });
    expect(
      (overCap.structuredContent as { results: { vernaculars: unknown[] }[] }).results[0]
        ?.vernaculars,
    ).toHaveLength(1000);

    const pastVern = await settle(
      runToolContract(getTaxonTool, {
        aphiaIds: [1],
        includeVernaculars: true,
        vernacularOffset: 1050,
      }),
    );
    expectParity(pastVern);
    expect(pastVern.structuredContent).toMatchObject({
      results: [{ record: { aphiaId: 1 }, vernaculars: [] }],
      nextVernacularOffset: null,
      nextInputOffset: null,
      deferredCount: 0,
      notice: expect.stringMatching(/1050.*vernacularOffset: 0/),
    });

    // Empty vernacular list (204) must NOT emit past-end notice
    fakeFetch((url) =>
      url.pathname === '/rest/AphiaRecordsByAphiaIDs'
        ? Response.json([record(1)])
        : new Response(null, { status: 204 }),
    );
    const emptyVern = await settle(
      runToolContract(getTaxonTool, {
        aphiaIds: [1],
        includeVernaculars: true,
        vernacularOffset: 5,
      }),
    );
    expectParity(emptyVern);
    expect(emptyVern.structuredContent).not.toHaveProperty('notice');

    // Past-end inputOffset on worms_get_taxon: 0 upstream requests + past-end notice
    offline();
    const pastInput = await settle(
      runToolContract(getTaxonTool, { aphiaIds: [1, 2, 3], inputOffset: 3 }),
    );
    expectParity(pastInput);
    expect(pastInput.structuredContent).toMatchObject({
      results: [],
      nextInputOffset: null,
      deferredCount: 0,
      notice: expect.stringMatching(/3.*inputOffset: 0/),
    });
  });

  it('enforces worms_get_synonyms cap 50, clamping, and past-end resultOffset notice', async () => {
    const fifty = Array.from({ length: 50 }, (_, i) => record(i + 10));
    fakeFetch((url) =>
      url.pathname.startsWith('/rest/AphiaRecordByAphiaID/')
        ? Response.json(record(1, { status: 'accepted' }))
        : Response.json(fifty),
    );

    const def = await settle(runToolContract(getSynonymsTool, { aphiaId: 1 }));
    expectParity(def);
    expect(def.structuredContent).toMatchObject({
      returnedCount: 25,
      totalCount: 50,
      nextResultOffset: 25,
      page: { offset: 1, returnedCount: 25, hasMore: null, nextOffset: 1 },
    });

    const atCap = await settle(runToolContract(getSynonymsTool, { aphiaId: 1, limit: 50 }));
    expectParity(atCap);
    expect(atCap.structuredContent).toMatchObject({
      returnedCount: 50,
      totalCount: 50,
      nextResultOffset: null,
      page: { offset: 1, returnedCount: 50, hasMore: null, nextOffset: 51 },
    });
    expect(atCap.structuredContent).not.toHaveProperty('notice');

    const overCap = await settle(runToolContract(getSynonymsTool, { aphiaId: 1, limit: 51 }));
    expectParity(overCap);
    expect(overCap.structuredContent).toMatchObject({
      returnedCount: 50,
      totalCount: 50,
      nextResultOffset: null,
      notice: expect.stringMatching(/51.*50/),
    });

    const past = await settle(runToolContract(getSynonymsTool, { aphiaId: 1, resultOffset: 50 }));
    expectParity(past);
    expect(past.structuredContent).toMatchObject({
      synonyms: [],
      returnedCount: 0,
      totalCount: 50,
      nextResultOffset: null,
      notice: expect.stringMatching(/50.*resultOffset: 0/),
    });
  });

  it('enforces worms_get_classification combined ranks+children paging, cap 1000, and past-end notice', async () => {
    let deep: unknown = null;
    for (let i = 1050; i > 0; i--) deep = { AphiaID: i, scientificname: `R${i}`, child: deep };
    fakeFetch(withStatus(record(1050, { status: 'accepted' }), () => Response.json(deep)));

    const atCap = await settle(
      runToolContract(getClassificationTool, { aphiaId: 1050, limit: 1000 }),
    );
    expectParity(atCap);
    expect(atCap.structuredContent).toMatchObject({
      returnedCount: 1000,
      totalCount: 1050,
      nextResultOffset: 1000,
    });
    expect(atCap.structuredContent).not.toHaveProperty('notice');

    const overCap = await settle(
      runToolContract(getClassificationTool, { aphiaId: 1050, limit: 1200 }),
    );
    expectParity(overCap);
    expect(overCap.structuredContent).toMatchObject({
      returnedCount: 1000,
      totalCount: 1050,
      nextResultOffset: 1000,
      notice: expect.stringMatching(/1200.*1000/),
    });

    // Combined 10 ranks + 30 children = 40 items: default limit 25 returns 10 ranks + 15 children
    let lineage: unknown = null;
    for (let i = 10; i > 0; i--) lineage = { AphiaID: i, child: lineage };
    fakeFetch(
      withStatus(record(10, { status: 'accepted' }), (url) =>
        url.pathname.includes('AphiaClassification')
          ? Response.json(lineage)
          : Response.json(Array.from({ length: 30 }, (_, i) => record(100 + i))),
      ),
    );
    const combinedDef = await settle(
      runToolContract(getClassificationTool, { aphiaId: 10, includeChildren: true }),
    );
    expectParity(combinedDef);
    expect(combinedDef.structuredContent).toMatchObject({
      returnedCount: 25,
      totalCount: 40,
      nextResultOffset: 25,
      page: { offset: 1, returnedCount: 15, hasMore: false, nextOffset: 1 },
    });
    expect(
      (combinedDef.structuredContent as { ranks: unknown[]; children: unknown[] }).ranks,
    ).toHaveLength(10);
    expect(
      (combinedDef.structuredContent as { ranks: unknown[]; children: unknown[] }).children,
    ).toHaveLength(15);

    const combinedAll = await settle(
      runToolContract(getClassificationTool, { aphiaId: 10, includeChildren: true, limit: 50 }),
    );
    expectParity(combinedAll);
    expect(combinedAll.structuredContent).toMatchObject({
      returnedCount: 40,
      totalCount: 40,
      nextResultOffset: null,
      page: { offset: 1, returnedCount: 30, hasMore: false, nextOffset: null },
    });

    const past = await settle(
      runToolContract(getClassificationTool, {
        aphiaId: 10,
        includeChildren: true,
        resultOffset: 40,
      }),
    );
    expectParity(past);
    expect(past.structuredContent).toMatchObject({
      ranks: [],
      children: [],
      returnedCount: 0,
      totalCount: 40,
      notice: expect.stringMatching(/40.*resultOffset: 0/),
    });
  });

  it('enforces worms_crosswalk_id forward cap 1000 and keeps limit/resultOffset inactive in reverse mode', async () => {
    const manyIds = Array.from({ length: 1050 }, (_, i) => `id-${i}`);
    fakeFetch(withStatus(record(1, { status: 'accepted' }), () => Response.json(manyIds)));

    const overCap = await settle(
      runToolContract(crosswalkIdTool, { aphiaId: 1, type: 'tsn', limit: 1500 }),
    );
    expectParity(overCap);
    expect(overCap.structuredContent).toMatchObject({
      returnedCount: 1000,
      totalCount: 1050,
      nextResultOffset: 1000,
      notice: expect.stringMatching(/1500.*1000/),
    });

    const past = await settle(
      runToolContract(crosswalkIdTool, { aphiaId: 1, type: 'tsn', resultOffset: 1050 }),
    );
    expectParity(past);
    expect(past.structuredContent).toMatchObject({
      ids: { tsn: [] },
      returnedCount: 0,
      totalCount: 1050,
      nextResultOffset: null,
      notice: expect.stringMatching(/1050.*resultOffset: 0/),
    });

    // Reverse mode: over-cap limit + past-end resultOffset emit NO clamp notice and NO past-end notice
    fakeFetch(() => Response.json(record(126436)));
    const reverse = await settle(
      runToolContract(crosswalkIdTool, {
        externalId: '164712',
        type: 'tsn',
        limit: 5000,
        resultOffset: 99,
      }),
    );
    expectParity(reverse);
    expect(reverse.structuredContent).toMatchObject({
      direction: 'reverse',
      found: true,
      aphiaId: 126436,
      returnedCount: 1,
      totalCount: 1,
      nextResultOffset: null,
    });
    expect(reverse.structuredContent).not.toHaveProperty('notice');
  });

  it('enforces worms_resolve_taxon cap 1000, miss-as-1 counting, and scientific/vernacular past-end notices', async () => {
    // 21 names x 50 matches = 1050 units -> cap 1000 returns first 20 names (1000 units)
    const twentyOne = Array.from({ length: 21 }, (_, i) => `Genus${i}`);
    fakeFetch((url) =>
      Response.json(
        url.searchParams
          .getAll('scientificnames[]')
          .map((_, idx) => Array.from({ length: 50 }, (_, m) => record(idx * 100 + m + 1))),
      ),
    );
    const overCap = await settle(
      runToolContract(resolveTaxonTool, { names: twentyOne, limit: 1500 }),
    );
    expectParity(overCap);
    expect(overCap.structuredContent).toMatchObject({
      nextInputOffset: 20,
      nextMatchOffset: 0,
      deferredCount: 1,
      notice: expect.stringMatching(/1500.*1000/),
    });
    expect(
      (overCap.structuredContent as { results: { matches: unknown[] }[] }).results.reduce(
        (sum, r) => sum + r.matches.length,
        0,
      ),
    ).toBe(1000);

    // Exhausted matchOffset on final/single group emits past-end notice naming total and matchOffset: 0
    fakeFetch(() => Response.json([Array.from({ length: 50 }, (_, i) => record(i + 1))]));
    const pastMatch = await settle(
      runToolContract(resolveTaxonTool, { names: ['Genus0'], matchOffset: 50 }),
    );
    expectParity(pastMatch);
    expect(pastMatch.structuredContent).toMatchObject({
      results: [],
      nextInputOffset: null,
      nextMatchOffset: null,
      deferredCount: 0,
      notice: expect.stringMatching(/50.*matchOffset: 0/),
    });

    // Exhausted matchOffset with subsequent names remaining skips into next name with NO past-end notice
    fakeFetch(() =>
      Response.json([Array.from({ length: 50 }, (_, i) => record(i + 1)), [record(999)]]),
    );
    const skipped = await settle(
      runToolContract(resolveTaxonTool, { names: ['Genus0', 'Next'], matchOffset: 50 }),
    );
    expectParity(skipped);
    expect(skipped.structuredContent).toMatchObject({
      results: [{ inputIndex: 1, matches: [{ aphiaId: 999 }] }],
      nextInputOffset: null,
      nextMatchOffset: null,
      deferredCount: 0,
    });
    expect(skipped.structuredContent).not.toHaveProperty('notice');

    // Past-end inputOffset: 0 requests + notice naming total and inputOffset: 0
    offline();
    const pastInput = await settle(
      runToolContract(resolveTaxonTool, { names: ['A', 'B'], inputOffset: 2 }),
    );
    expectParity(pastInput);
    expect(pastInput.structuredContent).toMatchObject({
      results: [],
      nextInputOffset: null,
      nextMatchOffset: null,
      deferredCount: 0,
      notice: expect.stringMatching(/2.*inputOffset: 0/),
    });

    // Vernacular: over-cap clamp + past-end resultOffset notice
    fakeFetch(() => Response.json(Array.from({ length: 40 }, (_, i) => record(i + 1))));
    const vernOver = await settle(
      runToolContract(resolveTaxonTool, { vernacular: 'cod', limit: 1001 }),
    );
    expectParity(vernOver);
    expect(vernOver.structuredContent).toMatchObject({
      returnedCount: 40,
      totalCount: 40,
      nextResultOffset: null,
      notice: expect.stringMatching(/1001.*1000/),
    });
    const vernPast = await settle(
      runToolContract(resolveTaxonTool, { vernacular: 'cod', resultOffset: 40 }),
    );
    expectParity(vernPast);
    expect(vernPast.structuredContent).toMatchObject({
      results: [{ matches: [] }],
      returnedCount: 0,
      totalCount: 40,
      nextResultOffset: null,
      notice: expect.stringMatching(/40.*resultOffset: 0/),
    });
  });

  it('clamps worms_get_distributions, worms_get_traits, and worms_list_reference at 1000', async () => {
    const manyDist = Array.from({ length: 1050 }, (_, i) => ({ locality: `L${i}` }));
    fakeFetch(withStatus(record(1, { status: 'accepted' }), () => Response.json(manyDist)));
    const distCap = await settle(
      runToolContract(getDistributionsTool, { aphiaId: 1, limit: 1001 }),
    );
    expectParity(distCap);
    expect(distCap.structuredContent).toMatchObject({
      returnedCount: 1000,
      totalCount: 1050,
      nextResultOffset: 1000,
      notice: expect.stringMatching(/1001.*1000/),
    });

    const manyTraits = Array.from({ length: 1050 }, (_, i) => ({ measurementType: `T${i}` }));
    fakeFetch(withStatus(record(1, { status: 'accepted' }), () => Response.json(manyTraits)));
    const traitsCap = await settle(runToolContract(getTraitsTool, { aphiaId: 1, limit: 1001 }));
    expectParity(traitsCap);
    expect(traitsCap.structuredContent).toMatchObject({
      returnedCount: 1000,
      totalCount: 1050,
      nextResultOffset: 1000,
      notice: expect.stringMatching(/1001.*1000/),
    });

    const manyRanks = Array.from({ length: 1050 }, (_, i) => ({
      taxonRankID: i,
      taxonRank: `R${i}`,
    }));
    fakeFetch(() => Response.json(manyRanks));
    const ranksCap = await settle(
      runToolContract(listReferenceTool, { topic: 'ranks', limit: 1001 }),
    );
    expectParity(ranksCap);
    expect(ranksCap.structuredContent).toMatchObject({
      returnedCount: 1000,
      totalCount: 1050,
      nextResultOffset: 1000,
      notice: expect.stringMatching(/1001.*1000/),
    });
  });

  it('fetches 113-row includeSynonyms distribution window in 1 call with limit and composes status, past-end, and clamp notices', async () => {
    const makeRows = (count: number) =>
      Array.from({ length: count }, (_, i) => ({ locality: `Loc ${i}` }));
    const network = fakeFetch((url) => {
      if (url.pathname === '/rest/AphiaRecordByAphiaID/140656')
        return Response.json(
          record(140656, { status: 'superseded combination', valid_AphiaID: 836033 }),
        );
      if (url.pathname === '/rest/AphiaSynonymsByAphiaID/836033')
        return Response.json([record(1545899), record(140656), record(605705)]);
      if (url.pathname === '/rest/AphiaDistributionsByAphiaID/836033')
        return Response.json(makeRows(8));
      if (url.pathname === '/rest/AphiaDistributionsByAphiaID/140656')
        return Response.json(makeRows(104));
      if (url.pathname === '/rest/AphiaDistributionsByAphiaID/605705')
        return Response.json(makeRows(1));
      return new Response(null, { status: 204 });
    });

    const singleCall = await settle(
      runToolContract(getDistributionsTool, {
        aphiaId: 140656,
        includeSynonyms: true,
        limit: 200,
      }),
    );
    expectParity(singleCall);
    expect(network.calls).toHaveLength(6);
    expect(singleCall.structuredContent).toMatchObject({
      unfilteredCount: 113,
      filteredCount: 113,
      totalCount: 113,
      returnedCount: 113,
      nextResultOffset: null,
      notice: expect.stringContaining('accepted AphiaID 836033'),
    });

    const composed = await settle(
      runToolContract(getDistributionsTool, {
        aphiaId: 140656,
        includeSynonyms: true,
        resultOffset: 200,
        limit: 1500,
      }),
    );
    expectParity(composed);
    const composedNotice = (composed.structuredContent as { notice?: string }).notice ?? '';
    expect(composedNotice).toContain('accepted AphiaID 836033');
    expect(composedNotice).toMatch(/113.*resultOffset: 0/);
    expect(composedNotice).toMatch(/1500.*1000/);
  });

  it('counts scientific misses as 1 unit, enforces worms_get_taxon cap 50 boundary, and keeps empty sets free of past-end notices', async () => {
    // 30 scientific misses -> default limit 25 returns 25 (fetches 25), limit 30 returns all 30
    const thirtyNames = Array.from({ length: 30 }, (_, i) => `Miss${i}`);
    const network = fakeFetch((url) =>
      Response.json(url.searchParams.getAll('scientificnames[]').map(() => [])),
    );
    const missDef = await settle(runToolContract(resolveTaxonTool, { names: thirtyNames }));
    expectParity(missDef);
    expect(network.calls[0]?.searchParams.getAll('scientificnames[]')).toHaveLength(25);
    expect(missDef.structuredContent).toMatchObject({
      nextInputOffset: 25,
      nextMatchOffset: 0,
      deferredCount: 5,
    });
    expect((missDef.structuredContent as { results: unknown[] }).results).toHaveLength(25);

    const missAll = await settle(
      runToolContract(resolveTaxonTool, { names: thirtyNames, limit: 30 }),
    );
    expectParity(missAll);
    expect(missAll.structuredContent).toMatchObject({
      nextInputOffset: null,
      nextMatchOffset: null,
      deferredCount: 0,
    });
    expect((missAll.structuredContent as { results: unknown[] }).results).toHaveLength(30);

    // worms_get_taxon records exact cap 50 vs 51 on 60 IDs
    const sixtyIds = Array.from({ length: 60 }, (_, i) => i + 1);
    fakeFetch((url) =>
      Response.json(url.searchParams.getAll('aphiaids[]').map((id) => record(Number(id)))),
    );
    const at50 = await settle(runToolContract(getTaxonTool, { aphiaIds: sixtyIds, limit: 50 }));
    expectParity(at50);
    expect(at50.structuredContent).toMatchObject({ nextInputOffset: 50, deferredCount: 10 });
    expect((at50.structuredContent as { results: unknown[] }).results).toHaveLength(50);
    expect(at50.structuredContent).not.toHaveProperty('notice');

    const over50 = await settle(runToolContract(getTaxonTool, { aphiaIds: sixtyIds, limit: 51 }));
    expectParity(over50);
    expect(over50.structuredContent).toMatchObject({
      nextInputOffset: 50,
      deferredCount: 10,
      notice: expect.stringMatching(/51.*50/),
    });
    expect((over50.structuredContent as { results: unknown[] }).results).toHaveLength(50);

    // worms_get_taxon sources cap 1000 vs 1001 + filtered past-end sourceOffset
    const manySources = Array.from({ length: 1050 }, (_, i) => ({
      source_id: i + 1,
      use: i % 2 === 0 ? 'original description' : 'additional source',
    }));
    fakeFetch((url) =>
      Response.json(url.pathname === '/rest/AphiaRecordsByAphiaIDs' ? [record(1)] : manySources),
    );
    const srcCap = await settle(
      runToolContract(getTaxonTool, { aphiaIds: [1], includeSources: true, limit: 1000 }),
    );
    expectParity(srcCap);
    expect(srcCap.structuredContent).toMatchObject({
      nextSourceOffset: 1000,
      nextInputOffset: 0,
    });
    expect(srcCap.structuredContent).not.toHaveProperty('notice');

    const srcOver = await settle(
      runToolContract(getTaxonTool, { aphiaIds: [1], includeSources: true, limit: 1001 }),
    );
    expectParity(srcOver);
    expect(srcOver.structuredContent).toMatchObject({
      nextSourceOffset: 1000,
      notice: expect.stringMatching(/1001.*1000/),
    });

    const srcFilteredPast = await settle(
      runToolContract(getTaxonTool, {
        aphiaIds: [1],
        includeSources: true,
        sourceUse: 'original description',
        sourceOffset: 525,
      }),
    );
    expectParity(srcFilteredPast);
    expect(srcFilteredPast.structuredContent).toMatchObject({
      results: [{ sourceTotalCount: 525, unfilteredSourceCount: 1050, sources: [] }],
      nextSourceOffset: null,
      nextInputOffset: null,
      notice: expect.stringMatching(/525.*sourceOffset: 0/),
    });

    // Empty sets (total === 0) on classification, synonyms, crosswalk, and vernacular resolve keep NO past-end notice
    fakeFetch(() => new Response(null, { status: 204 }));
    const emptyClass = await settle(
      runToolContract(getClassificationTool, { aphiaId: 999, resultOffset: 5 }),
    );
    expectParity(emptyClass);
    expect(contentText(emptyClass)).not.toContain('resultOffset: 0');

    const emptyVern = await settle(
      runToolContract(resolveTaxonTool, { vernacular: 'nonexistent', resultOffset: 5 }),
    );
    expectParity(emptyVern);
    expect(emptyVern.structuredContent).toMatchObject({
      notice: expect.stringContaining('vernacularMatch: "contains"'),
    });
    expect(contentText(emptyVern)).not.toContain('resultOffset: 0');

    fakeFetch(
      withStatus(record(1, { status: 'accepted' }), () => new Response(null, { status: 204 })),
    );
    const emptySyn = await settle(
      runToolContract(getSynonymsTool, { aphiaId: 1, offset: 51, resultOffset: 5 }),
    );
    expectParity(emptySyn);
    expect(emptySyn.structuredContent).toMatchObject({
      notice: expect.stringContaining('offset: 1'),
    });
    expect(contentText(emptySyn)).not.toContain('resultOffset: 0');

    const emptyCross = await settle(
      runToolContract(crosswalkIdTool, { aphiaId: 1, type: 'tsn', resultOffset: 5 }),
    );
    expectParity(emptyCross);
    expect(emptyCross.structuredContent).not.toHaveProperty('notice');
  });
});
