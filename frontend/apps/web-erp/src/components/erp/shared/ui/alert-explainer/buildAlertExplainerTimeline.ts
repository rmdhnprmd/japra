import gsap from "gsap";
import type { ErpAlertPreset } from "../ErpAlertScene.types";

export interface AlertExplainerMotionHandles {
  timeline: gsap.core.Timeline;
  ambientTween: gsap.core.Tween | null;
}

export function buildAlertExplainerTimeline(
  sceneType: ErpAlertPreset["sceneType"],
  onStepChange: (step: 0 | 1 | 2) => void,
): AlertExplainerMotionHandles {
  const tl = gsap.timeline({
    repeat: -1,
    repeatDelay: 0.7,
    defaults: { ease: "power3.out" },
  });

  let ambientTween: gsap.core.Tween | null = null;

  if (sceneType === "gate") {
    // Reset initial states (compositor-only transform & opacity)
    gsap.set(".m-left-halo", { scale: 0.85, opacity: 0, transformOrigin: "center" });
    gsap.set(".m-beam-1", { scaleX: 0, opacity: 1, transformOrigin: "left center" });
    gsap.set(".m-pulse-dot", { x: 0, opacity: 0 });
    gsap.set(".m-gate-ring", { rotation: 0, transformOrigin: "center" });
    gsap.set(".m-gate-ripple", { scale: 0.75, opacity: 0, transformOrigin: "center" });
    gsap.set(".m-gate-core", { scale: 0.94, transformOrigin: "center" });
    gsap.set(".m-barrier-bar", { scaleY: 0, opacity: 0, transformOrigin: "center" });
    gsap.set(".m-right-shield", { scale: 0.9, opacity: 0.45, transformOrigin: "center" });
    gsap.set(".m-right-frame", { opacity: 0.65 });

    // Continuous slow calibration rotation on outer ring
    ambientTween = gsap.to(".m-gate-orbit", {
      rotation: 360,
      duration: 24,
      repeat: -1,
      ease: "none",
      transformOrigin: "center",
    });

    // STEP 0: Identity / Session signal fires
    tl.addLabel("step-0")
      .call(() => onStepChange(0))
      .to(".m-left-halo", { scale: 1.28, opacity: 0.55, duration: 0.45 })
      .to(".m-left-halo", { scale: 1.48, opacity: 0, duration: 0.55 }, ">-0.1")
      .to(".m-pulse-dot", { opacity: 1, duration: 0.15 }, "step-0+=0.2")
      .to(".m-beam-1", { scaleX: 1, duration: 0.75, ease: "power2.inOut" }, "step-0+=0.22")
      .to(".m-pulse-dot", { x: 86, duration: 0.75, ease: "power2.inOut" }, "step-0+=0.22")
      .to(".m-pulse-dot", { opacity: 0, duration: 0.15 }, ">-0.08")

      // STEP 1: Policy Gate evaluates & holds
      .addLabel("step-1", "+=0.05")
      .call(() => onStepChange(1))
      .to(".m-gate-core", { scale: 1.07, duration: 0.28, ease: "back.out(2.2)" }, "step-1")
      .to(".m-gate-core", { scale: 1, duration: 0.35 }, "step-1+=0.28")
      .to(".m-gate-ring", { rotation: 60, duration: 0.7, ease: "expo.out" }, "step-1")
      .to(".m-gate-ripple", { scale: 1.42, opacity: 0.5, duration: 0.32 }, "step-1")
      .to(".m-gate-ripple", { scale: 1.75, opacity: 0, duration: 0.65 }, "step-1+=0.32")
      .to(".m-barrier-bar", { scaleY: 1, opacity: 1, duration: 0.4, ease: "expo.out" }, "step-1+=0.18")
      .to({}, { duration: 0.65 })

      // STEP 2: Protected resource stays sealed
      .addLabel("step-2")
      .call(() => onStepChange(2))
      .to(".m-right-frame", { opacity: 1, duration: 0.35 }, "step-2")
      .to(".m-right-shield", { scale: 1.08, opacity: 1, duration: 0.32, ease: "back.out(2)" }, "step-2")
      .to(".m-right-shield", { scale: 1, duration: 0.35 }, "step-2+=0.32")
      .to({}, { duration: 1.05 })

      // Clean reset transition
      .to([".m-beam-1", ".m-barrier-bar"], { opacity: 0, duration: 0.35 })
      .set(".m-beam-1", { scaleX: 0, opacity: 1 })
      .set(".m-barrier-bar", { scaleY: 0, opacity: 0 })
      .set(".m-pulse-dot", { x: 0, opacity: 0 })
      .set(".m-right-frame", { opacity: 0.65 })
      .set(".m-right-shield", { opacity: 0.45 });
  } else if (sceneType === "module") {
    gsap.set(".m-mod-scan", { x: -44, opacity: 0 });
    gsap.set(".m-mod-active-dot", { scale: 0.85, opacity: 0.5, transformOrigin: "center" });
    gsap.set(".m-mod-target", { y: 0, opacity: 0.72 });
    gsap.set(".m-mod-target-ring", { scale: 0.82, opacity: 0, transformOrigin: "center" });
    gsap.set(".m-mod-plus", { rotation: 0, scale: 0.9, transformOrigin: "center" });

    tl.addLabel("step-0")
      .call(() => onStepChange(0))
      .to(".m-mod-active-dot", { scale: 1.15, opacity: 1, stagger: 0.12, duration: 0.35 })
      .to(".m-mod-active-dot", { scale: 1, duration: 0.25 }, ">-0.1")
      .to(".m-mod-scan", { opacity: 0.9, duration: 0.2 }, "step-0+=0.2")
      .to(".m-mod-scan", { x: 112, duration: 0.85, ease: "power2.inOut" }, "step-0+=0.2")
      .to(".m-mod-scan", { opacity: 0, duration: 0.2 }, ">-0.1")

      .addLabel("step-1", "+=0.05")
      .call(() => onStepChange(1))
      .to(".m-mod-target", { y: -5, opacity: 1, duration: 0.45, ease: "expo.out" }, "step-1")
      .to(".m-mod-target-ring", { scale: 1.25, opacity: 0.55, duration: 0.35 }, "step-1+=0.1")
      .to(".m-mod-target-ring", { scale: 1.55, opacity: 0, duration: 0.6 }, "step-1+=0.45")
      .to({}, { duration: 0.55 })

      .addLabel("step-2")
      .call(() => onStepChange(2))
      .to(".m-mod-plus", { rotation: 90, scale: 1.12, duration: 0.45, ease: "back.out(2)" }, "step-2")
      .to(".m-mod-plus", { scale: 1, duration: 0.3 }, "step-2+=0.45")
      .to({}, { duration: 1.0 })
      .to(".m-mod-target", { y: 0, opacity: 0.72, duration: 0.35 })
      .set(".m-mod-scan", { x: -44, opacity: 0 })
      .set(".m-mod-plus", { rotation: 0, scale: 0.9 });
  } else {
    // trace (not-found)
    gsap.set(".m-doc-line", { scaleX: 0.5, opacity: 0.35, transformOrigin: "left center" });
    gsap.set(".m-trace-path", { scaleX: 0, opacity: 1, transformOrigin: "left center" });
    gsap.set(".m-radar-sweep", { rotation: -45, transformOrigin: "294px 102px" });
    gsap.set(".m-radar-ping", { scale: 0.6, opacity: 0, transformOrigin: "center" });
    gsap.set(".m-missing-mark", { scale: 0.82, opacity: 0.4, transformOrigin: "center" });

    tl.addLabel("step-0")
      .call(() => onStepChange(0))
      .to(".m-doc-line", { scaleX: 1, opacity: 1, stagger: 0.09, duration: 0.35 })
      .to(".m-trace-path", { scaleX: 1, duration: 0.75, ease: "power2.inOut" }, "step-0+=0.2")

      .addLabel("step-1", "+=0.05")
      .call(() => onStepChange(1))
      .to(".m-radar-sweep", { rotation: 315, duration: 1.05, ease: "power2.inOut" }, "step-1")

      .addLabel("step-2", "+=0.05")
      .call(() => onStepChange(2))
      .to(".m-radar-ping", { scale: 1.5, opacity: 0.6, duration: 0.35 }, "step-2")
      .to(".m-radar-ping", { scale: 1.95, opacity: 0, duration: 0.6 }, "step-2+=0.35")
      .to(".m-missing-mark", { scale: 1.06, opacity: 1, duration: 0.35, ease: "back.out(2)" }, "step-2")
      .to(".m-missing-mark", { scale: 1, duration: 0.3 }, "step-2+=0.35")
      .to({}, { duration: 1.0 })
      .to(".m-trace-path", { opacity: 0, duration: 0.3 })
      .set(".m-trace-path", { scaleX: 0, opacity: 1 })
      .set(".m-radar-sweep", { rotation: -45 })
      .set(".m-missing-mark", { scale: 0.82, opacity: 0.4 });
  }

  return { timeline: tl, ambientTween };
}
