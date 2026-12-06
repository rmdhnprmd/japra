import type {
  DashboardPreferenceDto,
  UpdateDashboardPreferenceRequestDto,
} from "@japra/api-contract";
import { apiRequest, type ApiResponse } from "@/lib/apiClient";
import { deleteJson } from "./helpers";

export async function fetchDashboardPreferences(): Promise<
  ApiResponse<DashboardPreferenceDto>
> {
  return apiRequest<DashboardPreferenceDto>("/api/dashboard/preferences", {
    method: "GET",
  });
}

export async function updateDashboardPreferences(
  payload: UpdateDashboardPreferenceRequestDto,
): Promise<ApiResponse<DashboardPreferenceDto>> {
  return apiRequest<DashboardPreferenceDto>("/api/dashboard/preferences", {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export async function resetDashboardPreferences(): Promise<
  ApiResponse<DashboardPreferenceDto>
> {
  return deleteJson<DashboardPreferenceDto>("/api/dashboard/preferences");
}
