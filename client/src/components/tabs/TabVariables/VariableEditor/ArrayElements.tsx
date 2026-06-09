"use client";

// ArrayElements.tsx — chip set + free-text add input for array_string variables.
// Matching the mockup's Tag-removal UX.

import { useState } from "react";
import { Input, Button, Tag } from "@/ds";
import { Field } from "@/components/common";

interface ArrayElementsProps {
  elements: string[];
  errorMessage?: string;
  onChange: (elements: string[]) => void;
}

export function ArrayElements({
  elements,
  errorMessage,
  onChange,
}: ArrayElementsProps) {
  const [inputValue, setInputValue] = useState("");

  const addElement = () => {
    const trimmed = inputValue.trim();
    if (trimmed && !elements.includes(trimmed)) {
      onChange([...elements, trimmed]);
      setInputValue("");
    }
  };

  const removeElement = (el: string) =>
    onChange(elements.filter((e) => e !== el));

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      addElement();
    }
  };

  return (
    <Field
      label="Allowed element values"
      caption="The set of strings an instance can contain. Compared with IN / IS."
    >
      <div
        data-testid="array-elements-container"
        style={{ display: "flex", flexDirection: "column", gap: 10 }}
      >
        {elements.length > 0 && (
          <div
            data-testid="element-tags"
            style={{ display: "flex", flexWrap: "wrap", gap: 6 }}
          >
            {elements.map((el) => (
              <Tag
                key={el}
                onRemove={() => removeElement(el)}
                data-testid={`element-tag-${el}`}
              >
                {el}
              </Tag>
            ))}
          </div>
        )}
        <div style={{ display: "flex", gap: 8 }}>
          <Input
            placeholder="e.g. flood"
            value={inputValue}
            data-testid="element-input"
            onChange={(e) => setInputValue(e.target.value)}
            onKeyDown={handleKeyDown}
          />
          <Button
            variant="secondary"
            onClick={addElement}
            data-testid="add-element-btn"
          >
            Add
          </Button>
        </div>
      </div>
      {errorMessage && (
        <span
          data-testid="array-elements-error"
          style={{
            color: "var(--pxl-text-danger)",
            fontSize: 12,
            marginTop: 2,
          }}
        >
          {errorMessage}
        </span>
      )}
    </Field>
  );
}
