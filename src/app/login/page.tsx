import { LoginScreen } from "@/components/login/login-screen";
import { config } from "@/lib/config";

export const dynamic = "force-dynamic";

export default function LoginPage() {
  return <LoginScreen demo={config.isDemo} domains={config.allowedEmailDomains} />;
}
