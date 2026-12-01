import type { NextRequest } from 'next/server';

import { NextResponse } from 'next/server';

import { getSsoPendingView } from 'src/lib/marketplace-sso';
import { SSO_HEADERS, MarketplaceSsoError } from 'src/lib/marketplace-sso-crypto';

export async function GET(request: NextRequest) {
  try {
    return NextResponse.json(await getSsoPendingView(request), { headers: SSO_HEADERS });
  } catch (error) {
    return NextResponse.json(
      { code: error instanceof MarketplaceSsoError ? error.code : 'service_unavailable' },
      { status: error instanceof MarketplaceSsoError ? error.status : 503, headers: SSO_HEADERS }
    );
  }
}
