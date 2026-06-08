import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { COMPANY_STORAGE_KEY, setCompanyId } from "@/lib/company";
import { CompanyBanner } from "./CompanyBanner";

describe("CompanyBanner", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });
  afterEach(() => {
    window.localStorage.clear();
  });

  it("renders the no-company state on first mount when storage is empty", async () => {
    render(<CompanyBanner onAfterChange={() => {}} />);
    await waitFor(() => {
      expect(screen.getByTestId("company-banner-empty")).toBeInTheDocument();
    });
  });

  it("renders the persisted company id", async () => {
    window.localStorage.setItem(COMPANY_STORAGE_KEY, "acme");
    render(<CompanyBanner onAfterChange={() => {}} />);
    await waitFor(() => {
      expect(screen.getByTestId("company-banner-id")).toHaveTextContent("acme");
    });
  });

  it("starts the edit form when the user clicks Change", async () => {
    window.localStorage.setItem(COMPANY_STORAGE_KEY, "acme");
    render(<CompanyBanner onAfterChange={() => {}} />);
    const user = userEvent.setup();
    await waitFor(() => expect(screen.getByTestId("company-banner-edit")).toBeInTheDocument());
    await user.click(screen.getByTestId("company-banner-edit"));
    expect(screen.getByTestId("company-banner-input")).toBeInTheDocument();
    expect((screen.getByTestId("company-banner-input") as HTMLInputElement).value).toBe(
      "acme",
    );
  });

  it("saves a new value and calls onAfterChange", async () => {
    const user = userEvent.setup();
    const onAfterChange = vi.fn();
    render(<CompanyBanner onAfterChange={onAfterChange} />);
    await waitFor(() => expect(screen.getByTestId("company-banner-edit")).toBeInTheDocument());
    await user.click(screen.getByTestId("company-banner-edit"));
    await user.type(screen.getByTestId("company-banner-input"), "newco");
    await user.click(screen.getByTestId("company-banner-save"));
    expect(onAfterChange).toHaveBeenCalled();
    expect(window.localStorage.getItem(COMPANY_STORAGE_KEY)).toBe("newco");
  });

  it("clears the store when saving an empty value (treats as 'set none')", async () => {
    const user = userEvent.setup();
    window.localStorage.setItem(COMPANY_STORAGE_KEY, "acme");
    render(<CompanyBanner onAfterChange={() => {}} />);
    await waitFor(() => expect(screen.getByTestId("company-banner-edit")).toBeInTheDocument());
    await user.click(screen.getByTestId("company-banner-edit"));
    await user.clear(screen.getByTestId("company-banner-input"));
    await user.click(screen.getByTestId("company-banner-save"));
    expect(window.localStorage.getItem(COMPANY_STORAGE_KEY)).toBeNull();
  });

  it("cancel restores the original value", async () => {
    const user = userEvent.setup();
    window.localStorage.setItem(COMPANY_STORAGE_KEY, "acme");
    render(<CompanyBanner onAfterChange={() => {}} />);
    await waitFor(() => expect(screen.getByTestId("company-banner-edit")).toBeInTheDocument());
    await user.click(screen.getByTestId("company-banner-edit"));
    await user.type(screen.getByTestId("company-banner-input"), "abandoned");
    await user.click(screen.getByTestId("company-banner-cancel"));
    expect(screen.getByTestId("company-banner-id")).toHaveTextContent("acme");
  });

  it("subscribes to external changes via the company event", async () => {
    render(<CompanyBanner onAfterChange={() => {}} />);
    await waitFor(() => expect(screen.getByTestId("company-banner")).toBeInTheDocument());
    // Simulate a switch from elsewhere (e.g. another tab via localStorage poll
    // — here we use the API directly which fires the event).
    setCompanyId("from-elsewhere");
    await waitFor(() => {
      expect(screen.getByTestId("company-banner-id")).toHaveTextContent("from-elsewhere");
    });
  });
});
