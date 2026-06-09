"use client";

// CreateRuleModal — form that POSTs to POST /v1/definitions.
// On success it calls onCreate(id) so the parent can navigate to /rules/{id}.
// Backend 422 envelope errors are surfaced as a Banner at the top of the modal
// AND mapped to individual field underlines via error state on each Input.

import { useState } from "react";
import { Button, Input, Banner } from "@/ds";
import { Modal, Field } from "@/components/common";
import { api } from "@/lib/api";

// Client-side key format mirrors backend defKeyRegex: ^[a-z][a-z0-9_]{0,62}$
const KEY_REGEX = /^[a-z][a-z0-9_]{0,62}$/;

interface CreateRuleModalProps {
  onClose: () => void;
  /** Called with the new definition id on successful creation. */
  onCreate: (id: string) => void;
}

interface FieldErrors {
  companyId?: string;
  key?: string;
  name?: string;
  description?: string;
}

export function CreateRuleModal({ onClose, onCreate }: CreateRuleModalProps) {
  const [companyId, setCompanyId] = useState("");
  const [key, setKey] = useState("");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [bannerError, setBannerError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});

  function clearErrors() {
    setBannerError("");
    setFieldErrors({});
  }

  function validate(): boolean {
    const errs: FieldErrors = {};
    if (!companyId.trim()) errs.companyId = "Company ID is required.";
    if (!key.trim()) {
      errs.key = "Key is required.";
    } else if (!KEY_REGEX.test(key.trim())) {
      errs.key =
        'Key must be snake_case: start with a lowercase letter, then lowercase letters, digits, or underscores, max 63 chars (e.g. "vehicle_premium").';
    }
    if (!name.trim()) errs.name = "Rule name is required.";
    if (Object.keys(errs).length > 0) {
      setFieldErrors(errs);
      setBannerError("Please fix the highlighted fields.");
      return false;
    }
    return true;
  }

  async function submit() {
    clearErrors();
    if (!validate()) return;

    setSubmitting(true);
    const result = await api.definitions.create({
      key: key.trim(),
      name: name.trim(),
      description: description.trim(),
      companyId: companyId.trim(),
    });
    setSubmitting(false);

    if (result.error) {
      // Map server field errors onto individual inputs.
      const serverErrs: FieldErrors = {};
      if (result.error.errors?.length > 0) {
        for (const fe of result.error.errors) {
          if (fe.path === "key") serverErrs.key = fe.message;
          else if (fe.path === "name") serverErrs.name = fe.message;
          else if (fe.path === "companyId") serverErrs.companyId = fe.message;
          else if (fe.path === "description")
            serverErrs.description = fe.message;
        }
        setFieldErrors(serverErrs);
      }
      setBannerError(result.error.message || "An error occurred. Please try again.");
      return;
    }

    // Success — result.data is the new Definition.
    onCreate(result.data.id);
  }

  return (
    <Modal
      title="Create rule"
      subtitle="You can edit everything and add variables & logic next."
      onClose={onClose}
      width={480}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button
            variant="primary"
            onClick={submit}
            disabled={submitting}
            data-testid="modal-submit-btn"
          >
            {submitting ? "Creating…" : "Create & continue"}
          </Button>
        </>
      }
    >
      <div
        style={{ display: "flex", flexDirection: "column", gap: 16, paddingBottom: 4 }}
      >
        {bannerError && (
          <Banner
            variant="danger"
            title={bannerError}
            data-testid="modal-error-banner"
          />
        )}

        <div>
          <Input
            label="Company ID"
            required
            placeholder="e.g. CMP-1001"
            value={companyId}
            onChange={(e) => {
              setCompanyId(e.target.value);
              clearErrors();
            }}
            data-testid="input-company-id"
          />
          {fieldErrors.companyId && (
            <span
              data-testid="error-company-id"
              style={{ fontSize: 12, color: "var(--pxl-text-danger)", marginTop: 4, display: "block" }}
            >
              {fieldErrors.companyId}
            </span>
          )}
        </div>

        <div>
          <Input
            label="Key"
            required
            placeholder="e.g. vehicle_premium"
            value={key}
            onChange={(e) => {
              setKey(e.target.value);
              clearErrors();
            }}
            data-testid="input-key"
          />
          {fieldErrors.key && (
            <span
              data-testid="error-key"
              style={{ fontSize: 12, color: "var(--pxl-text-danger)", marginTop: 4, display: "block" }}
            >
              {fieldErrors.key}
            </span>
          )}
        </div>

        <div>
          <Input
            label="Rule name"
            required
            placeholder="e.g. Vehicle Insurance Premium"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              clearErrors();
            }}
            data-testid="input-name"
          />
          {fieldErrors.name && (
            <span
              data-testid="error-name"
              style={{ fontSize: 12, color: "var(--pxl-text-danger)", marginTop: 4, display: "block" }}
            >
              {fieldErrors.name}
            </span>
          )}
        </div>

        <Field label="Description">
          <textarea
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="What does this rule compute?"
            data-testid="input-description"
            style={{
              width: "100%",
              resize: "vertical",
              padding: "10px 12px",
              borderStyle: "solid",
              borderColor: "var(--pxl-border-default)",
              borderTopWidth: 1,
              borderLeftWidth: 1,
              borderRightWidth: 1,
              borderBottomWidth: 1.5,
              borderRadius: "var(--pxl-radius-sm)",
              fontFamily: "var(--pxl-font-family)",
              fontSize: 14,
              lineHeight: "20px",
              color: "var(--pxl-text-default)",
              outline: "none",
              background: "var(--pxl-surface-card)",
              boxSizing: "border-box",
            }}
            onFocus={(e) => {
              e.target.style.borderColor = "var(--pxl-border-focused)";
              e.target.style.boxShadow = "var(--pxl-shadow-focus)";
            }}
            onBlur={(e) => {
              e.target.style.borderColor = "var(--pxl-border-default)";
              e.target.style.boxShadow = "none";
            }}
          />
          {fieldErrors.description && (
            <span
              data-testid="error-description"
              style={{ fontSize: 12, color: "var(--pxl-text-danger)", marginTop: 4, display: "block" }}
            >
              {fieldErrors.description}
            </span>
          )}
        </Field>
      </div>
    </Modal>
  );
}
