'use client';

import type { getSsoPendingView } from 'src/lib/marketplace-sso';

import Image from 'next/image';
import { useState } from 'react';

import { Box, Card, Stack, Button, TextField, Typography } from '@mui/material';

import { CONFIG } from 'src/global-config';
import { marketplaceSsoMessage } from 'src/lib/marketplace-sso-messages';

import { useAuthContext } from 'src/auth/hooks';

export function MarketplaceSsoContinueView({
  data,
  initialError,
}: {
  data?: Awaited<ReturnType<typeof getSsoPendingView>>;
  initialError?: string;
}) {
  const { user } = useAuthContext();
  const [error, setError] = useState('');
  const [pin, setPin] = useState('');
  const [busy, setBusy] = useState(false);
  const complete = async (action: 'pin' | 'create' | 'link' | 'switch-account') => {
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/auth/marketplace/complete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(15000),
        body: JSON.stringify({ action, pin: action === 'pin' ? pin : undefined }),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok || typeof result?.redirectTo !== 'string') {
        throw new Error(result?.message || marketplaceSsoMessage(result?.code));
      }
      window.location.replace(result.redirectTo);
    } catch (failure) {
      setError(
        failure instanceof Error && failure.name === 'TimeoutError'
          ? 'การเชื่อมต่อนานเกินไป กรุณาลองใหม่'
          : failure instanceof Error
            ? failure.message
            : 'ดำเนินการไม่สำเร็จ'
      );
      setBusy(false);
    }
  };
  const message = error || initialError;
  const restartHref = data?.returnTo
    ? `/auth/marketplace/start?${new URLSearchParams({ returnTo: data.returnTo })}`
    : '/auth/marketplace/start';
  return (
    <Box sx={{ minHeight: '100dvh', display: 'grid', placeItems: 'center', p: 3 }}>
      <Card variant="outlined" sx={{ p: { xs: 3, sm: 4 }, maxWidth: 480, width: 1 }}>
        <Stack spacing={2.5}>
          <Box sx={{ alignSelf: 'center', width: { xs: 76, sm: 92 } }}>
            <Image
              src={`${CONFIG.assetsDir}/logo/logo-single.svg`}
              alt="E-KRU"
              width={715}
              height={666}
              sizes="(max-width: 599px) 76px, 92px"
              loading="eager"
              style={{ display: 'block', width: '100%', height: 'auto' }}
            />
          </Box>
          <Typography component="h1" variant="h5" align="center">
            เปิดใช้งาน E-KRU
          </Typography>
          {message && (
            <Typography role="alert" variant="body2" color="text.secondary" align="center">
              {message}
            </Typography>
          )}
          {busy && (
            <Typography role="status" variant="body2" color="text.secondary" align="center">
              กำลังดำเนินการ…
            </Typography>
          )}
          {data?.kind === 'pin' ? (
            <form
              onSubmit={(event) => {
                event.preventDefault();
                void complete('pin');
              }}
            >
              <Stack spacing={2}>
                <Typography>
                  ยืนยัน PIN {data.role === 'master_admin' ? 'ผู้ดูแลระบบ' : 'โรงเรียน'}{' '}
                  ก่อนเข้าสู่ระบบ
                </Typography>
                <TextField
                  autoFocus
                  label="PIN 8 หลัก"
                  type="password"
                  value={pin}
                  onChange={(event) => setPin(event.target.value.replace(/\D/g, '').slice(0, 8))}
                  slotProps={{
                    htmlInput: { inputMode: 'numeric', maxLength: 8, autoComplete: 'off' },
                  }}
                />
                <Button type="submit" variant="contained" disabled={busy || pin.length !== 8}>
                  ยืนยัน PIN
                </Button>
              </Stack>
            </form>
          ) : (
            data?.kind === 'link' && (
              <>
                <Typography>
                  บัญชี Marketplace {data.displayName || ''} ยังไม่ได้เชื่อมกับบัญชีใน E-KRU
                </Typography>
                {data.canCreate && (
                  <>
                    <Typography variant="body2" color="text.secondary">
                      {data.freeDocuments
                        ? 'ใช้บัญชี Marketplace เพื่อสร้างเอกสารส่วนตัวฟรี'
                        : 'ใช้บัญชี Marketplace เพื่อเปิดแอปตามแพ็กเกจที่ซื้อ'}
                    </Typography>
                    <form
                      action="/api/auth/marketplace/complete"
                      method="post"
                      onSubmit={(event) => {
                        event.preventDefault();
                        void complete('create');
                      }}
                    >
                      <input type="hidden" name="action" value="create" />
                      <Button fullWidth variant="contained" disabled={busy} type="submit">
                        เริ่มใช้บัญชี Marketplace
                      </Button>
                    </form>
                  </>
                )}
                {user && user.auth_provider !== 'marketplace' ? (
                  <>
                    <Typography variant="body2">
                      หรือยืนยันเชื่อมกับบัญชีปัจจุบัน: {user.username}
                    </Typography>
                    <form
                      action="/api/auth/marketplace/complete"
                      method="post"
                      onSubmit={(event) => {
                        event.preventDefault();
                        void complete('link');
                      }}
                    >
                      <input type="hidden" name="action" value="link" />
                      <Button fullWidth variant="outlined" disabled={busy} type="submit">
                        ยืนยันเชื่อมกับบัญชีนี้
                      </Button>
                    </form>
                  </>
                ) : (
                  <form
                    action="/api/auth/marketplace/complete"
                    method="post"
                    onSubmit={(event) => {
                      event.preventDefault();
                      void complete('switch-account');
                    }}
                  >
                    <input type="hidden" name="action" value="switch-account" />
                    <Button fullWidth disabled={busy} type="submit">
                      เข้าสู่ระบบด้วยบัญชี E-KRU เดิมเพื่อเชื่อมบัญชี
                    </Button>
                  </form>
                )}
              </>
            )
          )}
          {(message || !data) && (
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} justifyContent="center">
              <Button href={restartHref} variant="outlined" sx={{ borderRadius: 999 }}>
                เชื่อมต่อใหม่
              </Button>
              <Button href="/account/apps">กลับไปแอปของฉัน</Button>
            </Stack>
          )}
        </Stack>
      </Card>
    </Box>
  );
}
