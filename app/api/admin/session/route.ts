import { NextResponse } from "next/server";
import {
  adminAuthConfigured,
  clearAdminSession,
  directPasscodeConfigured,
  googleAuthConfigured,
  resolveSessionMember,
} from "@/lib/admin-auth";
import { ROLE_PERMISSIONS } from "@/lib/crm-types";
import { getTeamMembers } from "@/lib/studio-db";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const configured = adminAuthConfigured();
  const googleConfigured = googleAuthConfigured();
  const directLoginEnabled = directPasscodeConfigured();

  const currentMember = await resolveSessionMember(request);

  if (!currentMember) {
    const res = NextResponse.json({
      authenticated: false,
      configured,
      googleConfigured,
      directLoginEnabled,
      user: null,
      member: null,
      permissions: null,
      roster: [],
    });
    clearAdminSession(res, request);
    return res;
  }

  const permissions = ROLE_PERMISSIONS[currentMember.role];
  const roster = permissions.canManageTeam
    ? (await getTeamMembers()).map((m) => ({
        id: m.id,
        name: m.name,
        role: m.role,
        title: m.title,
        email: m.email,
      }))
    : [];

  return NextResponse.json({
    authenticated: true,
    configured,
    googleConfigured,
    directLoginEnabled,
    user: currentMember.email,
    member: currentMember,
    permissions,
    roster,
  });
}
