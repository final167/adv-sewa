# Architecture Rules

- Wrap admin dashboard routes in the shared authenticated role guard so direct URL navigation cannot render admin screens to non-admin users; database policies remain the data authorization boundary.