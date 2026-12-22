import { randomUUID } from "node:crypto";

// Wait for the app to finish applying the session before navigating away.
export async function registerEmail(page, name, organization) {
  const button = name => page.getByRole("button", { name, exact: true });
  await button("Создать аккаунт").click();
  const field = name => page.locator('.emailAuth [name="' + name + '"]');
  const password = randomUUID();
  await field("name").fill(name);
  if (organization) await field("organization").fill(organization);
  await field("email").fill(randomUUID() + "@example.org");
  await field("password").fill(password);
  await field("offer").check();
  await field("consent").check();
  await button("Зарегистрироваться").click();
  await page.locator(organization ? ".hrTabs" : "[data-profile-trigger]").first().waitFor({state:"attached"});
}
