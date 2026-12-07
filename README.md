# MSGPRO — Hệ thống Quản trị Sản xuất & Kho vận (MRP / MES)

Hệ thống quản lý hoạch định nhu cầu vật tư (MRP), sản xuất (MES), kho vận theo sổ cái (Stock Ledger), mua hàng, bán hàng, kiểm soát chất lượng (QC/IQC/CAPA), quét mã QR thùng/lot và tích hợp nhắc việc tự động qua Zalo Bot.

## Công nghệ chính

- **Frontend / Full-stack**: Next.js 14 (App Router), React 18, TypeScript, Tailwind CSS, Radix UI, Recharts, TanStack Table
- **Backend / Realtime / Queue**: Next.js API Routes, Prisma ORM, PostgreSQL 15, Redis 7, BullMQ, Socket.IO
- **Auth & Bảo mật**: NextAuth v5, 2FA (TOTP), phân quyền theo vai trò (RBAC)
- **Đa ngôn ngữ (i18n)**: Tiếng Việt (`vi`), Tiếng Anh (`en`), Tiếng Trung (`zh-CN`)
- **Dịch vụ đi kèm**: `zalo-bot` (Node.js + PostgreSQL), Caddy reverse proxy

## Các phân hệ chính

- **Kho & Vật tư**: Quản lý danh mục linh kiện (`parts`), đa kho & vị trí kho (`warehouses`), sổ cái tồn kho (`inventory` / Stock Ledger), phiếu điều chỉnh có phê duyệt, in tem nhãn Lot & quét QR thùng (`qr-carton-scanner`).
- **MRP & Sản xuất**: Định mức nguyên vật liệu (`bom`), hoạch định MRP (`mrp`), lệnh sản xuất & lịch Gantt (`production`), giám sát kết nối MES2 (`mes2`, API `v1.0` / `v2.0`).
- **Mua hàng & Bán hàng**: Nhà cung cấp (`suppliers`), đơn mua hàng (`purchasing`), khách hàng (`customers`), đơn hàng & giao vận (`orders`, `sales`).
- **Chất lượng & Chi phí**: Kiểm soát chất lượng (`quality`), tính giá thành (`costing`, `cost-optimization`), tài chính (`finance`), báo cáo & thống kê (`reports`, `analytics`).
- **Tự động hóa & Tiện ích**: Nhắc lịch & định tuyến tin nhắn Zalo (`zalo-reminder`), AI insights (`ai`, `ai-insights`), import/export Excel (`import`, `excel`), phê duyệt (`approvals`), nhật ký kiểm toán (`audit`).

## Cấu trúc thư mục

```text
.
├── src/                    # Mã nguồn chính (App Router, API, components, lib, workers)
├── prisma/                 # Schema Prisma, migrations và seed scripts
├── public/                 # Tài nguyên tĩnh (icons, logos, Excel import templates)
├── zalo-bot/               # Dịch vụ Zalo Bot (scheduler, webhook, template)
├── docker/                 # Dockerfile production/dev, entrypoint & healthcheck
├── scripts/                # Scripts kiểm thử, UAT MES2, migration và cron báo cáo
├── docker-compose.vm.yml   # Cấu hình triển khai Docker trên VM (app, zalo-bot, caddy, postgres, redis)
├── docker-compose.yml      # Cấu hình Docker Compose chuẩn
└── Caddyfile               # Cấu hình reverse proxy Caddy
```

## Cài đặt & chạy môi trường phát triển (Local)

### Yêu cầu
- Node.js >= 20
- PostgreSQL 15+
- Redis 7+

### Các bước chạy

```bash
# 1. Cài đặt dependencies
npm ci

# 2. Tạo file môi trường từ mẫu và điền thông tin kết nối DB/Redis/Auth
cp .env.example .env

# 3. Đồng bộ schema và generate Prisma Client
npx prisma generate
npm run db:push

# 4. (Tùy chọn) Nạp dữ liệu mẫu
npm run db:seed

# 5. Khởi chạy chế độ development (cổng 3005)
npm run dev:fast
```

## Triển khai bằng Docker (VM Production)

1. Chuẩn bị file môi trường `.env.vm` với các biến bắt buộc (`POSTGRES_PASSWORD`, `AUTH_SECRET`, `MES2_API_KEY`, `CRON_SECRET`, `ZALO_BOT_TOKEN`, `ZALO_PLATFORM_WEBHOOK_SECRET`, cấu hình SMTP nếu dùng email).
2. Build và khởi chạy toàn bộ stack:

```bash
docker compose --env-file .env.vm -f docker-compose.vm.yml up -d --build
```

Các container được khởi chạy:
- `mes-app`: Ứng dụng MRP Next.js (cổng nội bộ `3000`, map ra cổng `3006`)
- `zalo-bot`: Dịch vụ Zalo Bot (`3010`)
- `mes-caddy`: Reverse proxy HTTPS (`80` / `443`)
- `mes-db`: PostgreSQL 15
- `mes-redis`: Redis 7

## Lệnh hữu ích

| Lệnh | Mô tả |
| --- | --- |
| `npm run dev` | Chạy server phát triển đầy đủ (kèm Socket.IO) |
| `npm run dev:fast` | Chạy nhanh Next.js dev server ở cổng `3005` |
| `npm run build` | Generate Prisma Client, build Next.js & custom server |
| `npm run lint` | Kiểm tra ESLint |
| `npm run test:run` | Chạy unit test bằng Vitest |
| `npm run test:e2e` | Chạy E2E test bằng Playwright |
| `npm run db:push` | Đẩy thay đổi schema Prisma lên database |
