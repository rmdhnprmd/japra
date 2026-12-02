"use client";

import type { PlatformPublicSiteSectionDto } from "@japra/api-contract";
import { useCallback, useEffect, useState } from "react";
import {
  fetchPlatformPublicSite,
  publishPlatformPublicSiteSection,
  savePlatformPublicSiteDraft,
} from "@/lib/platform/platformApiClient";
import { extractApiErrorMessage } from "@/lib/workspace/client/helpers";

export function PublicSiteConsoleView() {
  const [sections, setSections] = useState<PlatformPublicSiteSectionDto[]>([]);
  const [activeKey, setActiveKey] = useState<string>("hero_metrics");
  const [jsonText, setJsonText] = useState<string>("{}");
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const loadSections = useCallback(async () => {
    const res = await fetchPlatformPublicSite();
    if (res.ok && res.data) {
      setSections(res.data.sections);
      const current = res.data.sections.find((s) => s.section_key === activeKey) ?? res.data.sections[0];
      if (current) {
        const source = Object.keys(current.draft_payload).length > 0 ? current.draft_payload : current.payload;
        setJsonText(JSON.stringify(source, null, 2));
      }
    } else {
      setError(extractApiErrorMessage(res.data, "Failed to load public site sections."));
    }
  }, [activeKey]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadSections();
    }, 0);
    return () => clearTimeout(timer);
  }, [loadSections]);

  function selectSection(sec: PlatformPublicSiteSectionDto) {
    setActiveKey(sec.section_key);
    const source = Object.keys(sec.draft_payload).length > 0 ? sec.draft_payload : sec.payload;
    setJsonText(JSON.stringify(source, null, 2));
    setError(null);
    setMessage(null);
  }

  async function handleSaveDraft() {
    setError(null);
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(jsonText) as Record<string, unknown>;
    } catch {
      setError("Invalid JSON payload.");
      return;
    }
    const res = await savePlatformPublicSiteDraft(activeKey, { locale: "id", draft_payload: parsed });
    if (!res.ok) setError(extractApiErrorMessage(res.data, "Failed to save draft."));
    else {
      setMessage(`Draft saved for ${activeKey}.`);
      void loadSections();
    }
  }

  async function handlePublish() {
    setError(null);
    const res = await publishPlatformPublicSiteSection(activeKey);
    if (!res.ok) setError(extractApiErrorMessage(res.data, "Failed to publish section."));
    else {
      setMessage(`Published ${activeKey} (ISR tag: public-site).`);
      void loadSections();
    }
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold">Public Site & Company Profile (CMS Option B)</h1>
        <p className="text-xs text-muted">Schema-locked JSON editor isolated on app_platform_cms (NOBYPASSRLS, zero tenant access).</p>
      </div>

      {error ? <p className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p> : null}
      {message ? <p className="rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs text-emerald-700">{message}</p> : null}

      <div className="flex flex-wrap gap-2">
        {sections.map((sec) => (
          <button
            key={sec.section_key}
            type="button"
            onClick={() => selectSection(sec)}
            className={`rounded-lg px-3 py-1.5 font-mono text-xs ${
              activeKey === sec.section_key ? "bg-ink text-canvas" : "border border-line bg-surface"
            }`}
          >
            {sec.section_key} (v{sec.version} · {sec.status})
          </button>
        ))}
      </div>

      <div className="space-y-3 rounded-xl border border-line bg-surface p-4">
        <textarea
          rows={14}
          value={jsonText}
          onChange={(e) => setJsonText(e.target.value)}
          className="w-full rounded-lg border border-line bg-canvas p-3 font-mono text-xs"
        />
        <div className="flex gap-2">
          <button type="button" onClick={() => void handleSaveDraft()} className="rounded-lg border border-line px-3.5 py-1.5 text-xs font-medium">
            Save Draft
          </button>
          <button type="button" onClick={() => void handlePublish()} className="rounded-lg bg-ink px-3.5 py-1.5 text-xs font-medium text-canvas">
            Publish & Revalidate ISR
          </button>
        </div>
      </div>
    </div>
  );
}
