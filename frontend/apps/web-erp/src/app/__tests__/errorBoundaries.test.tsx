import { fireEvent, render, screen } from "@testing-library/react";
import * as Sentry from "@sentry/nextjs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import ErpWorkspaceError from "@/app/(erp)/error";
import ErpRootError from "@/app/error";
import ErpGlobalError from "@/app/global-error";

vi.mock("@sentry/nextjs", () => ({
  captureException: vi.fn(),
}));

describe("web-erp Error Boundaries (L2-FE-02 & L2-OBS-01)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("renders ErpRootError safely without leaking sensitive stack/SQL details and invokes reset()", () => {
    const reset = vi.fn();
    const sensitiveError = Object.assign(
      new Error("SQLSTATE[42P01]: secret_token=abc123 at /var/www/html/app.php:42"),
      { digest: "ERR-9410-ERP" },
    );

    render(<ErpRootError error={sensitiveError} reset={reset} />);

    expect(screen.getByRole("alert")).toBeInTheDocument();
    expect(screen.getByText(/Kode Referensi: ERR-9410-ERP/)).toBeInTheDocument();
    expect(screen.queryByText(/SQLSTATE/)).not.toBeInTheDocument();
    expect(screen.queryByText(/secret_token/)).not.toBeInTheDocument();

    expect(Sentry.captureException).toHaveBeenCalledWith(
      sensitiveError,
      expect.objectContaining({ tags: { boundary: "web-erp:root-error" } }),
    );
    fireEvent.click(screen.getByRole("button", { name: /Muat Ulang/i }));
    expect(reset).toHaveBeenCalledTimes(1);
  });

  it("renders ErpWorkspaceError with Dashboard link and triggers reset()", () => {
    const reset = vi.fn();
    const err = Object.assign(new Error("Internal workspace failure"), { digest: "WKS-102" });

    render(<ErpWorkspaceError error={err} reset={reset} />);

    expect(screen.getByRole("alert")).toBeInTheDocument();
    expect(screen.getByText(/Ref ID: WKS-102/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Ke Dashboard/i })).toHaveAttribute("href", "/dashboard");

    expect(Sentry.captureException).toHaveBeenCalledWith(
      err,
      expect.objectContaining({ tags: { boundary: "web-erp:workspace-error" } }),
    );
    fireEvent.click(screen.getByRole("button", { name: /Pulihkan Modul/i }));
    expect(reset).toHaveBeenCalledTimes(1);
  });

  it("renders ErpGlobalError safely and triggers reset()", () => {
    const reset = vi.fn();
    const err = Object.assign(new Error("Root shell crash"), { digest: "GLOB-77" });

    render(<ErpGlobalError error={err} reset={reset} />, { container: document.documentElement });

    expect(screen.getByRole("alert")).toBeInTheDocument();
    expect(screen.getByText(/Ref: GLOB-77/)).toBeInTheDocument();
    expect(screen.queryByText(/Root shell crash/)).not.toBeInTheDocument();

    expect(Sentry.captureException).toHaveBeenCalledWith(
      err,
      expect.objectContaining({ tags: { boundary: "web-erp:global-error" } }),
    );
    fireEvent.click(screen.getByRole("button", { name: /Pulihkan Aplikasi/i }));
    expect(reset).toHaveBeenCalledTimes(1);
  });
});
