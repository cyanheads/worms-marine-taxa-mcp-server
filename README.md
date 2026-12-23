<div align="center">
  <h1>@cyanheads/worms-marine-taxa-mcp-server</h1>
  <p><b>Resolve WoRMS marine species names; fetch classifications, synonyms, distributions, traits, and IDs via MCP. STDIO or Streamable HTTP.</b>
  <div>8 Tools</div>
  </p>
</div>

<div align="center">

[![Version](https://img.shields.io/badge/Version-0.2.2-blue.svg?style=flat-square)](./CHANGELOG.md) [![License](https://img.shields.io/badge/License-Apache%202.0-orange.svg?style=flat-square)](./LICENSE) [![Docker](https://img.shields.io/badge/Docker-ghcr.io-2496ED?style=flat-square&logo=docker&logoColor=white)](https://github.com/users/cyanheads/packages/container/package/worms-marine-taxa-mcp-server) [![MCP SDK](https://img.shields.io/badge/MCP%20SDK-^2.5.0-green.svg?style=flat-square)](https://modelcontextprotocol.io/) [![npm](https://img.shields.io/npm/v/@cyanheads/worms-marine-taxa-mcp-server?style=flat-square&logo=npm&logoColor=white)](https://www.npmjs.com/package/@cyanheads/worms-marine-taxa-mcp-server) [![TypeScript](https://img.shields.io/badge/TypeScript-^7.1.2-3178C6.svg?style=flat-square)](https://www.typescriptlang.org/) [![Bun](https://img.shields.io/badge/Bun-v1.4.4-blueviolet.svg?style=flat-square)](https://bun.sh/)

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
| `worms_get_classification` | Fetch the root-to-tip classification, optionally with direct children |
| `worms_get_synonyms` | List synonyms of the accepted taxon behind an AphiaID |
| `worms_get_distributions` | Fetch recorded distributions, filtered by status, establishment means, invasiveness, or occurrence |
| `worms_get_traits` | Fetch attribute trees (body size, functional group, conservation listings) with sources and inheritance |
| `worms_crosswalk_id` | Map an AphiaID to nine external identifier systems, or reverse an external ID |
| `worms_list_reference` | List identifier systems, statuses, environment flags, distribution filter values, ranks, and trait definitions |

## Capability reference

### `worms_resolve_taxon` <sub>tool</sub>

- A nonempty `names` list (no total-input ceiling, at most 50 per upstream request) or one `vernacular`, never both. `fuzzy: true` opts into TAXAMATCH matching; `marineOnly` and `extantOnly` default to `true` for names. Vernacular search matches a whole recorded common name, or with `vernacularMatch: "contains"` every recorded name containing the text (`grouper` finds no exact match but many by contains); it applies neither filter
- With `fuzzy: true`, set `matchAuthority: true` to require matching supplied authorship. It defaults to `false` in fuzzy mode. Incomplete authorship can miss under strict matching. Omit `matchAuthority` for exact and vernacular searches
- Each result keeps its `inputIndex` (duplicates included), every match with any kingdom, status, and accepted-name fields WoRMS supplies, and a `guidance` line on a miss. Continue with `nextInputOffset` and `nextMatchOffset`, keeping the matching options unchanged
- Vernacular results page with the upstream `offset` (1-based, steps of 50) and the local `resultOffset`

---

### `worms_get_taxon` <sub>tool</sub>

- A nonempty `aphiaIds` list with no total-input ceiling, at most 50 fetched per request; continue with `nextInputOffset` using the unchanged list. Unknown IDs stay in position as `found: false`; every submitted element is validated before fetching
- `includeVernaculars: true` (one ID only) adds common names, paged with `vernacularOffset`; a failed lookup returns `vernacularError` beside the record
- `includeSources: true` (one ID only, not with `includeVernaculars`) adds the taxon's sources, such as its `original description` and `basis of record`, with `reference`, `page`, `url`, `link`, `fulltext`, and `doi` verbatim. Optional `sourceUse: "original description"` filters whole use values ignoring case before `sourceOffset` and the byte budget; blanks omit the filter, populated values stay untrimmed. Continue `nextSourceOffset` with unchanged options to repeat the full primary record and reconstruct every selected row in order
- Successful source results report `sourceTotalCount` for the complete selected bibliography and `unfilteredSourceCount` only with an effective filter. Notices distinguish no matching use, an empty bibliography, and a past-end offset. A failed lookup returns `sourcesError` beside the record without counts; `sourceUse` is inactive without `includeSources`

---

### `worms_get_classification` <sub>tool</sub>

- One `aphiaId`; `ranks` is the root-to-tip lineage, with `found: false` when WoRMS has none
- `includeChildren: true` adds one 50-row page of direct children (`offset`, `marineOnly`, `extantOnly`), with authorship and accepted-name links where supplied. An empty upstream page can suggest relaxing active filters or returning to the first page. A failed children lookup returns `childrenError` beside the lineage
- The submitted AphiaID keeps its own recorded lineage. A `notice` names its linked accepted AphiaID, or the preferred AphiaID for an accepted alternative representation; a failed status lookup returns `statusError` beside the lineage

---

### `worms_get_synonyms` <sub>tool</sub>

- One `aphiaId`, accepted or not: synonyms are listed for its accepted taxon (`validAphiaId`), 50 per upstream `offset`
- `found` and `guidance` separate a missing taxon from a name with no known accepted ID

---

### `worms_get_distributions` <sub>tool</sub>

- One `aphiaId`; optional `recordStatus` (`valid`, `doubtful`, `inaccurate`), `establishmentMeans`, `invasiveness`, and `occurrence` filters combine with AND. `recordStatus` ignores case and surrounding whitespace and echoes its lowercase code; the others match case-insensitive whole values without trimming populated strings, with observed values in `worms_list_reference` topic `distribution_terms`. Blank filters are omitted
- `found: true` confirms the taxon record even when no distributions are returned. A confirmed missing record gives `found: false` and resolver guidance. A failed optional status read gives `found: null` and `statusError` beside the rows. Synonym union requires the status read to succeed
- Reports `unfilteredCount` and `filteredCount`; rows carry the locality, its MarineRegions `locationId`, and status fields in source order
- WoRMS attaches records to individual name usages, so by default the tool reads that AphiaID's own records. `includeSynonyms: true` combines the accepted taxon's records with those of its synonyms, 10 synonyms per call, each row tagged `sourceAphiaId`; `synonymUnion` reports the window, the `nextSynonymOffset` to continue from, and any `failedSynonyms`
- A `notice` names the linked accepted AphiaID or the preferred AphiaID for an accepted alternative representation

---

### `worms_get_traits` <sub>tool</sub>

- One `aphiaId`; `includeInherited` (default `true`) adds attributes recorded on higher taxa. On an accepted taxon WoRMS also returns attributes recorded on its synonyms whatever `includeInherited` is set to; `inheritedFrom` names the source taxon in both cases
- `found: true` confirms the taxon record even when no attributes are returned. A confirmed missing record gives `found: false` and resolver guidance. A failed optional status read gives `found: null` and `statusError` beside the attributes
- A `notice` names the linked accepted AphiaID or the preferred AphiaID for an accepted alternative representation
- Every node keeps `nodeIndex`, `parentIndex`, and `depth` from the full tree, so units and qualifiers stay attached to their values across pages; values and references are verbatim
- `measurementType` (case-insensitive whole value, such as `Body size`) keeps each matching node with its subtree and ancestors, indices unchanged; `totalCount` counts that set and `unfilteredCount` the whole tree

---

### `worms_crosswalk_id` <sub>tool</sub>

- Exactly one of `aphiaId` (forward) or `externalId` with `type` (reverse). Forward reads one `type` or all nine: `algaebase`, `bold`, `dyntaxa`, `fishbase`, `iucn`, `lsid`, `ncbi`, `tsn`, `gisd`
- Forward returns IDs for the submitted name usage, with complete fetched counts in `typeTotals` and individual lookup failures in `failedTypes` when at least one type answered. If a confirmed taxon has a zero-total type, follow the guidance to check its synonyms for that same type. A linked accepted or preferred AphiaID is reported in `notice`
- Forward `found` is `true` for a confirmed record, `false` for a confirmed miss, or `null` with `statusError` if the record check failed and identifier lookup continued. Reverse returns `found` and the full record on a hit. IDs stay opaque strings, leading zeros included

---

### `worms_list_reference` <sub>tool</sub>

- `topic`: `external_id_types`, `statuses`, `environment_flags`, and `distribution_terms` are served offline; `ranks` and `trait_types` are read live
- `statuses` covers the 28 statuses the WoRMS manual and REST API document, each with a one-line meaning and a `group` (`accepted`, `unaccepted`, `uncertain`, `technical`). A record's status can be the specific reason itself, such as `junior subjective synonym`, so test the group rather than `status === "unaccepted"`; the guide is non-exhaustive
- `distribution_terms` lists the `establishmentMeans`, `invasiveness`, and `occurrence` values observed in WoRMS distributions, for the whole-value filters of `worms_get_distributions`; the lists are non-exhaustive
- Pages with `resultOffset`; trait definitions keep their tree indices across pages

## Features

Built on [`@cyanheads/mcp-ts-core`](https://github.com/cyanheads/mcp-ts-core): stdio and Streamable HTTP transports, pluggable auth (`none` / `jwt` / `oauth`), swappable storage (`in-memory`, `filesystem`, `Supabase`, `Cloudflare KV/R2/D1`), structured logging with optional OpenTelemetry tracing.

WoRMS-specific:

- Exact and TAXAMATCH fuzzy name matching with marine and extant filters; every match and record carries its accepted-name links
- One shared request queue: one upstream request at a time, 500 ms between starts, a 45-second tool deadline, and an 8 MiB response ceiling
- Per-call retrieval with no cache or bulk harvesting, as the [WoRMS webservice guidance](https://www.marinespecies.org/aphia.php?p=webservice) asks
- Every response carries WoRMS attribution ([doi:10.14284/170](https://doi.org/10.14284/170)); credit the WoRMS Editorial Board and keep per-record citations when reusing results ([terms](https://www.marinespecies.org/about.php#terms))

Agent-friendly output:

- Byte-bounded pages: reads return whole items within a 24,000-byte response and name the next offset (`nextResultOffset`, `nextInputOffset`, upstream `page.nextOffset`); a full 50-row upstream page reports `hasMore: null` rather than guessing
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

Requires [Bun v1.4.4](https://bun.sh/) or higher (or Node.js v24+).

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
| `src/services/worms` | WoRMS service: paced transport, normalization, domain schemas, response budgeting, and formatting. |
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
