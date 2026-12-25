# ระบบเก็บผลทดสอบชา (Tea Sensory Lab)

เว็บแอปพลิเคชันแบบอิสระสำหรับเก็บผลเทสชา ใช้งานง่ายบนมือถือ แท็บเล็ต และคอมพิวเตอร์  
**โครงสร้าง:** รันผ่าน **Google Apps Script (Iframe)** → แสดงหน้าเว็บจาก **GitHub Pages** → เก็บข้อมูลลง **Google Sheet**

---

## โครงสร้างไฟล์ในโปรเจกต์

| ไฟล์ | หน้าที่ |
| --- | --- |
| `index.html` + `app.js` | หน้าหลักสำหรับเจ้าหน้าที่ แบ่ง 2 เมนู: **หน้าผลเทส** และ **หน้าตั้งค่า** |
| `dashboard.html` + `dashboard.js` | หน้า **Executive Dashboard** แยกลิงก์ต่างหากสำหรับผู้บริหาร |
| `config.js` + `api.js` | ตั้งค่าการเชื่อมต่อ Google Apps Script (มีโหมดทดลองใช้งานในตัว) |
| `styles.css` | สไตล์ธีมชาและปุ่มกดสำหรับหน้าจอสัมผัส |
| `gas/Code.gs` | โค้ด Backend บน Google Apps Script (สร้างชีตอัตโนมัติ + API + Iframe) |
| `gas/IndexIframe.html` | หน้า Iframe บน Google Apps Script ที่ชี้ไปยัง GitHub Pages |

---

## รูปแบบประเภทการเทสที่รองรับ (5 รูปแบบ)

1. **เรียงลำดับ (Ranking 1–10)** — กดแตะเรียงลำดับสินค้าจากชอบมากที่สุดไปน้อยที่สุด (เช่น `3 > 5 > 9 > 4 > 7`)
2. **เปรียบเทียบเป็นคู่ (Pairwise A vs B)** — จับคู่สินค้า (เช่น ตัวที่ 1 กับ 2) เลือก 1 หรือ 2 (สร้างคู่ทั้งหมดอัตโนมัติได้)
3. **ให้คะแนน (Rating 1–5 หรือ 1–10)** — ให้คะแนนสินค้าแต่ละตัวในด้านนั้น
4. **ระดับความพอดี (JAR - Just-About-Right)** — ประเมินว่า `อ่อนไป` / `พอดี` / `เข้มไป` (มาตรฐาน Sensory Test)
5. **เลือกตัวที่ชอบที่สุด (Pick Winner)** — เลือกสินค้าที่โดดเด่นที่สุด 1 ตัว หรือหลายตัว

---

## ขั้นตอนการติดตั้งและใช้งานจริง

### ขั้นที่ 1: นำหน้าเว็บขึ้น GitHub Pages
1. สร้าง Repository ใหม่บน GitHub (เช่น `tea-sensory-test`)
2. อัปโหลดไฟล์ทั้งหมดในโฟลเดอร์นี้ (`index.html`, `dashboard.html`, `app.js`, `dashboard.js`, `api.js`, `config.js`, `styles.css`) ขึ้น Repository
3. ไปที่ **Settings > Pages** → เลือก Branch `main` และโฟลเดอร์ `/ (root)` → กด **Save**
4. จด URL ของ GitHub Pages เช่น `https://YOUR_USERNAME.github.io/tea-sensory-test`

### ขั้นที่ 2: สร้าง Google Sheet และวาง Google Apps Script
1. สร้าง **Google Sheet** ใหม่
2. ไปที่เมนู **ส่วนขยาย (Extensions) > Apps Script**
3. นำโค้ดจาก `gas/Code.gs` ไปวางแทนที่ในไฟล์ `Code.gs`
4. แก้ไขบรรทัดที่ 13 ของ `Code.gs`:
   ```js
   const GITHUB_PAGES_BASE_URL = 'https://YOUR_USERNAME.github.io/tea-sensory-test';
   ```
5. กดปุ่ม `+` สร้างไฟล์ HTML ใหม่ตั้งชื่อว่า **`IndexIframe`** (ระบบจะตั้งเป็น `IndexIframe.html`) แล้ววางโค้ดจาก `gas/IndexIframe.html`
6. กดปุ่ม **Run** ที่ฟังก์ชัน `setupSheets` 1 ครั้ง (อนุญาตสิทธิ์การเข้าถึง Sheet)  
   → ระบบจะสร้าง 3 ชีตให้อัตโนมัติ:
   - `Sessions` — เก็บการตั้งค่ารอบเทสชา
   - `Testers` — รายชื่อผู้เทส (**แอดมินเพิ่ม/แก้ไขรายชื่อในชีตนี้ได้เลย**)
   - `Responses` — ผลการเทสทั้งหมด

### ขั้นที่ 3: Deploy เป็น Web App
1. กดปุ่ม **Deploy > New deployment**
2. เลือก Type: **Web app**
3. ตั้งค่า:
   - **Execute as:** `Me` (บัญชีของคุณ)
   - **Who has access:** `Anyone` (ทุกคนที่มีลิงก์)
4. กด **Deploy** แล้วคัดลอก **Web app URL** (ลงท้ายด้วย `/exec`)
5. *(ทางเลือก)* นำ URL นี้ไปใส่ใน `config.js` ช่อง `GAS_API_URL` เพื่อให้เปิดตรงผ่าน GitHub Pages ได้ด้วย

---

## ลิงก์สำหรับแจกใช้งาน (แยกลิงก์ชัดเจน)

เมื่อ Deploy Apps Script แล้ว จะได้ URL หลักคือ `https://script.google.com/macros/s/xxxxx/exec`

- **ลิงก์สำหรับเจ้าหน้าที่ (หน้าผลเทส + หน้าตั้งค่า):**  
  `https://script.google.com/macros/s/xxxxx/exec`
- **ลิงก์สำหรับผู้บริหาร (Executive Dashboard แยกต่างหาก):**  
  `https://script.google.com/macros/s/xxxxx/exec?page=dashboard`

> หรือจะเปิดตรงผ่าน GitHub Pages ก็ได้เช่นกัน:  
> - หน้าเก็บผล: `https://YOUR_USERNAME.github.io/tea-sensory-test/index.html`  
> - หน้า Dashboard: `https://YOUR_USERNAME.github.io/tea-sensory-test/dashboard.html`

---

## ทดลองใช้งานทันทีบนเครื่อง (Demo Mode)
หากยังไม่ได้เชื่อมต่อ Google Apps Script สามารถเปิดไฟล์ `index.html` และ `dashboard.html` ในเบราว์เซอร์ได้ทันที ระบบจะทำงานใน **โหมดทดลอง (Local)** พร้อมข้อมูลตัวอย่างให้ลองกดใช้งานและดูกราฟ Dashboard ได้เลย
