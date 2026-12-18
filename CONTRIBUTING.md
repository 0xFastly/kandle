# Contributing

Thanks for helping. Bug reports, new indicators, data sources and script functions are all welcome.

## Setup

You need Node.js 22.12 or later and pnpm.

```sh
pnpm install
pnpm dev        # the app on http://localhost:5173
pnpm test       # unit tests
pnpm build      # type check, production build, and the MCP server
```

## Where things live

- `src/data/`: market data sources. A new exchange or provider implements `DataSource` in `src/data/types.ts` and is registered in `src/data/sources.ts`.
- `src/chart/`: indicators, drawings and chart helpers.
- `src/script/`: the Kandle Script lexer, parser and runtime.
- `src/agent/` and `packages/mcp/`: the browser side of the agent bridge and the MCP server.
- `src/alerts/`, `src/replay/`, `src/layout/`: alerts, bar replay and multi-chart layouts.

## Pull requests

- Keep each pull request to one change, and add or update tests for it.
- `pnpm test` and `pnpm build` must pass.
- For a new data source, use the provider's official API only, and say whether its data is live or delayed.
- For a new script function, add a test that checks its output against an independent calculation.
- Don't copy code, text or assets from other charting products. Kandle is written from public documentation and its own tests.
- Translations of the README are welcome, and corrections from native speakers are welcome as pull requests. The English README is the source.

## AI assistance

You may use AI tools, but you must say so. Every pull request has an "AI assistance" section in its description, and you must fill it in:

- Say whether AI tools helped with the pull request.
- If they did, name the tool and model, and say what it did (code, tests, text, review).
- Confirm that you read and understand every line, and that you ran the tests yourself.

You stay responsible for the change. Be ready to explain any line in review. A pull request that leaves the section out, leaves it unfilled or answers it untruthfully will be closed without review. An automated check on each pull request flags a missing or unfilled section.

The same applies to issues and comments: say when text was written by an AI tool and you have not checked it.
