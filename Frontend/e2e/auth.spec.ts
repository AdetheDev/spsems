import { expect, test } from "@playwright/test";

test("sign-in screen exposes labelled fields and a password toggle", async ({
  page,
}) => {
  await page.goto("/sign-in");

  await expect(
    page.getByRole("heading", { name: "Sign in to SPSEMS" }),
  ).toBeVisible();
  await expect(page.getByLabel("Work email")).toHaveAttribute("type", "email");
  await expect(page.getByLabel("Password", { exact: true })).toHaveAttribute(
    "type",
    "password",
  );

  await page.getByRole("button", { name: "Show password" }).click();
  await expect(page.getByLabel("Password", { exact: true })).toHaveAttribute(
    "type",
    "text",
  );
});

test("sign-in validates empty credentials", async ({ page }) => {
  await page.goto("/sign-in");
  await page.getByRole("button", { name: "Continue" }).click();

  await expect(
    page.getByRole("alert").filter({ hasText: "Enter your email" }),
  ).toBeVisible();
});

test("verification screen has six individually labelled code inputs", async ({
  page,
}) => {
  await page.goto("/verify");

  await expect(
    page.getByRole("group", { name: "6-digit verification code" }),
  ).toBeVisible();
  await expect(page.getByLabel("Digit 1 of 6")).toBeVisible();
  await expect(page.getByLabel("Digit 6 of 6")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Verify and sign in" }),
  ).toBeVisible();
});
