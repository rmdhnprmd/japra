export type NotificationSeverityTone = "success" | "warning" | "danger" | "info";

export function resolveNotificationSeverityTone(severity: string): NotificationSeverityTone {
  switch (severity.toUpperCase()) {
    case "SUCCESS":
      return "success";
    case "WARNING":
      return "warning";
    case "DANGER":
      return "danger";
    default:
      return "info";
  }
}

export function resolveNotificationScopeLabel(scope?: string): string | null {
  switch (scope?.toUpperCase()) {
    case "BRANCH":
      return "Branch";
    case "ROLE":
      return "Role";
    default:
      return null;
  }
}

export function formatRelativeNotificationTime(isoDate: string | null): string {
  if (!isoDate) return "";
  const timestamp = Date.parse(isoDate);
  if (Number.isNaN(timestamp)) return "";
  const diffSeconds = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if (diffSeconds < 60) return "Just now";
  const diffMinutes = Math.floor(diffSeconds / 60);
  if (diffMinutes < 60) return `${diffMinutes}m ago`;
  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  return new Date(timestamp).toLocaleDateString("en-US", {
    day: "numeric",
    month: "short",
  });
}
