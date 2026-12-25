import { NextResponse, type NextRequest } from "next/server";
import { COOKIE, isValidToken } from "@/lib/session";

// First gate only. The collect route checks its own key. Pages and actions check again through requireUser().
export function proxy(request: NextRequest) {
  if (isValidToken(request.cookies.get(COOKIE)?.value)) return NextResponse.next();
  return NextResponse.redirect(new URL("/login", request.url));
}

export const config = {
  matcher: ["/((?!login|api/collect|_next/static|_next/image|favicon.ico|icon|apple-icon|manifest.webmanifest|sw.js).*)"],
};
