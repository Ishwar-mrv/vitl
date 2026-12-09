import { getActiveStudentSession } from "@/lib/auth-session";
import { WelcomeOnboarding } from "@/components/auth/WelcomeOnboarding";
import { HomeEntryClient } from "@/components/auth/HomeEntryClient";

export default async function Home() {
  const session = await getActiveStudentSession();

  if (session) {
    return <HomeEntryClient />;
  }

  return <WelcomeOnboarding />;
}
