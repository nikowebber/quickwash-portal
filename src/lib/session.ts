import { SignJWT, jwtVerify } from "jose";

export type Session = { uid: string; role: "OWNER" | "WORKER"; name: string };
export const COOKIE = "qw_session";

const key = () => new TextEncoder().encode(process.env.AUTH_SECRET ?? "");

export async function signSession(s: Session) {
  return new SignJWT(s).setProtectedHeader({ alg: "HS256" }).setIssuedAt().setExpirationTime("30d").sign(key());
}

export async function readSession(token?: string): Promise<Session | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, key());
    return payload as unknown as Session;
  } catch {
    return null;
  }
}
