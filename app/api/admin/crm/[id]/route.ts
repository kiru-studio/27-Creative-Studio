import { NextResponse } from "next/server";
import { z } from "zod";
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

const INQUIRY_STATUSES = [
  "new",
  "contacted",
  "call_scheduled",
  "shoot_booked",
  "in_production",
  "in_edit",
  "delivered",
  "lost",
] as const;

const SHOOT_STATUSES = [
  "scheduled",
  "shooting",
  "in_edit",
  "review",
  "delivered",
] as const;

const TEAM_ROLES = [
  "principal",
  "producer",
  "crew",
  "editor",
  "client",
] as const;

const clientPatchSchema = z
  .object({
    brand_name: z.string().trim().min(1).max(120).optional(),
    business_type: z.string().trim().min(1).max(60).optional(),
    primary_contact: z.string().trim().max(120).optional(),
    phone: z.string().trim().max(40).optional(),
    email: z.string().trim().max(160).optional(),
    instagram_handle: z.string().trim().max(100).optional(),
    google_maps_url: z.string().trim().max(500).optional(),
    live_followers: z.coerce.number().int().min(0).max(100_000_000).optional(),
    follower_start: z.coerce.number().int().min(0).max(100_000_000).optional(),
    growth_multiplier: z.coerce.number().min(0).max(10_000).optional(),
    top_reel_views: z.string().trim().max(60).optional(),
    total_posts: z.coerce.number().int().min(0).max(1_000_000).optional(),
    google_rating: z.coerce.number().min(0).max(5).optional(),
    google_reviews_count: z.coerce.number().int().min(0).max(1_000_000).optional(),
    total_revenue: z.coerce.number().min(0).max(100_000_000).optional(),
    status: z.enum(["active", "paused", "archived"]).optional(),
  })
  .strict();

const patchBodySchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("inquiry"),
    status: z.enum(INQUIRY_STATUSES),
    notes: z.string().max(4000).optional(),
  }),
  z.object({
    type: z.literal("client"),
    patch: clientPatchSchema,
  }),
  z.object({
    type: z.literal("sync_socials"),
  }),
  z.object({
    type: z.literal("shoot"),
    status: z.enum(SHOOT_STATUSES),
  }),
  z.object({
    type: z.literal("shoot_gear"),
    gearItem: z.string().trim().min(1).max(160),
  }),
  z.object({
    type: z.literal("team_member"),
    role: z.enum(TEAM_ROLES),
    title: z.string().trim().min(1).max(120).optional(),
  }),
]);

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

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request payload" }, { status: 400 });
  }

  const parsed = patchBodySchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid update payload", details: parsed.error.flatten().fieldErrors },
      { status: 400 },
    );
  }

  const body = parsed.data;
  const requiredPerm = PATCH_PERMISSIONS[body.type];
  const auth = await requireAdminPermission(request, requiredPerm);
  if (!auth.ok) return auth.response;

  try {
    const { id } = await context.params;
    if (!id || id.length > 128) {
      return NextResponse.json({ error: "Invalid record id" }, { status: 400 });
    }

    if (body.type === "inquiry") {
      const updated = await updateInquiryStatus(id, body.status as InquiryStatus, body.notes);
      if (!updated) return NextResponse.json({ error: "Record not found" }, { status: 404 });
      return NextResponse.json({ success: true, item: updated });
    }

    if (body.type === "client") {
      if (Object.keys(body.patch).length === 0) {
        return NextResponse.json({ error: "Empty patch payload" }, { status: 400 });
      }
      const updated = await updateClient(id, body.patch);
      if (!updated) return NextResponse.json({ error: "Record not found" }, { status: 404 });
      return NextResponse.json({ success: true, item: updated });
    }

    if (body.type === "sync_socials") {
      const updated = await syncClientSocials(id);
      if (!updated) return NextResponse.json({ error: "Record not found" }, { status: 404 });
      return NextResponse.json({ success: true, item: updated });
    }

    if (body.type === "shoot") {
      const updated = await updateShootStatus(id, body.status as ShootStatus);
      if (!updated) return NextResponse.json({ error: "Record not found" }, { status: 404 });
      return NextResponse.json({ success: true, item: updated });
    }

    if (body.type === "shoot_gear") {
      const updated = await toggleShootGear(id, body.gearItem);
      if (!updated) return NextResponse.json({ error: "Record not found" }, { status: 404 });
      return NextResponse.json({ success: true, item: updated });
    }

    if (body.type === "team_member") {
      if (id === auth.member.id && body.role !== auth.member.role) {
        return NextResponse.json(
          { error: "Cannot downgrade or alter your own active session role." },
          { status: 400 },
        );
      }
      const updated = await updateTeamMemberRole(id, body.role as TeamRole, body.title);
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
  if (!id || id.length > 128) {
    return NextResponse.json({ error: "Invalid record id" }, { status: 400 });
  }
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
