import { VOICE_PACKS, packOf, packUrl, type PackId } from "@/lib/voice-packs";
it("every natural voice has a download with a checksum", () => {
  for (const v of ["grace", "gabriel", "alan"] as const) {
    const pack = packOf(v);
    expect(VOICE_PACKS[pack].voices).toContain(v);
    expect(VOICE_PACKS[pack].sha256).toMatch(/^[0-9a-f]{64}$/);
  }
  for (const p of Object.keys(VOICE_PACKS) as PackId[])
    expect(packUrl(p)).toMatch(/^https:\/\/github\.com\/.+\/voices-\d+\/\w+\.zip$/);
});
