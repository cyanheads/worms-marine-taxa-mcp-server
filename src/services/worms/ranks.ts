/**
 * @fileoverview Static WoRMS taxonomic rank lookup table verified against AphiaTaxonRanksByID/-1.
 * @module services/worms/ranks
 */

export type TaxonRankEntry = {
  readonly id: number;
  readonly canonicalName: string;
};

/**
 * All 30 distinct taxonomic rank names across the 217 rows of WoRMS AphiaTaxonRanksByID/-1
 * (28 unique taxonRankIDs, zero name-to-ID collisions). Both botanical/zoological synonym pairs
 * (Phylum / Phylum (Division) -> 30, Subphylum / Subphylum (Subdivision) -> 40) are retained.
 */
export const TAXON_RANKS: readonly TaxonRankEntry[] = [
  { id: 10, canonicalName: 'Kingdom' },
  { id: 20, canonicalName: 'Subkingdom' },
  { id: 30, canonicalName: 'Phylum' },
  { id: 30, canonicalName: 'Phylum (Division)' },
  { id: 40, canonicalName: 'Subphylum' },
  { id: 40, canonicalName: 'Subphylum (Subdivision)' },
  { id: 50, canonicalName: 'Superclass' },
  { id: 60, canonicalName: 'Class' },
  { id: 70, canonicalName: 'Subclass' },
  { id: 80, canonicalName: 'Infraclass' },
  { id: 90, canonicalName: 'Superorder' },
  { id: 100, canonicalName: 'Order' },
  { id: 110, canonicalName: 'Suborder' },
  { id: 120, canonicalName: 'Infraorder' },
  { id: 130, canonicalName: 'Superfamily' },
  { id: 140, canonicalName: 'Family' },
  { id: 150, canonicalName: 'Subfamily' },
  { id: 160, canonicalName: 'Tribe' },
  { id: 170, canonicalName: 'Subtribe' },
  { id: 180, canonicalName: 'Genus' },
  { id: 190, canonicalName: 'Subgenus' },
  { id: 200, canonicalName: 'Section' },
  { id: 210, canonicalName: 'Subsection' },
  { id: 220, canonicalName: 'Species' },
  { id: 230, canonicalName: 'Subspecies' },
  { id: 240, canonicalName: 'Variety' },
  { id: 250, canonicalName: 'Subvariety' },
  { id: 260, canonicalName: 'Forma' },
  { id: 270, canonicalName: 'Subforma' },
  { id: 280, canonicalName: 'Mutatio' },
];

const rankByNormalizedName = new Map<string, TaxonRankEntry>(
  TAXON_RANKS.map((entry) => [entry.canonicalName.toLowerCase(), entry]),
);

/**
 * Resolve a caller-supplied taxonomic rank name case-insensitively after trimming and collapsing
 * internal whitespace runs. Returns undefined for blank or unrecognized names.
 */
export function resolveTaxonRank(raw: string): TaxonRankEntry | undefined {
  const normalized = raw.trim().replace(/\s+/g, ' ').toLowerCase();
  if (!normalized) return undefined;
  return rankByNormalizedName.get(normalized);
}
