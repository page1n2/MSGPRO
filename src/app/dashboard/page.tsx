import type { Metadata } from 'next';
import { redirect } from "next/navigation";

export const metadata: Metadata = {
  title: 'Dashboard | MSG MRP',
  description: 'MSG MRP manufacturing dashboard overview - Tổng quan bảng điều khiển sản xuất MSG MRP',
};

// Redirect to main dashboard
export default function DashboardRedirect() {
  redirect("/home");
}
