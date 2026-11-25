import { BRIDGE_THEME_FALLBACK } from "../../content/bridgeContent";

export type BridgeThemeTokens = {
  bgStart: string;
  bgEnd: string;
  inkStart: string;
  inkEnd: string;
  frameStart: string;
  frameEnd: string;
};

function readCssToken(
  styles: CSSStyleDeclaration,
  token: string,
  fallback: string,
): string {
  const val = styles.getPropertyValue(token).trim();
  return val || fallback;
}

export function readBridgeThemeTokens(): BridgeThemeTokens {
  const rootStyles = getComputedStyle(document.documentElement);
  return {
    bgStart: readCssToken(rootStyles, "--bridge-bg-start", BRIDGE_THEME_FALLBACK.bgStart),
    bgEnd: readCssToken(rootStyles, "--bridge-bg-end", BRIDGE_THEME_FALLBACK.bgEnd),
    inkStart: readCssToken(rootStyles, "--bridge-ink-start", BRIDGE_THEME_FALLBACK.inkStart),
    inkEnd: readCssToken(rootStyles, "--bridge-ink-end", BRIDGE_THEME_FALLBACK.inkEnd),
    frameStart: readCssToken(
      rootStyles,
      "--bridge-frame-start",
      BRIDGE_THEME_FALLBACK.frameStart,
    ),
    frameEnd: readCssToken(rootStyles, "--bridge-frame-end", BRIDGE_THEME_FALLBACK.frameEnd),
  };
}

