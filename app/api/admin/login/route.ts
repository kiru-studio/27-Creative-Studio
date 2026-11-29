import { NextResponse } from "next/server";
import {
  adminAuthConfigured,
  directPasscodeConfigured,
  isSameOriginRequest,
  setAdminSession,
  verifyDirectPasscode,
} from "@/lib/admin-auth";
import { getTeamMembers } from "@/lib/studio-db";

export async function POST(request: Request) {
  if (!adminAuthConfigured()) {
    return NextResponse.json(
      { error: "Admin authentication is not configured." },
      { status: 503 },
    );
  }

  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: "Request rejected." }, { status: 403 });
  }

  if (!directPasscodeConfigured()) {
    return NextResponse.json(
      { error: "Direct login is disabled on this server. Sign in with Google or configure ADMIN_ACCESS_PASSCODE." },
      { status: 403 },
    );
  }

  let body: Record<string, unknown> = {};
  try {
    const parsed = await request.json();
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      body = parsed as Record<string, unknown>;
    }
  } catch {
    return NextResponse.json({ error: "Invalid request payload." }, { status: 400 });
  }

  const suppliedEmail =
    typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const suppliedMemberId =
    typeof body.memberId === "string" ? body.memberId.trim() : "";
  const suppliedPasscode =
    typeof body.passcode === "string" ? body.passcode : "";

  if (!verifyDirectPasscode(suppliedPasscode)) {
    return NextResponse.json({ error: "Invalid studio passcode." }, { status: 401 });
  }

  const members = await getTeamMembers();
  const activeMembers = members.filter((m) => m.status !== "inactive");

  const found = suppliedEmail
    ? activeMembers.find((m) => m.email.toLowerCase() === suppliedEmail)
    : suppliedMemberId
    ? activeMembers.find((m) => m.id === suppliedMemberId)
    : undefined;

  if (!found) {
    return NextResponse.json(
      { error: "No active studio operative matches that email." },
      { status: 401 },
    );
  }

  const response = NextResponse.json({
    authenticated: true,
    memberId: found.id,
    role: found.role,
  });
  setAdminSession(response, found.email, found.id, request);
  return response;
}
