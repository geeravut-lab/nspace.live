import { serveBrandImage } from "@/lib/brand/serve";

export const dynamic = "force-dynamic";
export function GET(req: Request) {
  return serveBrandImage("favicon", req);
}
