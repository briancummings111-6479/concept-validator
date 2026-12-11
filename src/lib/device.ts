const MOBILE_UA_REGEX =
  /Android.+Mobile|webOS|iPhone|iPod|BlackBerry|IEMobile|Opera Mini|Windows Phone|Mobile Safari|CriOS.*Mobile|FxiOS/i;

export function isMobileUserAgent(
  userAgent: string | null | undefined,
  secChUaMobile?: string | null
): boolean {
  if (secChUaMobile === "?1") {
    return true;
  }
  if (secChUaMobile === "?0") {
    return false;
  }
  if (!userAgent) {
    return false;
  }
  return MOBILE_UA_REGEX.test(userAgent);
}
