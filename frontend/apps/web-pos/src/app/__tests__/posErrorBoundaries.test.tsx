import { fireEvent, render, screen } from "@testing-library/react";
import * as Sentry from "@sentry/nextjs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import PosGlobalError from "@/app/global-error";
import PosSectionError from "@/app/pos/error";

vi.mock("@sentry/nextjs", () => ({
  captureException: vi.fn(),
}));

describe("web-pos Error Boundaries (L2-FE-02 & L2-OBS-01)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("renders PosSectionError with IndexedDB reassurance and invokes reset()", () => {
    const reset = vi.fn();
    render(<PosSectionError error={new Error("")} reset={reset} />);

    expect(screen.getByText(/Terjadi Gangguan Tampilan POS/i)).toBeInTheDocument();
    expect(screen.getByText(/IndexedDB/i)).toBeInTheDocument();

    expect(Sentry.captureException).toHaveBeenCalledWith(
      expect.any(Error),
      expect.objectContaining({ tags: { boundary: "web-pos:section-error" } }),
    );
    fireEvent.click(screen.getByRole("button", { name: /Pulihkan Tampilan/i }));
    expect(reset).toHaveBeenCalledTimes(1);
  });

  it("renders PosGlobalError safely without leaking raw error messages and invokes reset()", () => {
    const reset = vi.fn();
    const err = Object.assign(new Error("Internal device secret=xyz"), { digest: "POS-500" });

    render(<PosGlobalError error={err} reset={reset} />, { container: document.documentElement });

    expect(screen.getByRole("alert")).toBeInTheDocument();
    expect(screen.getByText(/IndexedDB/i)).toBeInTheDocument();
    expect(screen.getByText(/Ref: POS-500/)).toBeInTheDocument();
    expect(screen.queryByText(/Internal device secret/)).not.toBeInTheDocument();

    expect(Sentry.captureException).toHaveBeenCalledWith(
      err,
      expect.objectContaining({ tags: { boundary: "web-pos:global-error" } }),
    );
    fireEvent.click(screen.getByRole("button", { name: /Pulihkan Terminal POS/i }));
    expect(reset).toHaveBeenCalledTimes(1);
  });
});
