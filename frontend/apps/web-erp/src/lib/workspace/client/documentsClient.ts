import type {
  SendDocumentReminderRequestDto,
  SendDocumentReminderResponseDto,
} from "@japra/api-contract";
import type { ApiResponse } from "@/lib/apiClient";
import { postJson } from "./helpers";

export async function sendDocumentReminder(
  payload: SendDocumentReminderRequestDto,
): Promise<ApiResponse<SendDocumentReminderResponseDto>> {
  return postJson<SendDocumentReminderResponseDto>("/api/documents/reminders", payload);
}
