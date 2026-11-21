"use client";

import { ARCHITECTURE } from "../../content/architectureContent";
import { BlueprintCell } from "../../primitives/BlueprintGrid";
import { ArchitectureIsometricStack3D } from "./ArchitectureIsometricStack3D";
import { ArchitectureStepRow } from "./ArchitectureStepRow";
import { useArchitecturePinScroll } from "./useArchitecturePinScroll";

const BI_LAYER_META = {
  id: "bi",
  title: "Executive BI & reporting",
  items: ["Live Gross Margin", "Multi-Branch Cash Flow", "Zero Month-End Close"],
} as const;

export function ArchitectureInteractiveStage() {
  const { activeStep, handleSelectStep } = useArchitecturePinScroll();

  const currentLayer =
    activeStep < ARCHITECTURE.layers.length
      ? ARCHITECTURE.layers[activeStep]
      : BI_LAYER_META;

  return (
    <div id="architecture-stage" className="grid lg:grid-cols-2">
      {/* Left 50% Cell: Three.js 4-Layer Isometric Stack + Layer Hairline Tags */}
      <BlueprintCell
        borders={{ right: true, bottom: true, left: true }}
        nodes={["bl", "br"]}
        className="flex flex-col justify-between p-6 sm:p-8 lg:px-8 lg:py-6"
      >
        <div className="flex items-center justify-between gap-3">
          <span className="font-mono text-[11px] text-[var(--nc-muted)]">
            {currentLayer.title}
          </span>
        </div>

        <div className="my-6 flex flex-1 items-center justify-center lg:my-3">
          <ArchitectureIsometricStack3D
            activeStep={activeStep}
            onSelectStep={handleSelectStep}
          />
        </div>

        <ul className="flex flex-wrap gap-2">
          {currentLayer.items.map((item) => (
            <li
              key={item}
              className="font-mono border border-[var(--nc-border)] bg-[var(--nc-bg)] px-2.5 py-1 text-[11px] text-[var(--nc-strong)]"
            >
              {item}
            </li>
          ))}
        </ul>
      </BlueprintCell>

      {/* Right 50% Cell: Stacked Dotted Accordion Rows */}
      <div className="relative flex flex-col">
        {ARCHITECTURE.steps.map((step, i) => (
          <ArchitectureStepRow
            key={step.id}
            step={step}
            isOpen={activeStep === i}
            isLast={i === ARCHITECTURE.steps.length - 1}
            onSelect={() => handleSelectStep(i)}
          />
        ))}
      </div>
    </div>
  );
}
