import { SplashScreen } from 'src/components/loading-screen';

export function DocumentEditorLoading() {
  return <SplashScreen portal={false} role="status" aria-label="กำลังโหลดตัวแก้ไขเอกสาร" />;
}
