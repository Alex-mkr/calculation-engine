// evaluate.spec.ts — R8 E2E: Evaluate tab with real backend.
//
// Authors BUSINESS_CASE Case 1 entirely via the API, then exercises the
// Evaluate tab in the browser:
//   - Case 1B: comprehensive, region=130, claims=2 → 8125.00
//   - Case 1E: third_party, region=100 → 1000.00
//   - Negative: missing required variable → 422 banner

import * as path from "path";
import { expect, test } from "@playwright/test";

const API = process.env.PLAYWRIGHT_API_URL ?? "http://localhost:8080";
const RUN_ID = Date.now().toString(36);
let createdRuleId = "";

// ─── Case 1 rule tree ─────────────────────────────────────────────────────────
//
// IF {coverage_type} == "third_party":
//   {region} * 10
// ELSE:
//   IF ({claims_count} >= 2) OR ({vehicle_age} > 12 AND {addons} IN ("flood")):
//     {sum_insured} * 0.025 * ({region} / 100) * 1.25
//   ELSE:
//     {sum_insured} * 0.025 * ({region} / 100)

const case1RuleTree = {
  kind: "conditional",
  conditional: {
    branches: [
      {
        condition: {
          kind: "comparison",
          comparison: {
            left: { var: "coverage_type" },
            op: "==",
            right: { lit: "third_party" },
          },
        },
        body: {
          kind: "formula",
          formula: { expr: "{region} * 10" },
        },
      },
    ],
    else: {
      kind: "conditional",
      conditional: {
        branches: [
          {
            condition: {
              kind: "group",
              group: {
                op: "OR",
                children: [
                  {
                    kind: "comparison",
                    comparison: {
                      left: { var: "claims_count" },
                      op: ">=",
                      right: { lit: 2 },
                    },
                  },
                  {
                    kind: "group",
                    group: {
                      op: "AND",
                      children: [
                        {
                          kind: "comparison",
                          comparison: {
                            left: { var: "vehicle_age" },
                            op: ">",
                            right: { lit: 12 },
                          },
                        },
                        {
                          kind: "comparison",
                          comparison: {
                            left: { var: "addons" },
                            op: "IN",
                            right: { lits: ["flood"] },
                          },
                        },
                      ],
                    },
                  },
                ],
              },
            },
            body: {
              kind: "formula",
              formula: {
                expr: "{sum_insured} * 0.025 * ({region} / 100) * 1.25",
              },
            },
          },
        ],
        else: {
          kind: "formula",
          formula: { expr: "{sum_insured} * 0.025 * ({region} / 100)" },
        },
      },
    },
  },
};

// ─── Healthz guard + setup ────────────────────────────────────────────────────

test.beforeAll(async ({ request }) => {
  let alive = false;
  try {
    const resp = await request.get(`${API}/healthz`);
    alive = resp.ok();
  } catch {
    alive = false;
  }
  if (!alive) {
    throw new Error(
      `Backend at ${API}/healthz is not responding. Start the dev stack first.`,
    );
  }

  // Create rule
  const ruleResp = await request.post(`${API}/v1/definitions`, {
    data: {
      key: `r8_e2e_${RUN_ID}`,
      name: `R8 Evaluate E2E ${RUN_ID}`,
      description: "Vehicle Insurance — BUSINESS_CASE Case 1",
      companyId: "CMP-R8",
    },
  });
  expect(
    ruleResp.ok(),
    `POST /v1/definitions failed: ${await ruleResp.text()}`,
  ).toBe(true);
  const ruleBody = (await ruleResp.json()) as { id: string };
  createdRuleId = ruleBody.id;
  expect(createdRuleId).toBeTruthy();

  // Create the 6 variables for Case 1
  const vars: Array<Record<string, unknown>> = [
    {
      key: "sum_insured",
      name: "sum_insured",
      type: "float",
      required: true,
      description: "Vehicle value / sum insured",
    },
    {
      key: "vehicle_age",
      name: "vehicle_age",
      type: "float",
      required: true,
      description: "Years since manufacture",
    },
    {
      key: "claims_count",
      name: "claims_count",
      type: "float",
      required: true,
      description: "At-fault claims in last 3 years",
    },
    {
      key: "coverage_type",
      name: "coverage_type",
      type: "string",
      required: true,
      isEnum: true,
      description: "Cover level",
      options: [
        { key: "Comprehensive", value: "comprehensive" },
        { key: "Third Party Only", value: "third_party" },
      ],
    },
    {
      key: "region",
      name: "region",
      type: "float",
      required: true,
      isEnum: true,
      description: "Region loading (percent points)",
      options: [
        { key: "Metro / High Risk", value: 130 },
        { key: "Urban", value: 110 },
        { key: "Rural / Low Risk", value: 100 },
      ],
    },
    {
      key: "addons",
      name: "addons",
      type: "array_string",
      required: false,
      description: "Optional add-ons",
      elements: ["roadside", "windscreen", "flood"],
    },
  ];

  for (const v of vars) {
    const varResp = await request.post(
      `${API}/v1/definitions/${createdRuleId}/variables`,
      { data: v },
    );
    if (!varResp.ok()) {
      throw new Error(`Variable ${v.key} creation failed: ${await varResp.text()}`);
    }
  }

  // PUT the Case 1 rule tree as a draft
  const draftResp = await request.put(
    `${API}/v1/definitions/${createdRuleId}/draft`,
    { data: { ruleTree: case1RuleTree } },
  );
  expect(
    draftResp.ok(),
    `PUT draft failed: ${await draftResp.text()}`,
  ).toBe(true);
});

// ─── Cleanup ──────────────────────────────────────────────────────────────────

test.afterAll(async ({ request }) => {
  if (createdRuleId) {
    await request.delete(`${API}/v1/definitions/${createdRuleId}`);
  }
});

// ─── Helpers ─────────────────────────────────────────────────────────────────

async function openEvaluateTab(page: import("@playwright/test").Page) {
  await page.goto(`/rules/${createdRuleId}`);
  await expect(page.getByTestId("rule-detail")).toBeVisible({
    timeout: 20_000,
  });
  await page.getByRole("tab", { name: "Evaluate" }).click();
  await expect(page.getByTestId("tab-evaluate")).toBeVisible({
    timeout: 10_000,
  });
}

/**
 * Interact with a Mekari Pixel DS Select component.
 * The DS renders a custom dropdown (pxl-select-trigger + pxl-select-option),
 * not a native <select>. We click the trigger to open it, then pick the option
 * whose text contains `optionText`.
 */
async function selectPixelOption(
  page: import("@playwright/test").Page,
  containerTestId: string,
  optionText: string,
) {
  const container = page.getByTestId(containerTestId);
  // Click the trigger to open the dropdown
  const trigger = container.locator(".pxl-select-trigger");
  await trigger.click();
  // Click the matching option by text (partial match)
  await page
    .locator(".pxl-select-option")
    .filter({ hasText: optionText })
    .first()
    .click();
}

// ─── Tests ────────────────────────────────────────────────────────────────────

test.describe("R8 — Evaluate tab", () => {
  test("01 — Evaluate tab renders with Inputs card and result panel", async ({
    page,
  }) => {
    await openEvaluateTab(page);

    // Inputs card heading (exact match to avoid matching "Fill the inputs..." text)
    await expect(page.getByText("Inputs", { exact: true })).toBeVisible({ timeout: 8_000 });
    // No result yet state
    await expect(page.getByText("No result yet")).toBeVisible({
      timeout: 8_000,
    });
    // Calculate button exists
    await expect(page.getByTestId("calculate-btn")).toBeVisible({
      timeout: 5_000,
    });
  });

  test("02 — Case 1B: comprehensive, region=130, claims=2 → 8125.00", async ({
    page,
  }) => {
    await openEvaluateTab(page);

    // Wait for variables to load
    await expect(page.getByTestId("input-sum_insured")).toBeVisible({
      timeout: 10_000,
    });

    // Fill sum_insured
    await page
      .getByTestId("input-sum_insured")
      .locator("input")
      .fill("200000");

    // Fill vehicle_age
    await page.getByTestId("input-vehicle_age").locator("input").fill("3");

    // Fill claims_count
    await page.getByTestId("input-claims_count").locator("input").fill("2");

    // Fill coverage_type = comprehensive (Pixel DS custom select)
    await selectPixelOption(page, "input-coverage_type", "Comprehensive");

    // Fill region = 130 (Metro / High Risk)
    await selectPixelOption(page, "input-region", "Metro");

    // addons = [] (leave unchecked)

    // Click Calculate
    await page.getByTestId("calculate-btn").click();

    // Wait for result
    await expect(page.getByTestId("result-value")).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByTestId("result-value")).toHaveText("8125.00");
  });

  test("03 — Case 1E: third_party, region=100 → 1000.00", async ({ page }) => {
    await openEvaluateTab(page);

    // Wait for variables to load
    await expect(page.getByTestId("input-sum_insured")).toBeVisible({
      timeout: 10_000,
    });

    // Any values for required floats (only the conditions we care about matter)
    await page
      .getByTestId("input-sum_insured")
      .locator("input")
      .fill("150000");
    await page.getByTestId("input-vehicle_age").locator("input").fill("5");
    await page.getByTestId("input-claims_count").locator("input").fill("0");

    // coverage_type = third_party
    await selectPixelOption(page, "input-coverage_type", "Third Party");

    // region = 100 (Rural / Low Risk)
    await selectPixelOption(page, "input-region", "Rural");

    await page.getByTestId("calculate-btn").click();

    await expect(page.getByTestId("result-value")).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByTestId("result-value")).toHaveText("1000.00");
  });

  test("04 — Negative: missing required variable shows 422 banner", async ({
    page,
  }) => {
    await openEvaluateTab(page);

    // Wait for variables to load but do NOT fill any inputs
    await expect(page.getByTestId("input-sum_insured")).toBeVisible({
      timeout: 10_000,
    });

    // Click Calculate without filling required variables
    await page.getByTestId("calculate-btn").click();

    // A 422 banner or result-error should appear
    await expect(
      page.getByTestId("result-error").or(page.getByText(/422/)),
    ).toBeVisible({ timeout: 15_000 });

    // The banner text should mention the error (missing variable or similar)
    const errorEl = page.getByTestId("result-error").or(page.getByText(/422/));
    await expect(errorEl.first()).toBeVisible({ timeout: 5_000 });
  });

  test("05 — Screenshot of evaluate tab with result", async ({ page }) => {
    await openEvaluateTab(page);

    // Wait for variables
    await expect(page.getByTestId("input-sum_insured")).toBeVisible({
      timeout: 10_000,
    });

    // Fill and calculate 1B
    await page
      .getByTestId("input-sum_insured")
      .locator("input")
      .fill("200000");
    await page.getByTestId("input-vehicle_age").locator("input").fill("3");
    await page.getByTestId("input-claims_count").locator("input").fill("2");
    await selectPixelOption(page, "input-coverage_type", "Comprehensive");
    await selectPixelOption(page, "input-region", "Metro");
    await page.getByTestId("calculate-btn").click();

    await expect(page.getByTestId("result-value")).toBeVisible({
      timeout: 15_000,
    });

    await page.screenshot({
      path: path.join(
        "src/tests/e2e/screenshots",
        "r8-evaluate-result.png",
      ),
      fullPage: true,
    });
  });
});
