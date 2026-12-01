import type { Metadata } from 'next';

import { cookies } from 'next/headers';

import { getSsoPendingView } from 'src/lib/marketplace-sso';
import { MarketplaceSsoError } from 'src/lib/marketplace-sso-crypto';
import { marketplaceSsoMessage } from 'src/lib/marketplace-sso-messages';

import { MarketplaceSsoContinueView } from 'src/auth/view/marketplace-sso-continue-view';

export const metadata: Metadata = {
  title: 'เปิดใช้งาน E-KRU',
  referrer: 'same-origin',
  robots: { index: false, follow: false },
};
export const dynamic = 'force-dynamic';
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; actionError?: string }>;
}) {
  const { error, actionError } = await searchParams;
  if (error) return <MarketplaceSsoContinueView initialError={marketplaceSsoMessage(error)} />;

  const props = await getSsoPendingView({ cookies: await cookies() }).then(
    (data) => ({
      data,
      initialError: actionError ? marketplaceSsoMessage(actionError) : undefined,
    }),
    (failure: unknown) => ({
      initialError: marketplaceSsoMessage(
        failure instanceof MarketplaceSsoError ? failure.code : undefined
      ),
    })
  );
  return <MarketplaceSsoContinueView {...props} />;
}
