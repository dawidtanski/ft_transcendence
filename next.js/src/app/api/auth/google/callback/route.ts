import * as client from "openid-client";
import { logAuthError } from "@/lib/auth/log-error";
import { NextRequest, NextResponse } from "next/server";
import { createSession, setSessionCookie } from "@/lib/auth/session";
import { getAuthConfig } from "@/lib/auth/config";


import {
  appUrl,
  getGoogleConfig,
  getGoogleRedirectUri,
} from "@/lib/auth/google";

import {
  LOGIN_COOKIE_OPTIONS,	
  consumeLoginAttempt,
  LOGIN_COOKIE,
} from "@/lib/auth/attempt";

import {
  EmailAlreadyUsedError,
  findOrCreateGoogleUser,
} from "@/lib/auth/account";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function finish(response: NextResponse): NextResponse {
  response.headers.set("Cache-Control", "no-store");

  response.cookies.set(LOGIN_COOKIE, "", {
    ...LOGIN_COOKIE_OPTIONS,
    maxAge: 0,
  });

  return response;
}

export async function GET(request: NextRequest) {
  let callbackUrl: URL;

  try {
    callbackUrl = new URL(getGoogleRedirectUri());
  } catch (error) {
    logAuthError("Invalid Google redirect URI configuration", "redirect_config", error);

    return finish(
      NextResponse.json(
        { error: "Authentication configuration error" },
        { status: 500 },
      ),
    );
  }

  const failure = (error: string) => {
    const url = new URL("/sign-in", callbackUrl.origin);
    url.searchParams.set("error", error);

    return finish(NextResponse.redirect(url));
  };

  let stage = "read_login_cookie";
  try {
    const attemptToken = request.cookies.get(LOGIN_COOKIE)?.value;

    if (!attemptToken) {
      return failure("expired");
    }

    stage = "consume_login_attempt";
    const attempt = await consumeLoginAttempt(attemptToken);

    if (!attempt) {
      return failure("expired");
    }

    stage = "google_discovery";
    const config = await getGoogleConfig();

    callbackUrl.search = request.nextUrl.search;

    stage = "exchange_authorization_code";
    const tokens = await client.authorizationCodeGrant(
      config,
      callbackUrl,
      {
        pkceCodeVerifier: attempt.code_verifier,
        expectedState: attempt.state,
        expectedNonce: attempt.nonce,
        idTokenExpected: true,
      },
    );

    stage = "validate_identity";
    const claims = tokens.claims();

    if (
      !claims ||
      typeof claims.sub !== "string" ||
      claims.sub.length === 0 ||
      typeof claims.email !== "string" ||
      claims.email.length === 0 ||
      claims.email.length > 255 ||
      claims.email_verified !== true
    ) {
      return failure("identity");
    }

    stage = "find_or_create_user";
    const userId = await findOrCreateGoogleUser({
      sub: claims.sub,
      email: claims.email,
    });

    stage = "create_session";
	const previousToken = request.cookies.get(getAuthConfig().cookieName)?.value;
	const session = await createSession(userId, previousToken);
	const response = NextResponse.redirect(appUrl("/account"));
    stage = "set_session_cookie";
	setSessionCookie(response, session);
	return finish(response);
  } catch (error) {
    if (error instanceof EmailAlreadyUsedError) {
      logAuthError("Google account email already in use", stage, error);
      return failure("email_in_use");
    }

    logAuthError("Google callback failed", stage, error);

    return failure("oauth");
  }
}