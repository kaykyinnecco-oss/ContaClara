export function previewProof(env: Record<string, string | undefined>) {
  return env.VERCEL_ENV === "preview" && env.CC_PREVIEW_PROOF?.length === 64
    ? env.CC_PREVIEW_PROOF
    : undefined;
}
