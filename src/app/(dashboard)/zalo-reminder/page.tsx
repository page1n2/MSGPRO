import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { ZaloReminderClient } from "@/components/zalo-reminder/zalo-reminder-client";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Nhắc Zalo" };

export default async function ZaloReminderPage() {
  const session = await auth();
  if (!session?.user || session.user.role !== "admin") redirect("/home");
  return <ZaloReminderClient />;
}
