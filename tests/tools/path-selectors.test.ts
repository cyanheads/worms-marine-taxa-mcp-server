/**
 * @fileoverview Path selector validation through real handlers and the fetch boundary.
 * @module tests/tools/path-selectors.test
 */
import { readFileSync } from 'node:fs';
import { JsonRpcErrorCode } from '@cyanheads/mcp-ts-core/errors';
import { runToolContract } from '@cyanheads/mcp-ts-core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { crosswalkIdTool } from '@/mcp-server/tools/definitions/crosswalk-id.tool.js';
import { resolveTaxonTool } from '@/mcp-server/tools/definitions/resolve-taxon.tool.js';
import {
  normalizeSelectorSpaces,
  prepareExternalId,
  prepareScientificName,
  prepareVernacular,
  vernacularRetryQuery,
} from '@/services/worms/index.js';
import {
  contentText,
  expectParity,
  fakeFetch,
  offline,
  record,
  settle,
  setupWorms,
} from '../helpers/worms.js';

const capturedExternalIds = JSON.parse(
  readFileSync(new URL('../fixtures/worms-33-external-ids-all-9.json', import.meta.url), 'utf8'),
) as Record<string, string[]>;

beforeEach(setupWorms);
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('path selectors', () => {
  it.each([
    ...['.', '..', ' . ', ' .. ', '\t.\n', '\u00A0..\u00A0'].flatMap((value) =>
      ['externalId', 'vernacular'].map((selector) => ({ value, selector })),
    ),
    ...['_._', '_.._', '__ . __', '_\u00A0..\u00A0_'].map((value) => ({
      value,
      selector: 'vernacular',
    })),
  ])('rejects dot-only $selector $value before fetch', async ({ value, selector }) => {
    const fetch = vi.fn(() => Promise.resolve(new Response(null, { status: 204 })));
    vi.stubGlobal('fetch', fetch);
    const result =
      selector === 'externalId'
        ? await settle(runToolContract(crosswalkIdTool, { externalId: value, type: 'ncbi' }))
        : await settle(runToolContract(resolveTaxonTool, { vernacular: value }));
    expect(result.isError).toBe(true);
    expect(result.structuredContent).toMatchObject({
      error: {
        code: JsonRpcErrorCode.ValidationError,
        data: {
          reason: 'invalid_selector',
          recovery: { hint: expect.stringContaining('..') },
        },
      },
    });
    const text = contentText(result);
    expect(text).toContain('invalid_selector');
    expect(text).toContain('..');
    expect(fetch).not.toHaveBeenCalled();
  });

  it.each([
    '519_',
    '_519',
    '5_19',
    ' 519_ ',
    '  _  ',
    '___',
    '519%',
    '%519',
    '51%9',
    '%2e%2e',
    '51/95',
    '/5195',
    '5195/',
    '0001/a b',
    'https://example.org/a.b',
    '519\\5',
    '\\5195',
    '5195\\',
    'a/b\\c%d_e',
  ])('rejects wildcard or slash externalId %j before fetch', async (externalId) => {
    offline();
    const result = await settle(runToolContract(crosswalkIdTool, { externalId, type: 'fishbase' }));
    expect(result.isError).toBe(true);
    expect(result.structuredContent).toMatchObject({
      error: {
        code: JsonRpcErrorCode.ValidationError,
        data: {
          reason: 'invalid_selector',
          recovery: { hint: expect.stringContaining('%') },
        },
      },
    });
    expect(contentText(result)).toContain('invalid_selector');
  });

  it.each([
    '%',
    '%crab',
    'crab%',
    'a%b',
    '%2e%2e',
    'crab/lobster',
    '/crab',
    'crab/',
    '0001/a b',
    'https://example.org/a.b',
    'crab\\lobster',
    '\\crab',
    'crab\\',
    'a/b\\c%d',
    '_',
    '___',
    ' _ \t _ ',
    '_\u00A0_',
  ])(
    'rejects wildcard, slash, or underscore-only vernacular %j before fetch',
    async (vernacular) => {
      offline();
      const result = await settle(runToolContract(resolveTaxonTool, { vernacular }));
      expect(result.isError).toBe(true);
      expect(result.structuredContent).toMatchObject({
        error: {
          code: JsonRpcErrorCode.ValidationError,
          data: {
            reason: 'invalid_selector',
            recovery: { hint: expect.stringContaining('one side') },
          },
        },
      });
      const text = contentText(result);
      expect(text).toContain('invalid_selector');
      if (vernacular.includes('/')) {
        expect(text).toContain('one side');
      }
    },
  );

  it.each([
    { label: 'first position', names: ['_'], inputOffset: 0 },
    { label: 'multiple underscores', names: ['___'], inputOffset: 0 },
    { label: 'mixed underscores and NBSP', names: [' _ \u00A0 _ '], inputOffset: 0 },
    {
      label: 'deferred position past 50',
      names: [...Array.from({ length: 54 }, () => 'Carcinus maenas'), '___'],
      inputOffset: 0,
    },
    {
      label: 'deferred position when inputOffset is past end',
      names: ['Carcinus maenas', '___'],
      inputOffset: 10,
    },
  ])(
    'rejects underscore-only scientific name ($label) with invalid_selector before fetch',
    async ({ names, inputOffset }) => {
      offline();
      const result = await settle(runToolContract(resolveTaxonTool, { names, inputOffset }));
      expect(result.isError).toBe(true);
      expect(result.structuredContent).toMatchObject({
        error: {
          code: JsonRpcErrorCode.ValidationError,
          data: {
            reason: 'invalid_selector',
            recovery: { hint: expect.any(String) },
          },
        },
      });
      expect(contentText(result)).toContain('invalid_selector');
    },
  );

  it.each([
    'sp. fish',
    '...',
    '0001:a b',
    'urn:lsid:marinespecies.org:taxname:107381',
    'blue-ringed octopus',
    "Risso's dolphin",
    'crab (juvenile)',
  ])('preserves meaningful path selector %j on both surfaces', async (value) => {
    const network = fakeFetch((url) => {
      if (url.pathname.startsWith('/rest/AphiaRecordByExternalID/')) {
        expect(url.pathname).toBe(`/rest/AphiaRecordByExternalID/${encodeURIComponent(value)}`);
        return Response.json(record(1));
      }
      expect(url.pathname).toBe(`/rest/AphiaRecordsByVernacular/${encodeURIComponent(value)}`);
      return Response.json([record(1)]);
    });
    const reverse = await settle(
      runToolContract(crosswalkIdTool, { externalId: value, type: 'lsid' }),
    );
    expectParity(reverse);
    expect(reverse.structuredContent).toMatchObject({ externalId: value, found: true });
    const vernacular = await settle(runToolContract(resolveTaxonTool, { vernacular: value }));
    expectParity(vernacular);
    expect(vernacular.structuredContent).toMatchObject({
      results: [{ input: value, matches: [{ aphiaId: 1 }] }],
    });
    expect(network.calls).toHaveLength(2);
  });

  it.each(Object.entries(capturedExternalIds))(
    'accepts real captured WoRMS %s externalId %j without false rejection',
    async (type, values) => {
      const value = values[0] as string;
      const network = fakeFetch((url) => {
        expect(url.pathname).toBe(`/rest/AphiaRecordByExternalID/${encodeURIComponent(value)}`);
        expect(url.searchParams.get('type')).toBe(type);
        return Response.json(record(107381));
      });
      const result = await settle(runToolContract(crosswalkIdTool, { externalId: value, type }));
      expectParity(result);
      expect(result.structuredContent).toMatchObject({
        direction: 'reverse',
        externalId: value,
        type,
        found: true,
        aphiaId: 107381,
      });
      expect(network.calls).toHaveLength(1);
    },
  );

  it('preserves scientific names containing dots in query parameters', async () => {
    const names = ['Calanus sp.', 'A. marina'];
    const network = fakeFetch((url) => {
      expect(url.pathname).toBe('/rest/AphiaRecordsByNames');
      expect(url.searchParams.getAll('scientificnames[]')).toEqual(names);
      return Response.json([[record(1)], []]);
    });
    const result = await settle(runToolContract(resolveTaxonTool, { names }));
    expectParity(result);
    expect(result.structuredContent).toMatchObject({ results: names.map((input) => ({ input })) });
    expect(network.calls).toHaveLength(1);
  });
});

describe('selector helpers', () => {
  it.each([
    ['Carcinus_maenas', 'Carcinus maenas'],
    ['Carcinus__maenas', 'Carcinus maenas'],
    ['Carcinus maena_', 'Carcinus maena'],
    ['  Carcinus\t\n\r\n\u00A0\u2003maenas  ', 'Carcinus maenas'],
    ['___', ''],
    ['_._', '.'],
    ['_.._', '..'],
  ] as const)('normalizeSelectorSpaces(%j) => %j', (raw, expected) => {
    expect(normalizeSelectorSpaces(raw)).toBe(expected);
  });

  it.each([
    [' 5195 ', true, '5195'],
    ['\t5195\u00A0', true, '5195'],
    [
      'urn:lsid:marinespecies.org:taxname:107381',
      true,
      'urn:lsid:marinespecies.org:taxname:107381',
    ],
    ['0001:a b', true, '0001:a b'],
    ['...', true, '...'],
    ['   ', false, 'empty'],
    [' . ', false, '. or ..'],
    [' .. ', false, '. or ..'],
    ['519_', false, '"_"'],
    ['519%', false, '"%"'],
    ['51/95', false, '"/"'],
    ['519\\5', false, '"\\\\"'],
  ] as const)('prepareExternalId(%j)', (raw, ok, expected) => {
    const result = prepareExternalId(raw);
    expect(result.ok).toBe(ok);
    if (result.ok) expect(result.value).toBe(expected);
    else expect(result.message).toContain(expected);
  });

  it.each([
    ['Carcinus_maenas', false, true, 'Carcinus maenas'],
    ['Carcinus__maenas', false, true, 'Carcinus maenas'],
    ['Carcinus maen%', false, true, 'Carcinus maen\\%'],
    ['Carcinus maen\\%', false, true, 'Carcinus maen\\\\\\%'],
    ['Carcinus\\maenas', false, true, 'Carcinus\\\\maenas'],
    ['Carcinus maen%', true, true, 'Carcinus maen%'],
    ['Carcinus maen\\', true, true, 'Carcinus maen\\'],
    ['Aporrhais pes\u2013pelecani', false, true, 'Aporrhais pes\u2013pelecani'],
    ['___', false, false, 'empty'],
    [' _ \u00A0 _ ', true, false, 'empty'],
  ] as const)('prepareScientificName(%j, fuzzy=%s)', (raw, fuzzy, ok, expected) => {
    const result = prepareScientificName(raw, fuzzy);
    expect(result.ok).toBe(ok);
    if (result.ok) expect(result.value).toBe(expected);
    else expect(result.message).toContain(expected);
  });

  it.each([
    ['Risso\u2019s_dolphin', true, 'Risso\u2019s dolphin'],
    ['blue\u2013ringed  octopus', true, 'blue\u2013ringed octopus'],
    ['...', true, '...'],
    ['%', false, '"%"'],
    ['crab/lobster', false, 'one side'],
    ['crab\\lobster', false, '"\\\\"'],
    ['___', false, 'empty'],
    ['_._', false, '. or ..'],
    ['_.._', false, '. or ..'],
  ] as const)('prepareVernacular(%j)', (raw, ok, expected) => {
    const result = prepareVernacular(raw);
    expect(result.ok).toBe(ok);
    if (result.ok) expect(result.value).toBe(expected);
    else expect(result.message).toContain(expected);
  });

  it.each([
    ['Risso\u2019s dolphin', "Risso's dolphin"],
    ['Risso\u2018s dolphin', "Risso's dolphin"],
    ['Risso\u02BCs dolphin', "Risso's dolphin"],
    ["common pelican's foot", 'common pelican\u2019s foot'],
    ['blue\u2010ringed octopus', 'blue-ringed octopus'],
    ['blue\u2011ringed octopus', 'blue-ringed octopus'],
    ['blue\u2012ringed octopus', 'blue-ringed octopus'],
    ['blue\u2013ringed octopus', 'blue-ringed octopus'],
    ['blue\u2014ringed octopus', 'blue-ringed octopus'],
    ['blue\u2015ringed octopus', 'blue-ringed octopus'],
    ['blue\u2212ringed octopus', 'blue-ringed octopus'],
    ["a's b\u2019s", "a's b's"],
    ["pelican's blue\u2013ringed", "pelican's blue-ringed"],
    ['Risso\u2019s blue\u2013ringed', "Risso's blue-ringed"],
    ['blue-ringed octopus', undefined],
    ['Atlantic cod', undefined],
  ] as const)('vernacularRetryQuery(%j) => %j', (input, expected) => {
    expect(vernacularRetryQuery(input)).toBe(expected);
  });
});
