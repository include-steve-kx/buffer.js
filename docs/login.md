# Sign-in and account settings

Computer, including its Playroom app, shows Sign in on startup and after waking from a screensaver. The narrow popup expands from its center over the screensaver; the desktop remains behind the gate until sign-in finishes. **Enter →** submits, then the popup collapses. **← ESC**, or the Escape key, collapses it back to the same screensaver without signing in. The normal layout has one blank row from title to fields and from fields to the footer. Errors add their own space.

The default account is **admin**, with **no password**. Its password row is hidden. The password row and its **Show/Hide** button appear after a password is configured. Show/Hide preserves the entered value, focus and selection. It resets to hidden when the computer locks again.

![Default sign-in over the screensaver](images/login.png)

## Settings

Open **Settings** and click **Account** at the top, or scroll to the Account section.

- **Username** changes the single local account name. Use 1–32 printable ASCII characters.
- **New password** and **Confirm new password** set or replace a password. Leaving both blank keeps the existing password.
- **Current password** appears when a password is set. It is required to change the account or remove its password.
- **Save account** saves validated changes together. Mismatched confirmation, an incorrect current password or unavailable storage leaves the current account intact.
- **Remove password** clears it after checking the current password. The next login shows only Username and Enter.
- Each password field has its own **Show/Hide** button, operable by pointer, Tab and Enter. Hidden fields are masked in both the character buffer and the accessibility descriptions.

Computer and its Playroom app share one account and workspace. Account changes in another open tab refresh an already-open login. A username/password change applies to the next sign-in and does not close applications or delete files.

![Configured-password login on a coarse narrow grid](images/login-small.png)

## Storage and scope

`computer/account.js` stores the username and a salted PBKDF2-HMAC-SHA-256 verifier in `buffer-computer-account-v1`. The verifier uses 600,000 iterations, a random 128-bit salt and a 256-bit result. Password derivation uses the asynchronous [Web Crypto API](https://developer.mozilla.org/en-US/docs/Web/API/SubtleCrypto/deriveBits); the work factor follows the [OWASP PBKDF2 guidance](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html#pbkdf2). Passwords are limited to 128 UTF-16 code units on one line.

Entered passwords, confirmation fields, visibility flags and unfinished account drafts are not saved in desktop sessions, virtual files, backups or application window data. They remain transient. A password is visible in the stage only while its user explicitly selects Show. Password support requires Web Crypto in HTTPS or localhost; the app reports unsupported crypto or failed persistence without replacing the saved account.

This is a browser-local simulated lock, not server authentication, disk encryption or an access-control boundary against browser developer tools. Clearing this account storage key and reloading resets the local account to admin without a password; it leaves virtual files and desktop sessions intact. Malformed account storage falls back to that same default without deleting the stored data. Exporting desktop sessions does not export the account.

## Lifecycle and input

The highlighted wake label is centered near the bottom, with opaque existing panel/ink colors in every theme. Login keeps the same screensaver effect and phase after wake. Animated backgrounds keep the existing 30 fps composition cadence; Animation Off freezes the login background and skips popup expansion/collapse. OS/browser Reduce Motion does not affect this app; see [the main motion policy](../DESIGN.md#motion-policy). Idle countdowns are suspended while signing in or saving account settings. Hidden tabs stop rendering.

Wake events and held-key repeats cannot submit the login or reach applications underneath. Menus, canvas gestures, scrollbars, context menus, shortcuts and accessibility actions are gated. Pending password verification owns the controls. Old verification results cannot close a newly opened login. Open windows, documents and interrupted editor selections restore after successful sign-in.

Returning with Escape or the left arrow clears the entered password and cancels the current sign-in attempt. A late verification result cannot open the desktop. The popup reverses smoothly even during expansion; Animation Off skips the transition. The screensaver retains its effect and phase, and the next wake opens login again. Cancel/reopen cycles preserve the suspended editor selection. During verification, the back arrow remains available while the other login controls wait.

Font changes, character size, display filters and viewport resize use the existing shared grid/picking transform. If the viewport cannot fit the form, it asks for a larger window and disables invisible controls. Restoring enough space restores editing. The original graphics playground at `/` has no login gate.

## Reproduce verification

```sh
npm test -- tests/account.test.js
npm run test:production -- tests/login.browser.spec.js tests/account.browser.spec.js
```

These checks drive the production bundle through the character UI, including account changes, masking/reveal, password removal, cross-page updates, storage failures, small grids, fonts/fisheye and editing restoration. Existing desktop tests and capture/benchmark scripts sign in through the same UI rather than a production bypass flag. Playwright WebKit is an engine check, not native Safari certification.

December 2, 2026 verification:

- **114 unit tests pass**, including an independent Node PBKDF2 fixture, failed/stale account writes, reopening during verification, masked rendering and paper-theme input contrast.
- The three-page **production build passes**.
- The broad **513-case production run** returned **496 passes, 14 intentional skips and three older WebKit failures** in creative-menu selection, display-menu selection and controlled Dock timing. All new login/account cases passed in that run.
- The affected helpers now wait for presented layout before deriving pointer coordinates, and the controlled Dock test waits for actual pointer delivery before advancing fake time. A **final 42-case production rerun passes in Chrome, WebKit and Firefox**, covering all login/account cases and the affected creative, display and Dock cases. The full 513-case matrix was not repeated after those fixture changes.
- Eight original production captures cover default/password login, blue/Purple/green/paper themes, coarse Turret Road, wake highlighting and Account settings. The capture script is `tests/capture-login.mjs`; selected images are documented in [screenshot provenance](images/SOURCES.md). These are browser-engine and local-render checks, not physical input-latency or frame-rate measurements.
