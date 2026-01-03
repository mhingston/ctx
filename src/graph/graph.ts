import type { EdgeRow, NodeRow } from "../storage/queries.js";

export type EdgeRef = {
  edge_id: string;
  from: string;
  to: string;
  relation_type: string;
};

export type Graph = {
  nodes: NodeRow[];
  edges: EdgeRow[];
  out: Map<string, EdgeRef[]>;
  inbound: Map<string, EdgeRef[]>;
};

export function buildGraph(nodes: NodeRow[], edges: EdgeRow[]): Graph {
  const out = new Map<string, EdgeRef[]>();
  const inbound = new Map<string, EdgeRef[]>();

  for (const edge of edges) {
    const ref: EdgeRef = {
      edge_id: edge.edge_id,
      from: edge.from_node_id,
      to: edge.to_node_id,
      relation_type: edge.relation_type,
    };

    const outList = out.get(ref.from) ?? [];
    outList.push(ref);
    out.set(ref.from, outList);

    const inList = inbound.get(ref.to) ?? [];
    inList.push(ref);
    inbound.set(ref.to, inList);
  }

  return { nodes, edges, out, inbound };
}

export type SubgraphOptions = {
  center: string;
  depth: number;
  direction: "in" | "out" | "both";
  maxNodes: number;
};

export function extractSubgraph(graph: Graph, options: SubgraphOptions): {
  nodes: NodeRow[];
  edges: EdgeRow[];
} {
  const included = new Set<string>();
  const queue: Array<{ id: string; depth: number }> = [{ id: options.center, depth: 0 }];

  while (queue.length > 0) {
    const current = queue.shift();
    if (!current) continue;
    if (included.has(current.id)) continue;

    included.add(current.id);
    if (included.size >= options.maxNodes) break;

    if (current.depth >= options.depth) continue;

    const nextDepth = current.depth + 1;
    const nextIds: string[] = [];

    if (options.direction === "out" || options.direction === "both") {
      const edges = graph.out.get(current.id) ?? [];
      for (const edge of edges) {
        nextIds.push(edge.to);
      }
    }

    if (options.direction === "in" || options.direction === "both") {
      const edges = graph.inbound.get(current.id) ?? [];
      for (const edge of edges) {
        nextIds.push(edge.from);
      }
    }

    for (const id of nextIds) {
      if (!included.has(id)) {
        queue.push({ id, depth: nextDepth });
      }
    }
  }

  const nodes = graph.nodes.filter((node) => included.has(node.node_id));
  const nodeSet = new Set(nodes.map((node) => node.node_id));
  const edges = graph.edges.filter(
    (edge) => nodeSet.has(edge.from_node_id) && nodeSet.has(edge.to_node_id)
  );

  return { nodes, edges };
}

export type Path = {
  node_ids: string[];
  edge_ids: string[];
};

export type PathOptions = {
  from: string;
  to: string;
  maxDepth: number;
  maxPaths: number;
  allowRelations?: Set<string>;
};

export function findPaths(graph: Graph, options: PathOptions): Path[] {
  const results: Path[] = [];

  const walk = (
    current: string,
    target: string,
    depth: number,
    visited: Set<string>,
    nodePath: string[],
    edgePath: string[]
  ): void => {
    if (results.length >= options.maxPaths) return;
    if (depth > options.maxDepth) return;
    if (current === target) {
      results.push({ node_ids: [...nodePath], edge_ids: [...edgePath] });
      return;
    }

    const edges = graph.out.get(current) ?? [];
    for (const edge of edges) {
      if (options.allowRelations && !options.allowRelations.has(edge.relation_type)) {
        continue;
      }
      if (visited.has(edge.to)) continue;

      visited.add(edge.to);
      nodePath.push(edge.to);
      edgePath.push(edge.edge_id);

      walk(edge.to, target, depth + 1, visited, nodePath, edgePath);

      edgePath.pop();
      nodePath.pop();
      visited.delete(edge.to);

      if (results.length >= options.maxPaths) return;
    }
  };

  walk(options.from, options.to, 0, new Set([options.from]), [options.from], []);

  return results;
}
