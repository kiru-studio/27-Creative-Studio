import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { ROLE_PERMISSIONS, type TeamMember } from "@/lib/crm-types";
import { getTeamMembers } from "@/lib/studio-db";

const sessionCookie = "rec-admin-session";
const userCookie = "rec-admin-user";
const memberCookie = "rec-admin-member";
const stateCookie = "rec-oauth-state";
const returnToCookie = "rec-oauth-return";
const sessionLifetimeSeconds = 60 * 60 * 8; // 8 hours

export type AdminPermissionKey = keyof typeof ROLE_PERMISSIONS.principal;

declare global {
  var __recDevSessionSecret: string | undefined;
}

export function isSecureRequest(request?: Request): boolean {
  if (!request) return process.env.NODE_ENV === "production";
  const forwardedProto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim().toLowerCase();
  if (forwardedProto === "https") return true;
  if (forwardedProto === "http") return false;
  return request.url.startsWith("https://");
}

export function getBaseUrl(request: Request): string {
  const proto =
    request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim() ||
    (request.url.startsWith("https") ? "https" : "http");
  const host =
    request.headers.get("x-forwarded-host")?.split(",")[0]?.trim() ||
    request.headers.get("host");

  if (host) {
    return `${proto}://${host}`;
  }
  return new URL(request.url).origin;
}

export function googleAuthConfigured() {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  return Boolean(
    clientId &&
      !clientId.includes("your-") &&
      clientSecret &&
      !clientSecret.includes("your-"),
  );
}

export function getAllowedAdminEmails(): string[] {
  const raw = process.env.ADMIN_ALLOWED_EMAILS || "";
  return raw
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

export function isAllowedGoogleEmail(email: string, activeMemberEmails: string[] = []): boolean {
  if (!email) return false;
  const normalized = email.trim().toLowerCase();
  const explicitAllowlist = getAllowedAdminEmails();
  const rosterSet = new Set(activeMemberEmails.map((e) => e.trim().toLowerCase()).filter(Boolean));

  if (explicitAllowlist.length > 0) {
    return explicitAllowlist.includes(normalized) || rosterSet.has(normalized);
  }

  // Deny unknown accounts by default when ADMIN_ALLOWED_EMAILS is unset
  return rosterSet.has(normalized);
}

function getSecret(): string | null {
  const configured = process.env.ADMIN_SESSION_SECRET?.trim();
  if (configured && !configured.includes("replace-with") && configured.length >= 16) {
    return configured;
  }
  if (process.env.NODE_ENV === "production") {
    return null;
  }
  if (!globalThis.__recDevSessionSecret) {
    globalThis.__recDevSessionSecret = randomBytes(32).toString("hex");
  }
  return globalThis.__recDevSessionSecret;
}

export function adminAuthConfigured() {
  return Boolean(getSecret());
}

export function directPasscodeConfigured(): boolean {
  const passcode =
    process.env.ADMIN_ACCESS_PASSCODE?.trim() ||
    process.env.ADMIN_PASSCODE?.trim() ||
    "";
  return passcode.length >= 6;
}

export function verifyDirectPasscode(supplied: string): boolean {
  const expected =
    process.env.ADMIN_ACCESS_PASSCODE?.trim() ||
    process.env.ADMIN_PASSCODE?.trim() ||
    "";
  if (!expected || !supplied) return false;
  const suppliedHash = createHash("sha256").update(supplied.trim()).digest();
  const expectedHash = createHash("sha256").update(expected).digest();
  return timingSafeEqual(suppliedHash, expectedHash);
}

function sign(value: string) {
  const secret = getSecret();
  if (!secret) {
    throw new Error("ADMIN_SESSION_SECRET is not configured.");
  }
  return createHmac("sha256", secret).update(value).digest("base64url");
}

export function setAdminSession(
  response: NextResponse,
  userEmail?: string,
  memberId?: string,
  request?: Request,
) {
  const expiresAt = String(
    Math.floor(Date.now() / 1000) + sessionLifetimeSeconds,
  );
  const secure = isSecureRequest(request);

  response.cookies.set(sessionCookie, `${expiresAt}.${sign(expiresAt)}`, {
    httpOnly: true,
    secure,
    sameSite: "lax",
    path: "/",
    maxAge: sessionLifetimeSeconds,
  });

  if (userEmail) {
    response.cookies.set(userCookie, userEmail, {
      httpOnly: false,
      secure,
      sameSite: "lax",
      path: "/",
      maxAge: sessionLifetimeSeconds,
    });
  }

  if (memberId) {
    response.cookies.set(memberCookie, memberId, {
      httpOnly: false,
      secure,
      sameSite: "lax",
      path: "/",
      maxAge: sessionLifetimeSeconds,
    });
  }
}

export function clearAdminSession(response: NextResponse, request?: Request) {
  const secure = isSecureRequest(request);
  response.cookies.set(sessionCookie, "", {
    httpOnly: true,
    secure,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
  response.cookies.set(userCookie, "", {
    httpOnly: false,
    secure,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
  response.cookies.set(memberCookie, "", {
    httpOnly: false,
    secure,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
}

function readCookie(request: Request, name: string) {
  const cookieHeader = request.headers.get("cookie") ?? "";
  const cookie = cookieHeader
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${name}=`));
  return cookie?.slice(name.length + 1);
}

export function getAdminUser(request: Request): string | null {
  const raw = readCookie(request, userCookie);
  if (!raw) return null;
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

export function getAdminMemberId(request: Request): string | null {
  const raw = readCookie(request, memberCookie);
  if (!raw) return null;
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

export function isAdminRequest(request: Request) {
  if (!adminAuthConfigured()) return false;
  const value = readCookie(request, sessionCookie);
  if (!value) return false;

  const [expiresAt, suppliedSignature] = value.split(".");
  if (!expiresAt || !suppliedSignature) return false;
  if (!/^\d+$/.test(expiresAt) || Number(expiresAt) <= Date.now() / 1000) {
    return false;
  }

  const expectedSignature = sign(expiresAt);
  const supplied = Buffer.from(suppliedSignature);
  const expected = Buffer.from(expectedSignature);
  return supplied.length === expected.length && timingSafeEqual(supplied, expected);
}

export async function resolveSessionMember(request: Request): Promise<TeamMember | null> {
  if (!isAdminRequest(request)) return null;

  const userEmail = getAdminUser(request)?.trim().toLowerCase() || null;
  const memberId = getAdminMemberId(request)?.trim() || null;
  const members = await getTeamMembers();
  const activeMembers = members.filter((m) => m.status !== "inactive");

  if (memberId && memberId !== "admin-oauth") {
    const byId = activeMembers.find((m) => m.id === memberId);
    if (byId) return byId;
  }

  if (userEmail) {
    const byEmail = activeMembers.find(
      (m) => m.email.toLowerCase() === userEmail,
    );
    if (byEmail) return byEmail;

    if (getAllowedAdminEmails().includes(userEmail)) {
      return {
        id: "admin-oauth",
        name: userEmail.split("@")[0] || "Studio Admin",
        email: userEmail,
        phone: "",
        role: "principal",
        title: "Authorized Administrator",
        status: "active",
        assigned_leads_count: 0,
        assigned_shoots_count: 0,
        joined_at: new Date().toISOString(),
      };
    }
  }

  return null;
}

export async function requireAdminPermission(
  request: Request,
  permission?: AdminPermissionKey,
): Promise<
  | { ok: true; member: TeamMember; permissions: (typeof ROLE_PERMISSIONS)["principal"] }
  | { ok: false; response: NextResponse }
> {
  const member = await resolveSessionMember(request);
  if (!member) {
    return {
      ok: false,
      response: NextResponse.json({ error: "Sign in to continue." }, { status: 401 }),
    };
  }

  const permissions = ROLE_PERMISSIONS[member.role];
  if (permission && !permissions[permission]) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Insufficient studio role clearance for this action." },
        { status: 403 },
      ),
    };
  }

  return { ok: true, member, permissions };
}

export function isSameOriginRequest(request: Request) {
  const secFetchSite = request.headers.get("sec-fetch-site");
  if (secFetchSite === "cross-site") return false;

  const origin = request.headers.get("origin");
  if (!origin) return true;
  try {
    const reqOrigin = new URL(request.url).origin;
    const proxyOrigin = getBaseUrl(request);
    const parsedOrigin = new URL(origin).origin;
    return parsedOrigin === reqOrigin || parsedOrigin === proxyOrigin;
  } catch {
    return false;
  }
}

export function sanitizeReturnTo(path?: string | null): string {
  if (!path) return "/admin";
  const trimmed = path.trim();
  if (trimmed.startsWith("/") && !trimmed.startsWith("//") && !trimmed.includes("\\")) {
    return trimmed;
  }
  return "/admin";
}

export function generateOAuthState(
  response: NextResponse,
  returnTo?: string,
  request?: Request,
): string {
  const nonce = randomBytes(24).toString("hex");
  const target = sanitizeReturnTo(returnTo);
  const encodedTarget = Buffer.from(target).toString("base64url");
  const state = `${nonce}.${encodedTarget}`;
  const secure = isSecureRequest(request);

  response.cookies.set(stateCookie, nonce, {
    httpOnly: true,
    secure,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 15,
  });

  response.cookies.set(returnToCookie, target, {
    httpOnly: true,
    secure,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 15,
  });

  return state;
}

export function verifyOAuthState(
  request: Request,
  suppliedState: string,
): { valid: boolean; returnTo: string } {
  const defaultReturn = sanitizeReturnTo(readCookie(request, returnToCookie) || "/admin");
  if (!suppliedState) return { valid: false, returnTo: defaultReturn };

  const savedNonce = readCookie(request, stateCookie);
  if (!savedNonce) return { valid: false, returnTo: defaultReturn };

  const dotIndex = suppliedState.indexOf(".");
  if (dotIndex !== -1) {
    const nonce = suppliedState.slice(0, dotIndex);
    const encodedReturn = suppliedState.slice(dotIndex + 1);
    if (nonce !== savedNonce) {
      return { valid: false, returnTo: defaultReturn };
    }
    try {
      const decoded = Buffer.from(encodedReturn, "base64url").toString("utf-8");
      return { valid: true, returnTo: sanitizeReturnTo(decoded) };
    } catch {
      return { valid: true, returnTo: defaultReturn };
    }
  }

  if (suppliedState === savedNonce) {
    return { valid: true, returnTo: defaultReturn };
  }

  return { valid: false, returnTo: defaultReturn };
}
