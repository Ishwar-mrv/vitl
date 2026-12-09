import { redirect } from "next/navigation";
import { getActiveStudentSession } from "@/lib/auth-session";
import { getStudentLayoutContext } from "@/lib/students-store";
import DashboardLayoutClient from "@/components/dashboard/DashboardLayoutClient";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getActiveStudentSession();
  if (!session) redirect("/login");

  const initialStudent = await getStudentLayoutContext(session);

  return (
    <DashboardLayoutClient initialStudent={initialStudent}>
      {children}
    </DashboardLayoutClient>
  );
}
