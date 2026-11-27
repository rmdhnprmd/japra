export type NotificationCategory =
  | "APPROVAL"
  | "SECURITY"
  | "POS_SYNC"
  | "INVENTORY"
  | "SYSTEM";

export type NotificationSeverity = "INFO" | "WARNING" | "DANGER" | "SUCCESS";

export type NotificationScope = "PERSONAL" | "ROLE" | "BRANCH";

export interface TenantNotificationDto {
  id: string;
  category: NotificationCategory | string;
  severity: NotificationSeverity | string;
  scope?: NotificationScope | string;
  title: string;
  body: string;
  branch_id: string | null;
  action_url: string | null;
  target_type: string | null;
  target_id: string | null;
  metadata: Record<string, unknown>;
  read_at: string | null;
  created_at: string | null;
}

export interface NotificationsIndexResponseDto {
  unread_count: number;
  notifications: TenantNotificationDto[];
}

export interface MarkNotificationReadResponseDto {
  id: string;
  read_at: string | null;
  unread_count: number;
}

export interface MarkAllNotificationsReadResponseDto {
  marked_count: number;
  unread_count: number;
}
