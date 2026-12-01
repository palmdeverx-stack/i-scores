import { SplashScreen } from 'src/components/loading-screen';

export default function Loading() {
  return <SplashScreen portal={false} role="status" aria-label="กำลังโหลดหน้า" />;
}
