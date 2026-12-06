export type { ApprovalAccessProfile } from "./nav/approvalsAccess";
export { resolveApprovalAccess } from "./nav/approvalsAccess";
export type {
  DdnsNavGroup,
  DdnsNavIcon,
  DdnsNavItem,
  DdnsNavSubItem,
  SidebarStatusCard,
  TopSystemBanner,
} from "./nav/types";
export {
  buildDdnsNavigation,
  hasAddonAccess,
  isPosSupervisoryDeviceManager,
  resolveOperationChildren,
  resolveRoleAccentVar,
} from "./nav/buildDdnsNav";
export { resolveSidebarStatusCard, resolveTopSystemBanners } from "./nav/banners";
export {
  isNavSubItemActive,
  resolveErpBreadcrumb,
  resolveScopeMeta,
} from "./nav/scopeMeta";
