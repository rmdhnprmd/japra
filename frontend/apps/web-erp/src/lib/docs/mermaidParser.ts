import type { FlowEdge, FlowNode } from "./types";

const MERMAID_EDGE_REGEX =
  /^([A-Za-z0-9_-]+)(?:\[(.*?)\])?\s*(-->|-\.->)\s*(?:\|"?(.*?)"?\|\s*)?([A-Za-z0-9_-]+)(?:\[(.*?)\])?$/;

function parseMermaidNodeLabel(rawLabel: string): Omit<FlowNode, "id"> {
  const cleaned = rawLabel.replace(/^"|"$/g, "").trim();
  const parts = cleaned
    .split(/<br\s*\/?>/i)
    .map((part) => part.trim())
    .filter(Boolean);

  const first = parts[0] ?? cleaned;
  const second = parts.slice(1).join(" — ");

  const stepMatch = first.match(/^(\d+)\.\s*(.+)$/);
  if (stepMatch) {
    return {
      step: stepMatch[1] ?? null,
      actor: stepMatch[2] ?? first,
      action: second || first,
    };
  }

  return {
    step: null,
    actor: first,
    action: second || "",
  };
}

/**
 * Parses constrained Mermaid `flowchart LR` blocks into structured nodes and
 * edges for the Swiss Blueprint flow renderer.
 */
export function parseMermaidFlowchart(source: string): {
  nodes: FlowNode[];
  edges: FlowEdge[];
} | null {
  const lines = source
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  if (lines.length === 0 || !/^flowchart\s+/i.test(lines[0] ?? "")) {
    return null;
  }

  const nodeMap = new Map<string, FlowNode>();
  const edges: FlowEdge[] = [];

  const ensureNode = (rawId: string, rawBracketLabel?: string) => {
    const id = rawId.trim();
    if (rawBracketLabel !== undefined) {
      nodeMap.set(id, { id, ...parseMermaidNodeLabel(rawBracketLabel) });
      return;
    }
    if (!nodeMap.has(id)) {
      nodeMap.set(id, { id, step: null, actor: id, action: "" });
    }
  };

  for (const line of lines.slice(1)) {
    const match = line.match(MERMAID_EDGE_REGEX);
    if (!match) continue;

    const [, fromId, fromLabel, connector, edgeLabel, toId, toLabel] = match;
    if (!fromId || !toId) continue;

    ensureNode(fromId, fromLabel);
    ensureNode(toId, toLabel);
    edges.push({
      from: fromId.trim(),
      to: toId.trim(),
      label: (edgeLabel ?? "").replace(/^"|"$/g, "").trim(),
      kind: connector === "-.->" ? "dashed" : "solid",
    });
  }

  const nodes = [...nodeMap.values()];
  return nodes.length > 0 ? { nodes, edges } : null;
}
