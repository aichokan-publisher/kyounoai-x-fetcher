# xsh compatibility experiment — offline only

## Scope
Production X Scout stays unchanged. The user-facing six-tool schema, Cookie/snapshot backends, Dots schedule, note publishing and credentials are not changed.

Source reviewed: https://github.com/benoitpetit/xsh/tree/01bb2f049734ca1252b25af8ae8a5102b6689730 (search command and Tweet/Page models). The CLI includes write operations, browser credential extraction, fingerprinting and retry behavior. Do not grant it existing production cookies or install its MCP server. Current X Scout policy forbids evading access restrictions and stops on rate limits. No automatic fallback is introduced. A separate review is required before live execution, including X terms and the actual request, authentication, retry and credential-handling paths.

## What this PR implements
- Offline conversion of a bounded, already lawfully obtained public-post JSON export (Tweet array or structured Page) into existing POST_SCHEMA; candidate-only and untrusted.
- Exact time-window filtering, deduplication, explicit discarded-row counts and baseline overlap counts. Zero metrics are ambiguous and become null. Reposts with collapsed IDs are discarded, and relationship/text completeness is not overstated. Links are best-effort text extraction, not verified sources.
- No network, dependency, CLI install, subprocess, credential storage, workflow, snapshot publish or backend selection. Do not submit private/authenticated-only data to this public repository; use authorized public data locally.

Run: node --test tests/xsh-import.test.mjs

Call normalizeXshExport(exportJson,{start_time,end_time,retrieved_at}) with actual observation time, then compareXshToBaseline(result,baselinePosts) using same query and time window. Never commit raw exports or logs. Tests use synthetic records only.

## Adoption gates
1. Review pinned upstream source/dependencies; determine if permitted access can be demonstrated without bypassing restrictions or changing identity, fingerprints or rate-limit behavior. Do not run if an explicit access restriction exists. Prefer official/sanctioned sources.
2. With a permitted public-data export compare equal query/windows: unique valid IDs, new independent authors, links, missing fields, overlaps, primary-source confirmation and media gap. No recall claim from bounded samples.
3. Verify negative paths, credential isolation, cost and existing read-only contract; only then propose separately reviewed production adapter and MCP integration. Source Watch continues on failure. Keep existing mechanism unless improvement is demonstrated.

This is not a live integration, endpoint workaround, or evidence that search works.
