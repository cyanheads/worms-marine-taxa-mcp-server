/**
 * @fileoverview Comprehensive descendantRank coverage (#39) and server instructions Red List route (#40).
 * @module tests/tools/descendant-rank.test
 */
import { readFileSync } from 'node:fs';
import { runToolContract } from '@cyanheads/mcp-ts-core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getClassificationTool } from '@/mcp-server/tools/definitions/get-classification.tool.js';
import { TAXON_RANKS } from '@/services/worms/index.js';
import {
  declared,
  expectParity,
  fakeFetch,
  hang,
  record,
  settle,
  setupWorms,
  withStatus,
} from '../helpers/worms.js';

function loadFixture<T>(name: string): T {
  return JSON.parse(readFileSync(new URL(`../fixtures/${name}`, import.meta.url), 'utf8')) as T;
}

type RawAphia = Record<string, unknown> & {
  AphiaID: number;
  isMarine?: number | null;
  isBrackish?: number | null;
  isExtinct?: number | null;
};

const portunidaeLineage = {
  AphiaID: 2,
  rank: 'Kingdom',
  scientificname: 'Animalia',
  child: {
    AphiaID: 106763,
    rank: 'Family',
    scientificname: 'Portunidae',
  },
};

const portunidaeGenera = loadFixture<RawAphia[]>(
  'AphiaRecordsByTaxonRankID_180_belongsTo_106763_offset_1.json',
);
const portunidaeSpeciesPage1 = loadFixture<RawAphia[]>(
  'AphiaRecordsByTaxonRankID_220_belongsTo_106763_offset_1.json',
);
const portunidaeSpeciesPage2 = loadFixture<RawAphia[]>(
  'AphiaRecordsByTaxonRankID_220_belongsTo_106763_offset_51.json',
);
const lupaSpecies = loadFixture<RawAphia[]>(
  'AphiaRecordsByTaxonRankID_220_belongsTo_205755_offset_1.json',
);

beforeEach(setupWorms);
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('worms_get_classification descendantRank (#39)', () => {
  it('accepts all 30 canonical rank names (including whitespace/case variants) and treats blanks as omitted', async () => {
    for (const rank of TAXON_RANKS) {
      const spaced = `  ${rank.canonicalName.toLowerCase().replace(' ', '  \u00a0')}  `;
      const network = fakeFetch(
        withStatus(record(106763, { status: 'accepted', valid_AphiaID: 106763 }), (url) => {
          if (url.pathname === '/rest/AphiaClassificationByAphiaID/106763') {
            return Response.json(portunidaeLineage);
          }
          expect(url.pathname).toBe(`/rest/AphiaRecordsByTaxonRankID/${rank.id}`);
          expect(url.searchParams.get('belongsTo')).toBe('106763');
          expect(url.searchParams.get('offset')).toBe('1');
          return new Response(null, { status: 204 });
        }),
      );
      const result = await settle(
        runToolContract(getClassificationTool, {
          aphiaId: 106763,
          includeChildren: true,
          descendantRank: spaced,
        }),
      );
      expectParity(result);
      expect(network.calls).toHaveLength(3);
      expect(result.structuredContent).toMatchObject({
        children: [],
        filteredOutChildrenCount: 0,
        page: { offset: 1, pageSize: 50, returnedCount: 0, hasMore: false, nextOffset: null },
        echo: {
          includeChildren: true,
          marineOnly: true,
          extantOnly: true,
          offset: 1,
          descendantRank: rank.canonicalName,
        },
      });
    }

    for (const blank of ['', '   ', '\t\u00a0']) {
      const network = fakeFetch(
        withStatus(record(106763, { status: 'accepted', valid_AphiaID: 106763 }), (url) => {
          if (url.pathname === '/rest/AphiaClassificationByAphiaID/106763') {
            return Response.json(portunidaeLineage);
          }
          expect(url.pathname).toBe('/rest/AphiaChildrenByAphiaID/106763');
          return Response.json([record(205755, { scientificname: 'Lupa' })]);
        }),
      );
      const result = await settle(
        runToolContract(getClassificationTool, {
          aphiaId: 106763,
          includeChildren: true,
          descendantRank: blank,
        }),
      );
      expectParity(result);
      expect(network.calls).toHaveLength(3);
      expect(result.structuredContent).not.toHaveProperty('filteredOutChildrenCount');
      expect(
        (result.structuredContent as { echo: Record<string, unknown> }).echo,
      ).not.toHaveProperty('descendantRank');
    }
  });

  it('keeps valid descendantRank inactive and un-echoed when includeChildren is false (2 requests)', async () => {
    const network = fakeFetch(
      withStatus(record(106763, { status: 'accepted', valid_AphiaID: 106763 }), (url) => {
        expect(url.pathname).toBe('/rest/AphiaClassificationByAphiaID/106763');
        return Response.json(portunidaeLineage);
      }),
    );
    const result = await settle(
      runToolContract(getClassificationTool, {
        aphiaId: 106763,
        includeChildren: false,
        descendantRank: 'Species',
      }),
    );
    expectParity(result);
    expect(network.calls).toHaveLength(2);
    expect(result.structuredContent).not.toHaveProperty('children');
    expect(result.structuredContent).not.toHaveProperty('filteredOutChildrenCount');
    expect(result.structuredContent).not.toHaveProperty('page');
    expect((result.structuredContent as { echo: Record<string, unknown> }).echo).toStrictEqual({
      includeChildren: false,
      marineOnly: true,
      extantOnly: true,
      offset: 1,
    });
  });

  it.each([
    { marineOnly: true, extantOnly: true, kept: 34, filteredOut: 16 },
    { marineOnly: true, extantOnly: false, kept: 44, filteredOut: 6 },
    { marineOnly: false, extantOnly: true, kept: 40, filteredOut: 10 },
    { marineOnly: false, extantOnly: false, kept: 50, filteredOut: 0 },
  ])(
    'applies exact local filter predicates on live Portunidae genera fixture for %j',
    async ({ marineOnly, extantOnly, kept, filteredOut }) => {
      const network = fakeFetch(
        withStatus(record(106763, { status: 'accepted', valid_AphiaID: 106763 }), (url) => {
          if (url.pathname === '/rest/AphiaClassificationByAphiaID/106763') {
            return Response.json(portunidaeLineage);
          }
          expect(url.pathname).toBe('/rest/AphiaRecordsByTaxonRankID/180');
          expect(url.searchParams.toString()).toBe('belongsTo=106763&offset=1');
          return Response.json(portunidaeGenera);
        }),
      );
      const result = await settle(
        runToolContract(getClassificationTool, {
          aphiaId: 106763,
          includeChildren: true,
          descendantRank: 'genus',
          marineOnly,
          extantOnly,
          limit: 100,
        }),
      );
      expectParity(result);
      expect(network.calls).toHaveLength(3);
      const data = result.structuredContent as {
        children: { aphiaId: number }[];
        filteredOutChildrenCount: number;
        page: {
          offset: number;
          pageSize: number;
          returnedCount: number;
          hasMore: null | false;
          nextOffset: number | null;
        };
      };
      expect(data.children).toHaveLength(kept);
      expect(data.filteredOutChildrenCount).toBe(filteredOut);
      expect(data.page).toStrictEqual({
        offset: 1,
        pageSize: 50,
        returnedCount: kept,
        hasMore: null,
        nextOffset: 51,
      });

      const expectedIds = portunidaeGenera
        .filter(
          (row) =>
            (!marineOnly || row.isMarine === 1 || row.isBrackish === 1) &&
            (!extantOnly || row.isExtinct !== 1),
        )
        .map((row) => row.AphiaID);
      expect(data.children.map((c) => c.aphiaId)).toStrictEqual(expectedIds);

      // Verify projection stripped TaxonRecord-only keys like isMarine/isExtinct
      for (const child of data.children) {
        expect(child).not.toHaveProperty('isMarine');
        expect(child).not.toHaveProperty('isBrackish');
        expect(child).not.toHaveProperty('isExtinct');
      }
    },
  );

  it('distinguishes brackish-only, marine-null/brackish-null, and extinct tri-state rows exactly', async () => {
    const syntheticRows = [
      record(101, { scientificname: 'BrackishOnly', isMarine: 0, isBrackish: 1, isExtinct: null }),
      record(102, { scientificname: 'FreshOnly', isMarine: 0, isBrackish: 0, isExtinct: 0 }),
      record(103, {
        scientificname: 'UnknownEnv',
        isMarine: null,
        isBrackish: null,
        isExtinct: null,
      }),
      record(104, { scientificname: 'OmittedFlags' }),
      record(105, { scientificname: 'MarineExtinct', isMarine: 1, isBrackish: 0, isExtinct: 1 }),
      record(106, { scientificname: 'MarineExtant', isMarine: 1, isBrackish: null, isExtinct: 0 }),
    ];
    fakeFetch(
      withStatus(record(106763, { status: 'accepted', valid_AphiaID: 106763 }), (url) =>
        url.pathname === '/rest/AphiaClassificationByAphiaID/106763'
          ? Response.json(portunidaeLineage)
          : Response.json(syntheticRows),
      ),
    );

    const tt = await settle(
      runToolContract(getClassificationTool, {
        aphiaId: 106763,
        includeChildren: true,
        descendantRank: 'species',
        marineOnly: true,
        extantOnly: true,
      }),
    );
    expectParity(tt);
    expect(tt.structuredContent).toMatchObject({
      filteredOutChildrenCount: 4,
      page: { offset: 1, pageSize: 50, returnedCount: 2, hasMore: false, nextOffset: null },
    });
    expect(
      (tt.structuredContent as { children: { aphiaId: number }[] }).children.map((c) => c.aphiaId),
    ).toStrictEqual([101, 106]);

    const ft = await settle(
      runToolContract(getClassificationTool, {
        aphiaId: 106763,
        includeChildren: true,
        descendantRank: 'species',
        marineOnly: false,
        extantOnly: true,
      }),
    );
    expectParity(ft);
    expect(ft.structuredContent).toMatchObject({ filteredOutChildrenCount: 1 });
    expect(
      (ft.structuredContent as { children: { aphiaId: number }[] }).children.map((c) => c.aphiaId),
    ).toStrictEqual([101, 102, 103, 104, 106]);
  });

  it('pages live Portunidae species with limit + resultOffset while keeping raw-count page continuation and filteredOutChildrenCount', async () => {
    fakeFetch(
      withStatus(record(106763, { status: 'accepted', valid_AphiaID: 106763 }), (url) => {
        if (url.pathname === '/rest/AphiaClassificationByAphiaID/106763') {
          return Response.json(portunidaeLineage);
        }
        return Response.json(
          url.searchParams.get('offset') === '51' ? portunidaeSpeciesPage2 : portunidaeSpeciesPage1,
        );
      }),
    );

    // 2 lineage ranks + 45 surviving species (5 extinct dropped) = 47 items
    const p1 = await settle(
      runToolContract(getClassificationTool, {
        aphiaId: 106763,
        includeChildren: true,
        descendantRank: 'species',
        limit: 20,
        resultOffset: 0,
      }),
    );
    expectParity(p1);
    expect(p1.structuredContent).toMatchObject({
      resultOffset: 0,
      returnedCount: 20,
      totalCount: 47,
      nextResultOffset: 20,
      filteredOutChildrenCount: 5,
      page: { offset: 1, pageSize: 50, returnedCount: 18, hasMore: null, nextOffset: 1 },
      echo: { descendantRank: 'Species' },
    });

    const p2 = await settle(
      runToolContract(getClassificationTool, {
        aphiaId: 106763,
        includeChildren: true,
        descendantRank: 'species',
        limit: 30,
        resultOffset: 20,
      }),
    );
    expectParity(p2);
    expect(p2.structuredContent).toMatchObject({
      resultOffset: 20,
      returnedCount: 27,
      totalCount: 47,
      nextResultOffset: null,
      filteredOutChildrenCount: 5,
      page: { offset: 1, pageSize: 50, returnedCount: 27, hasMore: null, nextOffset: 51 },
    });

    // Upstream page 2 (offset: 51) also fetches 50 rows with 5 extinct dropped -> nextOffset: 101
    const u2 = await settle(
      runToolContract(getClassificationTool, {
        aphiaId: 106763,
        includeChildren: true,
        descendantRank: 'species',
        offset: 51,
        limit: 100,
      }),
    );
    expectParity(u2);
    expect(u2.structuredContent).toMatchObject({
      returnedCount: 47,
      totalCount: 47,
      nextResultOffset: null,
      filteredOutChildrenCount: 5,
      page: { offset: 51, pageSize: 50, returnedCount: 45, hasMore: null, nextOffset: 101 },
    });
  });

  it('handles upstream 204 at offset: 1 vs offset: 51 and partial local-filter zero without misleading notices', async () => {
    fakeFetch(
      withStatus(record(106763, { status: 'accepted', valid_AphiaID: 106763 }), (url) =>
        url.pathname === '/rest/AphiaClassificationByAphiaID/106763'
          ? Response.json(portunidaeLineage)
          : new Response(null, { status: 204 }),
      ),
    );

    const emptyAt1 = await settle(
      runToolContract(getClassificationTool, {
        aphiaId: 106763,
        includeChildren: true,
        descendantRank: 'family',
        offset: 1,
      }),
    );
    expectParity(emptyAt1);
    expect(emptyAt1.structuredContent).toMatchObject({
      children: [],
      filteredOutChildrenCount: 0,
      page: { offset: 1, pageSize: 50, returnedCount: 0, hasMore: false, nextOffset: null },
    });
    expect(emptyAt1.structuredContent).not.toHaveProperty('notice');

    const emptyAt51 = await settle(
      runToolContract(getClassificationTool, {
        aphiaId: 106763,
        includeChildren: true,
        descendantRank: 'species',
        offset: 51,
      }),
    );
    expectParity(emptyAt51);
    expect(emptyAt51.structuredContent).toMatchObject({
      children: [],
      filteredOutChildrenCount: 0,
      page: { offset: 51, pageSize: 50, returnedCount: 0, hasMore: false, nextOffset: null },
      notice: 'Call worms_get_classification with offset: 1 to return to the first children page.',
    });

    // Partial page (< 50) filtered to 0 locally: suggests relaxing filters, NO continuation claim, NO offset: 1
    fakeFetch(
      withStatus(record(106763, { status: 'accepted', valid_AphiaID: 106763 }), (url) =>
        url.pathname === '/rest/AphiaClassificationByAphiaID/106763'
          ? Response.json(portunidaeLineage)
          : Response.json([record(9001, { isMarine: 1, isExtinct: 1 })]),
      ),
    );
    const partialFiltered = await settle(
      runToolContract(getClassificationTool, {
        aphiaId: 106763,
        includeChildren: true,
        descendantRank: 'species',
        offset: 51,
        marineOnly: false,
        extantOnly: true,
      }),
    );
    expectParity(partialFiltered);
    expect(partialFiltered.structuredContent).toMatchObject({
      children: [],
      filteredOutChildrenCount: 1,
      page: { offset: 51, pageSize: 50, returnedCount: 0, hasMore: false, nextOffset: null },
    });
    const notice = (partialFiltered.structuredContent as { notice?: string }).notice ?? '';
    expect(notice).toContain('extantOnly: false');
    expect(notice).not.toContain('marineOnly: false');
    expect(notice).not.toContain('page.nextOffset');
    expect(notice).not.toContain('offset: 1');
  });

  it('guides caller to consume nextResultOffset first when all 50 descendants filter out and ranks exceed limit', async () => {
    const deepLineage = {
      AphiaID: 1,
      rank: 'Biota',
      scientificname: 'Biota',
      child: {
        AphiaID: 2,
        rank: 'Kingdom',
        scientificname: 'Animalia',
        child: {
          AphiaID: 3,
          rank: 'Phylum',
          scientificname: 'Arthropoda',
          child: {
            AphiaID: 4,
            rank: 'Class',
            scientificname: 'Malacostraca',
            child: { AphiaID: 106763, rank: 'Family', scientificname: 'Portunidae' },
          },
        },
      },
    };
    const fiftyExtinct = Array.from({ length: 50 }, (_, i) =>
      record(9000 + i, { isMarine: 1, isExtinct: 1 }),
    );
    fakeFetch(
      withStatus(record(106763, { status: 'accepted', valid_AphiaID: 106763 }), (url) =>
        url.pathname === '/rest/AphiaClassificationByAphiaID/106763'
          ? Response.json(deepLineage)
          : Response.json(fiftyExtinct),
      ),
    );

    const first = await settle(
      runToolContract(getClassificationTool, {
        aphiaId: 106763,
        includeChildren: true,
        descendantRank: 'species',
        limit: 3,
        resultOffset: 0,
      }),
    );
    expectParity(first);
    expect(first.structuredContent).toMatchObject({
      nextResultOffset: 3,
      filteredOutChildrenCount: 50,
      children: [],
      page: { offset: 1, pageSize: 50, returnedCount: 0, hasMore: null, nextOffset: 1 },
    });
    const firstNotice = (first.structuredContent as { notice?: string }).notice ?? '';
    expect(firstNotice).toContain('consume nextResultOffset first');
    expect(firstNotice).toContain('offset: 51');
    expect(firstNotice).not.toContain('continue with page.nextOffset');

    const second = await settle(
      runToolContract(getClassificationTool, {
        aphiaId: 106763,
        includeChildren: true,
        descendantRank: 'species',
        limit: 3,
        resultOffset: 3,
      }),
    );
    expectParity(second);
    expect(second.structuredContent).toMatchObject({
      nextResultOffset: null,
      filteredOutChildrenCount: 50,
      children: [],
      page: { offset: 1, pageSize: 50, returnedCount: 0, hasMore: null, nextOffset: 51 },
    });
    const secondNotice = (second.structuredContent as { notice?: string }).notice ?? '';
    expect(secondNotice).toContain(
      'continue with page.nextOffset to inspect the next fetched page',
    );
  });

  it('settles slow or failing descendants() as childrenError with 1 attempt while failing atomically on 400/422 and cancellation', async () => {
    // 1. Slow/hanging descendants settles at deadlineReserveMs with ranks intact and 0 retries
    const slowNetwork = fakeFetch(
      withStatus(null, (url, init) => {
        if (url.pathname === '/rest/AphiaClassificationByAphiaID/106763') {
          vi.setSystemTime(Date.now() + 6_000);
          return Response.json(portunidaeLineage);
        }
        return hang(init);
      }),
    );
    const timedOut = await settle(
      runToolContract(getClassificationTool, {
        aphiaId: 106763,
        includeChildren: true,
        descendantRank: 'species',
      }),
    );
    expectParity(timedOut);
    expect(timedOut.structuredContent).toMatchObject({
      found: true,
      ranks: [{ aphiaId: 2 }, { aphiaId: 106763 }],
      childrenError: {
        reason: 'upstream_timeout',
        recovery: declared(getClassificationTool, 'upstream_timeout').recovery,
        retryable: true,
      },
    });
    for (const omitted of ['children', 'page', 'filteredOutChildrenCount']) {
      expect(timedOut.structuredContent).not.toHaveProperty(omitted);
    }
    expect(slowNetwork.calls).toHaveLength(3);

    // 2. 503 outage makes 1 attempt (maxRetries: 0) and settles as childrenError
    const outageNetwork = fakeFetch(
      withStatus(null, (url) =>
        url.pathname === '/rest/AphiaClassificationByAphiaID/106763'
          ? Response.json(portunidaeLineage)
          : new Response(null, { status: 503 }),
      ),
    );
    const outage = await settle(
      runToolContract(getClassificationTool, {
        aphiaId: 106763,
        includeChildren: true,
        descendantRank: 'species',
      }),
    );
    expectParity(outage);
    expect(outage.structuredContent).toMatchObject({
      found: true,
      childrenError: { reason: 'upstream_unavailable', retryable: true },
    });
    expect(outageNetwork.calls).toHaveLength(3);

    // 3. HTTP 400/422 fails atomically
    for (const status of [400, 422]) {
      fakeFetch(
        withStatus(null, (url) =>
          url.pathname === '/rest/AphiaClassificationByAphiaID/106763'
            ? Response.json(portunidaeLineage)
            : new Response(null, { status }),
        ),
      );
      const rejected = await settle(
        runToolContract(getClassificationTool, {
          aphiaId: 106763,
          includeChildren: true,
          descendantRank: 'species',
        }),
      );
      expect(rejected.isError).toBe(true);
      expect(rejected.structuredContent).toMatchObject({
        error: { data: { reason: 'upstream_rejected' } },
      });
      expect(rejected.structuredContent).not.toHaveProperty('ranks');
    }

    // 4. Caller cancellation during descendants() fails atomically as RequestCancelled
    const abort = new AbortController();
    fakeFetch(
      withStatus(null, (url, init) => {
        if (url.pathname === '/rest/AphiaClassificationByAphiaID/106763') {
          return Response.json(portunidaeLineage);
        }
        setTimeout(() => abort.abort(), 50);
        return hang(init);
      }),
    );
    const cancelled = await settle(
      runToolContract(
        getClassificationTool,
        { aphiaId: 106763, includeChildren: true, descendantRank: 'species' },
        { context: { signal: abort.signal } },
      ),
    );
    expect(cancelled.isError).toBe(true);
    expect(cancelled.structuredContent).toMatchObject({ error: { code: -32011 } });
  });

  it('keeps unaccepted taxon descendants alongside statusNotice (Lupa 205755) and skips fetch for absent taxa', async () => {
    const network = fakeFetch(
      withStatus(
        record(205755, {
          scientificname: 'Lupa',
          status: 'junior subjective synonym',
          valid_AphiaID: 106923,
          valid_name: 'Portunus',
        }),
        (url) =>
          url.pathname === '/rest/AphiaClassificationByAphiaID/205755'
            ? Response.json({ AphiaID: 106763, child: { AphiaID: 205755, scientificname: 'Lupa' } })
            : Response.json(lupaSpecies),
      ),
    );
    const result = await settle(
      runToolContract(getClassificationTool, {
        aphiaId: 205755,
        includeChildren: true,
        descendantRank: 'species',
        limit: 50,
      }),
    );
    expectParity(result);
    expect(network.calls).toHaveLength(3);
    expect(result.structuredContent).toMatchObject({
      aphiaId: 205755,
      found: true,
      filteredOutChildrenCount: 0,
      page: { offset: 1, pageSize: 50, returnedCount: 16, hasMore: false, nextOffset: null },
      notice: expect.stringContaining('accepted AphiaID 106923'),
      echo: { descendantRank: 'Species' },
    });
    expect((result.structuredContent as { children: unknown[] }).children).toHaveLength(16);

    const absentNetwork = fakeFetch(() => new Response(null, { status: 204 }));
    const absent = await settle(
      runToolContract(getClassificationTool, {
        aphiaId: 999999999,
        includeChildren: true,
        descendantRank: 'species',
      }),
    );
    expectParity(absent);
    expect(absentNetwork.calls).toHaveLength(2);
    expect(absent.structuredContent).toMatchObject({ found: false, ranks: [] });
    expect(absent.structuredContent).not.toHaveProperty('filteredOutChildrenCount');
  });

  it('keeps the IUCN caveat and Red List route in src/index.ts server instructions (#40)', () => {
    const source = readFileSync(new URL('../../src/index.ts', import.meta.url), 'utf8');
    expect(source).toContain('IUCN IDs and list membership are not Red List categories');
    expect(source).toContain('worms_get_traits');
    expect(source).toContain('IUCN Red List Category');
    expect(source).toContain('Year Assessed');
    expect(source).toContain('Criteria');
    expect(source.toLowerCase()).toContain('reassessed');
    expect(source.toLowerCase()).toContain('unassessed');
  });
});
