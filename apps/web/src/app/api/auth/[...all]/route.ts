import { getAuth } from "@/modules/auth/server";

// Every sign-in route (/api/auth/*) is served by Better Auth.
export function GET(request: Request) {
  return getAuth().handler(request);
}

export function POST(request: Request) {
  return getAuth().handler(request);
}
