import { listingPatchSchema } from "@/lib/listings/schema";
export const LISTING_PATCH_OK =
  listingPatchSchema.safeParse({ land_shape: "square", fs_flags: ["BACK_SUPPORT"], fs_flags_remedied: [], facing_source: "compass" }).success &&
  !listingPatchSchema.safeParse({ fs_flags: ["NOT_A_FLAG"] }).success &&
  !listingPatchSchema.safeParse({ land_shape: "pentagon" }).success;
