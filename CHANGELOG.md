# Changelog

All notable changes to this project. Each entry links to its full per-version file in [changelog/](changelog/).

## [0.3.0](changelog/0.3.x/0.3.0.md) — 2026-12-28 · ⚠️ Breaking

Replace byte-budget paging with caller-set limit paging, lift per-page trait citations into references[], add distribution place/quality filters, JSON-LD sources, rank descendants, and Red List routing, and harden selectors and non-presence notices.

## [0.2.2](changelog/0.2.x/0.2.2.md) — 2026-12-23

Reserve a 1-second deadline margin on optional enrichment reads, refine confirmed-taxon empty distribution notices, and add opt-in usage reporting.

## [0.2.1](changelog/0.2.x/0.2.1.md) — 2026-11-21

Match fuzzy taxon names by authorship and distinguish missing AphiaIDs from records with no evidence.

## [0.2.0](changelog/0.2.x/0.2.0.md) — 2026-10-28

Publishes the worms-marine-taxa-guide agent skill as the MCP resource skill://worms-marine-taxa-guide/SKILL.md, describes the marineOnly filters as marine-or-brackish, and moves to mcp-ts-core 0.13.18 (MCP SDK 2.4.0), which drops the per-request HTTP memory retention under Bun.

## [0.1.3](changelog/0.1.x/0.1.3.md) — 2026-10-24

WoRMS LSIDs, source filtering, and checklist continuation

## [0.1.2](changelog/0.1.x/0.1.2.md) — 2026-10-21

Compact content[] output, synonym-aware distributions with unaccepted-ID notices, taxon sources, substring vernacular search, a trait filter, and per-tool recovery hints.

## [0.1.1](changelog/0.1.x/0.1.1.md) — 2026-10-20 · 🛡️ Security

Resolve marine taxa and retrieve WoRMS taxonomic and biological evidence.
