// ⚠️ DEMO / TEST ONLY ⚠️
// Demo OTP helper. No SMS provider is integrated. This exists purely so the
// demo authentication experience does not require opening a verification
// email. Replace this whole module with a real phone-OTP provider later.

export const DEMO_OTP_CODE = '123456';
export const DEMO_OTP_LENGTH = 6;

/** DEMO ONLY: "sends" an OTP. Returns the fixed demo code, no SMS is sent. */
export function requestDemoOtp(): string {
  return DEMO_OTP_CODE;
}

/** DEMO ONLY: validates the fixed demo code. */
export function verifyDemoOtp(code: string): boolean {
  return code.trim() === DEMO_OTP_CODE;
}
