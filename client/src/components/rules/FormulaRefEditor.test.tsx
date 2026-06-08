import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { FormulaRefEditor } from "./FormulaRefEditor";

describe("FormulaRefEditor", () => {
  describe("positive", () => {
    it("renders the input pre-filled with the current refId", () => {
      render(<FormulaRefEditor refId="abc-123-uuid" onChange={() => {}} />);
      const input = screen.getByTestId("formula-ref-input") as HTMLInputElement;
      expect(input.value).toBe("abc-123-uuid");
    });

    it("fires onChange with the new value on input", () => {
      const onChange = vi.fn();
      render(<FormulaRefEditor refId="" onChange={onChange} />);
      const input = screen.getByTestId("formula-ref-input");
      fireEvent.change(input, { target: { value: "11111111-2222-3333-4444-555555555555" } });
      expect(onChange).toHaveBeenCalledWith("11111111-2222-3333-4444-555555555555");
    });

    it("renders the stub-limitation hint so the user knows resolution is deferred", () => {
      render(<FormulaRefEditor refId="" onChange={() => {}} />);
      expect(screen.getByText(/Stub: referenced rule is not validated/i)).toBeTruthy();
    });

    it("exposes an accessible label", () => {
      render(<FormulaRefEditor refId="" onChange={() => {}} />);
      expect(screen.getByLabelText("Referenced rule ID")).toBeTruthy();
    });
  });

  describe("negative", () => {
    it("an empty refId is permitted (the leaf can be authored progressively)", () => {
      const onChange = vi.fn();
      render(<FormulaRefEditor refId="" onChange={onChange} />);
      const input = screen.getByTestId("formula-ref-input") as HTMLInputElement;
      expect(input.value).toBe("");
      expect(onChange).not.toHaveBeenCalled();
    });

    it("clearing the input fires onChange with the empty string", () => {
      const onChange = vi.fn();
      render(<FormulaRefEditor refId="existing-id" onChange={onChange} />);
      fireEvent.change(screen.getByTestId("formula-ref-input"), { target: { value: "" } });
      expect(onChange).toHaveBeenCalledWith("");
    });
  });

  describe("edge cases", () => {
    it("accepts arbitrary opaque strings (no client-side UUID validation)", () => {
      const onChange = vi.fn();
      render(<FormulaRefEditor refId="" onChange={onChange} />);
      fireEvent.change(screen.getByTestId("formula-ref-input"), { target: { value: "not-a-uuid" } });
      expect(onChange).toHaveBeenLastCalledWith("not-a-uuid");
    });

    it("accepts Unicode in the input (round-trips through props)", () => {
      const onChange = vi.fn();
      render(<FormulaRefEditor refId="" onChange={onChange} />);
      fireEvent.change(screen.getByTestId("formula-ref-input"), { target: { value: "régle-✨-id" } });
      expect(onChange).toHaveBeenLastCalledWith("régle-✨-id");
    });

    it("accepts a very long string without truncation", () => {
      const onChange = vi.fn();
      const long = "a".repeat(500);
      render(<FormulaRefEditor refId="" onChange={onChange} />);
      fireEvent.change(screen.getByTestId("formula-ref-input"), { target: { value: long } });
      expect(onChange).toHaveBeenLastCalledWith(long);
    });

    it("re-renders cleanly when refId changes via props (controlled input)", () => {
      const { rerender } = render(<FormulaRefEditor refId="first" onChange={() => {}} />);
      expect((screen.getByTestId("formula-ref-input") as HTMLInputElement).value).toBe("first");
      rerender(<FormulaRefEditor refId="second" onChange={() => {}} />);
      expect((screen.getByTestId("formula-ref-input") as HTMLInputElement).value).toBe("second");
    });
  });
});
