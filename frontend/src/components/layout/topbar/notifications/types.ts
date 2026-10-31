export interface TopbarNotificationItem {
  id: string;
  title: string;
  message: string;
  time: string;
  isRead?: boolean;
  type?: "alert" | "warning" | "success" | "info" | "system";
  isUrgent?: boolean;
  link?: string;
  actionText?: string;
  actionIcon?: "arrow-up-right" | "file-text" | "default";
  onAction?: () => void;
}

export type NotificationFilterTab = "all" | "unread" | "urgent";

export interface TopbarNotificationsProps {
  hasNotification?: boolean;
  items?: TopbarNotificationItem[];
  notifications?: TopbarNotificationItem[]; // Alias for items
  onNotificationClick?: () => void;
  onItemClick?: (item: TopbarNotificationItem) => void;
  onMarkAllRead?: () => void;
  onSettingsClick?: () => void;
  onViewAllClick?: () => void;
  className?: string;
}

export const DEFAULT_NOTIFICATIONS: TopbarNotificationItem[] = [
  {
    id: "notif-1",
    title: "Arabica Coffee Stock Low",
    message: "3.2 kg remaining in warehouse (Min. 10 kg)",
    time: "Just now",
    isRead: false,
    type: "alert",
    isUrgent: true,
    actionText: "Create Supplier PO",
    actionIcon: "arrow-up-right",
  },
  {
    id: "notif-2",
    title: "Day Shift Closed by Cashier",
    message: "Cashier Siti • Physical cash Rp 4,250,000 (Balanced)",
    time: "28m ago",
    isRead: false,
    type: "success",
    actionText: "View Z-Report",
    actionIcon: "file-text",
  },
  {
    id: "notif-3",
    title: "Invoice #INV-2024-009 Paid",
    message: "PT Berkah Abadi paid via BCA Wire Transfer",
    time: "2h ago",
    isRead: false,
    type: "info",
  },
  {
    id: "notif-4",
    title: "Cloud Backup Successful",
    message: "Synced 148 transactions across multi-terminal",
    time: "Yesterday",
    isRead: true,
    type: "system",
  },
  {
    id: "notif-5",
    title: "Weekly Sales Report Ready",
    message: "Gross revenue Rp 128,450,000 (+12% vs last week)",
    time: "2d ago",
    isRead: true,
    type: "info",
  },
];
