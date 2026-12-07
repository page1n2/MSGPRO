# MSGPRO — Hệ thống Quản trị Sản xuất & Kho vận (MRP / MES)

Hệ thống quản lý hoạch định nhu cầu vật tư (**MRP**), điều độ sản xuất & kết nối máy trạm (**MES2**), kho vận theo sổ cái (**Stock Ledger**), mua hàng, bán hàng, kiểm soát chất lượng (**IQC / IPQC / FQC / NCR / CAPA**), quét mã **QR Carton** và tự động nhắc việc / gửi báo cáo qua **Zalo Bot**.

---

## Mục lục

- [1. Kiến trúc tổng thể & Luồng request](#1-kiến-trúc-tổng-thể--luồng-request)
- [2. Bản đồ giao diện Web (Sidebar & Routes)](#2-bản-đồ-giao-diện-web-sidebar--routes)
- [3. Chi tiết các Flow nghiệp vụ trên Web](#3-chi-tiết-các-flow-nghiệp-vụ-trên-web)
  - [Flow 1: Xác thực, Phân quyền (RBAC) & Middleware](#flow-1-xác-thực-phân-quyền-rbac--middleware)
  - [Flow 2: Thiết lập dữ liệu gốc (Master Data Setup)](#flow-2-thiết-lập-dữ-liệu-gốc-master-data-setup)
  - [Flow 3: Đơn hàng → Hoạch định → Sản xuất → Giao hàng (Order-to-Ship)](#flow-3-đơn-hàng--hoạch-định--sản-xuất--giao-hàng-order-to-ship)
  - [Flow 4: Mua hàng → Nhập kho IQC → Tem Lot → Sổ cái tồn kho (Stock Ledger)](#flow-4-mua-hàng--nhập-kho-iqc--tem-lot--sổ-cái-tồn-kho-stock-ledger)
  - [Flow 5: Tích hợp trạm sản xuất MES2 & Giám sát thời gian thực](#flow-5-tích-hợp-trạm-sản-xuất-mes2--giám-sát-thời-gian-thực)
  - [Flow 6: Quét QR Carton đóng gói & đối soát giao hàng](#flow-6-quét-qr-carton-đóng-gói--đối-soát-giao-hàng)
  - [Flow 7: Nhắc lịch Zalo & Báo cáo tự động (Cron / Bot)](#flow-7-nhắc-lịch-zalo--báo-cáo-tự-động-cron--bot)
- [4. Phân quyền người dùng (RBAC)](#4-phân-quyền-người-dùng-rbac)
- [5. Các nhóm API chính](#5-các-nhóm-api-chính)
- [6. Cấu trúc thư mục](#6-cấu-trúc-thư-mục)
- [7. Công nghệ sử dụng](#7-công-nghệ-sử-dụng)
- [8. Cài đặt & Triển khai](#8-cài-đặt--triển-khai)

---

## 1. Kiến trúc tổng thể & Luồng request

```mermaid
flowchart LR
    U["Trình duyệt Web (User)"] --> C["Caddy Reverse Proxy (80/443)"]
    M["Trạm sản xuất MES2"] --> C
    Z["Zalo Platform Webhook"] --> C
    CRON["VM Cron (run-report-cron.sh)"] --> APP

    C -- "/* (Web & API)" --> APP["mes-app: Next.js 14 (port 3000 / host 3006)"]
    C -- "/api/zalo-bot/webhook" --> BOT["zalo-bot: Node.js Service (port 3010)"]
    C -- "/api/zalo-report/*" --> RPT["meritronics_report_api (port 8000)"]

    APP <--> DB["PostgreSQL 15 (Prisma ORM)"]
    APP <--> REDIS["Redis 7 (Cache / BullMQ)"]
    APP <--> BOT
    BOT <--> DB
```

- **Caddy (`mes-caddy`)** làm cổng vào HTTPS, định tuyến:
  - `/api/zalo-bot/webhook` → `zalo-bot:3010`
  - `/api/zalo-report/*` → `meritronics_report_api:8000`
  - Toàn bộ traffic web & API còn lại → `app:3000`
- **Ứng dụng chính (`mes-app`)** chạy Next.js standalone kèm Prisma ORM kết nối `mes-db` (PostgreSQL 15) và `mes-redis` (Redis 7).
- **Dịch vụ Zalo Bot (`zalo-bot`)** chạy độc lập, đọc cấu hình lịch nhắc từ PostgreSQL, nhận webhook và gửi thông báo tự động theo múi giờ `Asia/Ho_Chi_Minh`.

---

## 2. Bản đồ giao diện Web (Sidebar & Routes)

Giao diện quản trị sử dụng thanh điều hướng gọn (`MinimalistSidebar`) chia thành 3 nhóm chức năng chính, hỗ trợ chuyển ngôn ngữ **Tiếng Việt / English / 中文**:

| Nhóm | Mục trên Sidebar | Đường dẫn | Chức năng chính |
| --- | --- | --- | --- |
| **Navigation** | Dashboard | `/home` | Tổng quan vận hành, KPI tồn kho, sản xuất, đơn hàng |
| | Orders | `/orders` | Quản lý đơn hàng khách hàng, backorder, xuất giao hàng (`/orders/[id]`) |
| | Inventory | `/inventory` | Tồn kho theo sổ cái, xem chi tiết vật tư (`/inventory/[id]`), in tem Lot (`/inventory/lot-label`), cảnh báo hạn dùng & tồn thấp |
| | Production | `/production` | Lệnh sản xuất (Work Order), chi tiết lệnh (`/production/[id]`), lịch Gantt (`/production/schedule`), shop-floor, OEE |
| | MES Monitor | `/mes2/monitor` | Giám sát sản lượng & trạng thái các trạm MES2 theo thời gian thực / theo ngày |
| | Quality | `/quality` | IQC nhận hàng (`/quality/receiving`), IPQC (`/quality/in-process`), FQC (`/quality/final`), NCR, CAPA, truy xuất nguồn gốc (`/quality/traceability`) |
| **Tools** | Parts | `/parts` | Danh mục vật tư, bán thành phẩm, thành phẩm (`/parts/[id]`) |
| | BOM | `/bom` | Định mức nguyên vật liệu, phân rã đa cấp (`/bom/[id]/explode`), quản lý phiên bản |
| | Purchasing | `/purchasing` | Đơn mua hàng PO (`/purchasing/new`, `/purchasing/[id]`) và tiếp nhận hàng |
| | Suppliers | `/suppliers` | Quản lý nhà cung cấp, đánh giá & scorecard |
| | Warehouses | `/warehouses` | Quản lý đa kho, loại kho chuẩn hóa và sơ đồ vị trí kho (`/warehouses/[id]`) |
| | Cycle Count | `/inventory/cycle-count` | Kiểm kê định kỳ và đối chiếu chênh lệch |
| | Issue | `/inventory/issue` | Xuất kho vật tư phục vụ sản xuất |
| | Reports | `/reports` | Báo cáo tổng hợp, báo cáo sản xuất MES, báo cáo định kỳ |
| | Data Setup | `/data-setup` | Khởi tạo & import dữ liệu hàng loạt từ template Excel |
| **Utilities** | Settings | `/settings` | Cấu hình hệ thống, bảo mật 2FA (`/settings/security`), cấu hình MES2 (`/settings/mes2`), kho, backup |
| | QR Carton | `/qr-carton-scanner` | Quét mã QR thùng carton / serial phục vụ đóng gói và kiểm soát xuất hàng |
| | Zalo Reminder | `/zalo-reminder` | Cấu hình nhắc lịch tự động và định tuyến tin nhắn Zalo (chỉ `admin`) |

---

## 3. Chi tiết các Flow nghiệp vụ trên Web

### Flow 1: Xác thực, Phân quyền (RBAC) & Middleware

```mermaid
flowchart TD
    A["Người dùng truy cập URL"] --> B{"Route Public? (/login, /api/health, /api/v1.0/*, /api/v2.0/*)"}
    B -- "Có" --> C["Cho phép đi qua (API riêng tự kiểm tra key/secret)"]
    B -- "Không" --> D["Middleware kiểm tra JWT Session (NextAuth)"]
    D -- "Chưa đăng nhập" --> E["Chuyển hướng /login"]
    D -- "Đã đăng nhập" --> F{"Kiểm tra Project Scope & Role"}
    F -- "Không đủ quyền" --> G["Trả về 403 / Chuyển hướng"]
    F -- "Hợp lệ" --> H["Gắn Security Headers + Rate Limit → Render trang Dashboard (/home)"]
```

- Trang đăng nhập tại `/login` (hỗ trợ quên mật khẩu `/forgot-password`, đặt lại `/reset-password` và bảo mật 2FA TOTP tại `/settings/security`).
- `src/middleware.ts` tự động áp dụng security headers, rate limiting (500 req/phút), kiểm tra phạm vi module (`src/lib/project-scope.ts`) và phân quyền theo vai trò.

---

### Flow 2: Thiết lập dữ liệu gốc (Master Data Setup)

Trước khi vận hành đơn hàng hoặc sản xuất, người dùng khởi tạo dữ liệu nền theo thứ tự:

```mermaid
flowchart LR
    S1["1. Kho & Vị trí (/warehouses)"] --> S2["2. Nhà cung cấp & Khách hàng (/suppliers, /customers)"]
    S2 --> S3["3. Danh mục vật tư / thành phẩm (/parts)"]
    S3 --> S4["4. Định mức BOM (/bom)"]
    S4 --> S5["5. Tồn kho đầu kỳ (/data-setup hoặc /inventory)"]
```

- Có thể nhập tay trực tiếp trên từng màn hình hoặc tải file mẫu Excel trong `public/templates/` (`TEMPLATE_Warehouses.xlsx`, `TEMPLATE_Suppliers.xlsx`, `TEMPLATE_Customers.xlsx`, `TEMPLATE_Parts.xlsx`, `TEMPLATE_BOM.xlsx`, `TEMPLATE_Inventory.xlsx`) để import hàng loạt qua `/data-setup`.

---

### Flow 3: Đơn hàng → Hoạch định → Sản xuất → Giao hàng (Order-to-Ship)

```mermaid
flowchart TD
    O1["Tạo đơn hàng khách hàng (/orders/new)"] --> O2["Kiểm tra tồn kho & hoạch định nhu cầu (BOM / MRP)"]
    O2 --> O3{"Đủ nguyên vật liệu?"}
    O3 -- "Thiếu NVL" --> PO["Tạo đơn mua hàng (/purchasing/new) → Nhập kho"]
    PO --> WO
    O3 -- "Đủ NVL" --> WO["Tạo & phát hành Lệnh sản xuất (/production/new)"]
    WO --> SCH["Lập lịch sản xuất Gantt (/production/schedule)"]
    SCH --> ISS["Xuất kho cấp vật tư (/inventory/issue)"]
    ISS --> RUN["Thực hiện sản xuất (MES2 tự động đẩy hoặc nhập tay)"]
    RUN --> FQC["Kiểm tra chất lượng thành phẩm (/quality/final)"]
    FQC --> PACK["Quét QR Carton đóng gói (/qr-carton-scanner)"]
    PACK --> SHIP["Xuất kho giao hàng (/orders/[id] → POST /api/orders/[id]/ship)"]
```

- Chi tiết đơn hàng tại `/orders/[id]` theo dõi trạng thái từng dòng hàng, phần thiếu (backorder) và thực hiện xuất giao hàng (`POST /api/orders/[id]/ship`), tự động ghi giảm tồn kho qua `src/lib/mrp-engine/shipment-creation.ts`.

---

### Flow 4: Mua hàng → Nhập kho IQC → Tem Lot → Sổ cái tồn kho (Stock Ledger)

Hệ thống quản lý tồn kho theo nguyên tắc **Stock Ledger (sổ cái bất biến)** — mọi thay đổi tồn kho đều có chứng từ và nhật ký truy vết, không cho phép sửa trực tiếp số dư không qua quy trình (`direct-balance-edit-guard`).

```mermaid
flowchart TD
    P1["Tạo đơn mua hàng PO (/purchasing/new)"] --> P2["Nhà cung cấp giao hàng → Tạo phiếu nhận & IQC (/quality/receiving)"]
    P2 --> P3{"Kết quả IQC"}
    P3 -- "Không đạt" --> NCR["Lập phiếu NCR / Hold / Trả hàng (/quality/ncr, /quality/hold)"]
    P3 -- "Đạt (Pass)" --> LOT["Ghi nhận Lot vật tư & In tem QR/A4 (/inventory/lot-label)"]
    LOT --> LED["Ghi sổ cái Stock Ledger (+ Tồn kho tại /inventory)"]
    LED --> USE["Xuất sản xuất (/inventory/issue) hoặc Kiểm kê (/inventory/cycle-count)"]
    USE --> ADJ{"Phát sinh điều chỉnh tồn?"}
    ADJ -- "Có" --> WF["Tạo phiếu điều chỉnh → Phê duyệt → Ghi sổ / Đảo bút toán (/api/inventory/adjustments)"]
```

- **Quy trình điều chỉnh tồn kho (Adjustment Workflow)**:
  1. `POST /api/inventory/adjustments` — Tạo phiếu đề nghị điều chỉnh
  2. `POST /api/inventory/adjustments/[id]/approve` — Phê duyệt phiếu
  3. `POST /api/inventory/adjustments/[id]/post` — Ghi sổ vào Stock Ledger
  4. `POST /api/inventory/adjustments/[id]/reverse` — Đảo bút toán nếu cần hủy sau khi ghi sổ
- **In tem Lot**: Từ trang chi tiết vật tư `/inventory/[id]` hoặc `/inventory/lot-label`, người dùng tạo và in tem QR theo chuẩn khổ A4/nhiều bản sao (`GET /api/material-lots/[id]/label`).

---

### Flow 5: Tích hợp trạm sản xuất MES2 & Giám sát thời gian thực

```mermaid
flowchart LR
    SET["Admin cấu hình & khởi tạo (/settings/mes2)"] --> MAN["Trạm MES2 đồng bộ Manifest (GET /api/v1.0/manifest/*)"]
    MAN --> ELIG["Kiểm tra điều kiện SN trước công đoạn (GET /api/v1.0/products/[sn]/eligibility)"]
    ELIG --> PUSH["Trạm đẩy dữ liệu sản xuất (POST /api/v2.0/station/push)"]
    PUSH --> MON["Giám sát tiến độ & sản lượng (/mes2/monitor)"]
    MANUAL["Nhập sản lượng thủ công (POST /api/production-reports/manual)"] --> MON
    MON --> REP["Xuất báo cáo sản xuất MES (/reports → /api/reports/mes-production)"]
```

- **API cho máy trạm MES2**:
  - `GET /api/v1.0/health` — Kiểm tra trạng thái kết nối
  - `GET /api/v1.0/hr/employees` & `/employees/[id]` — Đồng bộ danh sách nhân sự vận hành
  - `GET /api/v1.0/manifest/{work-orders,recipes,materials,lots,orders,serials}` — Kéo lệnh sản xuất, công thức/BOM và lô vật tư
  - `POST /api/v1.0/manifest/lots/validate` — Xác thực lô vật tư trước khi đưa vào line
  - `GET /api/v1.0/products/[sn]/eligibility` — Kiểm tra serial có đủ điều kiện chạy công đoạn tiếp theo hay không
  - `POST /api/v2.0/station/push` — Đẩy kết quả Pass/Fail/Scrap theo từng trạm về MRP
- **Màn hình `/mes2/monitor`**: Theo dõi biểu đồ & sản lượng theo ngày cụ thể, tiến độ từng WO, hỗ trợ đồng bộ UI và xuất báo cáo MES.

---

### Flow 6: Quét QR Carton đóng gói & đối soát giao hàng

```mermaid
flowchart LR
    CFG["Cấu hình quy tắc QR Carton (/settings)"] --> SCAN["Mở màn hình quét (/qr-carton-scanner)"]
    SCAN --> READ["Quét mã QR thùng / sản phẩm (Camera hoặc máy quét barcode)"]
    READ --> CHECK["Tra cứu & kiểm tra hợp lệ (/api/qr-carton/products)"]
    CHECK --> DONE["Ghi nhận đóng gói & chuẩn bị giao hàng"]
```

- Màn hình `/qr-carton-scanner` thiết kế tối ưu cho thao tác quét nhanh tại khu vực đóng gói/xuất hàng, kết nối cấu hình sản phẩm QR tại `/settings`.

---

### Flow 7: Nhắc lịch Zalo & Báo cáo tự động (Cron / Bot)

```mermaid
flowchart TD
    ADM["Admin cấu hình lịch nhắc & routing (/zalo-reminder)"] --> API["Proxy API (/api/zalo-reminder/*)"]
    API --> BOT["Dịch vụ zalo-bot (Node.js)"]
    BOT <--> DB["PostgreSQL (lịch nhắc, log gửi, cấu hình định tuyến)"]
    BOT --> ZALO["Gửi thông báo qua Zalo Platform"]
    ZALO -- "Webhook sự kiện" --> CADDY["Caddy (/api/zalo-bot/webhook)"] --> BOT
    CRON["Cron trên VM (scripts/run-report-cron.sh)"] -- "Bearer CRON_SECRET" --> RAPI["GET /api/cron/reports"]
```

- Trang `/zalo-reminder` (dành cho `admin`) cho phép quản lý danh sách lịch nhắc, mẫu tin nhắn, kiểm tra trạng thái gửi và cấu hình định tuyến tin nhắn (`msg-routing-panel`).
- `scripts/run-report-cron.sh` chạy theo cron định kỳ trên VM, đọc `CRON_SECRET` từ `.env.vm` và gọi `/api/cron/reports` để tổng hợp/gửi báo cáo tự động.

---

## 4. Phân quyền người dùng (RBAC)

Hệ thống phân cấp 8 vai trò (`src/lib/roles.ts`) theo thứ bậc quyền từ cao đến thấp:

| Vai trò (`role`) | Cấp độ | Phạm vi chính |
| --- | :---: | --- |
| `admin` | 100 | Toàn quyền hệ thống, `/settings`, `/zalo-reminder`, quản lý người dùng |
| `manager` | 80 | Phê duyệt, xem toàn bộ báo cáo, giám sát vận hành |
| `supervisor` | 60 | Giám sát xưởng, báo cáo sản xuất (`/reports`), phê duyệt nghiệp vụ |
| `planner` | 50 | Lập kế hoạch MRP, BOM, lịch sản xuất, xem báo cáo |
| `quality` | 45 | Thực hiện IQC/IPQC/FQC, lập NCR/CAPA, quản lý Hold/Release |
| `operator` | 40 | Vận hành sản xuất, nhập sản lượng, quét QR, xuất/nhập kho |
| `viewer` | 20 | Chỉ xem dữ liệu |
| `user` | 10 | Tài khoản cơ bản |

---

## 5. Các nhóm API chính

| Nhóm endpoint | Mục đích |
| --- | --- |
| `/api/auth/*`, `/api/users/*` | Đăng nhập NextAuth, quản lý phiên, người dùng & 2FA |
| `/api/parts/*`, `/api/bom/*`, `/api/warehouses/*` | CRUD dữ liệu gốc linh kiện, BOM, kho & vị trí kho |
| `/api/inventory/*`, `/api/material-lots/*`, `/api/warehouse-receipts/*` | Tồn kho, sổ cái, điều chỉnh tồn kho, in tem Lot, phiếu nhập/xuất |
| `/api/orders/*`, `/api/sales-orders/*`, `/api/shipments/*` | Đơn hàng bán, giao vận, xuất hàng (`POST /api/orders/[id]/ship`) |
| `/api/purchase-orders/*`, `/api/suppliers/*` | Mua hàng và nhà cung cấp |
| `/api/production/*`, `/api/mrp/*`, `/api/production-reports/*` | Lệnh sản xuất, chạy MRP, ghi nhận sản lượng thủ công |
| `/api/v1.0/*`, `/api/v2.0/station/push`, `/api/mes2/*`, `/api/settings/mes2/*` | Tích hợp máy trạm MES2 và dashboard giám sát MES2 |
| `/api/qr-carton/*`, `/api/qr/*` | Quét và đối soát QR Carton |
| `/api/quality/*` | IQC, IPQC, FQC, NCR, CAPA, traceability |
| `/api/zalo-reminder/*`, `/api/zalo-bot/webhook`, `/api/cron/reports` | Nhắc lịch Zalo, webhook bot và cron báo cáo |
| `/api/health`, `/api/health/[check]` | Kiểm tra sức khỏe dịch vụ |

---

## 6. Cấu trúc thư mục

```text
.
├── src/
│   ├── app/
│   │   ├── (auth)/             # Các trang đăng nhập, đăng ký, quên mật khẩu
│   │   ├── (dashboard)/        # Các phân hệ chính của Web App
│   │   ├── (portal)/           # Cổng khách hàng
│   │   ├── mobile/             # Giao diện thao tác di động (kho/kỹ thuật)
│   │   └── api/                # REST API Routes (MRP, Stock Ledger, MES2, Zalo...)
│   ├── components/             # UI components theo từng phân hệ
│   ├── lib/                    # Nghiệp vụ cốt lõi (mrp-engine, inventory ledger, mes2, i18n, roles)
│   ├── providers/              # SWR, Socket.IO providers
│   ├── workers/                # BullMQ background workers
│   └── middleware.ts           # Auth, RBAC, Security headers, Rate limit
├── prisma/
│   ├── schema.prisma           # Lược đồ cơ sở dữ liệu PostgreSQL
│   └── migrations/             # Các bản migration SQL (Stock Ledger, Warehouse Hierarchy, Zalo Reminder...)
├── public/                     # Icons, logos và mẫu Excel import (public/templates/)
├── zalo-bot/                   # Dịch vụ Zalo Bot độc lập (Node.js + pg)
├── docker/                     # Dockerfile multi-stage, entrypoint & healthcheck
├── scripts/                    # Scripts UAT MES2, migration, kiểm thử Stock Ledger & cron báo cáo
├── docker-compose.vm.yml       # Docker Compose chạy production trên VM
├── docker-compose.yml          # Docker Compose tiêu chuẩn
└── Caddyfile                   # Cấu hình reverse proxy Caddy
```

---

## 7. Công nghệ sử dụng

- **Frontend / Full-stack**: Next.js 14 (App Router), React 18, TypeScript 5, Tailwind CSS, Radix UI, TanStack Table, Recharts, Zustand, SWR
- **Backend / Data**: Prisma 5, PostgreSQL 15, Redis 7, BullMQ, Socket.IO
- **Auth & Security**: NextAuth v5, `bcryptjs`, `otpauth` (2FA TOTP)
- **QR / Export**: `@zxing/library`, `qrcode`, `jsbarcode`, `xlsx`, `jspdf`, `pdfkit`
- **Testing**: Vitest (unit/integration), Playwright (E2E)
- **Deployment**: Docker, Docker Compose, Caddy 2

---

## 8. Cài đặt & Triển khai

### 8.1. Chạy môi trường phát triển (Local)

**Yêu cầu**: Node.js >= 20, PostgreSQL 15+, Redis 7+.

```bash
# 1. Cài đặt dependencies
npm ci

# 2. Tạo file môi trường và cấu hình DATABASE_URL, REDIS_URL, NEXTAUTH_SECRET...
cp .env.example .env

# 3. Generate Prisma Client & đồng bộ schema
npx prisma generate
npm run db:push

# 4. (Tùy chọn) Nạp dữ liệu mẫu
npm run db:seed

# 5. Khởi chạy server phát triển (cổng 3005)
npm run dev:fast
```

### 8.2. Triển khai trên VM bằng Docker Compose

1. Tạo file `.env.vm` tại thư mục gốc với các biến môi trường cần thiết:
   - `POSTGRES_PASSWORD`, `AUTH_SECRET`
   - `MES2_API_KEY`, `CRON_SECRET`
   - `ZALO_BOT_TOKEN`, `ZALO_PLATFORM_BOT_TOKEN`, `ZALO_PLATFORM_WEBHOOK_SECRET`
   - `REPORT_BOT_API_KEY` và thông tin `SMTP_*` (nếu bật gửi email)
2. Build và chạy toàn bộ stack:

```bash
docker compose --env-file .env.vm -f docker-compose.vm.yml up -d --build
```

3. Kiểm tra trạng thái container:

```bash
docker compose -f docker-compose.vm.yml ps
```

### 8.3. Các lệnh hữu ích

| Lệnh | Mô tả |
| --- | --- |
| `npm run dev` | Chạy dev server đầy đủ kèm custom Socket.IO server (`port 3005`) |
| `npm run dev:fast` | Chạy nhanh Next.js dev server (`port 3005`) |
| `npm run build` | Generate Prisma Client, build Next.js và server production |
| `npm run lint` | Kiểm tra mã nguồn bằng ESLint |
| `npm run test:run` | Chạy bộ unit test (Vitest) |
| `npm run test:mes2:uat` | Chạy kịch bản UAT kiểm thử tích hợp MES2 |
| `npm run test:e2e` | Chạy kiểm thử E2E (Playwright) |
| `npm run db:push` | Đẩy thay đổi schema Prisma lên PostgreSQL |
