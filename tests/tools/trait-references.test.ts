/**
 * @fileoverview Per-page trait citation deduplication (#41) across live WoRMS fixtures and edge cases.
 * @module tests/tools/trait-references.test
 */
import { readFileSync } from 'node:fs';
import { runToolContract } from '@cyanheads/mcp-ts-core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getTraitsTool } from '@/mcp-server/tools/definitions/get-traits.tool.js';
import {
  contentText,
  expectParity,
  fakeFetch,
  record,
  settle,
  setupWorms,
  withStatus,
} from '../helpers/worms.js';

function loadFixture<T>(name: string): T {
  return JSON.parse(readFileSync(new URL(`../fixtures/${name}`, import.meta.url), 'utf8')) as T;
}

type RawNode = Record<string, unknown> & {
  source_id?: number | string | null;
  reference?: string | null;
  children?: RawNode[] | null;
};

function flattenPreorder(roots: RawNode[]): RawNode[] {
  const out: RawNode[] = [];
  const walk = (nodes: RawNode[]) => {
    for (const node of nodes) {
      out.push(node);
      if (Array.isArray(node.children)) walk(node.children);
    }
  };
  walk(roots);
  return out;
}

type TraitPage = {
  references: { sourceId: number | string; reference: string }[];
  traits: (Record<string, unknown> & {
    nodeIndex: number;
    sourceId?: number | string | null;
    reference?: string | null;
    measurementType?: string | null;
    measurementValue?: string | null;
  })[];
  nextResultOffset: number | null;
  totalCount: number;
  unfilteredCount: number;
};

beforeEach(setupWorms);
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('worms_get_traits per-page references[] (#41)', () => {
  it.each([
    { aphiaId: 126436, file: 'AphiaAttributesByAphiaID_126436.json', nodes: 73, sources: 13 },
    { aphiaId: 107381, file: 'AphiaAttributesByAphiaID_107381.json', nodes: 51, sources: 16 },
    { aphiaId: 127029, file: 'AphiaAttributesByAphiaID_127029.json', nodes: 20, sources: 8 },
    { aphiaId: 137205, file: 'AphiaAttributesByAphiaID_137205.json', nodes: 28, sources: 8 },
  ])(
    'deduplicates citations losslessly on live fixture $aphiaId ($nodes nodes, $sources sources)',
    async ({ aphiaId, file, nodes, sources }) => {
      const fixture = loadFixture<RawNode[]>(file);
      const rawFlat = flattenPreorder(fixture);
      expect(rawFlat).toHaveLength(nodes);

      fakeFetch(
        withStatus(record(aphiaId, { status: 'accepted', valid_AphiaID: aphiaId }), () =>
          Response.json(fixture),
        ),
      );
      const result = await settle(runToolContract(getTraitsTool, { aphiaId, limit: 200 }));
      expectParity(result);
      const data = result.structuredContent as TraitPage;
      expect(data.traits).toHaveLength(nodes);
      expect(data.references).toHaveLength(sources);

      // Reconstruct every node's citation from references[] + inline reference and compare verbatim
      const refMap = new Map(
        data.references.map((entry) => [
          `${typeof entry.sourceId}:${String(entry.sourceId)}`,
          entry.reference,
        ]),
      );
      expect(refMap.size).toBe(sources);

      // Verify first-use order on the page
      const expectedOrder: string[] = [];
      for (const raw of rawFlat) {
        if (
          raw.source_id != null &&
          typeof raw.reference === 'string' &&
          raw.reference.length > 0
        ) {
          const key = `${typeof raw.source_id}:${String(raw.source_id)}`;
          if (!expectedOrder.includes(key)) expectedOrder.push(key);
        }
      }
      expect(
        data.references.map((entry) => `${typeof entry.sourceId}:${String(entry.sourceId)}`),
      ).toStrictEqual(expectedOrder);

      for (let i = 0; i < nodes; i++) {
        const raw = rawFlat[i]!;
        const node = data.traits[i]!;
        if (
          raw.source_id != null &&
          typeof raw.reference === 'string' &&
          raw.reference.length > 0
        ) {
          expect(node).not.toHaveProperty('reference');
          expect(node.sourceId).toBe(raw.source_id);
          expect(refMap.get(`${typeof node.sourceId}:${String(node.sourceId)}`)).toBe(
            raw.reference,
          );
        } else {
          expect(node.reference).toBe(raw.reference);
        }
      }

      if (aphiaId === 137205) {
        // Node 20 has source_id: null, reference: "" — must stay inline and stay out of references[]
        const node20 = data.traits[20]!;
        expect(node20.sourceId).toBeNull();
        expect(node20.reference).toBe('');
        expect(
          data.references.some((entry) => entry.sourceId === null || entry.reference === ''),
        ).toBe(false);
      }

      if (aphiaId === 107381) {
        // Source 509675 embeds http://ambi.azti.es — must survive verbatim across both surfaces
        const ambi = data.references.find((entry) => entry.sourceId === 509675);
        expect(ambi?.reference).toContain('http://ambi.azti.es');
        expect(contentText(result)).toContain('<http://ambi.azti.es>');
      }
    },
  );

  it('scopes references[] strictly to the returned page across resultOffset + limit and measurementType filters', async () => {
    const fixture126436 = loadFixture<RawNode[]>('AphiaAttributesByAphiaID_126436.json');
    fakeFetch(
      withStatus(record(126436, { status: 'accepted', valid_AphiaID: 126436 }), () =>
        Response.json(fixture126436),
      ),
    );

    let offset = 0;
    let pages = 0;
    for (;;) {
      const result = await settle(
        runToolContract(getTraitsTool, { aphiaId: 126436, resultOffset: offset, limit: 10 }),
      );
      expectParity(result);
      pages++;
      const data = result.structuredContent as TraitPage;
      const citedInOrder: (number | string)[] = [];
      for (const node of data.traits) {
        if (node.sourceId !== undefined && node.sourceId !== null) {
          if (!citedInOrder.includes(node.sourceId)) citedInOrder.push(node.sourceId);
          expect(node).not.toHaveProperty('reference');
        }
      }
      expect(data.references.map((entry) => entry.sourceId)).toStrictEqual(citedInOrder);
      if (data.nextResultOffset === null) break;
      offset = data.nextResultOffset;
    }
    expect(pages).toBe(8);

    // Combined with measurementType filtering on 127029 (IUCN Red List Category)
    const fixture127029 = loadFixture<RawNode[]>('AphiaAttributesByAphiaID_127029.json');
    fakeFetch(
      withStatus(record(127029, { status: 'accepted', valid_AphiaID: 127029 }), () =>
        Response.json(fixture127029),
      ),
    );
    const filtered = await settle(
      runToolContract(getTraitsTool, {
        aphiaId: 127029,
        measurementType: 'IUCN Red List Category',
      }),
    );
    expectParity(filtered);
    const filteredData = filtered.structuredContent as TraitPage;
    expect(filteredData.traits).toHaveLength(3);
    expect(filteredData.references).toHaveLength(1);
    expect(filteredData.references[0]?.reference).toContain('IUCN Red List');
    for (const node of filteredData.traits) {
      expect(node).not.toHaveProperty('reference');
      expect(node.sourceId).toBe(filteredData.references[0]?.sourceId);
    }
  });

  it('keeps numeric-string sourceIds distinct from numbers without coercion', async () => {
    fakeFetch(
      withStatus(record(1, { status: 'accepted', valid_AphiaID: 1 }), () =>
        Response.json([
          { measurementType: 'A', source_id: '002', reference: 'Leading-zero string ref' },
          { measurementType: 'B', source_id: 2, reference: 'Numeric two ref' },
          { measurementType: 'C', source_id: '2', reference: 'Plain string two ref' },
          { measurementType: 'D', source_id: '002', reference: 'Leading-zero string ref' },
        ]),
      ),
    );
    const result = await settle(runToolContract(getTraitsTool, { aphiaId: 1 }));
    expectParity(result);
    const data = result.structuredContent as TraitPage;
    expect(data.references).toStrictEqual([
      { sourceId: '002', reference: 'Leading-zero string ref' },
      { sourceId: 2, reference: 'Numeric two ref' },
      { sourceId: '2', reference: 'Plain string two ref' },
    ]);
    expect(data.traits.map((n) => n.sourceId)).toStrictEqual(['002', 2, '2', '002']);
    for (const node of data.traits) expect(node).not.toHaveProperty('reference');
  });

  it.each([
    {
      label: 'two different non-empty strings',
      nodes: [
        { measurementType: 'A', source_id: 77, reference: 'Citation Alpha' },
        { measurementType: 'B', source_id: 77, reference: 'Citation Beta' },
      ],
      expectedRefs: ['Citation Alpha', 'Citation Beta'],
    },
    {
      label: 'non-empty then empty string',
      nodes: [
        { measurementType: 'A', source_id: 77, reference: 'Citation Alpha' },
        { measurementType: 'B', source_id: 77, reference: '' },
      ],
      expectedRefs: ['Citation Alpha', ''],
    },
    {
      label: 'empty string then non-empty',
      nodes: [
        { measurementType: 'A', source_id: 77, reference: '' },
        { measurementType: 'B', source_id: 77, reference: 'Citation Alpha' },
      ],
      expectedRefs: ['', 'Citation Alpha'],
    },
    {
      label: 'non-empty then null',
      nodes: [
        { measurementType: 'A', source_id: 77, reference: 'Citation Alpha' },
        { measurementType: 'B', source_id: 77, reference: null },
      ],
      expectedRefs: ['Citation Alpha', null],
    },
    {
      label: 'null then non-empty',
      nodes: [
        { measurementType: 'A', source_id: 77, reference: null },
        { measurementType: 'B', source_id: 77, reference: 'Citation Alpha' },
      ],
      expectedRefs: [null, 'Citation Alpha'],
    },
    {
      label: 'non-empty then omitted',
      nodes: [
        { measurementType: 'A', source_id: 77, reference: 'Citation Alpha' },
        { measurementType: 'B', source_id: 77 },
      ],
      expectedRefs: ['Citation Alpha', undefined],
    },
    {
      label: 'omitted then non-empty',
      nodes: [
        { measurementType: 'A', source_id: 77 },
        { measurementType: 'B', source_id: 77, reference: 'Citation Alpha' },
      ],
      expectedRefs: [undefined, 'Citation Alpha'],
    },
  ])(
    'keeps conflicting citations inline and omits the conflicting key from references[] ($label)',
    async ({ nodes, expectedRefs }) => {
      fakeFetch(
        withStatus(record(1, { status: 'accepted', valid_AphiaID: 1 }), () =>
          Response.json([
            ...nodes,
            { measurementType: 'Good', source_id: 88, reference: 'Clean sibling ref' },
          ]),
        ),
      );
      const result = await settle(runToolContract(getTraitsTool, { aphiaId: 1 }));
      expectParity(result);
      const data = result.structuredContent as TraitPage;
      expect(data.references).toStrictEqual([{ sourceId: 88, reference: 'Clean sibling ref' }]);
      expect(data.traits[0]?.reference).toBe(expectedRefs[0]);
      expect(data.traits[1]?.reference).toBe(expectedRefs[1]);
      if (expectedRefs[0] === undefined) expect(data.traits[0]).not.toHaveProperty('reference');
      if (expectedRefs[1] === undefined) expect(data.traits[1]).not.toHaveProperty('reference');
      expect(data.traits[2]).not.toHaveProperty('reference');
    },
  );

  it('returns references: [] for 204 empty, missing taxon, unmatched measurementType, and past-end resultOffset', async () => {
    // 1. 204 empty
    fakeFetch(
      withStatus(record(1, { status: 'accepted' }), () => new Response(null, { status: 204 })),
    );
    const empty = await settle(runToolContract(getTraitsTool, { aphiaId: 1 }));
    expectParity(empty);
    expect(empty.structuredContent).toMatchObject({ references: [], traits: [] });

    // 2. Missing taxon (1 request only)
    const missingNet = fakeFetch(() => new Response(null, { status: 204 }));
    const missing = await settle(runToolContract(getTraitsTool, { aphiaId: 999999999 }));
    expectParity(missing);
    expect(missingNet.calls).toHaveLength(1);
    expect(missing.structuredContent).toMatchObject({ found: false, references: [], traits: [] });

    // 3. Unmatched measurementType + 4. Past-end resultOffset
    fakeFetch(
      withStatus(record(1, { status: 'accepted' }), () =>
        Response.json([{ measurementType: 'Body size', source_id: 10, reference: 'Some ref' }]),
      ),
    );
    const unmatched = await settle(
      runToolContract(getTraitsTool, { aphiaId: 1, measurementType: 'Nonexistent type' }),
    );
    expectParity(unmatched);
    expect(unmatched.structuredContent).toMatchObject({ references: [], traits: [] });

    const pastEnd = await settle(runToolContract(getTraitsTool, { aphiaId: 1, resultOffset: 5 }));
    expectParity(pastEnd);
    expect(pastEnd.structuredContent).toMatchObject({ references: [], traits: [] });
  });
});
