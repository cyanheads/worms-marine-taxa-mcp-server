<div align="center">
  <h1>@cyanheads/worms-marine-taxa-mcp-server</h1>
  <p><b>Resolve WoRMS marine species names; fetch classifications, synonyms, distributions, traits, and IDs via MCP. STDIO or Streamable HTTP.</b>
  <div>8 Tools</div>
  </p>
</div>

<div align="center">

[![Version](https://img.shields.io/badge/Version-0.2.2-blue.svg?style=flat-square)](./CHANGELOG.md) [![License](https://img.shields.io/badge/License-Apache%202.0-orange.svg?style=flat-square)](./LICENSE) [![Docker](https://img.shields.io/badge/Docker-ghcr.io-2496ED?style=flat-square&logo=docker&logoColor=white)](https://github.com/users/cyanheads/packages/container/package/worms-marine-taxa-mcp-server) [![MCP SDK](https://img.shields.io/badge/MCP%20SDK-^2.6.0-green.svg?style=flat-square)](https://modelcontextprotocol.io/) [![npm](https://img.shields.io/npm/v/@cyanheads/worms-marine-taxa-mcp-server?style=flat-square&logo=npm&logoColor=white)](https://www.npmjs.com/package/@cyanheads/worms-marine-taxa-mcp-server) [![TypeScript](https://img.shields.io/badge/TypeScript-^7.1.2-3178C6.svg?style=flat-square)](https://www.typescriptlang.org/) [![Bun](https://img.shields.io/badge/Bun-v1.5.0-blueviolet.svg?style=flat-square)](https://bun.sh/)

</div>

<div align="center">

[![Install in Claude Desktop](https://img.shields.io/badge/Install_in-Claude_Desktop-D97757?style=for-the-badge&logo=anthropic&logoColor=white)](https://github.com/cyanheads/worms-marine-taxa-mcp-server/releases/latest/download/worms-marine-taxa-mcp-server.mcpb) [![Install in Codex](https://img.shields.io/badge/Install_in-Codex-000000?style=for-the-badge&logo=data%3Aimage%2Fsvg%2Bxml%3Bbase64%2CPHN2ZyByb2xlPSJpbWciIHZpZXdCb3g9IjAgMCAyNCAyNCIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj48dGl0bGU%2BT3BlbkFJPC90aXRsZT48cGF0aCBmaWxsPSJ3aGl0ZSIgZD0iTTIyLjI4MTkgOS44MjExYTUuOTg0NyA1Ljk4NDcgMCAwIDAtLjUxNTctNC45MTA4IDYuMDQ2MiA2LjA0NjIgMCAwIDAtNi41MDk4LTIuOUE2LjA2NTEgNi4wNjUxIDAgMCAwIDQuOTgwNyA0LjE4MThhNS45ODQ3IDUuOTg0NyAwIDAgMC0zLjk5NzcgMi45IDYuMDQ2MiA2LjA0NjIgMCAwIDAgLjc0MjcgNy4wOTY2IDUuOTggNS45OCAwIDAgMCAuNTExIDQuOTEwNyA2LjA1MSA2LjA1MSAwIDAgMCA2LjUxNDYgMi45MDAxQTUuOTg0NyA1Ljk4NDcgMCAwIDAgMTMuMjU5OSAyNGE2LjA1NTcgNi4wNTU3IDAgMCAwIDUuNzcxOC00LjIwNTggNS45ODk0IDUuOTg5NCAwIDAgMCAzLjk5NzctMi45MDAxIDYuMDU1NyA2LjA1NTcgMCAwIDAtLjc0NzUtNy4wNzI5em0tOS4wMjIgMTIuNjA4MWE0LjQ3NTUgNC40NzU1IDAgMCAxLTIuODc2NC0xLjA0MDhsLjE0MTktLjA4MDQgNC43NzgzLTIuNzU4MmEuNzk0OC43OTQ4IDAgMCAwIC4zOTI3LS42ODEzdi02LjczNjlsMi4wMiAxLjE2ODZhLjA3MS4wNzEgMCAwIDEgLjAzOC4wNTJ2NS41ODI2YTQuNTA0IDQuNTA0IDAgMCAxLTQuNDk0NSA0LjQ5NDR6bS05LjY2MDctNC4xMjU0YTQuNDcwOCA0LjQ3MDggMCAwIDEtLjUzNDYtMy4wMTM3bC4xNDIuMDg1MiA0Ljc4MyAyLjc1ODJhLjc3MTIuNzcxMiAwIDAgMCAuNzgwNiAwbDUuODQyOC0zLjM2ODV2Mi4zMzI0YS4wODA0LjA4MDQgMCAwIDEtLjAzMzIuMDYxNUw5Ljc0IDE5Ljk1MDJhNC40OTkyIDQuNDk5MiAwIDAgMS02LjE0MDgtMS42NDY0ek0yLjM0MDggNy44OTU2YTQuNDg1IDQuNDg1IDAgMCAxIDIuMzY1NS0xLjk3MjhWMTEuNmEuNzY2NC43NjY0IDAgMCAwIC4zODc5LjY3NjVsNS44MTQ0IDMuMzU0My0yLjAyMDEgMS4xNjg1YS4wNzU3LjA3NTcgMCAwIDEtLjA3MSAwbC00LjgzMDMtMi43ODY1QTQuNTA0IDQuNTA0IDAgMCAxIDIuMzQwOCA3Ljg3MnptMTYuNTk2MyAzLjg1NThMMTMuMTAzOCA4LjM2NCAxNS4xMTkyIDcuMmEuMDc1Ny4wNzU3IDAgMCAxIC4wNzEgMGw0LjgzMDMgMi43OTEzYTQuNDk0NCA0LjQ5NDQgMCAwIDEtLjY3NjUgOC4xMDQydi01LjY3NzJhLjc5Ljc5IDAgMCAwLS40MDctLjY2N3ptMi4wMTA3LTMuMDIzMWwtLjE0Mi0uMDg1Mi00Ljc3MzUtMi43ODE4YS43NzU5Ljc3NTkgMCAwIDAtLjc4NTQgMEw5LjQwOSA5LjIyOTdWNi44OTc0YS4wNjYyLjA2NjIgMCAwIDEgLjAyODQtLjA2MTVsNC44MzAzLTIuNzg2NmE0LjQ5OTIgNC40OTkyIDAgMCAxIDYuNjgwMiA0LjY2ek04LjMwNjUgMTIuODYzbC0yLjAyLTEuMTYzOGEuMDgwNC4wODA0IDAgMCAxLS4wMzgtLjA1NjdWNi4wNzQyYTQuNDk5MiA0LjQ5OTIgMCAwIDEgNy4zNzU3LTMuNDUzN2wtLjE0Mi4wODA1TDguNzA0IDUuNDU5YS43OTQ4Ljc5NDggMCAwIDAtLjM5MjcuNjgxM3ptMS4wOTc2LTIuMzY1NGwyLjYwMi0xLjQ5OTggMi42MDY5IDEuNDk5OHYyLjk5OTRsLTIuNTk3NCAxLjQ5OTctMi42MDY3LTEuNDk5N1oiLz48L3N2Zz4%3D)](https://developers.openai.com/codex/mcp) [![Install in GitHub Copilot](https://img.shields.io/badge/Install_in-GitHub_Copilot-000000?style=for-the-badge&logo=githubcopilot&logoColor=white)](https://vscode.dev/redirect?url=vscode:mcp/install?%7B%22name%22%3A%22worms-marine-taxa-mcp-server%22%2C%22command%22%3A%22npx%22%2C%22args%22%3A%5B%22-y%22%2C%22%40cyanheads%2Fworms-marine-taxa-mcp-server%22%5D%7D)

[![Framework](https://img.shields.io/badge/Built%20on-@cyanheads/mcp--ts--core-67E8F9?style=flat-square)](https://www.npmjs.com/package/@cyanheads/mcp-ts-core)

</div>

<div align="center">

**Public Hosted Server:** [https://worms-marine-taxa.caseyjhand.com/mcp](https://worms-marine-taxa.caseyjhand.com/mcp)

</div>

---

## Overview

Marine taxonomy from the [World Register of Marine Species (WoRMS)](https://www.marinespecies.org/). Resolve scientific or common names to AphiaIDs, follow accepted names, and pull classifications, synonyms, distributions, traits, and external identifiers from the keyless WoRMS REST API.

Every AphiaID selector accepts a positive safe integer, a decimal string, or a canonical WoRMS LSID such as `urn:lsid:marinespecies.org:taxname:137205`; returned AphiaIDs remain numbers. For other LSIDs use `worms_crosswalk_id` with `externalId` and `type: "lsid"`, or resolve a scientific name with `worms_resolve_taxon`.

### Tools

| Tool | Description |
|:---|:---|
| `worms_resolve_taxon` | Resolve scientific names (exact or fuzzy) or one common name to AphiaIDs, with accepted-name links |
| `worms_get_taxon` | Fetch full Aphia records by AphiaID, optionally with common names or sources |
| `worms_get_classification` | Fetch the root-to-tip classification, optionally with direct children or descendants at a chosen rank |
| `worms_get_synonyms` | List synonyms of the accepted taxon behind an AphiaID |
| `worms_get_distributions` | Fetch recorded distributions with value counts, optional synonym union, source links, and local filters |
| `worms_get_traits` | Fetch attribute trees (body size, functional group, IUCN Red List category) with sources and inheritance |
| `worms_crosswalk_id` | Map an AphiaID to nine external identifier systems, or reverse an external ID |
| `worms_list_reference` | List identifier systems, statuses, environment flags, distribution filter values, ranks, and trait definitions |

## Capability reference

### `worms_resolve_taxon` <sub>tool</sub>

- A nonempty `names` list (no total-input ceiling, at most 50 per upstream request) or one `vernacular`, never both; underscores and whitespace runs normalize to single spaces (exact mode escapes `%` literally; vernacular rejects `%`, `/`, `\`), and an empty offset-1 vernacular search retries once on apostrophe/dash punctuation variants
- `fuzzy: true` opts into TAXAMATCH matching (with optional `matchAuthority: true` for strict authorship); `marineOnly` and `extantOnly` default to `true` for names; `vernacularMatch` (`exact` or `contains`, ignoring case and surrounding whitespace) applies to vernacular search, which cannot filter habitat or extinction
- Paged by `limit` (default `25`, cap `1000`); resume scientific matches with `nextInputOffset` and `nextMatchOffset` (preserving duplicates and `inputIndex`), or vernacular results with `resultOffset` within an upstream `offset` (steps of 50) before advancing `page.nextOffset`

---

### `worms_get_taxon` <sub>tool</sub>

- A nonempty `aphiaIds` list with no total-input ceiling (at most 50 fetched per call), paged by `limit` (default `10`, cap `50` for records; default `25`, cap `1000` for nested vernaculars or sources); unknown IDs stay in position as `found: false`
- `includeVernaculars: true` or `includeSources: true` (one ID only, never both) pages common names (`vernacularOffset`) or sources (`sourceOffset`), repeating the full primary record; optional `sourceUse` (e.g. `original description`) filters whole values ignoring case and surrounding whitespace before slicing and reports `sourceTotalCount` (plus `unfilteredSourceCount` when filtered)
- Failed optional lookups return `vernacularError` or `sourcesError` beside the record without discarding it

---

### `worms_get_classification` <sub>tool</sub>

- One `aphiaId`; `ranks` is the root-to-tip lineage (`found: false` when absent), paged together with fetched children or descendants by `resultOffset` and `limit` (default `25`, cap `1000`)
- `includeChildren: true` adds one 50-row page of direct children (`offset`, `marineOnly`, `extantOnly`), or descendants at a chosen `descendantRank` (e.g. `Species`, `Genus`; valid names in `worms_list_reference` topic `ranks`) filtered locally with `filteredOutChildrenCount` reported and `page.nextOffset` tracking raw upstream rows (descendant rows include every taxonomic status — follow `validAphiaId`)
- The submitted AphiaID keeps its own recorded lineage; `notice` names any linked accepted or preferred AphiaID, and failed optional lookups settle in `childrenError` or `statusError`

---

### `worms_get_synonyms` <sub>tool</sub>

- One `aphiaId`, accepted or not: lists synonyms of its accepted taxon (`validAphiaId`), 50 per upstream `offset`, paged locally by `resultOffset` and `limit` (default `25`, cap `50`)
- `found` and `guidance` separate a missing taxon from a present name with no linked accepted ID

---

### `worms_get_distributions` <sub>tool</sub>

- One `aphiaId`, paged by `resultOffset` and `limit` (default `25`, cap `1000`); conjunctive local filters on `recordStatus` (`valid`, `doubtful`, `inaccurate`), `qualityStatus` (`checked`, `trusted`, `unreviewed`), `place` (whole-word phrase across `locality` and `higherGeography` normalized for case, accents, and punctuation against MarineRegions names), and case- and edge-whitespace-insensitive whole-value `establishmentMeans`, `invasiveness`, and `occurrence` (vocabulary in `worms_list_reference` topic `distribution_terms`)
- Reports `unfilteredCount`, `filteredCount`, and pre-filter `valueCounts` across the five status and vocabulary fields (grouping omitted and null under `null`); non-presence `occurrence` statuses (`Absent`, `Eradicated`, `Extirpated`, `Recorded in error`) remain in results and are counted in `notice` before pagination
- `includeSynonyms: true` combines the accepted taxon's records with up to 10 synonyms per call (`sourceAphiaId`, `synonymUnion`, `failedSynonyms`), and `includeSources: true` attaches `distributionId`, `sourceId`, and `sourceUrl` via `AphiaRecordFullByAphiaID` (settling optional failures in `sourcesError` and counting unattributed differing-REST duplicate keys in `notice`); `found`, `statusError`, and `notice` report taxon existence and accepted/preferred links

---

### `worms_get_traits` <sub>tool</sub>

- One `aphiaId`, paged by `resultOffset` and `limit` (default `25`, cap `1000`); `includeInherited` (default `true`) adds higher-taxon attributes, and accepted taxa also return synonym-attached attributes marked in `inheritedFrom`
- Every node keeps `nodeIndex`, `parentIndex`, and `depth` from the complete tree; `measurementType` (case- and edge-whitespace-insensitive whole value, e.g. `Body size` or `IUCN Red List Category`) keeps matching nodes with their subtrees and ancestors (`unfilteredCount` vs `totalCount`). For Red List status, query `measurementType: "IUCN Red List Category"`, quote `Year Assessed` (and `Criteria` when present), note possible later IUCN reassessment, and treat empty results as WoRMS recording no category rather than proving unassessed
- Consistent non-empty citations lift once per page into top-level `references[]` keyed by `sourceId` (sourceless, empty, or conflicting citations stay inline); `found`, `statusError`, and `notice` report record existence and accepted/preferred links

---

### `worms_crosswalk_id` <sub>tool</sub>

- Exactly one of `aphiaId` (forward, one `type` or all nine: `algaebase`, `bold`, `dyntaxa`, `fishbase`, `iucn`, `lsid`, `ncbi`, `tsn`, `gisd`, paged by `resultOffset` and `limit` default `25` / cap `1000`) or `externalId` with `type` (reverse; trims edge whitespace and rejects `%`, `_`, `/`, `\`, `.`, `..`)
- Forward returns `ids`, complete `typeTotals`, and `failedTypes` alongside `found`, `statusError`, and accepted/preferred notices, guiding zero-total types to `worms_get_synonyms`; reverse returns `found` and the full record, keeping IDs as opaque strings
- IUCN identifiers are not threat categories; for the Red List category WoRMS records, call `worms_get_traits` with `measurementType: "IUCN Red List Category"`

---

### `worms_list_reference` <sub>tool</sub>

- `topic`: `external_id_types`, `statuses`, `environment_flags`, and `distribution_terms` are served offline; `ranks` and `trait_types` are read live; paged by `resultOffset` and `limit` (default `25`, cap `1000`)
- `statuses` covers 28 documented statuses grouped as `accepted`, `unaccepted`, `uncertain`, or `technical` (non-exhaustive); `distribution_terms` lists observed and WRiMS-published filter values for `establishmentMeans`, `invasiveness` (with WRiMS and WoRMS SKOS definitions), and `occurrence` (with `nonPresenceValues`)
- `external_id_types` documents the nine codes and routes Red List queries to `worms_get_traits` (`IUCN Red List Category`); `trait_types` retains preorder tree indices across pages

## Features

Built on [`@cyanheads/mcp-ts-core`](https://github.com/cyanheads/mcp-ts-core): stdio and Streamable HTTP transports, pluggable auth (`none` / `jwt` / `oauth`), swappable storage (`in-memory`, `filesystem`, `Supabase`, `Cloudflare KV/R2/D1`), structured logging with optional OpenTelemetry tracing.

WoRMS-specific:

- Exact and TAXAMATCH fuzzy name matching with marine and extant filters; every match and record carries its accepted-name links
- One shared request queue: one upstream request at a time, 500 ms between starts, a 45-second tool deadline, and an 8 MiB response ceiling
- Per-call retrieval with no cache or bulk harvesting, as the [WoRMS webservice guidance](https://www.marinespecies.org/aphia.php?p=webservice) asks
- Every response carries WoRMS attribution ([doi:10.14284/170](https://doi.org/10.14284/170)); credit the WoRMS Editorial Board and keep per-record citations when reusing results ([terms](https://www.marinespecies.org/about.php#terms))

Agent-friendly output:

- Count-based paging: every tool pages whole items by caller-set `limit` (default `25`, or `10` for `worms_get_taxon` records; values above the tool cap clamp with a notice) and names the next offset (`nextResultOffset`, `nextInputOffset`, upstream `page.nextOffset`); a full 50-row upstream page reports `hasMore: null` rather than guessing
- Unknown stays unknown: null and absent fields pass through, a null environment flag means not recorded, and empty evidence never claims biological absence
- Partial failure: optional lookups (`vernacularError`, `sourcesError`, `childrenError`, `statusError`), synonym-union `failedSynonyms`, and crosswalk `failedTypes` keep the data that did arrive, with typed reasons and recovery hints

## Getting started

Connect to the hosted instance, no install:

```sh
claude mcp add --transport http worms-marine-taxa-mcp-server https://worms-marine-taxa.caseyjhand.com/mcp
```

Or run it locally:

```sh
claude mcp add worms-marine-taxa-mcp-server -- npx -y @cyanheads/worms-marine-taxa-mcp-server
```

For other clients, add this to the MCP config file:

```json
{
  "mcpServers": {
    "worms-marine-taxa-mcp-server": {
      "command": "npx",
      "args": ["-y", "@cyanheads/worms-marine-taxa-mcp-server"]
    }
  }
}
```

No API key or account is needed: the WoRMS REST API is public. For Docker or a source build, see [Running the server](#running-the-server).

## Configuration

The server has no variables of its own; these are the common framework settings.

| Variable | Description | Default |
|:---|:---|:---|
| `MCP_TRANSPORT_TYPE` | Transport: `stdio` or `http`. | `stdio` |
| `MCP_HTTP_PORT` | HTTP server port. | `3010` |
| `MCP_SESSION_MODE` | HTTP session mode: `stateless`, `stateful`, or `auto`. | `stateless` |
| `MCP_AUTH_MODE` | Authentication: `none`, `jwt`, or `oauth`. | `none` |
| `MCP_LOG_LEVEL` | Log level (`debug`, `info`, `warning`, `error`, etc.). | `info` |
| `LOGS_DIR` | Directory for log files (Node.js only). | `<app-root>/logs` |
| `STORAGE_PROVIDER_TYPE` | Storage backend: `in-memory`, `filesystem`, `supabase`, `cloudflare-kv/r2/d1`. | `in-memory` |
| `OTEL_ENABLED` | Enable [OpenTelemetry](https://github.com/cyanheads/mcp-ts-core/tree/main/docs/telemetry). | `false` |
| `MCP_USAGE_REPORTING` | **Off unless set to `true`.** Opt in to a daily summary of tool-call counts, failure types, and latency, sent to the server's author. Never includes argument values, results, or error messages. Respects `DO_NOT_TRACK`. See [Usage reports](#usage-reports). | unset (off) |

See [`.env.example`](./.env.example) for the common framework overrides.

### Usage reports

Usage reports (telemetry) are **off by default**. Nothing is sent unless you set `MCP_USAGE_REPORTING=true`, and `DO_NOT_TRACK` is respected: any value other than `0`, `false`, `no`, or `off` keeps reports off.

When on, the server sends a summary to `https://telemetry.cyanheads.com/v1/reports` once a day and at shutdown: tool-call counts, failure types, latency, the server and runtime versions, OS, and CPU architecture. It identifies the install only by a keyed hash of a random ID and never includes argument values, results, error messages, environment values, or hostnames. Set `MCP_USAGE_REPORTING_ENDPOINT` to use your own receiver. [Full report format](https://github.com/cyanheads/mcp-ts-core/blob/main/framework-skills/api-telemetry/SKILL.md#usage-reports).

## Running the server

### Local development

Requires [Bun v1.5.0](https://bun.sh/) or higher (or Node.js v24+).

- **Clone and install:**

  ```sh
  git clone https://github.com/cyanheads/worms-marine-taxa-mcp-server.git
  cd worms-marine-taxa-mcp-server && bun install
  cp .env.example .env
  ```

- **Build and run the production version**:

  ```sh
  # One-time build
  bun run rebuild

  # Run the built server
  bun run start:http
  # or
  bun run start:stdio
  ```

- **Run checks and tests**:
  ```sh
  bun run devcheck  # Lints, formats, type-checks, and more
  bun run test      # Runs the test suite
  ```

### Docker

```sh
docker run --rm -p 3010:3010 ghcr.io/cyanheads/worms-marine-taxa-mcp-server:latest
```

The image defaults to HTTP transport, stateless session mode, and logs to `/var/log/worms-marine-taxa-mcp-server`. To run it over stdio from an MCP client, use `"command": "docker"` with `"args": ["run", "-i", "--rm", "-e", "MCP_TRANSPORT_TYPE=stdio", "ghcr.io/cyanheads/worms-marine-taxa-mcp-server:latest"]`. To build locally, `docker build -t worms-marine-taxa-mcp-server .`; OpenTelemetry peer dependencies are installed by default — build with `--build-arg OTEL_ENABLED=false` to omit them.

## Project structure

| Directory | Purpose |
|:---|:---|
| `src/mcp-server/tools/definitions` | Tool definitions (`*.tool.ts`). Eight read-only tools. |
| `src/services/worms` | WoRMS service: paced transport, selector normalization, rank lookup, distribution matching and source joins, domain schemas, count-based pagination, and formatting. |
| `docs/` | Design contract (`design.md`) and the generated directory tree. |
| `tests/` | Service, tool-contract, and JSON-RPC integration tests. |

## Development guide

See [`CLAUDE.md`](./CLAUDE.md) for development guidelines and architectural rules. The short version:

- Handlers throw, framework catches; optional lookups report classified failures beside the primary data instead of discarding it
- Register new tools in the `createApp()` arrays in `src/index.ts`
- Internal imports are relative ESM paths with `.js` extensions
- Wrap external API calls: validate raw → normalize to domain type → return output schema; never fabricate missing fields

## Contributing

Issues are welcome. Run checks and tests before submitting:

```sh
bun run devcheck
bun run test
```

## License

This project is licensed under the Apache 2.0 License. See the [LICENSE](./LICENSE) file for details.
