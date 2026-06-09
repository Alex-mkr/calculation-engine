// Variables E2E — replaced in R6 when the per-rule Variables tab is implemented.
//
// The old /variables route and company-banner tests from the pre-R3 shell have
// been removed. R6 will add specs for the per-rule variable CRUD flow against
// the real backend.

import { test } from "@playwright/test";

test.fixme(
  "R6 — create a string variable on the Variables tab and see it persist",
  async () => {
    // Steps (R6):
    // 1. Navigate to a rule detail page.
    // 2. Click the Variables tab.
    // 3. Click "Add variable", fill in key/name/type.
    // 4. Submit → row appears in the list.
    // 5. Reload → row still present.
  },
);

test.fixme(
  "R6 — create all six variable types and verify TypeBadge label for each",
  async () => {
    // Types: string, float, array_string, enum_string, enum_float, record_list
  },
);
