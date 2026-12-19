import { expect, test } from "@playwright/test";
import { SECTIONS } from "../../src/logic/sections";

// The three interactions and the section routing, driven as a reader would.

test("a section opens from its hash, and the tabs mark it", async ({ page }) => {
  await page.goto("/#tools");
  await expect(page.getByRole("heading", { level: 2, name: "Comparing the tools" })).toBeVisible();
  await expect(
    page
      .getByRole("navigation", { name: "Sections" })
      .getByRole("link", { name: "Comparing the tools" }),
  ).toHaveAttribute("aria-current", "page");
  await page.getByRole("link", { name: "Next: Debugging from the host" }).click();
  await expect(page).toHaveURL(/#debug$/);
  await expect(
    page.getByRole("heading", { level: 2, name: "Debugging from the host" }),
  ).toBeVisible();
});

test("an anchor inside a section opens that section", async ({ page }) => {
  await page.goto("/#kernel-cgroups");
  await expect(page.getByRole("heading", { level: 3, name: /cgroup v2/ })).toBeInViewport();
});

test("a link to the section already open still moves focus to it", async ({ page }) => {
  await page.goto("/#images");
  await page.locator(".tabs a[href='#images']").press("Enter");
  await expect(page.locator("#panel-h")).toBeFocused();
});

test("a link to an anchor in another section moves focus there", async ({ page }) => {
  await page.goto("/#images");
  await page.getByRole("link", { name: "the root file system section" }).press("Enter");
  await expect(page.locator("#kernel-rootfs")).toBeFocused();
});

test("the stack is a figure that lights the section's boxes and links nowhere", async ({
  page,
}) => {
  await page.goto("/#kernel");
  const stack = page.getByRole("figure", { name: "The stack from CLI to kernel" });
  await expect(stack).toContainText("Linux kernel");
  await expect(stack.locator(".box-kernel")).toContainText("(covered in this section)");
  await expect(stack.locator("a")).toHaveCount(0);
});

test("the run trace steps to nginx and survives a dockerd restart only with live-restore", async ({
  page,
}) => {
  await page.goto("/#run");
  const next = page.getByRole("button", { name: "Next step" });
  await expect(page.locator(".box-docker-cli")).toHaveClass(/is-lit/);
  for (let i = 0; i < 10; i++) await next.click();
  await expect(page.locator(".trace-step[aria-live]")).toContainText("Step 11 of 11");
  await expect(next).toHaveAttribute("aria-disabled", "true");
  await expect(next).toBeFocused();
  await expect(page.locator(".tree")).toContainText("nginx: master process (4233)");
  await expect(page.locator(".box-runc")).toHaveClass(/is-lit/);

  const restart = page.getByRole("button", { name: "systemctl restart docker" });
  await restart.click();
  await expect(page.getByRole("status")).toContainText("nginx stops.");
  await page.getByLabel(/live-restore/).check();
  await restart.click();
  await expect(page.getByRole("status")).toContainText("nginx keeps running.");
  await expect(page.locator(".tree")).toContainText("dockerd (5310)");
});

test("the podman trace ends without a podman process", async ({ page }) => {
  await page.goto("/#run");
  await page.getByRole("button", { name: "podman run (rootless)" }).click();
  for (let i = 0; i < 7; i++) await page.getByRole("button", { name: "Next step" }).click();
  await expect(page.locator(".tree")).toContainText("conmon (5140)");
  await expect(page.locator(".tree")).not.toContainText("podman run");
});

test("the isolation dial shows what --pid=host and --privileged change", async ({ page }) => {
  await page.goto("/#kernel-dial");
  await page.getByLabel(/Share the host's PID namespace/).check();
  await expect(page.locator(".probe", { hasText: "kill 930" })).toContainText("Permission denied");
  await page.getByLabel(/Privileged/).check();
  await expect(page.locator(".probe", { hasText: "kill 930" })).toContainText("dockerd is killed");
  await expect(page.locator(".mech.is-changed", { hasText: "seccomp" })).toBeVisible();
  await page.getByRole("button", { name: "Reset" }).click();
  await page.getByLabel(/Add one capability/).check();
  await expect(page.locator(".probe", { hasText: "unshare" })).toContainText("uid=0");
  await expect(page.locator(".probe", { hasText: "mount -t tmpfs" })).toContainText(
    "but the AppArmor profile denies mount",
  );
  await page.getByRole("button", { name: "Reset" }).click();
  await expect(page.locator(".probe.is-changed")).toHaveCount(0);
  await page.getByRole("button", { name: "Rootless, privileged, --pid=host" }).click();
  await expect(page.getByLabel(/Rootless Podman instead/)).toBeChecked();
  await expect(page.locator(".trace-cmd", { hasText: "podman run" })).toBeVisible();
});

test("the layer builder re-runs only the changed COPY and pushes one layer", async ({ page }) => {
  await page.goto("/#images-build");
  await page
    .getByRole("button", { name: "Touch nginx.conf: change only its modification time" })
    .click();
  await page.getByRole("button", { name: /docker build/ }).click();
  await expect(page.locator(".build-table tr.is-miss")).toHaveCount(0);

  await page.getByRole("button", { name: "Edit the content of site/index.html" }).click();
  await page.getByRole("button", { name: /docker build/ }).click();
  await expect(page.locator(".build-table tr.is-miss")).toHaveCount(1);
  await page.getByRole("button", { name: /docker push/ }).click();
  await expect(page.getByText(/Uploaded 1 layer/)).toBeVisible();
  await expect(page.getByText(/Mounted from|Pushed/).first()).toBeVisible();
  // A second press must not push again: the button is aria-disabled, so force the click.
  await page.getByRole("button", { name: /docker push/ }).click({ force: true });
  await expect(page.getByText(/Uploaded 1 layer/)).toBeVisible();
});

test("the layer builder reports a Dockerfile error", async ({ page }) => {
  await page.goto("/#images-build");
  await page.getByLabel("Dockerfile").fill("FROM nginx:1.27\nRUNN true\n");
  await page.getByRole("button", { name: /docker build/ }).click();
  await expect(page.locator(".code.error")).toContainText("unknown instruction: RUNN");
});

test("the theme switch overrides the system setting", async ({ page }) => {
  await page.goto("/");
  const before = await page.evaluate(() => document.documentElement.dataset.theme);
  await page.getByRole("button", { name: /theme/ }).click();
  const after = await page.evaluate(() => document.documentElement.dataset.theme);
  expect(after).not.toBe(before);
});

test("the page has no horizontal scroll on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  for (const { id } of SECTIONS) {
    await page.goto(`/#${id}`);
    await expect(page.locator(`.tabs a[href="#${id}"]`)).toHaveAttribute("aria-current", "page");
    await expect
      .poll(
        () =>
          page.evaluate(
            () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
          ),
        { message: id },
      )
      .toBe(0);
  }
});
