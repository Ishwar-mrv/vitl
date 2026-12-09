import { cookies } from "next/headers";
import { verifyToken } from "@/lib/auth-custom";
import { WelcomeOnboarding } from "@/components/auth/WelcomeOnboarding";
import { HomeEntryClient } from "@/components/auth/HomeEntryClient";

export default async function Home() {
  const cookieStore = await cookies();
  const token = cookieStore.get("vision_learn_session")?.value;
  const payload = token ? await verifyToken(token) : null;

  if (payload) {
    return <HomeEntryClient />;
  }

  return <WelcomeOnboarding />;
}
