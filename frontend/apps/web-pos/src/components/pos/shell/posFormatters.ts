export function formatIndonesiaTzAbbr(timezone?: string | null): string {
  if (!timezone) return "WIB";
  const tz = timezone.toLowerCase();
  if (tz.includes("makassar") || tz.includes("pontianak") === false && tz.includes("balikpapan")) {
    return "WITA";
  }
  if (tz.includes("jayapura")) return "WIT";
  if (tz.includes("jakarta") || tz.includes("pontianak")) return "WIB";
  return timezone.split("/").pop()?.replace(/_/g, " ") ?? timezone;
}

export function getActorInitials(fullName?: string | null): string {
  if (!fullName) return "KP";
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "KP";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}
