import path from "node:path";
import fs from "node:fs/promises";
import { parse } from "@babel/parser";
import traverseModule from "@babel/traverse";

export type DependencyEdge = {
  fromPath: string;
  toPath: string;
  kind: "import";
};

export type RealityAnalysis = {
  jsTsFiles: string[];
  edges: DependencyEdge[];
  coreFiles: Array<{ path: string; indegree: number }>;
  isolatedModules: string[];
  unusedFiles: string[];
  stats: {
    jsTsFileCount: number;
    edgeCount: number;
    entrypoints: string[];
    entrypointsDetected: boolean;
  };
};

export type BuildRealityInput = {
  rootPath: string;
  files: Array<{ path: string; isJsTs: boolean }>;
};

export async function analyzeReality(input: BuildRealityInput): Promise<RealityAnalysis> {
  const jsTsFiles = input.files.filter((f) => f.isJsTs).map((f) => f.path);
  const jsTsSet = new Set(jsTsFiles);

  const edges: DependencyEdge[] = [];
  const depsByFrom = new Map<string, Set<string>>();

  await Promise.all(
    jsTsFiles.map(async (rel) => {
      const full = path.join(input.rootPath, rel);
      const code = await safeReadText(full);
      if (!code) return;
      const specs = extractRelativeImportSpecs(code);
      for (const spec of specs) {
        const resolved = resolveRelativeImport(rel, spec, jsTsSet);
        if (!resolved) continue;
        edges.push({ fromPath: rel, toPath: resolved, kind: "import" });
        let set = depsByFrom.get(rel);
        if (!set) {
          set = new Set();
          depsByFrom.set(rel, set);
        }
        set.add(resolved);
      }
    })
  );

  // De-dupe edges (parallel parsing can push duplicates).
  const unique = new Map<string, DependencyEdge>();
  for (const e of edges) unique.set(`${e.fromPath}→${e.toPath}`, e);
  const dedupedEdges = [...unique.values()].sort((a, b) =>
    a.fromPath === b.fromPath ? a.toPath.localeCompare(b.toPath) : a.fromPath.localeCompare(b.fromPath)
  );

  const indegree = new Map<string, number>();
  const outdegree = new Map<string, number>();
  for (const f of jsTsFiles) {
    indegree.set(f, 0);
    outdegree.set(f, 0);
  }
  for (const e of dedupedEdges) {
    indegree.set(e.toPath, (indegree.get(e.toPath) ?? 0) + 1);
    outdegree.set(e.fromPath, (outdegree.get(e.fromPath) ?? 0) + 1);
  }

  const coreFiles = [...indegree.entries()]
    .map(([p, n]) => ({ path: p, indegree: n }))
    .sort((a, b) => b.indegree - a.indegree || a.path.localeCompare(b.path))
    .slice(0, 25);

  const isolatedModules = jsTsFiles
    .filter((p) => (indegree.get(p) ?? 0) === 0 && (outdegree.get(p) ?? 0) === 0)
    .sort();

  const entrypoints = await inferEntrypoints(input.rootPath, jsTsSet);
  const hasEntrypoints = entrypoints.length > 0;
  const reachable = hasEntrypoints ? graphReachable(entrypoints, depsByFrom) : new Set<string>();
  const unusedFiles = hasEntrypoints ? jsTsFiles.filter((p) => !reachable.has(p)).sort() : [];

  return {
    jsTsFiles,
    edges: dedupedEdges,
    coreFiles,
    isolatedModules,
    unusedFiles,
    stats: {
      jsTsFileCount: jsTsFiles.length,
      edgeCount: dedupedEdges.length,
      entrypoints,
      entrypointsDetected: hasEntrypoints
    }
  };
}

function extractRelativeImportSpecs(code: string): string[] {
  try {
    const ast = parse(code, {
      sourceType: "unambiguous",
      plugins: ["typescript", "jsx", "importAttributes", "decorators-legacy"]
    });

    const specs: string[] = [];
    const traverse: any = (traverseModule as any).default ?? (traverseModule as any);
    traverse(ast, {
      ImportDeclaration(p: any) {
        const v = p.node.source.value;
        if (typeof v === "string" && isRelative(v)) specs.push(v);
      },
      ExportNamedDeclaration(p: any) {
        const src = p.node.source?.value;
        if (typeof src === "string" && isRelative(src)) specs.push(src);
      },
      ExportAllDeclaration(p: any) {
        const v = p.node.source.value;
        if (typeof v === "string" && isRelative(v)) specs.push(v);
      },
      CallExpression(p: any) {
        // require("./x")
        const callee = p.node.callee;
        if (callee.type !== "Identifier" || callee.name !== "require") return;
        const arg = p.node.arguments[0];
        if (!arg || arg.type !== "StringLiteral") return;
        if (isRelative(arg.value)) specs.push(arg.value);
      },
      Import(p: any) {
        // dynamic import("./x")
        const parent = p.parentPath?.node;
        if (!parent || parent.type !== "CallExpression") return;
        const arg = parent.arguments[0];
        if (!arg || arg.type !== "StringLiteral") return;
        if (isRelative(arg.value)) specs.push(arg.value);
      }
    });

    return specs;
  } catch {
    return [];
  }
}

function resolveRelativeImport(fromRelPath: string, spec: string, jsTsSet: Set<string>): string | null {
  if (!isRelative(spec)) return null;
  const fromDir = path.posix.dirname(toPosix(fromRelPath));
  const normalizedSpec = toPosix(spec);
  const rawTarget = path.posix.normalize(path.posix.join(fromDir, normalizedSpec));

  // Direct file hit
  if (jsTsSet.has(rawTarget)) return rawTarget;

  const candidates: string[] = [];
  const hasExt = path.posix.extname(rawTarget).length > 0;
  const extensions = [".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs", ".mts", ".cts"];
  if (!hasExt) {
    for (const ext of extensions) {
      candidates.push(rawTarget + ext);
    }
    for (const ext of extensions) {
      candidates.push(path.posix.join(rawTarget, "index" + ext));
    }
  } else {
    candidates.push(rawTarget);
  }

  for (const c of candidates) {
    if (jsTsSet.has(c)) return c;
  }
  return null;
}

async function inferEntrypoints(rootPath: string, jsTsSet: Set<string>): Promise<string[]> {
  const hits = new Set<string>();

  // package.json hints
  const pkgPath = path.join(rootPath, "package.json");
  try {
    const raw = await fs.readFile(pkgPath, "utf8");
    const pkg = JSON.parse(raw) as any;
    for (const v of [pkg?.main, pkg?.module]) {
      if (typeof v === "string") addEntrypoint(hits, v, jsTsSet);
    }
    collectExportsStrings(pkg?.exports).forEach((v) => addEntrypoint(hits, v, jsTsSet));
  } catch {
    // ignore
  }

  // Common roots
  const common = [
    "src/index",
    "src/main",
    "src/app",
    "index",
    "main",
    "app"
  ];
  const entryExtensions = [".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs", ".mts", ".cts"];
  for (const base of common) {
    for (const ext of entryExtensions) addEntrypoint(hits, base + ext, jsTsSet);
  }

  // Monorepos / nested apps: look for common entry filenames anywhere in the tree.
  const commonRe = [
    /(^|\/)src\/(index|main|app)\.(ts|tsx|js|jsx|mjs|cjs|mts|cts)$/,
    /(^|\/)(index|main|app)\.(ts|tsx|js|jsx|mjs|cjs|mts|cts)$/
  ];
  for (const rel of jsTsSet) {
    const p = toPosix(rel);
    if (commonRe.some((re) => re.test(p))) hits.add(p);
  }

  return [...hits].sort();
}

function addEntrypoint(hits: Set<string>, rel: string, jsTsSet: Set<string>) {
  const p = toPosix(rel).replace(/^\.\//, "");
  if (jsTsSet.has(p)) hits.add(p);
}

function collectExportsStrings(exportsField: unknown): string[] {
  const out: string[] = [];
  if (!exportsField) return out;
  if (typeof exportsField === "string") return [exportsField];
  if (Array.isArray(exportsField)) {
    for (const v of exportsField) out.push(...collectExportsStrings(v));
    return out;
  }
  if (typeof exportsField === "object") {
    for (const v of Object.values(exportsField as Record<string, unknown>)) out.push(...collectExportsStrings(v));
  }
  return out;
}

function graphReachable(entrypoints: string[], depsByFrom: Map<string, Set<string>>): Set<string> {
  const seen = new Set<string>();
  const stack = [...entrypoints];
  while (stack.length) {
    const cur = stack.pop()!;
    if (seen.has(cur)) continue;
    seen.add(cur);
    const deps = depsByFrom.get(cur);
    if (!deps) continue;
    for (const d of deps) stack.push(d);
  }
  return seen;
}

function isRelative(spec: string): boolean {
  return spec.startsWith("./") || spec.startsWith("../");
}

function toPosix(p: string): string {
  return p.split(path.sep).join(path.posix.sep);
}

async function safeReadText(fullPath: string): Promise<string | null> {
  try {
    return await fs.readFile(fullPath, "utf8");
  } catch {
    return null;
  }
}
