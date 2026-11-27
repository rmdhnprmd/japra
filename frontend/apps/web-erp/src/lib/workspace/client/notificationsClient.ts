import type {
  MarkAllNotificationsReadResponseDto,
  MarkNotificationReadResponseDto,
  NotificationsIndexResponseDto,
} from "@japra/api-contract";
import { apiRequest, type ApiResponse } from "@/lib/apiClient";
import { buildQueryString, postJson } from "./helpers";

export async function fetchNotifications(params?: {
  unreadOnly?: boolean;
  limit?: number;
}): Promise<ApiResponse<NotificationsIndexResponseDto>> {
  const qs = buildQueryString({
    unread_only: params?.unreadOnly ? 1 : undefined,
    limit: params?.limit,
  });
  return apiRequest<NotificationsIndexResponseDto>(`/api/notifications${qs}`, {
    method: "GET",
  });
}

export async function markNotificationAsRead(
  notificationId: string,
): Promise<ApiResponse<MarkNotificationReadResponseDto>> {
  return postJson<MarkNotificationReadResponseDto>(
    `/api/notifications/${encodeURIComponent(notificationId)}/read`,
  );
}

export async function markAllNotificationsAsRead(): Promise<
  ApiResponse<MarkAllNotificationsReadResponseDto>
> {
  return postJson<MarkAllNotificationsReadResponseDto>("/api/notifications/read-all");
}
