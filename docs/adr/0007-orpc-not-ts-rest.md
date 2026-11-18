# oRPC for the API contract, not ts-rest

**Status:** accepted (from D41, 2026-11-14)

The contract, server, client and OpenAPI output all come from oRPC, which speaks Standard Schema and therefore Zod 4 natively.

ts-rest 3.52 peers on Zod 3, Fastify 4 and React 18, while this stack is Zod 4, Fastify 5 and React 19, and its OpenAPI path runs through a Zod-3-only generator. `@orpc/server/fastify` targets Fastify 5 and `@orpc/react-query` accepts React 18.3 and later.

**Consequences:** the contract bundle is imported by the edge, so dependency-cruiser keeps Node core out of `packages/api-contract`. This supersedes the ts-rest pin that appeared in the original architecture table.
