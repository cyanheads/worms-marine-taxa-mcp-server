/**
 * @fileoverview Unit and linear-time scaling tests for distribution place matching, valueCounts,
 * non-presence notices, and JSON-LD record/source joins.
 * @module tests/services/distributions.test
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  attachDistributionSources,
  countDistributionValues,
  createPlaceMatcher,
  type DistributionRow,
  hasPlaceWordChar,
  matchesDistributionPlace,
  NON_PRESENCE_OCCURRENCE_VALUES,
  nonPresenceNotice,
  normalizePlace,
  parseFullRecordDistributions,
  unattributedCollisionNotice,
} from '@/services/worms/index.js';

function loadFixture<T>(name: string): T {
  return JSON.parse(readFileSync(new URL(`../fixtures/${name}`, import.meta.url), 'utf8')) as T;
}

function toRestRows(raw: Record<string, unknown>[], sourceAphiaId?: number): DistributionRow[] {
  return raw.map((row) => ({
    ...(sourceAphiaId !== undefined ? { sourceAphiaId } : {}),
    locality: (row.locality as string | null | undefined) ?? null,
    locationId: (row.locationID as string | null | undefined) ?? null,
    higherGeography: (row.higherGeography as string | null | undefined) ?? null,
    higherGeographyId: (row.higherGeographyID as string | null | undefined) ?? null,
    recordStatus: (row.recordStatus as string | null | undefined) ?? null,
    qualityStatus: (row.qualityStatus as string | null | undefined) ?? null,
    typeStatus: (row.typeStatus as string | null | undefined) ?? null,
    establishmentMeans: (row.establishmentMeans as string | null | undefined) ?? null,
    invasiveness: (row.invasiveness as string | null | undefined) ?? null,
    occurrence: (row.occurrence as string | null | undefined) ?? null,
    latitude: (row.decimalLatitude as number | null | undefined) ?? null,
    longitude: (row.decimalLongitude as number | null | undefined) ?? null,
  }));
}

describe('place normalization and linear-time word-boundary matching', () => {
  it('normalizes diacritics, typographic apostrophes/dashes, whitespace runs, and case', () => {
    expect(normalizePlace('  Gulf  of\tGabès\n')).toBe('gulf of gabes');
    expect(normalizePlace('Türkiye')).toBe('turkiye');
    expect(normalizePlace('Dutch Exclusive  Economic Zone')).toBe('dutch exclusive economic zone');
    expect(normalizePlace('Irish Sea and St. George\u2019s Channel')).toBe(
      "irish sea and st. george's channel",
    );
    expect(normalizePlace('St. George\u2018s \u02BCChannel')).toBe("st. george's 'channel");
    expect(
      normalizePlace('Spain \u2013 Demarcaci\u00F3n \u2014 Noratl\u00E1ntica \u2212 \u2010'),
    ).toBe('spain - demarcacion - noratlantica - -');
  });

  it.each(['---', '()', '...', ' - / ', '\u0301', '   ', ''])(
    'rejects wordless or punctuation-only place %j',
    (input) => {
      expect(hasPlaceWordChar(input)).toBe(false);
      expect(createPlaceMatcher(input)('South Africa - (country)')).toBe(false);
    },
  );

  it('enforces Unicode letter/digit boundaries without substring false positives', () => {
    expect(createPlaceMatcher('Oman')('Romanian Exclusive economic Zone')).toBe(false);
    expect(createPlaceMatcher('India')('Indian Ocean')).toBe(false);
    expect(createPlaceMatcher('India')('Australian part of the Indian Ocean')).toBe(false);
    expect(createPlaceMatcher('India')('Indian Ocean, India')).toBe(true);
    expect(createPlaceMatcher('Indian Ocean')('Australian part of the Indian Ocean')).toBe(true);
    expect(createPlaceMatcher('Region 1')('Region 12')).toBe(false);
    expect(createPlaceMatcher('Region 1')('Region 1 (North)')).toBe(true);
    expect(createPlaceMatcher('βγ')('αβγδε')).toBe(false);
    expect(createPlaceMatcher('βγ')('α βγ δ')).toBe(true);
    // Supplementary-plane letter (U+1D400 MATHEMATICAL BOLD CAPITAL A) must block a boundary.
    expect(createPlaceMatcher('sea')('\u{1D400}sea')).toBe(false);
    expect(createPlaceMatcher('sea')('sea\u{1D400}')).toBe(false);
    expect(createPlaceMatcher('sea')('\u{1D400} sea')).toBe(true);
  });

  it('handles overlapping prefix/suffix fallbacks, regex metacharacters, and sparse rows', () => {
    expect(createPlaceMatcher('a-a')('ba-a-a')).toBe(true);
    expect(
      createPlaceMatcher('OSPAR Region II (Greater North Sea)')(
        'OSPAR Region II (Greater North Sea)',
      ),
    ).toBe(true);
    expect(createPlaceMatcher('Greater North Sea')('OSPAR Region II (Greater North Sea)')).toBe(
      true,
    );
    expect(createPlaceMatcher('a+b[c].d^e$f*g?h\\i')('prefix (a+b[c].d^e$f*g?h\\i) suffix')).toBe(
      true,
    );
    const matchSouthAfrica = createPlaceMatcher('south africa');
    expect(
      matchesDistributionPlace(
        { locality: 'Table Bay', higherGeography: 'South Africa' },
        matchSouthAfrica,
      ),
    ).toBe(true);
    expect(
      matchesDistributionPlace({ locality: null, higherGeography: null }, matchSouthAfrica),
    ).toBe(false);
    expect(matchesDistributionPlace({}, matchSouthAfrica)).toBe(false);
  });
});

describe('pre-filter valueCounts aggregation', () => {
  it('returns five empty arrays for empty input', () => {
    expect(countDistributionValues([])).toEqual({
      recordStatus: [],
      qualityStatus: [],
      establishmentMeans: [],
      invasiveness: [],
      occurrence: [],
    });
  });

  it('groups omitted and null as null, sorts count desc / value asc / null last, and resists prototype keys', () => {
    let ticks = 0;
    const counts = countDistributionValues(
      [
        {
          recordStatus: 'valid',
          qualityStatus: 'trusted',
          establishmentMeans: 'Alien',
          invasiveness: 'B',
          occurrence: '__proto__',
        },
        {
          recordStatus: 'valid',
          qualityStatus: 'checked',
          establishmentMeans: null,
          invasiveness: 'A',
          occurrence: 'constructor',
        },
        {
          recordStatus: 'doubtful',
          qualityStatus: null,
          // establishmentMeans, invasiveness, occurrence omitted
        },
        {
          recordStatus: 'doubtful',
          qualityStatus: undefined,
          establishmentMeans: 'Native',
          invasiveness: null,
          occurrence: null,
        },
      ],
      () => {
        ticks++;
      },
    );
    expect(ticks).toBe(1);
    expect(counts.recordStatus).toEqual([
      { value: 'doubtful', count: 2 },
      { value: 'valid', count: 2 },
    ]);
    expect(counts.qualityStatus).toEqual([
      { value: null, count: 2 },
      { value: 'checked', count: 1 },
      { value: 'trusted', count: 1 },
    ]);
    expect(counts.establishmentMeans).toEqual([
      { value: null, count: 2 },
      { value: 'Alien', count: 1 },
      { value: 'Native', count: 1 },
    ]);
    expect(counts.invasiveness).toEqual([
      { value: null, count: 2 },
      { value: 'A', count: 1 },
      { value: 'B', count: 1 },
    ]);
    expect(counts.occurrence).toEqual([
      { value: null, count: 2 },
      { value: '__proto__', count: 1 },
      { value: 'constructor', count: 1 },
    ]);

    // Explicit tie between non-null strings and null: non-null ascending first, null strictly last.
    const tied = countDistributionValues([
      { establishmentMeans: null },
      { establishmentMeans: 'Native - Non-endemic' },
      { establishmentMeans: 'Native' },
      {},
      { establishmentMeans: 'Native - Non-endemic' },
      { establishmentMeans: 'Native' },
    ]);
    expect(tied.establishmentMeans).toEqual([
      { value: 'Native', count: 2 },
      { value: 'Native - Non-endemic', count: 2 },
      { value: null, count: 2 },
    ]);
  });
});

describe('non-presence occurrence notice', () => {
  it('returns undefined when no row carries a non-presence occurrence value', () => {
    expect(
      nonPresenceNotice([
        { occurrence: 'Reported' },
        { occurrence: 'Established' },
        { occurrence: 'Not Recorded in error' },
        { occurrence: 'Absentia' },
        { occurrence: null },
        {},
      ]),
    ).toBeUndefined();
  });

  it('counts all four canonical values case-insensitively in deterministic order without interpolating raw prose', () => {
    const notice = nonPresenceNotice([
      { occurrence: 'RECORDED IN ERROR' },
      { occurrence: 'extirpated' },
      { occurrence: 'Eradicated' },
      { occurrence: 'recorded in error' },
      { occurrence: 'ABSENT' },
      { occurrence: 'Reported' },
    ]);
    expect(NON_PRESENCE_OCCURRENCE_VALUES).toEqual([
      'Absent',
      'Eradicated',
      'Extirpated',
      'Recorded in error',
    ]);
    expect(notice).toBe(
      'Matching rows include 5 non-presence occurrence records (1 Absent, 1 Eradicated, 1 Extirpated, 2 Recorded in error); inspect occurrence rather than treating all matching rows as current presence.',
    );
    expect(notice).not.toContain('RECORDED IN ERROR');
    expect(notice).not.toContain('ABSENT');

    expect(nonPresenceNotice([{ occurrence: 'absent' }])).toBe(
      'Matching rows include 1 non-presence occurrence record (1 Absent); inspect occurrence rather than treating all matching rows as current presence.',
    );
  });
});

describe('JSON-LD full-record distribution parsing and pre-filter source join', () => {
  it.each([
    {
      aphiaId: 107381,
      rest: 'AphiaDistributionsByAphiaID_107381.json',
      ld: 'full-107381.jsonld.json',
      total: 180,
      attributed: 173,
      collisions: 7,
      zeroSourceAttributed: 2,
    },
    {
      aphiaId: 103732,
      rest: 'rest-distributions-103732.json',
      ld: 'full-103732.jsonld.json',
      total: 80,
      attributed: 78,
      collisions: 2,
      zeroSourceAttributed: 2,
    },
    {
      aphiaId: 145721,
      rest: 'rest-distributions-145721.json',
      ld: 'full-145721.jsonld.json',
      total: 81,
      attributed: 79,
      collisions: 2,
      zeroSourceAttributed: 1,
    },
    {
      aphiaId: 140656,
      rest: 'rest-distributions-140656.json',
      ld: 'full-140656.jsonld.json',
      total: 104,
      attributed: 100,
      collisions: 4,
      zeroSourceAttributed: 0,
    },
    {
      aphiaId: 836033,
      rest: 'worms-34-distributions-836033.json',
      ld: 'full-836033.jsonld.json',
      total: 8,
      attributed: 8,
      collisions: 0,
      zeroSourceAttributed: 0,
    },
  ])(
    'joins live taxon $aphiaId with exact attribution ($attributed/$total) and collision ($collisions) counts',
    ({ aphiaId, rest, ld, total, attributed, collisions, zeroSourceAttributed }) => {
      const restRows = toRestRows(loadFixture<Record<string, unknown>[]>(rest));
      let parseTicks = 0;
      const parsed = parseFullRecordDistributions(loadFixture<unknown[]>(ld), () => {
        parseTicks++;
      });
      expect(parseTicks).toBeGreaterThanOrEqual(2);
      const joined = attachDistributionSources(restRows, aphiaId, parsed);
      expect(joined.rows).toHaveLength(total);
      expect(joined.collidingIndices.size).toBe(collisions);
      const withDistId = joined.rows.filter((r) => r.distributionId !== undefined);
      expect(withDistId).toHaveLength(attributed);
      const zeroSource = withDistId.filter((r) => r.sourceId === undefined);
      expect(zeroSource).toHaveLength(zeroSourceAttributed);
      for (const row of zeroSource) expect(row.sourceUrl).toBeUndefined();
      for (const row of withDistId.filter((r) => r.sourceId !== undefined)) {
        expect(row.sourceUrl).toBe(
          `https://www.marinespecies.org/aphia.php?p=sourcedetails&id=${row.sourceId}`,
        );
      }
      for (const idx of joined.collidingIndices) {
        expect(joined.rows[idx]?.distributionId).toBeUndefined();
        expect(joined.rows[idx]?.sourceId).toBeUndefined();
        expect(joined.rows[idx]?.sourceUrl).toBeUndefined();
      }
      if (aphiaId === 107381) {
        expect(joined.rows).toContainEqual(
          expect.objectContaining({
            locality: 'Japan',
            distributionId: 815795,
            sourceId: 177060,
            sourceUrl: 'https://www.marinespecies.org/aphia.php?p=sourcedetails&id=177060',
          }),
        );
      }
      if (aphiaId === 103732) {
        const uncertain = joined.rows.find((r) => r.establishmentMeans === 'Origin uncertain');
        expect(uncertain).toMatchObject({
          locality: 'Spanish part of the Balearic Sea',
          distributionId: expect.any(Number),
          sourceId: expect.any(Number),
          sourceUrl: expect.stringMatching(
            /^https:\/\/www\.marinespecies\.org\/aphia\.php\?p=sourcedetails&id=\d+$/,
          ),
        });
      }
    },
  );

  it('parses full-1.jsonld (0 distributions) cleanly and joins multi-taxon union sets including zero-source rows', () => {
    expect(parseFullRecordDistributions(loadFixture<unknown[]>('full-1.jsonld.json'))).toEqual([]);
    const parsed836 = parseFullRecordDistributions(
      loadFixture<unknown[]>('full-836033.jsonld.json'),
    );
    const unionRows = [
      ...toRestRows(
        loadFixture<Record<string, unknown>[]>('worms-34-distributions-836033.json'),
        836033,
      ),
      ...toRestRows(
        loadFixture<Record<string, unknown>[]>('rest-distributions-140656.json'),
        140656,
      ),
      ...toRestRows(
        loadFixture<Record<string, unknown>[]>('rest-distributions-539093.json'),
        539093,
      ),
      ...toRestRows(
        loadFixture<Record<string, unknown>[]>('rest-distributions-605706.json'),
        605706,
      ),
    ];
    const joined = attachDistributionSources(unionRows, 836033, parsed836);
    expect(joined.rows).toHaveLength(8 + 104 + 1 + 1);
    expect(joined.collidingIndices.size).toBe(4);
    const row539093 = joined.rows.find((r) => r.sourceAphiaId === 539093);
    expect(row539093).toMatchObject({
      sourceAphiaId: 539093,
      distributionId: expect.any(Number),
      sourceId: 572517,
      sourceUrl: 'https://www.marinespecies.org/aphia.php?p=sourcedetails&id=572517',
    });
    const row605706 = joined.rows.find((r) => r.sourceAphiaId === 605706);
    expect(row605706?.distributionId).toEqual(expect.any(Number));
    expect(row605706?.sourceId).toBeUndefined();
    expect(row605706?.sourceUrl).toBeUndefined();
  });

  const makeGraph = (
    distOverrides: Record<string, unknown> = {},
    extraNodes: Record<string, unknown>[] = [],
  ) => [
    {
      '@id': '_:b1',
      'https://aphia.org/ns/taxon-name/isDenotedBy': [{ '@id': 'https://aphia.org/id/taxname/7' }],
    },
    {
      '@id': 'https://aphia.org/ns/origin#uncertain',
      'http://www.w3.org/2004/02/skos/core#prefLabel': [
        { '@value': 'Origine incertaine', '@language': 'fr' },
        { '@value': 'Origin uncertain', '@language': 'en' },
      ],
    },
    {
      '@id': 'https://aphia.org/id/distribution/42',
      '@type': ['https://aphia.org/ns/distribution/Distribution'],
      'https://aphia.org/ns/distribution/isDistributionOf': [{ '@id': '_:b1' }],
      'https://aphia.org/ns/distribution/hasArea': [
        { '@id': 'https://marineregions.org/mrgid/2121' },
      ],
      'https://aphia.org/ns/distribution/hasOrigin': [
        { '@id': 'https://aphia.org/ns/origin#uncertain' },
      ],
      'http://purl.org/dc/terms/source': [{ '@id': 'https://aphia.org/id/source/99' }],
      ...distOverrides,
    },
    ...extraNodes,
  ];

  it('supports dwc:locality fallback, multi-language skos:prefLabel, and prototype-safe keys', () => {
    const graph = makeGraph({
      'https://aphia.org/ns/distribution/hasArea': undefined,
      'http://rs.tdwg.org/dwc/terms/locality': [{ '@id': 'http://marineregions.org/mrgid/2121' }],
    });
    const parsed = parseFullRecordDistributions(graph);
    expect(parsed).toEqual([
      {
        distributionId: 42,
        sourceAphiaId: 7,
        mrgid: '2121',
        establishmentMeans: 'origin uncertain',
        invasiveness: null,
        occurrence: null,
        sourceId: 99,
        sourceUrl: 'https://www.marinespecies.org/aphia.php?p=sourcedetails&id=99',
      },
    ]);

    // Prototype-polluting @id / label names cannot leak via Map lookup.
    const protoGraph = [
      {
        '@id': '__proto__',
        'https://aphia.org/ns/taxon-name/isDenotedBy': [
          { '@id': 'https://aphia.org/id/taxname/7' },
        ],
      },
      {
        '@id': 'constructor',
        'http://www.w3.org/2004/02/skos/core#prefLabel': [{ '@value': 'toString' }],
      },
      {
        '@id': 'https://aphia.org/id/distribution/10',
        '@type': ['https://aphia.org/ns/distribution/Distribution'],
        'https://aphia.org/ns/distribution/isDistributionOf': [{ '@id': '__proto__' }],
        'https://aphia.org/ns/distribution/hasArea': [
          { '@id': 'https://marineregions.org/mrgid/5' },
        ],
        'https://aphia.org/ns/distribution/hasOccurrence': [{ '@id': 'constructor' }],
      },
    ];
    const parsedProto = parseFullRecordDistributions(protoGraph);
    const joined = attachDistributionSources(
      [{ locationId: 'http://marineregions.org/mrgid/5', occurrence: 'toString' }],
      7,
      parsedProto,
    );
    expect(joined.rows[0]?.distributionId).toBe(10);
  });

  it.each([
    ['non-array root', { '@graph': [] }],
    ['non-object array entry', ['bad']],
    [
      '>1 dc:source on one node',
      makeGraph({
        'http://purl.org/dc/terms/source': [
          { '@id': 'https://aphia.org/id/source/1' },
          { '@id': 'https://aphia.org/id/source/2' },
        ],
      }),
    ],
    [
      'missing concept node',
      makeGraph({
        'https://aphia.org/ns/distribution/hasOrigin': [
          { '@id': 'https://aphia.org/ns/origin#missing' },
        ],
      }),
    ],
    [
      'missing skos:prefLabel',
      makeGraph(
        {
          'https://aphia.org/ns/distribution/hasOrigin': [
            { '@id': 'https://aphia.org/ns/origin#no-label' },
          ],
        },
        [{ '@id': 'https://aphia.org/ns/origin#no-label' }],
      ),
    ],
    [
      'empty skos:prefLabel',
      makeGraph(
        {
          'https://aphia.org/ns/distribution/hasOrigin': [
            { '@id': 'https://aphia.org/ns/origin#empty' },
          ],
        },
        [
          {
            '@id': 'https://aphia.org/ns/origin#empty',
            'http://www.w3.org/2004/02/skos/core#prefLabel': [{ '@value': '   ' }],
          },
        ],
      ),
    ],
    [
      'conflicting hasArea and dwc:locality',
      makeGraph({
        'http://rs.tdwg.org/dwc/terms/locality': [
          { '@id': 'https://marineregions.org/mrgid/9999' },
        ],
      }),
    ],
    [
      'missing area link',
      makeGraph({
        'https://aphia.org/ns/distribution/hasArea': undefined,
      }),
    ],
    [
      'ambiguous duplicate English skos:prefLabel',
      makeGraph(
        {
          'https://aphia.org/ns/distribution/hasOrigin': [
            { '@id': 'https://aphia.org/ns/origin#dup-en' },
          ],
        },
        [
          {
            '@id': 'https://aphia.org/ns/origin#dup-en',
            'http://www.w3.org/2004/02/skos/core#prefLabel': [
              { '@value': 'Alien', '@language': 'en' },
              { '@value': 'Native', '@language': 'en' },
            ],
          },
        ],
      ),
    ],
    [
      'ambiguous non-English skos:prefLabel without English',
      makeGraph(
        {
          'https://aphia.org/ns/distribution/hasOrigin': [
            { '@id': 'https://aphia.org/ns/origin#multi-non-en' },
          ],
        },
        [
          {
            '@id': 'https://aphia.org/ns/origin#multi-non-en',
            'http://www.w3.org/2004/02/skos/core#prefLabel': [
              { '@value': 'Exotique', '@language': 'fr' },
              { '@value': 'Exotisch', '@language': 'nl' },
            ],
          },
        ],
      ),
    ],
    [
      'non-array JSON-LD property value',
      makeGraph({
        'https://aphia.org/ns/distribution/hasArea': {
          '@id': 'https://marineregions.org/mrgid/2121',
        },
      }),
    ],
    [
      'distributionId above Number.MAX_SAFE_INTEGER',
      [
        {
          '@id': '_:b1',
          'https://aphia.org/ns/taxon-name/isDenotedBy': [
            { '@id': 'https://aphia.org/id/taxname/107381' },
          ],
        },
        {
          '@id': 'https://aphia.org/id/distribution/9007199254740992',
          '@type': ['https://aphia.org/ns/distribution/Distribution'],
          'https://aphia.org/ns/distribution/isDistributionOf': [{ '@id': '_:b1' }],
          'https://aphia.org/ns/distribution/hasArea': [
            { '@id': 'https://marineregions.org/mrgid/2121' },
          ],
        },
      ],
    ],
    [
      'duplicate distributionId',
      [
        ...makeGraph(),
        {
          '@id': 'https://aphia.org/id/distribution/42',
          '@type': ['https://aphia.org/ns/distribution/Distribution'],
          'https://aphia.org/ns/distribution/isDistributionOf': [{ '@id': '_:b1' }],
          'https://aphia.org/ns/distribution/hasArea': [
            { '@id': 'https://marineregions.org/mrgid/2121' },
          ],
        },
      ],
    ],
  ])('rejects malformed JSON-LD (%s) as invalid_upstream_response', (_label, payload) => {
    expect(() => parseFullRecordDistributions(payload)).toThrow(
      expect.objectContaining({
        data: expect.objectContaining({ reason: 'invalid_upstream_response' }),
      }),
    );
  });

  it('distinguishes all 12 REST fields (incl. undefined vs null) on duplicate keys and sorts identical pairs by ascending distributionId', () => {
    const baseRow: DistributionRow = {
      locality: 'Bay',
      locationId: 'http://marineregions.org/mrgid/100',
      higherGeography: 'Sea',
      higherGeographyId: 'http://marineregions.org/mrgid/10',
      recordStatus: 'valid',
      qualityStatus: 'checked',
      typeStatus: null,
      establishmentMeans: 'Alien',
      invasiveness: 'Invasive',
      occurrence: 'Established',
      latitude: 1.5,
      longitude: 2.5,
    };
    const twoLd = [
      {
        distributionId: 200,
        sourceAphiaId: 7,
        mrgid: '100',
        establishmentMeans: 'alien',
        invasiveness: 'invasive',
        occurrence: 'established',
        sourceId: 20,
        sourceUrl: 'https://www.marinespecies.org/aphia.php?p=sourcedetails&id=20',
      },
      {
        distributionId: 100,
        sourceAphiaId: 7,
        mrgid: '100',
        establishmentMeans: 'alien',
        invasiveness: 'invasive',
        occurrence: 'established',
      },
    ];
    // Identical pair -> sorted ascending by distributionId (100 first without source, 200 second with source).
    const identical = attachDistributionSources([baseRow, { ...baseRow }], 7, twoLd);
    expect(identical.collidingIndices.size).toBe(0);
    expect(identical.rows[0]?.distributionId).toBe(100);
    expect(identical.rows[0]?.sourceId).toBeUndefined();
    expect(identical.rows[1]?.distributionId).toBe(200);
    expect(identical.rows[1]?.sourceId).toBe(20);

    // Differing on any REST-only field or undefined vs null -> both rows unattributed and recorded as colliding.
    const diffs: Partial<DistributionRow>[] = [
      { locality: 'Other Bay' },
      { higherGeography: 'Other Sea' },
      { higherGeographyId: 'http://marineregions.org/mrgid/11' },
      { recordStatus: 'doubtful' },
      { qualityStatus: 'trusted' },
      { typeStatus: 'holotype' },
      { typeStatus: undefined },
      { latitude: null },
      { longitude: undefined },
    ];
    for (const diff of diffs) {
      const colliding = attachDistributionSources([baseRow, { ...baseRow, ...diff }], 7, twoLd);
      expect(colliding.collidingIndices).toEqual(new Set([0, 1]));
      expect(colliding.rows[0]?.distributionId).toBeUndefined();
      expect(colliding.rows[1]?.distributionId).toBeUndefined();
    }

    // Missing locationId or key-multiset mismatch fails with invalid_upstream_response.
    expect(() =>
      attachDistributionSources([{ locality: 'No MRGID' }], 7, twoLd.slice(0, 1)),
    ).toThrow(
      expect.objectContaining({
        data: expect.objectContaining({ reason: 'invalid_upstream_response' }),
      }),
    );
    expect(() => attachDistributionSources([baseRow], 7, twoLd)).toThrow(
      expect.objectContaining({
        data: expect.objectContaining({ reason: 'invalid_upstream_response' }),
      }),
    );
  });

  it('formats singular and plural unattributed collision notices and omits when 0', () => {
    expect(unattributedCollisionNotice(0)).toBeUndefined();
    expect(unattributedCollisionNotice(1)).toBe(
      '1 matching row omitted distributionId, sourceId, and sourceUrl because duplicate join keys differed on REST-only fields.',
    );
    expect(unattributedCollisionNotice(7)).toBe(
      '7 matching rows omitted distributionId, sourceId, and sourceUrl because duplicate join keys differed on REST-only fields.',
    );
  });
});

describe('place matcher scan cost over upstream-sized strings', () => {
  const BASE = 5_000;
  const LARGEST = 320_000;
  const SIZES = [5_000, 10_000, 20_000, 40_000, 80_000, 160_000, 320_000] as const;

  const measureBatch = (match: (candidate: string) => boolean, text: string, repeats: number) => {
    const start = process.threadCpuUsage();
    for (let i = 0; i < repeats; i++) match(text);
    const used = process.threadCpuUsage(start);
    return used.user + used.system;
  };

  it.each([
    ['one long line ending in a break', (n: number) => `${'§1 x'.repeat(n / 4)}\ny`, 'nowhere'],
    ['breaks throughout', (n: number) => '  \r\n'.repeat(n / 4), 'south africa'],
    ['repeated delimiters', (n: number) => '(-/.,;:)'.repeat(n / 8), 'north sea'],
    [
      'repeated typographic apostrophes and dashes',
      (n: number) =>
        'a\u2019b\u2013c\u2014d\u2212e\u2018f\u02BCg'.repeat(Math.ceil(n / 13)).slice(0, n),
      "a'b-c-d-e'f'z",
    ],
    [
      'repeated diacritics',
      (n: number) => 'éèêëüñçóá'.repeat(Math.ceil(n / 9)).slice(0, n),
      'eeeeuncoz',
    ],
    ['overlapping prefix without word boundary', (n: number) => 'a'.repeat(n), 'a'.repeat(400)],
    [
      'overlapping punctuated prefix',
      (n: number) => 'xa-'.repeat(Math.ceil(n / 3)).slice(0, n),
      `${'a-xa-'.repeat(60)}z`,
    ],
  ])(
    'grows linearly over %s',
    (_, build, query) => {
      const match = createPlaceMatcher(query);
      const baseText = build(BASE);
      const baseRepeats = Math.round(LARGEST / BASE);
      // Warm up JIT before measuring.
      measureBatch(match, baseText, baseRepeats);
      let fullSpanRatio = Number.POSITIVE_INFINITY;
      for (const size of SIZES) {
        const text = build(size);
        const repeats = Math.round(LARGEST / size);
        const scale = size / BASE;
        let bestPairedRatio = Number.POSITIVE_INFINITY;
        let bestSizeBatch = Number.POSITIVE_INFINITY;
        // Pair each size against a fresh 5k baseline and keep least-of-5 to absorb P/E-core drift.
        for (let run = 0; run < 5; run++) {
          const baseBatch = Math.max(1, measureBatch(match, baseText, baseRepeats));
          const sizeBatch = measureBatch(match, text, repeats);
          const perCallRatio = sizeBatch / repeats / (baseBatch / baseRepeats);
          if (perCallRatio < bestPairedRatio) bestPairedRatio = perCallRatio;
          if (sizeBatch < bestSizeBatch) bestSizeBatch = sizeBatch;
        }
        expect(bestPairedRatio, `size=${size} per-call ratio vs 5k baseline`).toBeLessThan(
          4 * scale,
        );
        expect(bestSizeBatch, `size=${size} batch CPU microseconds`).toBeLessThan(500_000);
        if (size === LARGEST) fullSpanRatio = bestPairedRatio;
      }
      expect(fullSpanRatio).toBeLessThan(256);
    },
    0,
  );
});
