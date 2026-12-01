import type { NextRequest } from 'next/server';

import { NextResponse } from 'next/server';

import { supabaseAdmin } from 'src/lib/supabase-admin';
import { isSignInAllowed } from 'src/lib/auth-rate-limit';
import { verifyStaffPinRequest } from 'src/lib/verify-staff-pin';
import {
  SSO_HEADERS,
  getSsoConfig,
  sameSsoOrigin,
  MarketplaceSsoError,
  isFreeDocumentDestination,
} from 'src/lib/marketplace-sso-crypto';
import {
  completeSso,
  readSsoPending,
  loadSsoProfile,
  ssoDestination,
  clearSsoCookie,
  loadSsoIdentity,
  verifyExistingSsoLinkSession,
} from 'src/lib/marketplace-sso';
import {
  signAppToken,
  verifyAppToken,
  getRequestToken,
  ACCESS_TOKEN_COOKIE,
  MASTER_SESSION_COOKIE,
  accessTokenCookieOptions,
  masterSessionCookieOptions,
  MARKETPLACE_DOCUMENT_COOKIE,
  signMarketplaceDocumentToken,
} from 'src/lib/auth-token';

export async function POST(request: NextRequest) {
  const formSubmission = request.headers
    .get('content-type')
    ?.startsWith('application/x-www-form-urlencoded');
  const response = await complete(request, Boolean(formSubmission));
  if (!formSubmission) return response;

  const result = await response.json().catch(() => null);
  const destination =
    response.ok && typeof result?.redirectTo === 'string'
      ? result.redirectTo
      : `/auth/marketplace/continue?actionError=${encodeURIComponent(result?.code ?? 'service_unavailable')}`;
  const redirect = new NextResponse(null, {
    status: 303,
    headers: { ...SSO_HEADERS, Location: destination },
  });
  for (const cookie of response.cookies.getAll()) redirect.cookies.set(cookie);
  return redirect;
}

async function complete(request: NextRequest, formSubmission: boolean) {
  try {
    const config = getSsoConfig();
    if (!sameSsoOrigin(request, config.origin))
      throw new MarketplaceSsoError('invalid_transaction', 403);
    const { data, identity } = await readSsoPending(request);
    const freeDocuments = isFreeDocumentDestination(data.returnTo);
    const cookieName = freeDocuments ? MARKETPLACE_DOCUMENT_COOKIE : ACCESS_TOKEN_COOKIE;
    const body = formSubmission
      ? await request
          .formData()
          .then((form) => ({ action: form.get('action') }))
          .catch(() => null)
      : await request.json().catch(() => null);
    if (body?.action === 'switch-account' && data.kind === 'link') {
      const response = NextResponse.json(
        { redirectTo: '/auth/jwt/sign-in?returnTo=%2Fauth%2Fmarketplace%2Fcontinue' },
        { headers: SSO_HEADERS }
      );
      response.cookies.set(ACCESS_TOKEN_COOKIE, '', { ...accessTokenCookieOptions, maxAge: 0 });
      response.cookies.set(MASTER_SESSION_COOKIE, '', { ...masterSessionCookieOptions, maxAge: 0 });
      response.cookies.set(MARKETPLACE_DOCUMENT_COOKIE, '', {
        ...accessTokenCookieOptions,
        maxAge: 0,
      });
      return response;
    }
    let profile;
    if (data.kind === 'pin') {
      if (
        body?.action !== 'pin' ||
        typeof data.challenge !== 'string' ||
        !/^\d{8}$/.test(String(body.pin ?? ''))
      )
        throw new MarketplaceSsoError('pin_required');
      const verified = await verifyStaffPinRequest(
        new Request(request.url, {
          method: 'POST',
          headers: request.headers,
          body: JSON.stringify({ pinChallengeToken: data.challenge, pin: body.pin }),
        }),
        freeDocuments
      );
      if (!verified.ok) {
        for (const [name, value] of Object.entries(SSO_HEADERS)) verified.headers.set(name, value);
        return verified;
      }
      profile = await loadSsoProfile(identity, freeDocuments);
      if (!profile) throw new MarketplaceSsoError('account_unavailable', 403);
      const destination = await ssoDestination(profile, data.returnTo);
      await completeSso(String(data.id), identity, 'pin', profile);
      const token = verified.cookies.get(cookieName)?.value;
      if (!token) throw new MarketplaceSsoError('service_unavailable', 503);
      const response = NextResponse.json({ redirectTo: destination }, { headers: SSO_HEADERS });
      response.cookies.set(cookieName, token, accessTokenCookieOptions);
      clearSsoCookie(response, true);
      return response;
    }
    if (!(await isSignInAllowed(request, `marketplace-link:${identity.id}`)))
      throw new MarketplaceSsoError('rate_limited', 429);
    if (body?.action === 'create') {
      const created = await supabaseAdmin.rpc('create_marketplace_sso_buyer', {
        p_id: data.id,
        p_identity: identity.id,
      });
      if (created.error) {
        const { code, message } = created.error;
        if (code === 'P0001' && message === 'SSO transaction unavailable') {
          throw new MarketplaceSsoError('invalid_transaction', 401);
        }
        if (code === 'P0001' && message === 'Account unavailable') {
          throw new MarketplaceSsoError('account_unavailable', 403);
        }
        if (code === '23505' || (code === 'P0001' && message === 'Identity unavailable')) {
          throw new MarketplaceSsoError('identity_conflict', 409);
        }
        console.error('Marketplace buyer creation failed', { code });
        throw new MarketplaceSsoError('service_unavailable', 503);
      }
      profile = await loadSsoProfile(await loadSsoIdentity({ id: identity.id }), freeDocuments);
    } else if (body?.action === 'link') {
      const token = getRequestToken(request);
      const caller = token ? verifyAppToken(token) : null;
      profile = await verifyExistingSsoLinkSession(caller, freeDocuments);
      // Linking an administrator is allowed only from their already-authenticated E-KRU session (including its PIN).
      const destination = await ssoDestination(profile, data.returnTo);
      await completeSso(String(data.id), identity, 'link', profile);
      const response = NextResponse.json({ redirectTo: destination }, { headers: SSO_HEADERS });
      if (freeDocuments) {
        response.cookies.set(
          cookieName,
          signMarketplaceDocumentToken({
            sub: profile.id,
            username: profile.username,
            role: profile.role,
            schoolId: profile.school_id,
            authProvider: 'marketplace',
            marketplaceIdentityId: identity.id,
          }),
          accessTokenCookieOptions
        );
      }
      clearSsoCookie(response, true);
      return response;
    } else throw new MarketplaceSsoError('invalid_transaction');
    if (!profile || profile.role !== 'marketplace_user')
      throw new MarketplaceSsoError('account_unavailable', 403);
    const destination = await ssoDestination(profile, data.returnTo);
    const response = NextResponse.json({ redirectTo: destination }, { headers: SSO_HEADERS });
    response.cookies.set(
      cookieName,
      (freeDocuments ? signMarketplaceDocumentToken : signAppToken)({
        sub: profile.id,
        username: profile.username,
        role: 'marketplace_user',
        schoolId: null,
        authProvider: 'marketplace',
        marketplaceIdentityId: identity.id,
      }),
      accessTokenCookieOptions
    );
    clearSsoCookie(response, true);
    return response;
  } catch (error) {
    return NextResponse.json(
      { code: error instanceof MarketplaceSsoError ? error.code : 'service_unavailable' },
      { status: error instanceof MarketplaceSsoError ? error.status : 503, headers: SSO_HEADERS }
    );
  }
}
