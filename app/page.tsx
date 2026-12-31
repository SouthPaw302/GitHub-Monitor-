import { auth, authConfigured, isAuthorizedGitHubLogin } from "@/auth";
import TelemetryDeck from "@/components/TelemetryDeck";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const session = authConfigured ? await auth() : null;
  const operator = session?.user && isAuthorizedGitHubLogin(session.user.githubLogin)
    ? {
        login: session.user.githubLogin || null,
        name: session.user.name || null,
      }
    : null;

  return <TelemetryDeck authConfigured={authConfigured} operator={operator} />;
}
