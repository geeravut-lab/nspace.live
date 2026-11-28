/** เวอร์ชันของข้อกำหนด/นโยบาย — เปลี่ยนเมื่อแก้เนื้อหาสำคัญ เพื่อขอความยินยอมใหม่ */
export const TERMS_VERSION = "2026-11-28";
export const PRIVACY_VERSION = "2026-11-28";
export const CONSENT_PURPOSES = ["terms", "privacy", "marketing", "feng_shui_profile", "line_notify"] as const;
export type ConsentPurpose = (typeof CONSENT_PURPOSES)[number];
