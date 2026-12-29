# worms-marine-taxa-mcp-server - Directory Structure

Generated on: 2026-12-29 01:17:12

```text
worms-marine-taxa-mcp-server/
├── .claude-plugin/
│   └── plugin.json
├── .codex-plugin/
│   ├── mcp.json
│   └── plugin.json
├── .github/
│   ├── ISSUE_TEMPLATE/
│   │   ├── bug_report.yml
│   │   ├── config.yml
│   │   └── feature_request.yml
│   ├── workflows/
│   │   └── codeql.yml
│   ├── CODE_OF_CONDUCT.md
│   ├── CONTRIBUTING.md
│   ├── FUNDING.yml
│   └── SECURITY.md
├── .vscode/
│   ├── extensions.json
│   └── settings.json
├── changelog/
│   ├── 0.1.x/
│   ├── 0.2.x/
│   ├── 0.3.x/
│   └── template.md
├── docs/
│   └── design.md
├── framework-skills/
│   ├── add-app-tool/
│   │   └── SKILL.md
│   ├── add-prompt/
│   │   └── SKILL.md
│   ├── add-resource/
│   │   └── SKILL.md
│   ├── add-service/
│   │   └── SKILL.md
│   ├── add-skill/
│   │   └── SKILL.md
│   ├── add-test/
│   │   └── SKILL.md
│   ├── add-tool/
│   │   └── SKILL.md
│   ├── api-auth/
│   │   └── SKILL.md
│   ├── api-canvas/
│   │   └── SKILL.md
│   ├── api-config/
│   │   └── SKILL.md
│   ├── api-context/
│   │   └── SKILL.md
│   ├── api-errors/
│   │   └── SKILL.md
│   ├── api-linter/
│   │   └── SKILL.md
│   ├── api-mirror/
│   │   └── SKILL.md
│   ├── api-services/
│   │   ├── references/
│   │   │   ├── graph.md
│   │   │   ├── llm.md
│   │   │   └── speech.md
│   │   └── SKILL.md
│   ├── api-telemetry/
│   │   └── SKILL.md
│   ├── api-testing/
│   │   └── SKILL.md
│   ├── api-utils/
│   │   ├── references/
│   │   │   ├── formatting.md
│   │   │   ├── parsing.md
│   │   │   └── security.md
│   │   └── SKILL.md
│   ├── api-workers/
│   │   └── SKILL.md
│   ├── code-simplifier/
│   │   └── SKILL.md
│   ├── design-mcp-server/
│   │   └── SKILL.md
│   ├── field-test/
│   │   └── SKILL.md
│   ├── git-wrapup/
│   │   └── SKILL.md
│   ├── maintenance/
│   │   └── SKILL.md
│   ├── orchestrations/
│   │   ├── workflows/
│   │   │   ├── field-test-fix.md
│   │   │   ├── fix-wrapup-release.md
│   │   │   ├── greenfield-build.md
│   │   │   └── maintenance-release.md
│   │   └── SKILL.md
│   ├── polish-docs-meta/
│   │   ├── references/
│   │   │   ├── agent-protocol.md
│   │   │   ├── package-meta.md
│   │   │   ├── readme.md
│   │   │   └── server-json.md
│   │   └── SKILL.md
│   ├── release-and-publish/
│   │   └── SKILL.md
│   ├── release-pr-review/
│   │   └── SKILL.md
│   ├── report-issue-framework/
│   │   └── SKILL.md
│   ├── report-issue-local/
│   │   └── SKILL.md
│   ├── security-pass/
│   │   └── SKILL.md
│   ├── setup/
│   │   └── SKILL.md
│   ├── techniques/
│   │   ├── references/
│   │   │   └── outline-on-overflow.md
│   │   └── SKILL.md
│   └── tool-defs-analysis/
│       └── SKILL.md
├── scripts/
│   ├── build-changelog.ts
│   ├── build.ts
│   ├── check-dependency-specifiers.ts
│   ├── check-docs-sync.ts
│   ├── check-framework-antipatterns.ts
│   ├── check-skill-versions.ts
│   ├── check-skills-sync.ts
│   ├── clean-mcpb.ts
│   ├── clean.ts
│   ├── devcheck.ts
│   ├── install-otel.ts
│   ├── lint-mcp.ts
│   ├── lint-packaging.ts
│   ├── list-skills.ts
│   ├── release-github.ts
│   └── tree.ts
├── skills/
│   └── worms-marine-taxa-guide/
│       └── SKILL.md
├── src/
│   ├── mcp-server/
│   │   ├── prompts/
│   │   │   └── definitions/
│   │   ├── resources/
│   │   │   └── definitions/
│   │   └── tools/
│   │       └── definitions/
│   │           ├── crosswalk-id.tool.ts
│   │           ├── get-classification.tool.ts
│   │           ├── get-distributions.tool.ts
│   │           ├── get-synonyms.tool.ts
│   │           ├── get-taxon.tool.ts
│   │           ├── get-traits.tool.ts
│   │           ├── list-reference.tool.ts
│   │           └── resolve-taxon.tool.ts
│   ├── services/
│   │   └── worms/
│   │       ├── distributions.ts
│   │       ├── format.ts
│   │       ├── index.ts
│   │       ├── pagination.ts
│   │       ├── ranks.ts
│   │       ├── schemas.ts
│   │       ├── selectors.ts
│   │       ├── transport.ts
│   │       └── worms-service.ts
│   └── index.ts
├── tests/
│   ├── fixtures/
│   │   ├── AphiaAttributeKeysByID_0.json
│   │   ├── AphiaAttributesByAphiaID_107381.json
│   │   ├── AphiaAttributesByAphiaID_126436.json
│   │   ├── AphiaAttributesByAphiaID_127029.json
│   │   ├── AphiaAttributesByAphiaID_137205.json
│   │   ├── AphiaDistributionsByAphiaID_107381.json
│   │   ├── AphiaRecordsByAphiaIDs_12.json
│   │   ├── AphiaRecordsByTaxonRankID_180_belongsTo_106763_offset_1.json
│   │   ├── AphiaRecordsByTaxonRankID_220_belongsTo_106763_offset_1.json
│   │   ├── AphiaRecordsByTaxonRankID_220_belongsTo_106763_offset_51.json
│   │   ├── AphiaRecordsByTaxonRankID_220_belongsTo_205755_offset_1.json
│   │   ├── AphiaTaxonRanksByID_-1.json
│   │   ├── full-1.jsonld.json
│   │   ├── full-103732.jsonld.json
│   │   ├── full-107381.jsonld.json
│   │   ├── full-140656.jsonld.json
│   │   ├── full-145721.jsonld.json
│   │   ├── full-836033.jsonld.json
│   │   ├── rest-distributions-103732.json
│   │   ├── rest-distributions-106401.json
│   │   ├── rest-distributions-126436.json
│   │   ├── rest-distributions-140656.json
│   │   ├── rest-distributions-145721.json
│   │   ├── rest-distributions-539093.json
│   │   ├── rest-distributions-605706.json
│   │   ├── rest-synonyms-836033.json
│   │   ├── worms-33-exact-carcinus-maenas.json
│   │   ├── worms-33-external-ids-all-9.json
│   │   ├── worms-34-distributions-836033.json
│   │   ├── worms-34-extid-5195-plain.json
│   │   ├── worms-34-vernacular-blueringed-hyphen.json
│   │   ├── worms-34-vernacular-pelicans-curly.json
│   │   └── worms-34-vernacular-rissos-straight.json
│   ├── fuzz/
│   ├── helpers/
│   │   ├── evidence-stdio-upstream.ts
│   │   └── worms.ts
│   ├── integration/
│   │   └── worms-stdio.test.ts
│   ├── prompts/
│   ├── resources/
│   ├── scripts/
│   │   └── bundle-agent-docs.test.ts
│   ├── services/
│   │   ├── distributions.test.ts
│   │   ├── format.test.ts
│   │   ├── ranks.test.ts
│   │   └── transport.test.ts
│   ├── smoke/
│   └── tools/
│       ├── budget.test.ts
│       ├── descendant-rank.test.ts
│       ├── list-reference.taxonomy.test.ts
│       ├── pagination.test.ts
│       ├── path-selectors.test.ts
│       ├── trait-references.test.ts
│       └── worms-evidence.test.ts
├── .dockerignore
├── .env.example
├── .gitattributes
├── .gitignore
├── .mcpbignore
├── AGENTS.md
├── biome.json
├── bun.lock
├── bunfig.toml
├── CHANGELOG.md
├── CITATION.cff
├── CLAUDE.md
├── devcheck.config.json
├── Dockerfile
├── knip.jsonc
├── LICENSE
├── manifest.json
├── mcp.json
├── package.json
├── plugin.json
├── README.md
├── server.json
├── tsconfig.build.json
├── tsconfig.json
├── tsconfig.scripts.json
└── vitest.config.ts
```

_Note: This tree excludes files and directories matched by .gitignore and default patterns._
