import * as client from "openid-client";
import { logAuthError } from "@/lib/auth/log-error";
import { NextResponse } from "next/server";

import {
  appUrl,
  getGoogleConfig,
  getGoogleRedirectUri,
} from "@/lib/auth/google";
import {
  createLoginAttempt,
  LOGIN_COOKIE,
  LOGIN_DURATION_SECONDS,
  LOGIN_COOKIE_OPTIONS,
} from "@/lib/auth/attempt";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  let stage = "google_discovery";
  try {
    const config = await getGoogleConfig();
    stage = "create_login_attempt";
    const attempt = await createLoginAttempt();

    stage = "pkce_challenge";
    const challenge = await client.calculatePKCECodeChallenge(
      attempt.codeVerifier,
    );

    stage = "build_authorization_url";
    const authorizationUrl = client.buildAuthorizationUrl(config, {
      redirect_uri: getGoogleRedirectUri(),
      response_type: "code",
      scope: "openid email",
      state: attempt.state,
      nonce: attempt.nonce,
      code_challenge: challenge,
      code_challenge_method: "S256",
    });

    stage = "set_login_cookie";
    const response = NextResponse.redirect(authorizationUrl);

    response.headers.set("Cache-Control", "no-store");
    
	response.cookies.set(LOGIN_COOKIE, attempt.token, {
  ...LOGIN_COOKIE_OPTIONS,
  maxAge: LOGIN_DURATION_SECONDS,
});

    return response;
  } catch (error) {
    logAuthError("Could not start Google login", stage, error);

    let response: NextResponse;

    try {
      response = NextResponse.redirect(
        appUrl("/sign-in?error=oauth"),
      );
    } catch (error) {
      logAuthError("Could not redirect after Google login failure", "failure_redirect", error);
      response = NextResponse.json(
        { error: "Authentication configuration error" },
        { status: 500 },
      );
    }

    response.headers.set("Cache-Control", "no-store");
    return response;
  }
}