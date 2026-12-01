---
title: Installation
description: Installing Apiary packages from npm.
---

## Runtime requirements

Apiary targets any runtime with modern Web Standard support: **Node.js 18+**,
**Deno**, **Bun**, or **Cloudflare Workers**. The core package has **no runtime
dependencies**.

## `@apiary-dev/core`

Install with your package manager of choice:

```bash
# pnpm
pnpm add @apiary-dev/core

# npm
npm install @apiary-dev/core

# yarn
yarn add @apiary-dev/core

# bun
bun add @apiary-dev/core
```

The npm package ships **ESM and CJS** bundles plus type declarations. Import
from either module system:

```ts
import { generateTimeSlots } from "@apiary-dev/core"; // ESM

const { rangesOverlap } = require("@apiary-dev/core"); // CJS
```

## `@apiary-dev/postgres`

The PostgreSQL adapter is a regular npm package. It depends on `pg`
(node-postgres), which you install alongside it:

```bash
pnpm add @apiary-dev/postgres pg
```

Then apply the migration and pass a `pg.Pool` to the repository. See the
[PostgreSQL guide](guides/postgres/) for the full setup.

## `@apiary-dev/server`

The transport-agnostic operations package. Pair it with an adapter such as
`@apiary-dev/postgres`:

```bash
pnpm add @apiary-dev/server
```

See the [Server Operations guide](guides/server-integration/) for wiring it into
your framework.

## `@apiary-dev/client`

The typed client for the server's REST handler. Add it to your frontend or any
consumer of the API:

```bash
pnpm add @apiary-dev/client
```

See the [`@apiary-dev/client` reference](reference/client/) for usage.

## `@apiary-dev/solid`

Unstyled, modular SolidJS widgets. Install alongside Solid:

```bash
pnpm add @apiary-dev/solid solid-js @solidjs/web
```

See the [`@apiary-dev/solid` reference](reference/solid/) for props and styling.

## ESM and CJS

Most packages (`core`, `postgres`, `server`, `client`) are authored in
TypeScript with `moduleResolution: "nodenext"` and published as dual ESM/CJS with
bundled type declarations, so no special transpilation is required.
`@apiary-dev/solid` is **ESM-only**, matching Solid 2's module format — use it
from an ESM bundler or runtime.

## Requirements of your bundler

Because the core package is zero-dependency and uses only standard APIs, it
tree-shakes cleanly in Vite, esbuild, Rollup, webpack, and tsup. The postgres
package should be used in server contexts where `node:` built-ins are
available.
