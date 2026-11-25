"use client";

import { ARCHITECTURE } from "../../content/architectureContent";
import { BlueprintCell } from "../../primitives/BlueprintGrid";
import { ArchitectureIsometricStack3D } from "./ArchitectureIsometricStack3D";
import { ArchitectureStepRow } from "./ArchitectureStepRow";
import { useArchitecturePinScroll } from "./useArchitecturePinScroll";

export function ArchitectureInteractiveStage() {
  const { activeStep, handleSelectStep } = useArchitecturePinScroll();

  return (
    <div id="architecture-stage" className="grid lg:grid-cols-2">
      {/* Left 50% Cell: Three.js 4-Layer Isometric Stack */}
      <BlueprintCell
        borders={{ right: true, bottom: true, left: true }}
        nodes={[
          { corner: "bl", mode: "tee-right", className: "lg:hidden" },
          { corner: "bl", mode: "corner-bl", className: "hidden lg:grid" },
          { corner: "br", mode: "tee-left", className: "lg:hidden" },
          { corner: "br", mode: "tee-up", className: "hidden lg:grid" },
        ]}
        className="flex flex-col justify-center p-6 sm:p-8 lg:px-8 lg:py-6"
      >
        <div className="flex flex-1 items-center justify-center">
          <ArchitectureIsometricStack3D
            activeStep={activeStep}
            onSelectStep={handleSelectStep}
          />
        </div>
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
