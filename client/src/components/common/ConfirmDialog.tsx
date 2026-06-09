"use client";

import { Button } from "@/ds";
import { Modal } from "./Modal";

interface ConfirmDialogProps {
  title: string;
  message: string;
  confirmLabel?: string;
  onConfirm: () => void;
  onClose: () => void;
  destructive?: boolean;
}

export function ConfirmDialog({
  title,
  message,
  confirmLabel = "Delete",
  onConfirm,
  onClose,
  destructive = true,
}: ConfirmDialogProps) {
  return (
    <Modal
      title={title}
      onClose={onClose}
      width={420}
      footer={
        <>
          <Button
            variant="secondary"
            onClick={onClose}
            data-testid="modal-cancel-btn"
          >
            Cancel
          </Button>
          <Button
            variant={destructive ? "destructive" : "primary"}
            onClick={onConfirm}
            data-testid="modal-confirm-btn"
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      <p
        className="pxl-body"
        style={{ color: "var(--pxl-text-secondary)", margin: "4px 0 12px" }}
      >
        {message}
      </p>
    </Modal>
  );
}
