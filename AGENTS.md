# Architecture Rules

- Wrap admin dashboard routes in the shared authenticated role guard so direct URL navigation cannot render admin screens to non-admin users; database policies remain the data authorization boundary.
- Keep password-recovery pages public but validate a recovery session before updating credentials; admin dashboard routes remain protected by the shared role guard.