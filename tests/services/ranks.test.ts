/**
 * @fileoverview Verification of the static WoRMS taxon rank table against live-captured AphiaTaxonRanksByID/-1.
 * @module tests/services/ranks.test
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { resolveTaxonRank, TAXON_RANKS } from '@/services/worms/index.js';

type LiveRankRow = {
  taxonRankID: number;
  taxonRank: string;
  AphiaID: number;
  kingdom: string;
};

const liveRanks = JSON.parse(
  readFileSync(new URL('../fixtures/AphiaTaxonRanksByID_-1.json', import.meta.url), 'utf8'),
) as LiveRankRow[];

describe('static WoRMS taxon rank lookup', () => {
  it('matches all 217 rows, 30 distinct rank names, and 28 unique IDs from AphiaTaxonRanksByID/-1 with zero collisions', () => {
    expect(liveRanks).toHaveLength(217);
    const liveByName = new Map<string, number>();
    for (const row of liveRanks) {
      expect(row.taxonRank).toEqual(expect.any(String));
      expect(row.taxonRankID).toEqual(expect.any(Number));
      const existing = liveByName.get(row.taxonRank);
      if (existing !== undefined) {
        expect(existing).toBe(row.taxonRankID);
      }
      liveByName.set(row.taxonRank, row.taxonRankID);
      expect(resolveTaxonRank(row.taxonRank)).toEqual({
        id: row.taxonRankID,
        canonicalName: row.taxonRank,
      });
    }

    expect(liveByName.size).toBe(30);
    expect(new Set(liveByName.values()).size).toBe(28);
    expect(TAXON_RANKS).toHaveLength(30);
    expect(new Set(TAXON_RANKS.map((entry) => entry.id)).size).toBe(28);

    for (const entry of TAXON_RANKS) {
      expect(liveByName.get(entry.canonicalName)).toBe(entry.id);
    }
    expect(resolveTaxonRank('Phylum')).toEqual({ id: 30, canonicalName: 'Phylum' });
    expect(resolveTaxonRank('Phylum (Division)')).toEqual({
      id: 30,
      canonicalName: 'Phylum (Division)',
    });
    expect(resolveTaxonRank('Subphylum')).toEqual({ id: 40, canonicalName: 'Subphylum' });
    expect(resolveTaxonRank('Subphylum (Subdivision)')).toEqual({
      id: 40,
      canonicalName: 'Subphylum (Subdivision)',
    });
  });

  it('normalizes case, surrounding whitespace, and internal/non-breaking whitespace runs', () => {
    for (const entry of TAXON_RANKS) {
      expect(resolveTaxonRank(entry.canonicalName.toLowerCase())).toEqual(entry);
      expect(resolveTaxonRank(`  ${entry.canonicalName.toUpperCase()}  `)).toEqual(entry);
    }
    expect(resolveTaxonRank('  phylum  \u00a0 (division)\t')).toEqual({
      id: 30,
      canonicalName: 'Phylum (Division)',
    });
    expect(resolveTaxonRank('SUBPHYLUM\n\u00a0  (Subdivision)')).toEqual({
      id: 40,
      canonicalName: 'Subphylum (Subdivision)',
    });
  });

  it('returns undefined for blank or unrecognized names', () => {
    for (const input of [
      '',
      '   ',
      '\t\n\u00a0',
      'Division',
      'Clade',
      'Superkingdom',
      '__proto__',
    ]) {
      expect(resolveTaxonRank(input)).toBeUndefined();
    }
  });
});
