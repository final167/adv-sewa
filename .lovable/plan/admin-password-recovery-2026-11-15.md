# Admin password recovery

## Goal
Keep the hidden three-tap admin entry and current authorized admin account, while allowing that account to reset its password safely.

## Changes
- Preserve the current email/password sign-in and existing database-backed admin-role check.
- Add a password visibility toggle and a “Forgot password?” action to the existing admin access dialog.
- Send recovery only to the existing admin account’s registered email, with the callback returning to this app.
- Add a public recovery page that accepts a valid recovery session, sets and confirms the new password, signs out, and returns the user to the normal login screen.
- Leave Advocate/Clerk authentication, Firebase configuration, roles, and business data unchanged.

## Verification
- Confirm the existing admin account and admin role before code changes.
- Check the public app route and build diagnostics after implementation.
- Exercise the recovery page’s invalid-link and password validation states. Actual email delivery and a successful reset require access to the registered inbox and cannot be claimed without it.

## Technical details
- Use the current Lovable Cloud Auth reset-email and password-update methods; do not hardcode a password or change an account email.
- Recovery route stays outside role-protected routes; existing admin routes remain protected by the shared role guard.
