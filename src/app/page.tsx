import { createClient } from "@/lib/supabase/server";
import LandingPage from "@/components/landing/LandingPage";
import WorkspaceDashboard from "@/components/workspace/WorkspaceDashboard";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  let isAuthenticated = false;

  try {
    const supabase = await createClient();
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();
    isAuthenticated = Boolean(!error && user);
  } catch {
    isAuthenticated = false;
  }

  return isAuthenticated ? <WorkspaceDashboard /> : <LandingPage />;
}
