import { z } from "zod";

export const nodeTypeEnum = z.enum([
  "Intent",
  "Assumption",
  "Observation",
  "Option",
  "Decision",
  "Action",
  "Verification",
  "Outcome",
  "HumanOverride",
]);

export const relationTypeEnum = z.enum([
  "depends_on",
  "justified_by",
  "validated_by",
  "contradicted_by",
  "causes",
  "supersedes",
  "derived_from",
]);

export const redactionLevelEnum = z.enum(["internal", "scrubbed", "public"]);

const jsonRecord = z.record(z.string(), z.unknown());

export const traceStartInputSchema = z.object({
  trace_id: z.string().optional(),
  workflow_id: z.string().optional(),
  actor: z.string().optional(),
  intent: z.string(),
  tags: z.array(z.string()).optional().default([]),
  metadata: jsonRecord.optional().default({}),
  started_at: z.number().int().optional(),
});

export const traceStartOutputSchema = z.object({
  ok: z.literal(true),
  trace_id: z.string(),
});

export const traceAddNodeInputSchema = z.object({
  trace_id: z.string(),
  node_id: z.string().optional(),
  type: nodeTypeEnum,
  summary: z.string(),
  data: jsonRecord.optional().default({}),
  confidence: z.number().min(0).max(1).optional(),
  metadata: jsonRecord.optional().default({}),
  created_at: z.number().int().optional(),
});

export const traceAddNodeOutputSchema = z.object({
  ok: z.literal(true),
  node_id: z.string(),
});

export const traceAddEdgeInputSchema = z.object({
  trace_id: z.string(),
  edge_id: z.string().optional(),
  from_node_id: z.string(),
  to_node_id: z.string(),
  relation_type: relationTypeEnum,
  data: jsonRecord.optional().default({}),
  created_at: z.number().int().optional(),
});

export const traceAddEdgeOutputSchema = z.object({
  ok: z.literal(true),
  edge_id: z.string(),
});

export const traceAttachArtifactInputSchema = z.object({
  trace_id: z.string(),
  artifact_id: z.string().optional(),
  node_id: z.string().optional(),
  artifact_type: z.string(),
  content: z.string(),
  redaction_level: redactionLevelEnum.optional().default("internal"),
  metadata: jsonRecord.optional().default({}),
  created_at: z.number().int().optional(),
});

export const traceAttachArtifactOutputSchema = z.object({
  ok: z.literal(true),
  artifact_id: z.string(),
  sha256: z.string(),
  redaction_level: redactionLevelEnum,
});

export const traceFinishInputSchema = z.object({
  trace_id: z.string(),
  status: z.enum(["success", "fail", "unknown"]).optional(),
  outcome: jsonRecord.optional(),
  finished_at: z.number().int().optional(),
});

export const traceFinishOutputSchema = z.object({
  ok: z.literal(true),
  trace_id: z.string(),
});

export const traceQueryInputSchema = z.object({
  trace_id: z.string().optional(),
  type: nodeTypeEnum.optional(),
  text: z.string().optional(),
  tags: z.array(z.string()).optional(),
  limit: z.number().int().min(1).max(500).optional().default(50),
  offset: z.number().int().min(0).optional().default(0),
});

export const traceQueryOutputSchema = z.object({
  ok: z.literal(true),
  nodes: z.array(z.record(z.string(), z.unknown())),
});

export const traceGetSubgraphInputSchema = z.object({
  trace_id: z.string(),
  center: z.string(),
  depth: z.number().int().min(0).max(10).optional().default(2),
  direction: z.enum(["in", "out", "both"]).optional().default("both"),
  max_nodes: z.number().int().min(1).max(2000).optional().default(250),
});

export const traceGetSubgraphOutputSchema = z.object({
  ok: z.literal(true),
  nodes: z.array(z.record(z.string(), z.unknown())),
  edges: z.array(z.record(z.string(), z.unknown())),
});

export const traceFindPathsInputSchema = z.object({
  trace_id: z.string(),
  from: z.string(),
  to: z.string(),
  max_depth: z.number().int().min(1).max(10).optional().default(4),
  max_paths: z.number().int().min(1).max(50).optional().default(10),
  allow_relations: z.array(relationTypeEnum).optional(),
});

export const traceFindPathsOutputSchema = z.object({
  ok: z.literal(true),
  paths: z.array(
    z.object({
      node_ids: z.array(z.string()),
      edge_ids: z.array(z.string()),
    })
  ),
});

export const traceExplainDecisionInputSchema = z.object({
  trace_id: z.string(),
  decision_node_id: z.string(),
  depth: z.number().int().min(1).max(10).optional().default(4),
});

export const traceExplainDecisionOutputSchema = z.object({
  ok: z.literal(true),
  explanation: z.record(z.string(), z.unknown()),
});

export const traceSimilarityInputSchema = z.object({
  trace_id: z.string().optional(),
  decision_node_id: z.string(),
  scope: z.enum(["trace", "all"]).optional().default("all"),
  limit: z.number().int().min(1).max(50).optional().default(10),
  depth: z.number().int().min(1).max(10).optional().default(4),
  max_traces: z.number().int().min(1).max(1000).optional().default(200),
});

export const traceSimilarityOutputSchema = z.object({
  ok: z.literal(true),
  matches: z.array(
    z.object({
      node: z.record(z.string(), z.unknown()),
      trace: z.record(z.string(), z.unknown()),
      score: z.number(),
      reasons: z.object({
        text: z.number(),
        tags: z.number(),
        signature: z.boolean(),
      }),
    })
  ),
});

export const traceRiskCheckInputSchema = z.object({
  decision_node_id: z.string(),
  scope: z.enum(["trace", "all"]).optional().default("all"),
  limit: z.number().int().min(1).max(50).optional().default(10),
  depth: z.number().int().min(1).max(10).optional().default(4),
  threshold: z.number().min(0).max(1).optional().default(0.6),
  max_traces: z.number().int().min(1).max(1000).optional().default(200),
});

export const traceRiskCheckOutputSchema = z.object({
  ok: z.literal(true),
  assessment: z.object({
    decision: z.record(z.string(), z.unknown()),
    novelty: z.boolean(),
    similar_failures: z.array(
      z.object({
        node: z.record(z.string(), z.unknown()),
        trace: z.record(z.string(), z.unknown()),
        score: z.number(),
        reasons: z.object({
          text: z.number(),
          tags: z.number(),
          signature: z.boolean(),
        }),
      })
    ),
    signature_failed_match: z.boolean(),
    warnings: z.array(z.string()),
  }),
});

export const errorOutputSchema = z.object({
  ok: z.literal(false),
  error: z.object({
    code: z.string(),
    message: z.string(),
    details: z.unknown().optional(),
  }),
});

export type TraceStartInput = z.infer<typeof traceStartInputSchema>;
export type TraceAddNodeInput = z.infer<typeof traceAddNodeInputSchema>;
export type TraceAddEdgeInput = z.infer<typeof traceAddEdgeInputSchema>;
export type TraceAttachArtifactInput = z.infer<typeof traceAttachArtifactInputSchema>;
export type TraceFinishInput = z.infer<typeof traceFinishInputSchema>;
export type TraceQueryInput = z.infer<typeof traceQueryInputSchema>;
export type TraceGetSubgraphInput = z.infer<typeof traceGetSubgraphInputSchema>;
export type TraceFindPathsInput = z.infer<typeof traceFindPathsInputSchema>;
export type TraceExplainDecisionInput = z.infer<typeof traceExplainDecisionInputSchema>;
export type TraceSimilarityInput = z.infer<typeof traceSimilarityInputSchema>;
export type TraceRiskCheckInput = z.infer<typeof traceRiskCheckInputSchema>;
