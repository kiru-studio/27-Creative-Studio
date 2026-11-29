import { NextResponse } from "next/server";
import {
  updateInquiryStatus,
  deleteInquiry,
  updateClient,
  updateShootStatus,
  toggleShootGear,
  syncClientSocials,
  updateTeamMemberRole,
  deleteTeamMember,
  type InquiryStatus,
  type ShootStatus,
  type TeamRole,
} from "@/lib/studio-db";
import {
  isSameOriginRequest,
  requireAdminPermission,
  type AdminPermissionKey,
} from "@/lib/admin-auth";

export const dynamic = "force-dynamic";

const PATCH_PERMISSIONS: Record<string, AdminPermissionKey> = {
  inquiry: "canManageLeads",
  client: "canViewAllClients",
  sync_socials: "canViewAllClients",
  shoot: "canManageShoots",
  shoot_gear: "canManageGear",
  team_member: "canManageTeam",
};

const VALID_ROLES = new Set<TeamRole>(["principal", "producer", "crew", "editor", "client"]);

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: "Request rejected." }, { status: 403 });
  }

  // Authenticate before reading or validating request payload to prevent unauth probing.
  const sessionAuth = await requireAdminPermission(request);
  if (!sessionAuth.ok) return sessionAuth.response;

  let body: {
    type?: string;
    status?: string;
    notes?: string;
    patch?: Record<string, unknown>;
    gearItem?: string;
    role?: string;
    title?: string;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request payload" }, { status: 400 });
  }

  const requiredPerm = body.type ? PATCH_PERMISSIONS[body.type] : undefined;
  if (!requiredPerm) {
    return NextResponse.json({ error: "Invalid type" }, { status: 400 });
  }

  const auth = await requireAdminPermission(request, requiredPerm);
  if (!auth.ok) return auth.response;

  try {
    const { id } = await context.params;
    const { type, status, notes, patch, gearItem, role, title } = body;

    if (type === "inquiry") {
      const updated = await updateInquiryStatus(id, status as InquiryStatus, notes);
      if (!updated) return NextResponse.json({ error: "Record not found" }, { status: 404 });
      return NextResponse.json({ success: true, item: updated });
    }

    if (type === "client") {
      const updated = await updateClient(id, patch || {});
      if (!updated) return NextResponse.json({ error: "Record not found" }, { status: 404 });
      return NextResponse.json({ success: true, item: updated });
    }

    if (type === "sync_socials") {
      const updated = await syncClientSocials(id);
      if (!updated) return NextResponse.json({ error: "Record not found" }, { status: 404 });
      return NextResponse.json({ success: true, item: updated });
    }

    if (type === "shoot") {
      const updated = await updateShootStatus(id, status as ShootStatus);
      if (!updated) return NextResponse.json({ error: "Record not found" }, { status: 404 });
      return NextResponse.json({ success: true, item: updated });
    }

    if (type === "shoot_gear") {
      const updated = await toggleShootGear(id, gearItem || "");
      if (!updated) return NextResponse.json({ error: "Record not found" }, { status: 404 });
      return NextResponse.json({ success: true, item: updated });
    }

    if (type === "team_member") {
      if (!role || !VALID_ROLES.has(role as TeamRole)) {
        return NextResponse.json({ error: "Invalid role value" }, { status: 400 });
      }
      if (id === auth.member.id && role !== auth.member.role) {
        return NextResponse.json(
          { error: "Cannot downgrade or alter your own active session role." },
          { status: 400 },
        );
      }
      const updated = await updateTeamMemberRole(id, role as TeamRole, title);
      if (!updated) return NextResponse.json({ error: "Record not found" }, { status: 404 });
      return NextResponse.json({ success: true, item: updated });
    }

    return NextResponse.json({ error: "Invalid type" }, { status: 400 });
  } catch (err: unknown) {
    console.error("[CRM_PATCH_ERR]", err);
    return NextResponse.json(
      { error: "Failed to update record", details: err instanceof Error ? err.message : undefined },
      { status: 500 },
    );
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: "Request rejected." }, { status: 403 });
  }

  const { id } = await context.params;
  const url = new URL(request.url);
  const type = url.searchParams.get("type");

  if (type === "team_member") {
    const auth = await requireAdminPermission(request, "canManageTeam");
    if (!auth.ok) return auth.response;

    if (id === auth.member.id) {
      return NextResponse.json(
        { error: "Cannot delete your own active operative account." },
        { status: 400 },
      );
    }

    await deleteTeamMember(id);
    return NextResponse.json({ success: true });
  }

  const auth = await requireAdminPermission(request, "canManageLeads");
  if (!auth.ok) return auth.response;

  await deleteInquiry(id);
  return NextResponse.json({ success: true });
}
