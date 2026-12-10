import { z } from "zod";

export const PRIVACY_NOTICE_VERSION = "2026-12-10";
export const HEARD_ABOUT = [
  ["instagram", "Instagram"],
  ["facebook", "Facebook"],
  ["whatsapp", "WhatsApp"],
  ["tiktok", "TikTok"],
  ["referral", "Friend / Referral"],
  ["google", "Google Search"],
  ["other", "Other"],
] as const;
export const INTENDED_USE = [
  ["hair", "Hair care"],
  ["skin", "Skincare"],
  ["both", "Both hair and skincare"],
  ["other", "Other"],
] as const;

function answerEnum<T extends string>(
  options: readonly [readonly [T, string], ...(readonly [T, string])[]],
) {
  return z.enum(options.map(([value]) => value) as [T, ...T[]]);
}

export const heardAboutSchema = answerEnum(HEARD_ABOUT);
export const intendedUseSchema = answerEnum(INTENDED_USE);
export const firstPurchaseSchema = z.enum(["yes", "no"]).transform((answer) => answer === "yes");

export const CONSENT_LABELS = {
  marketing: "I'd like to receive product updates, news and special offers from JASDA.",
  replenishment: "I'd like to receive occasional product replenishment reminders from JASDA.",
};

export const heardAboutLabel = (value?: string | null) =>
  HEARD_ABOUT.find(([key]) => key === value)?.[1];
export const intendedUseLabel = (value?: string | null) =>
  INTENDED_USE.find(([key]) => key === value)?.[1];

export function readInsights(form: FormData) {
  return {
    heardAbout: form.get("heardAbout") || undefined,
    intendedUse: form.get("intendedUse") || undefined,
    firstPurchase: form.get("firstPurchase") || undefined,
    consentMarketing: form.has("consentMarketing"),
    consentReplenishment: form.has("consentReplenishment"),
  };
}
