# Project Flood v2 — ระบบจัดการน้ำท่วม ระดับน้ำสด และ SOS จ.เชียงราย

แพลตฟอร์มช่วยเหลือผู้ประสบภัยน้ำท่วมและจัดการภัยพิบัติจังหวัดเชียงราย (**Chiang Rai Flood & Disaster Relief Platform**) พัฒนาต่อยอดจากต้นแบบ v1 (Laravel 11) สู่สถาปัตยกรรม Full-Stack Serverless สมัยใหม่ **React 19 + TypeScript + Tailwind CSS v4 + Cloudflare Pages Functions + Neon PostgreSQL**

> **เวอร์ชันของ Repository:**
> - **v2 (เวอร์ชันหลักปัจจุบัน):** React 19 + Cloudflare Pages + Neon PostgreSQL + Live ThaiWater HII API + Offline SOS PWA
> - **v1 (ต้นแบบเดิม):** Laravel 11 + MySQL (เก็บประวัติโค้ดต้นแบบไว้ครบถ้วนใน Branch `v1-laravel`)

---

## จุดเด่นและฟีเจอร์หลัก

### 1. เชื่อมข้อมูลจริงจากภาครัฐและแหล่งเปิด (Live Government & Open APIs)
- **ระดับน้ำเรียลไทม์ 33 สถานี จ.เชียงราย** จาก ThaiWater Public API (สสน./HII `waterlevel_load`)
- **ปริมาณฝนสะสม 24 ชม. 241 สถานี จ.เชียงราย** จาก ThaiWater (สสน./ทน./ชป. `rain_24h`)
- **พยากรณ์อากาศ 3 วัน และอัตราไหลแม่น้ำกก** จาก Open-Meteo + Copernicus GloFAS
- **ความโปร่งใสของข้อมูล**: แยกข้อมูลตัวอย่างด้วยคอลัมน์ `is_demo` พร้อมติดป้าย `ทดลอง` ชัดเจนทุกจุด และมีปุ่ม **ล้างข้อมูลทดลองทั้งหมดในคลิกเดียว** ในหน้า `/admin`

### 2. ระบบ Rapid SOS ฉุกเฉิน รองรับมือถือสเปคต่ำและโหมดออฟไลน์ (PWA)
- **แจ้งเหตุฉุกเฉินได้ทันทีโดยไม่ต้องสมัครสมาชิก** พร้อมรหัสติดตามสถานะ (Tracking Code)
- **เรียก SOS ด่วน 3 ช่องทาง**:
  1. ปุ่มลอย **SOS ×5** แตะรัว 5 ครั้งภายใน 4 วินาที (รองรับ iOS/Android/มือถือสเปคต่ำทุกเครื่อง)
  2. ดักปุ่มลดเสียง `AudioVolumeDown` ×5 (บนอุปกรณ์/เบราว์เซอร์ที่เปิดสิทธิ์)
  3. โหมด **เขย่าเครื่อง (Shake-to-SOS)** เปิดเลือกใช้งานเองได้ พร้อมนับถอยหลัง 3 วินาทีป้องกันการกดพลาด
- **Offline GPS + IndexedDB Queue + SMS Fallback**:
  - จับพิกัด GPS ออฟไลน์ได้แม้ไม่มีอินเทอร์เน็ต เก็บคำร้องไว้ใน IndexedDB และซิงก์ส่งอัตโนมัติทันทีที่มีสัญญาณเน็ตอ่อน
  - สร้างปุ่ม **ส่งพิกัดผ่าน SMS (`sms:`)** แนบ Lat/Lng + ลิงก์ Google Maps + ระดับแบตเตอรี่ ส่งผ่านสัญญาณมือถือปกติได้โดยไม่ต้องใช้อินเทอร์เน็ต

### 3. แยกหน้าประชาชน (`/`) กับแดชบอร์ดหลังบ้าน (`/admin`)
- **หน้าบ้าน (`/`)**: ดีไซน์ Minimalist Editorial ด้วยฟอนต์ **IBM Plex Sans Thai + IBM Plex Mono** เมนูแถวเดียวไม่ตกบรรทัด และมี **Bottom Navigation Bar** สำหรับใช้งานมือเดียวบนมือถือ
- **หลังบ้าน (`/admin`)**: หน้า Login เจ้าหน้าที่แยกต่างหาก พร้อม Desktop Sidebar และ Mobile Drawer จัดการครบ 7 โมดูล (เคส SOS + Telemetry, จุดปลอดภัยหลายรูป, การบริจาค, คลังสต็อกรับเข้า/ตัดจ่าย, อาสาสมัคร, กล่องข้อความติดต่อ, ผู้ใช้/ตั้งค่า/ล้าง Demo)

---

## การจัดเก็บข้อมูลและความปลอดภัย (Data Governance, Security & PDPA)

ออกแบบให้เหมาะสมกับการเปิดซอร์สโค้ดบน GitHub และใช้งานจริงบน Production:

| ด้านความปลอดภัย | แนวทางการจัดเก็บและป้องกันในระบบ |
| :--- | :--- |
| **ความลับ & Credentials** | เก็บ `DATABASE_URL` และ `JWT_SECRET` ผ่าน Environment Variables ของ Cloudflare Pages เท่านั้น กันไฟล์ `.dev.vars` และ `.env*` ใน `.gitignore` พร้อมตัวตรวจบังคับ `JWT_SECRET` ในโหมด Production |
| **รหัสผ่านและ Session** | เข้ารหัสรหัสผ่านด้วย **PBKDF2-SHA256 (100,000 iterations + random salt)** และออก Session ผ่าน **HMAC-SHA256 JWT** ในคุกกี้ `HttpOnly; SameSite=Lax; Secure` (บน HTTPS) |
| **ป้องกัน SQL Injection** | ใช้ Parameterized Tagged Queries (`@neondatabase/serverless`) 100% ทุก Endpoint |
| **PDPA & ความเป็นส่วนตัว** | ซ่อนเบอร์โทรศัพท์ผู้แจ้งบนหน้าสาธารณะ (`08x-***-xxxx`), จำกัดสิทธิ์ดู `device_info`/เบอร์อาสาสมัครเฉพาะแอดมิน, ขออนุญาต PDPA ก่อนเก็บ Telemetry (GPS accuracy, แบตเตอรี่, เครือข่าย) และเก็บโปรไฟล์ฉุกเฉินไว้เฉพาะในเครื่องผู้ใช้ |
| **HTTP Security Headers** | กำหนด `X-Content-Type-Options`, `X-Frame-Options: DENY`, `Referrer-Policy`, `HSTS` และ `Permissions-Policy` ใน `public/_headers` |
| **โครงสร้างฐานข้อมูล** | **16 ตาราง** บน Neon PostgreSQL (`users`, `safe_zones`, `safe_zone_images`, `help_requests`, `donation_requests`, `donations`, `request_logs`, `water_reports`, `volunteers`, `inventory_items`, `inventory_movements`, `forum_posts`, `forum_comments`, `forum_post_likes`, `contact_messages`, `site_settings`) พร้อมไฟล์ Migration แบบ Idempotent ในโฟลเดอร์ `sql/` |

---

## โครงสร้างโปรเจกต์

```text
├── functions/              # Cloudflare Pages Functions (Backend REST APIs)
│   ├── _lib/               # Neon DB helper, PBKDF2/JWT auth, phone masking
│   └── api/                # auth, water-levels, help-requests, safe-zones, inventory, admin/*
├── public/                 # PWA manifest, Service Worker (sw.js), _headers, SVG icon
├── sql/                    # PostgreSQL migrations & optional demo seed
│   ├── migration_v2_full.sql
│   ├── migration_v2_2_sos_telemetry.sql
│   └── seed_v2_full.sql
├── src/                    # React 19 + TypeScript + Tailwind CSS v4 frontend
│   ├── components/         # Navbar, ChiangRaiMap, EmergencySosWidget, ConsentBanner, DemoBadge
│   ├── lib/                # api client, consent, offlineQueue (IndexedDB), sosEngine
│   └── pages/              # Home, HelpRequest, WaterLevels, SafeZones, Donations, Volunteers, ForumNews, Account, AdminShell
└── wrangler.toml           # Cloudflare Pages configuration
```

---

## การรันในเครื่อง (Local Development)

1. คัดลอก `.env.example` เป็น `.dev.vars` แล้วใส่ `DATABASE_URL` (Neon) และ `JWT_SECRET`
2. รันสคีมาฐานข้อมูลใน Neon SQL Editor:
   - `sql/migration_v2_full.sql`
   - `sql/migration_v2_2_sos_telemetry.sql`
   - *(เลือกได้สำหรับทดลอง)* `sql/seed_v2_full.sql`
3. ติดตั้ง Build และรันเซิร์ฟเวอร์:
   ```bash
   npm install
   npm run build
   npm run cf:dev
   ```
   - หน้าประชาชน: `http://localhost:8788/`
   - หน้าหลังบ้านแอดมิน: `http://localhost:8788/admin`

## การ Deploy ขึ้น Cloudflare Pages (`.pages.dev`)

1. เชื่อมต่อ Repository `Thinnathep/Project-flood` ใน **Cloudflare Dashboard → Workers & Pages → Create → Pages → Connect to Git**
2. ตั้งค่า Build:
   - **Production branch:** `v2` *(หรือ `main` หลังจากสลับให้ v2 เป็น Branch หลัก)*
   - **Build command:** `npm run build`
   - **Build output directory:** `dist`
3. เพิ่ม Environment Variables ใน Cloudflare Pages:
   - `DATABASE_URL` = Neon PostgreSQL pooled connection string
   - `JWT_SECRET` = สตริงสุ่มอย่างน้อย 32 ตัวอักษร
4. กด **Save and Deploy** — จะได้ลิงก์ HTTPS `.pages.dev` พร้อมใช้งานบนมือถือจริง
