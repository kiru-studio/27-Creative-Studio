import { NextResponse } from "next/server";
import {
  googleAuthConfigured,
  verifyOAuthState,
  isAllowedGoogleEmail,
  setAdminSession,
  getBaseUrl,
  getAllowedAdminEmails,
} from "@/lib/admin-auth";
import { ROLE_PERMISSIONS } from "@/lib/crm-types";
import { getTeamMembers } from "@/lib/studio-db";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const baseUrl = getBaseUrl(request);
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const oauthError = url.searchParams.get("error");

  const verification = state
    ? verifyOAuthState(request, state)
    : { valid: false, returnTo: "/admin" };
  const returnTo = verification.returnTo;

  if (oauthError) {
    return NextResponse.redirect(
      `${baseUrl}${returnTo}?error=${encodeURIComponent(oauthError)}`
    );
  }

  if (!code || !state) {
    return NextResponse.redirect(`${baseUrl}${returnTo}?error=missing_oauth_params`);
  }

  if (!verification.valid) {
    return NextResponse.redirect(`${baseUrl}${returnTo}?error=invalid_oauth_state`);
  }

  if (!googleAuthConfigured()) {
    return NextResponse.redirect(`${baseUrl}${returnTo}?error=google_not_configured`);
  }

  const clientId = process.env.GOOGLE_CLIENT_ID!.trim();
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET!.trim();
  const redirectUri = `${baseUrl}/api/admin/auth/google/callback`;

  try {
    const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
        grant_type: "authorization_code",
      }),
    });

    if (!tokenResponse.ok) {
      const errBody = await tokenResponse.text();
      console.error("Google token exchange error:", errBody);
      return NextResponse.redirect(
        `${baseUrl}${returnTo}?error=google_token_failed&details=${encodeURIComponent(
          errBody.slice(0, 150)
        )}`
      );
    }

    const tokens = (await tokenResponse.json()) as { access_token?: string };
    if (!tokens.access_token) {
      return NextResponse.redirect(`${baseUrl}${returnTo}?error=missing_access_token`);
    }

    const userResponse = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
      headers: { Authorization: `Bearer ${tokens.access_token}` },
    });

    if (!userResponse.ok) {
      const profileErr = await userResponse.text();
      console.error("Google userinfo error:", profileErr);
      return NextResponse.redirect(
        `${baseUrl}${returnTo}?error=google_profile_failed&details=${encodeURIComponent(
          profileErr.slice(0, 150)
        )}`
      );
    }

    const profile = (await userResponse.json()) as {
      email?: string;
      email_verified?: boolean;
      name?: string;
    };

    if (!profile.email) {
      return NextResponse.redirect(`${baseUrl}${returnTo}?error=no_email_provided`);
    }

    if (profile.email_verified !== true) {
      return NextResponse.redirect(`${baseUrl}${returnTo}?error=unverified_email`);
    }

    const members = await getTeamMembers();
    const activeMembers = members.filter((m) => m.status !== "inactive");
    const emailLower = profile.email.trim().toLowerCase();

    if (!isAllowedGoogleEmail(emailLower, activeMembers.map((m) => m.email))) {
      console.warn(`Unauthorized Google login attempt: ${profile.email}`);
      return NextResponse.redirect(
        `${baseUrl}${returnTo}?error=unauthorized_email&email=${encodeURIComponent(
          profile.email
        )}`
      );
    }

    const matched = activeMembers.find(
      (m) => m.email.toLowerCase() === emailLower
    );

    const isExplicitAdmin = getAllowedAdminEmails().includes(emailLower);
    if (!matched && !isExplicitAdmin) {
      return NextResponse.redirect(
        `${baseUrl}${returnTo}?error=unauthorized_email&email=${encodeURIComponent(
          profile.email
        )}`
      );
    }

    const memberId = matched ? matched.id : "admin-oauth";
    const resolvedRole = matched ? matched.role : "principal";

    // Prevent non-CMS roles (crew, editor, client) from landing on /admin CMS
    let destination = returnTo;
    if (destination.startsWith("/admin") && !ROLE_PERMISSIONS[resolvedRole].canPublishCMS) {
      destination = "/team";
    }

    const successRedirect = NextResponse.redirect(`${baseUrl}${destination}`);
    setAdminSession(successRedirect, emailLower, memberId, request);
    return successRedirect;
  } catch (err) {
    const errorMsg = err instanceof Error ? err.message : String(err);
    console.error("Google authentication error:", err);
    return NextResponse.redirect(
      `${baseUrl}${returnTo}?error=auth_internal_error&details=${encodeURIComponent(
        errorMsg
      )}`
    );
  }
}
