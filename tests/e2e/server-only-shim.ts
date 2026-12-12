import Module from "node:module";

// Allows invoking Next.js Server Component domain services directly against
// an isolated PostgreSQL instance inside Node E2E tests. Never imported by Next.js runtime.
type NodeModuleConstructor = typeof Module & {
  _load: (
    request: string,
    parent: NodeModule | null,
    isMain: boolean,
  ) => unknown;
};

const mod = Module as NodeModuleConstructor;
const originalLoad = mod._load.bind(mod);
mod._load = function patchedLoad(
  request: string,
  parent: NodeModule | null,
  isMain: boolean,
) {
  if (request === "server-only") {
    return {};
  }
  return originalLoad(request, parent, isMain);
};
