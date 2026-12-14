import { DOCS_COPY } from "@/lib/docs/i18n";
import {
  DEFAULT_DOCS_LOCALE,
  type DocsLocale,
  type FlowEdge,
  type FlowNode,
} from "@/lib/docs/types";

import { ArrowRightIcon } from "./GuideIcons";

interface BlueprintFlowDiagramProps {
  nodes: FlowNode[];
  edges: FlowEdge[];
  locale?: DocsLocale;
}

export function BlueprintFlowDiagram({
  nodes,
  edges,
  locale = DEFAULT_DOCS_LOCALE,
}: BlueprintFlowDiagramProps) {
  const copy = DOCS_COPY[locale].flowDiagram;
  const nodeMap = new Map<string, FlowNode>(nodes.map((node) => [node.id, node]));

  const primaryNodes = nodes.filter((node) => node.step !== null);
  const branchNodeIds = new Set(
    nodes.filter((node) => node.step === null).map((node) => node.id)
  );

  const primaryEdgesBySource = new Map<string, FlowEdge>();
  const exceptionEdges: FlowEdge[] = [];

  for (const edge of edges) {
    if (edge.kind === "dashed" || branchNodeIds.has(edge.to)) {
      exceptionEdges.push(edge);
    } else if (!primaryEdgesBySource.has(edge.from)) {
      primaryEdgesBySource.set(edge.from, edge);
    }
  }

  const orderedMainNodes = primaryNodes.length > 0 ? primaryNodes : nodes;

  return (
    <figure className="my-7 border border-[#121314]/30 bg-[#f8fcfd]/35">
      <figcaption className="flex flex-wrap items-center justify-between gap-2 border-b border-[#121314]/20 bg-[#121314] px-4 py-2.5 font-mono text-[10px] tracking-[0.08em] uppercase text-[#afb8c2]">
        <span>{copy.title}</span>
        <span className="tabular-nums text-[#d591fe]">
          {orderedMainNodes.length} {copy.mainStepsUnit}
          {exceptionEdges.length > 0
            ? ` · ${exceptionEdges.length} ${copy.specialPathsUnit}`
            : ""}
        </span>
      </figcaption>

      <div className="p-4 sm:p-5">
        <ol className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
          {orderedMainNodes.map((node, index) => {
            const outgoing = primaryEdgesBySource.get(node.id);
            const nextNode =
              index < orderedMainNodes.length - 1
                ? orderedMainNodes[index + 1]
                : undefined;

            return (
              <li
                key={node.id}
                className="flex flex-col justify-between border border-[#121314]/22 bg-[#f8fcfd]/55 p-4"
              >
                <div>
                  <div className="mb-2.5 flex items-center justify-between gap-2">
                    <span className="tabular-nums inline-flex h-6 min-w-6 items-center justify-center bg-[#121314] px-1.5 font-mono text-[11px] font-medium text-[#d591fe]">
                      {node.step
                        ? node.step.padStart(2, "0")
                        : String(index + 1).padStart(2, "0")}
                    </span>
                    <span className="font-mono text-[10px] tracking-[0.06em] uppercase text-[#2c3239]">
                      {node.actor}
                    </span>
                  </div>

                  <p className="text-[14px] font-medium leading-[1.45] text-[#121314]">
                    {node.action}
                  </p>
                </div>

                {outgoing && nextNode ? (
                  <div className="mt-4 flex items-center gap-1.5 border-t border-dashed border-[#121314]/20 pt-2.5 font-mono text-[10px] leading-snug text-[#2c3239]">
                    <ArrowRightIcon className="h-3 w-3 shrink-0 text-[#121314]" />
                    <span>{outgoing.label || copy.nextFallback}</span>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ol>

        {exceptionEdges.length > 0 ? (
          <div className="mt-4 border-t border-dashed border-[#121314]/25 pt-4">
            <p className="mb-2.5 font-mono text-[10px] tracking-[0.08em] uppercase text-[#2c3239]">
              {copy.escalationHeading}
            </p>
            <ul className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {exceptionEdges.map((edge, idx) => {
                const fromNode = nodeMap.get(edge.from);
                const toNode = nodeMap.get(edge.to);
                return (
                  <li
                    key={`${edge.from}-${edge.to}-${idx}`}
                    className="flex flex-col gap-1 border border-dashed border-[#121314]/35 bg-[#121314]/[0.04] px-3.5 py-3"
                  >
                    <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10px] tracking-[0.05em] uppercase text-[#2c3239]">
                      <span className="font-medium text-[#121314]">
                        {fromNode?.actor ?? edge.from}
                      </span>
                      <ArrowRightIcon className="h-3 w-3 text-[#121314]" />
                      <span className="border border-[#121314]/25 bg-[#121314] px-1.5 py-0.5 text-[#d591fe]">
                        {edge.label || copy.specialConditionFallback}
                      </span>
                    </div>
                    <p className="text-[13px] leading-[1.45] text-[#121314]">
                      <strong className="font-semibold">
                        {toNode?.actor ?? edge.to}:
                      </strong>{" "}
                      {toNode?.action ?? ""}
                    </p>
                  </li>
                );
              })}
            </ul>
          </div>
        ) : null}
      </div>
    </figure>
  );
}
