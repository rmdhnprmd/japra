import { AUTH03_GATES, AUTH03_ROWS } from "../showcaseData";
import { ShowcaseKeyValueRow, ShowcaseStatusCard } from "./ShowcaseStatusCard";
import { ShowcaseStepListCard } from "./ShowcaseStepListCard";

const AUTH03_GATE_STEPS = AUTH03_GATES.map((gate) => ({
  ...gate,
  status: "Protected",
}));

export function Auth03Cards() {
  return (
    <>
      <ShowcaseStepListCard
        eyebrow="HARD-ENFORCED MFA GATES"
        badge="TOTP / FIDO2"
        steps={AUTH03_GATE_STEPS}
      />

      <ShowcaseStatusCard
        title="SEC-2FA · Kopi Nusantara HQ"
        titleClassName="font-mono text-[12px]"
        badge="Enforced"
        badgeClassName="text-[10.5px]"
      >
        {AUTH03_ROWS.map((row, index) => (
          <ShowcaseKeyValueRow
            key={row.tag}
            index={index}
            label={row.tag}
            value={row.text}
            rowClassName="text-[11.5px]"
            labelClassName="w-14"
          />
        ))}
      </ShowcaseStatusCard>
    </>
  );
}
