// Use the real sign-in interaction in packaged-UI checks and capture scripts.
// No production flag bypasses the startup gate.
export async function signIn(page, { username, password } = {}) {
  if (!await page.evaluate(() => !!window.bufferComputer?.login)) return;
  await page.waitForFunction(() => ["ready", "signed-in"].includes(bufferComputer.login.state));
  if (await page.evaluate(() => bufferComputer.login.active)) {
    if (username !== undefined) {
      const selected = await page.evaluate(() => bufferComputer.login.username);
      if (selected !== username) throw Error("The selected login account is " + selected + ", not " + username);
    }
    if (password !== undefined) {
      if (!await page.evaluate(() => bufferComputer.login.passwordExpanded)) {
        await page.locator("#grid-control-login-user").evaluate(el => el.click());
        await page.waitForFunction(() => bufferComputer.login.passwordReveal === 1);
      }
      await page.locator("#grid-control-login-password").evaluate(el => el.click());
      await page.locator('input[type="password"]').fill(password);
    }
    await page.locator("#stage").focus();
    await page.keyboard.press("Enter");
    await page.waitForFunction(() => bufferComputer.login.state === "signed-in");
    await page.waitForTimeout(200); // Release the same post-transition click guard used by the desktop.
  }
}
