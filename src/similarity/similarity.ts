import type { StorageEngine } from "../storage/engine.js";
import {
  getAllTraces,
  getNode,
  getTrace,
  getTraceEdges,
  getTraceNodes,
  searchNodes,
  type NodeRow,
  type TraceRow,
} from "../storage/queries.js";
import { explainDecision } from "../explain/explain.js";
import { sha256 } from "../util/hashing.js";

export type SimilarDecision = {
  node: NodeRow;
  trace: TraceRow;
  score: number;
  reasons: {
    text: number;
    tags: number;
    signature: boolean;
  };
};

export type SimilarityOptions = {
  scope: "trace" | "all";
  limit: number;
  depth: number;
  maxTraces: number;
};

export type RiskAssessment = {
  decision: NodeRow;
  novelty: boolean;
  similar_failures: SimilarDecision[];
  signature_failed_match: boolean;
  warnings: string[];
};

type TraceContext = {
  nodes: NodeRow[];
  edges: ReturnType<typeof getTraceEdges>;
  signatureByDecision: Map<string, string>;
};

export function findSimilarDecisions(
  engine: StorageEngine,
  decisionNodeId: string,
  options: SimilarityOptions
): SimilarDecision[] {
  const decision = getNode(engine, decisionNodeId);
  if (!decision) {
    throw new Error(`Decision node ${decisionNodeId} not found`);
  }

  const baseTrace = getTrace(engine, decision.trace_id);
  if (!baseTrace) {
    throw new Error(`Trace ${decision.trace_id} not found`);
  }

  const baseContext = getTraceContext(engine, decision.trace_id, options.depth);
  const baseSignature = baseContext.signatureByDecision.get(decisionNodeId);
  if (!baseSignature) {
    throw new Error(`Signature for ${decisionNodeId} not found`);
  }

  const baseTokens = tokenize(decision.summary);
  const baseTags = parseTags(baseTrace.tags_json);

  const candidates = searchNodes(engine, {
    traceId: options.scope === "trace" ? decision.trace_id : undefined,
    type: "Decision",
    text: baseTokens.join(" "),
    limit: Math.max(options.limit * 3, 30),
    offset: 0,
  }).filter((node) => node.node_id !== decisionNodeId);

  const traceMap = new Map<string, TraceRow>();
  if (options.scope === "all") {
    const traces = getAllTraces(engine).slice(0, options.maxTraces);
    for (const trace of traces) {
      traceMap.set(trace.trace_id, trace);
    }
  } else {
    traceMap.set(baseTrace.trace_id, baseTrace);
  }

  const scored = candidates
    .map((node) => {
      const trace = traceMap.get(node.trace_id) ?? getTrace(engine, node.trace_id);
      if (!trace) return null;

      const context = getTraceContext(engine, node.trace_id, options.depth);

      const signature = context.signatureByDecision.get(node.node_id);
      const signatureMatch = signature === baseSignature;

      const textScore = tokenSimilarity(baseTokens, tokenize(node.summary));
      const tagScore = tagOverlap(baseTags, parseTags(trace.tags_json));

      const score = 0.5 * (signatureMatch ? 1 : 0) + 0.4 * textScore + 0.1 * tagScore;

      return {
        node,
        trace,
        score,
        reasons: {
          text: textScore,
          tags: tagScore,
          signature: signatureMatch,
        },
      } as SimilarDecision;
    })
    .filter((item): item is SimilarDecision => Boolean(item));

  return scored.sort((a, b) => b.score - a.score).slice(0, options.limit);
}

export function assessDecisionRisk(
  engine: StorageEngine,
  decisionNodeId: string,
  options: SimilarityOptions & { threshold: number }
): RiskAssessment {
  const decision = getNode(engine, decisionNodeId);
  if (!decision) {
    throw new Error(`Decision node ${decisionNodeId} not found`);
  }

  const similar = findSimilarDecisions(engine, decisionNodeId, options);
  const matching = similar.filter((item) => item.score >= options.threshold);

  const similarFailures = matching.filter((item) => item.trace.status === "fail");

  const signatureFailedMatch = hasFailedSignatureMatch(
    engine,
    decisionNodeId,
    options.depth,
    options.maxTraces
  );

  const novelty = matching.length === 0;
  const warnings: string[] = [];
  if (novelty) warnings.push("no_similar_decisions");
  if (similarFailures.length > 0) warnings.push("similar_decisions_failed");
  if (signatureFailedMatch) warnings.push("signature_match_failed_trace");

  return {
    decision,
    novelty,
    similar_failures: similarFailures,
    signature_failed_match: signatureFailedMatch,
    warnings,
  };
}

function loadTraceContext(engine: StorageEngine, traceId: string, depth: number): TraceContext {
  const nodes = getTraceNodes(engine, traceId);
  const edges = getTraceEdges(engine, traceId);
  const signatureByDecision = new Map<string, string>();

  for (const node of nodes) {
    if (node.type !== "Decision") continue;
    const signature = computeDecisionSignature(node.node_id, nodes, edges, depth);
    signatureByDecision.set(node.node_id, signature);
  }

  return { nodes, edges, signatureByDecision };
}

const traceContextCache = new WeakMap<StorageEngine, Map<string, Map<number, TraceContext>>>();

export function invalidateTraceContext(engine: StorageEngine, traceId?: string): void {
  const engineCache = traceContextCache.get(engine);
  if (!engineCache) return;
  if (!traceId) {
    traceContextCache.delete(engine);
    return;
  }
  engineCache.delete(traceId);
  if (engineCache.size === 0) {
    traceContextCache.delete(engine);
  }
}

function getTraceContext(engine: StorageEngine, traceId: string, depth: number): TraceContext {
  let engineCache = traceContextCache.get(engine);
  if (!engineCache) {
    engineCache = new Map();
    traceContextCache.set(engine, engineCache);
  }

  let depthCache = engineCache.get(traceId);
  if (!depthCache) {
    depthCache = new Map();
    engineCache.set(traceId, depthCache);
  }

  const cached = depthCache.get(depth);
  if (cached) return cached;

  const context = loadTraceContext(engine, traceId, depth);
  depthCache.set(depth, context);
  return context;
}

function computeDecisionSignature(
  decisionNodeId: string,
  nodes: NodeRow[],
  edges: ReturnType<typeof getTraceEdges>,
  depth: number
): string {
  const explanation = explainDecision(decisionNodeId, nodes, edges, [], depth);
  const parts = [
    explanation.decision_node.summary,
    ...explanation.assumptions.map((node) => node.summary),
    ...explanation.evidence.map((node) => node.summary),
    ...explanation.alternatives.map((node) => node.summary),
    ...explanation.checks.map((node) => node.summary),
  ]
    .map(normalizeText)
    .filter(Boolean)
    .sort();

  return sha256(parts.join("|"));
}

function hasFailedSignatureMatch(
  engine: StorageEngine,
  decisionNodeId: string,
  depth: number,
  maxTraces: number
): boolean {
  const decision = getNode(engine, decisionNodeId);
  if (!decision) return false;

  const baseContext = getTraceContext(engine, decision.trace_id, depth);
  const baseSignature = baseContext.signatureByDecision.get(decisionNodeId);
  if (!baseSignature) return false;

  const failedTraces = getAllTraces(engine)
    .filter((trace) => trace.status === "fail")
    .slice(0, maxTraces);
  for (const trace of failedTraces) {
    const context = getTraceContext(engine, trace.trace_id, depth);
    for (const signature of context.signatureByDecision.values()) {
      if (signature === baseSignature) return true;
    }
  }

  return false;
}

function parseTags(tagsJson: string | null): string[] {
  if (!tagsJson) return [];
  try {
    const parsed = JSON.parse(tagsJson);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function tokenize(text: string): string[] {
  return normalizeText(text)
    .split(" ")
    .filter(Boolean);
}

function normalizeText(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function tokenSimilarity(a: string[], b: string[]): number {
  if (a.length === 0 || b.length === 0) return 0;
  const setA = new Set(a);
  const setB = new Set(b);
  let intersection = 0;
  for (const token of setA) {
    if (setB.has(token)) intersection += 1;
  }
  const union = new Set([...setA, ...setB]).size;
  return union === 0 ? 0 : intersection / union;
}

function tagOverlap(a: string[], b: string[]): number {
  if (a.length === 0 || b.length === 0) return 0;
  const setA = new Set(a);
  let intersection = 0;
  for (const tag of b) {
    if (setA.has(tag)) intersection += 1;
  }
  const denom = Math.max(a.length, b.length);
  return denom === 0 ? 0 : intersection / denom;
}
