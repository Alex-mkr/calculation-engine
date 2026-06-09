// publish.spec.ts — covers the Publish flow that promotes a draft to an
// immutable version and makes the rule visible to the Integration API.

import { expect, test } from "@playwright/test";

const API = process.env.PLAYWRIGHT_API_URL ?? "http://localhost:8080";

let createdRuleId = "";
let createdRuleKey = "";

test.beforeAll(async ({ request }) => {
  const health = await request.get(`${API}/healthz`).catch(() => null);
  if (!health?.ok()) {
    throw new Error(
      `Backend at ${API}/healthz is not responding. Start the dev stack first.`,
    );
  }

  const stamp = Date.now().toString(36);
  createdRuleKey = `pub_smoke_${stamp}`;
  const create = await request.post(`${API}/v1/definitions`, {
    data: {
      key: createdRuleKey,
      name: `Publish smoke ${stamp}`,
      description: "",
      companyId: "CMP-PUB",
    },
  });
  expect(create.ok(), await create.text()).toBe(true);
  createdRuleId = (await create.json()).id as string;

  // One variable so the formula has something to reference.
  const variable = await request.post(
    `${API}/v1/definitions/${createdRuleId}/variables`,
    {
      data: {
        key: "amount",
        name: "amount",
        type: "float",
        required: true,
        description: "",
      },
    },
  );
  expect(variable.ok(), await variable.text()).toBe(true);

  // Save the initial draft so the Logic tab has a real formula to publish.
  const draft = await request.put(
    `${API}/v1/definitions/${createdRuleId}/draft`,
    {
      data: {
        ruleTree: {
          kind: "formula",
          formula: { expr: "{amount} * 2" },
        },
      },
    },
  );
  expect(draft.ok(), await draft.text()).toBe(true);
});

test.afterAll(async ({ request }) => {
  if (createdRuleId) {
    await request.delete(`${API}/v1/definitions/${createdRuleId}`);
  }
});

test.describe("Publish flow", () => {
  test("01 — integration list is empty for an unpublished rule", async ({
    request,
  }) => {
    const resp = await request.get(`${API}/v1/integration/rules`);
    expect(resp.ok()).toBe(true);
    const body = (await resp.json()) as { rules: Array<{ key: string }> };
    expect(body.rules.find((r) => r.key === createdRuleKey)).toBeUndefined();
  });

  test("02 — UI shows the draft warning + enabled Publish button", async ({
    page,
  }) => {
    await page.goto(`/rules/${createdRuleId}`);
    await page.getByRole("tab", { name: "Logic setup" }).click();

    await expect(page.getByTestId("tab-logic")).toBeVisible();

    // The Banner mentions the integration API + unpublished draft.
    await expect(
      page.getByText(/Draft only — not visible to the Integration API/),
    ).toBeVisible({ timeout: 8_000 });

    // Publish button is enabled because hasDraft && !dirty.
    const publishBtn = page.getByTestId("logic-publish-btn");
    await expect(publishBtn).toBeEnabled();
  });

  test("03 — Publish creates v1 and integration list returns the rule", async ({
    page,
    request,
  }) => {
    await page.goto(`/rules/${createdRuleId}`);
    await page.getByRole("tab", { name: "Logic setup" }).click();
    await expect(page.getByTestId("logic-publish-btn")).toBeEnabled();

    await page.getByTestId("logic-publish-btn").click();
    // ConfirmDialog appears.
    await expect(page.getByTestId("modal-confirm-btn")).toBeVisible();
    await page.getByTestId("modal-confirm-btn").click();

    // Status pill flips to "Published v1".
    await expect(page.getByTestId("logic-save-status")).toContainText(
      /Published v\d+/,
      { timeout: 8_000 },
    );

    // Integration list now returns the rule.
    const resp = await request.get(`${API}/v1/integration/rules`);
    const body = (await resp.json()) as {
      rules: Array<{ key: string; version: number }>;
    };
    const ours = body.rules.find((r) => r.key === createdRuleKey);
    expect(ours).toBeDefined();
    expect(ours!.version).toBeGreaterThanOrEqual(1);

    // Integration get + evaluate also work.
    const get = await request.get(
      `${API}/v1/integration/rules/${createdRuleKey}`,
    );
    expect(get.ok()).toBe(true);
    const evalResp = await request.post(
      `${API}/v1/integration/rules/${createdRuleKey}/evaluate`,
      {
        data: {
          variables: { amount: 21 },
          trace: false,
        },
      },
    );
    expect(evalResp.ok(), await evalResp.text()).toBe(true);
    const evalBody = (await evalResp.json()) as { value: string };
    expect(evalBody.value).toBe("42.00");
  });
});
