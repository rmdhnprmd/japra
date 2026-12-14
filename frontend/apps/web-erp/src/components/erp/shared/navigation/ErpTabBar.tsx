"use client";

import type { ReactNode } from "react";
import { FolderButtonTabBar, FolderLinkTabBar } from "./ErpFolderTabBar";
import { InlineButtonTabBar, InlineLinkTabBar } from "./ErpInlineTabBar";
import type { ErpButtonTabItem, ErpLinkTabItem } from "./ErpTabBar.types";

export type { ErpButtonTabItem, ErpLinkTabItem } from "./ErpTabBar.types";

export function ErpLinkTabBar({
  items,
  ariaLabel,
  variant = "folder",
  leadingHref,
  leadingLabel,
  trailing,
  className,
}: {
  items: readonly ErpLinkTabItem[];
  ariaLabel?: string;
  variant?: "folder" | "inline" | "docked" | "rail";
  leadingHref?: string;
  leadingLabel?: string;
  trailing?: ReactNode;
  className?: string;
}) {
  const isFolder = variant === "folder" || variant === "docked";
  if (!isFolder) {
    return <InlineLinkTabBar items={items} ariaLabel={ariaLabel} className={className} />;
  }

  return (
    <FolderLinkTabBar
      items={items}
      ariaLabel={ariaLabel}
      leadingHref={leadingHref}
      leadingLabel={leadingLabel}
      trailing={trailing}
      className={className}
    />
  );
}

export function ErpTabBar<T extends string>({
  items,
  activeKey,
  onChange,
  ariaLabel,
  actions,
  variant = "inline",
  size = "default",
  tone = "cta",
  className,
}: {
  items: ReadonlyArray<ErpButtonTabItem<T>>;
  activeKey: T;
  onChange: (key: T) => void;
  ariaLabel?: string;
  actions?: ReactNode;
  variant?: "inline" | "folder";
  size?: "default" | "sm";
  tone?: "cta" | "surface";
  className?: string;
}) {
  const visibleItems = items.filter((item) => item.visible !== false);

  if (variant === "inline") {
    return (
      <InlineButtonTabBar
        items={visibleItems}
        activeKey={activeKey}
        onChange={onChange}
        ariaLabel={ariaLabel}
        actions={actions}
        size={size}
        tone={tone}
        className={className}
      />
    );
  }

  return (
    <FolderButtonTabBar
      items={visibleItems}
      activeKey={activeKey}
      onChange={onChange}
      ariaLabel={ariaLabel}
      actions={actions}
      className={className}
    />
  );
}
