import { NextResponse } from "next/server";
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

  let body: { type?: string; data?: Record<string, unknown> };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request payload" }, { status: 400 });
  }

  const requiredPerm = body.type ? POST_PERMISSIONS[body.type] : undefined;
  if (!requiredPerm) {
    return NextResponse.json({ error: "Invalid type" }, { status: 400 });
  }

  const auth = await requireAdminPermission(request, requiredPerm);
  if (!auth.ok) return auth.response;

  try {
    const data = body.data || {};
    if (body.type === "inquiry") {
      const created = await createInquiry(data as unknown as Parameters<typeof createInquiry>[0]);
      return NextResponse.json({ success: true, item: created });
    }
    if (body.type === "client") {
      const created = await createClient(data as unknown as Parameters<typeof createClient>[0]);
      return NextResponse.json({ success: true, item: created });
    }
    if (body.type === "shoot") {
      const created = await createShoot(data as unknown as Parameters<typeof createShoot>[0]);
      return NextResponse.json({ success: true, item: created });
    }
    if (body.type === "team_member") {
      const created = await createTeamMember(data as unknown as Parameters<typeof createTeamMember>[0]);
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
