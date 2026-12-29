import { NextResponse } from "next/server";
import { z } from "zod";
import {
  getClients,
  getInquiries,
  getShoots,
  summarizeAnalytics,
  getTeamMembers,
  createInquiry,
  createClient,
  createShoot,
  createTeamMember,
  type ClientRecord,
  type InquiryRecord,
  type ShootRecord,
  type TeamMember,
} from "@/lib/studio-db";
import { isSupabaseConfigured } from "@/lib/supabase";
import {
  isSameOriginRequest,
  requireAdminPermission,
  type AdminPermissionKey,
} from "@/lib/admin-auth";

export const dynamic = "force-dynamic";

const POST_PERMISSIONS: Record<string, AdminPermissionKey> = {
  inquiry: "canManageLeads",
  client: "canViewAllClients",
  shoot: "canManageShoots",
  team_member: "canManageTeam",
};

const createBodySchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("inquiry"),
    data: z.object({
      client_name: z.string().trim().min(1).max(120),
      contact: z.string().trim().min(3).max(160),
      business_name: z.string().trim().max(160).optional(),
      business_type: z.string().trim().max(60).optional(),
      deliverables: z.array(z.string().trim().max(100)).max(20).optional(),
      story: z.string().trim().max(2000).optional(),
      deal_value: z.coerce.number().min(0).max(100_000_000).optional(),
      source: z.string().trim().max(60).optional(),
      assigned_to: z.string().trim().max(120).optional(),
      notes: z.string().trim().max(4000).optional(),
      status: z
        .enum([
          "new",
          "contacted",
          "call_scheduled",
          "shoot_booked",
          "in_production",
          "in_edit",
          "delivered",
          "lost",
        ])
        .optional(),
    }),
  }),
  z.object({
    type: z.literal("client"),
    data: z.object({
      brand_name: z.string().trim().min(1).max(120),
      business_type: z.string().trim().max(60).optional(),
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
    }),
  }),
  z.object({
    type: z.literal("shoot"),
    data: z.object({
      client_name: z.string().trim().min(1).max(120),
      inquiry_id: z.string().trim().max(128).optional(),
      shoot_date: z.string().trim().min(4).max(32).optional(),
      call_time: z.string().trim().max(32).optional(),
      location_address: z.string().trim().max(300).optional(),
      google_maps_link: z.string().trim().max(500).optional(),
      assigned_crew: z.array(z.string().trim().max(100)).max(20).optional(),
      gear_checklist: z.array(z.string().trim().max(120)).max(40).optional(),
      deliverable_reels: z.coerce.number().int().min(0).max(500).optional(),
      deliverable_films: z.coerce.number().int().min(0).max(100).optional(),
      status: z.enum(["scheduled", "shooting", "in_edit", "review", "delivered"]).optional(),
      notes: z.string().trim().max(2000).optional(),
    }),
  }),
  z.object({
    type: z.literal("team_member"),
    data: z.object({
      name: z.string().trim().min(1).max(120),
      email: z.string().trim().max(160).optional(),
      phone: z.string().trim().max(40).optional(),
      role: z.enum(["principal", "producer", "crew", "editor", "client"]).optional(),
      title: z.string().trim().max(120).optional(),
      avatar: z.string().trim().max(500).optional(),
      status: z.enum(["active", "invited", "inactive"]).optional(),
    }),
  }),
]);

function matchesClientMember(member: TeamMember, record: { email?: string; brand_name?: string; client_name?: string }) {
  const memberEmail = member.email?.trim().toLowerCase();
  if (memberEmail && record.email && record.email.trim().toLowerCase() === memberEmail) {
    return true;
  }
  const normalizedMember = member.name.replace(/\s*\(client portal\)\s*/i, "").trim().toLowerCase();
  const targetName = (record.brand_name || record.client_name || "").trim().toLowerCase();
  if (!normalizedMember || !targetName) return false;
  return targetName.includes(normalizedMember) || normalizedMember.includes(targetName);
}

export async function GET(request: Request) {
  const auth = await requireAdminPermission(request);
  if (!auth.ok) return auth.response;
  const { member, permissions } = auth;

  try {
    const [clients, inquiries, shoots, teamMembers] = await Promise.all([
      permissions.canViewAllClients || member.role === "client" ? getClients() : Promise.resolve([] as ClientRecord[]),
      permissions.canManageLeads || member.role === "editor" ? getInquiries() : Promise.resolve([] as InquiryRecord[]),
      getShoots(),
      permissions.canManageTeam ? getTeamMembers() : Promise.resolve([] as TeamMember[]),
    ]);

    if (member.role === "principal" || member.role === "producer") {
      return NextResponse.json({
        success: true,
        isSupabaseConfigured,
        analytics: summarizeAnalytics(inquiries, shoots, clients),
        inquiries,
        clients,
        shoots,
        teamMembers,
      });
    }

    if (member.role === "crew") {
      const sanitizedShoots = shoots.map((s) => ({
        ...s,
        notes: s.notes && !/₹|advance|balance|payment/i.test(s.notes) ? s.notes : "",
      }));
      return NextResponse.json({
        success: true,
        isSupabaseConfigured,
        analytics: null,
        inquiries: [],
        clients: [],
        shoots: sanitizedShoots,
        teamMembers: [],
      });
    }

    if (member.role === "editor") {
      const editorInquiries = inquiries
        .filter((i) => i.status === "in_production" || i.status === "in_edit" || i.status === "delivered")
        .map((i) => ({
          ...i,
          deal_value: 0,
          contact: "",
          notes: i.notes && !/₹|advance|balance|payment/i.test(i.notes) ? i.notes : "",
        }));
      return NextResponse.json({
        success: true,
        isSupabaseConfigured,
        analytics: null,
        inquiries: editorInquiries,
        clients: [],
        shoots,
        teamMembers: [],
      });
    }

    // Strict client tenant scoping — never fallback to clients[0] or shoots[0]
    const matchedClients = clients.filter((c) => matchesClientMember(member, c));
    const matchedBrandNames = new Set(matchedClients.map((c) => c.brand_name.trim().toLowerCase()));
    const matchedShoots = shoots.filter((s: ShootRecord) => {
      if (matchedClients.some((c) => c.id === s.client_id)) return true;
      if (matchedBrandNames.has(s.client_name.trim().toLowerCase())) return true;
      return matchesClientMember(member, s);
    });

    return NextResponse.json({
      success: true,
      isSupabaseConfigured,
      analytics: null,
      inquiries: [],
      clients: matchedClients.map((c) => ({ ...c, total_revenue: 0 })),
      shoots: matchedShoots.map((s) => ({
        ...s,
        notes: s.notes && !/₹|advance|balance|payment/i.test(s.notes) ? s.notes : "",
      })),
      teamMembers: [],
    });
  } catch (err: unknown) {
    console.error("[CRM_GET_ERR]", err);
    return NextResponse.json(
      { error: "Failed to load CRM data", details: err instanceof Error ? err.message : undefined },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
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

  const parsed = createBodySchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid create payload", details: parsed.error.flatten().fieldErrors },
      { status: 400 },
    );
  }

  const body = parsed.data;
  const requiredPerm = POST_PERMISSIONS[body.type];
  const auth = await requireAdminPermission(request, requiredPerm);
  if (!auth.ok) return auth.response;

  try {
    if (body.type === "inquiry") {
      const created = await createInquiry({
        client_name: body.data.client_name,
        contact: body.data.contact,
        business_name: body.data.business_name,
        business_type: body.data.business_type,
        deliverables: body.data.deliverables || [],
        story: body.data.story || "",
        deal_value: body.data.deal_value ?? 20000,
        source: body.data.source || "manual",
        assigned_to: body.data.assigned_to,
        notes: body.data.notes,
        status: body.data.status || "new",
      });
      return NextResponse.json({ success: true, item: created });
    }
    if (body.type === "client") {
      const created = await createClient(body.data);
      return NextResponse.json({ success: true, item: created });
    }
    if (body.type === "shoot") {
      const created = await createShoot(body.data);
      return NextResponse.json({ success: true, item: created });
    }
    if (body.type === "team_member") {
      const created = await createTeamMember(body.data);
      return NextResponse.json({ success: true, item: created });
    }

    return NextResponse.json({ error: "Invalid type" }, { status: 400 });
  } catch (err: unknown) {
    console.error("[CRM_POST_ERR]", err);
    return NextResponse.json(
      { error: "Failed to create record", details: err instanceof Error ? err.message : undefined },
      { status: 500 },
    );
  }
}
