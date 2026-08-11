export function isAllowedRequestOrigin(
  origin: string | null,
  candidateHosts: Array<string | null | undefined>,
  production: boolean,
) {
  if (!origin) return !production;
  try {
    const originHost = new URL(origin).host;
    return candidateHosts.some((host) => host === originHost);
  } catch {
    return false;
  }
}
