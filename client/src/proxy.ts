import { NextResponse, type NextRequest } from "next/server";

// Must match `name:` in the Express session config (server/src/app.ts)
const SESSION_COOKIE = "crimsonscan.sid";

// Pages anyone can open without logging in
const PUBLIC_PATHS = ["/", "/login", "/signup", "/verify-email", "/forgot-password", "/reset-password", "/auth/github/callback", "/auth/google/callback", "/auth/github", "/auth/google", "/learn"];

// "/" must match exactly, otherwise every path would count as public.
// Others also cover sub-pages, e.g. /verify-email/confirm
function isPublic(path: string) {
  return PUBLIC_PATHS.some((p) =>
    p === "/" ? path === "/" : path === p || path.startsWith(p + "/")
  );
}

// Optimistic check: only looks at whether the cookie EXISTS.
// The real session check happens in Express (/auth/me) from the server layout.
export function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname;

  // Public page → always allowed
  if (isPublic(path)) {
    return NextResponse.next();
  }

  // Protected page without a session cookie → go log in, then come back here
  if (!request.cookies.has(SESSION_COOKIE)) {
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("next", path + request.nextUrl.search);
    return NextResponse.redirect(loginUrl);
  }

  // Has a session cookie → continue (the layout verifies it for real)
  return NextResponse.next();
}

export const config = {
  // Run on pages only: skip Next's build files, the favicon and image files
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|jpeg|svg|gif|webp|ico)$).*)",
  ],
};