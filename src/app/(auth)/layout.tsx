import type { Metadata } from "next";

export const metadata: Metadata = {
  title: {
    template: '%s | MSG MRP',
    default: 'Sign In | MSG MRP',
  },
  description: 'Sign in to MSG MRP manufacturing resource planning system - Đăng nhập vào hệ thống quản lý sản xuất MSG MRP',
};

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50">
      {children}
    </div>
  );
}
