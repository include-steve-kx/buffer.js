// Use the real sign-in interaction in packaged-UI checks and capture scripts.
// No production flag bypasses the startup gate.
export async function signIn(page, { username, password } = {}) {
  if (!await page.evaluate(() => !!window.bufferComputer?.login)) return;
  await page.waitForFunction(() => ["ready", "signed-in"].includes(bufferComputer.login.state));
  if (await page.evaluate(() => bufferComputer.login.active)) {
    if (username !== undefined) {
      await page.locator("#grid-control-login-username").evaluate(el => el.click());
      await page.locator("textarea").fill(username);
    }
    if (password !== undefined) {
      await page.locator("#grid-control-login-password").evaluate(el => el.click());
      await page.locator('input[type="password"]').fill(password);
    }
    await page.locator("#stage").focus();
    await page.keyboard.press("Enter");
    await page.waitForFunction(() => bufferComputer.login.state === "signed-in");
    await page.waitForTimeout(200); // Release the same post-transition click guard used by the desktop.
  }
}
