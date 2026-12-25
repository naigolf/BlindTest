/**
 * การตั้งค่าการเชื่อมต่อ Google Apps Script Web App
 * 
 * วิธีตั้งค่า:
 * นำ URL ที่ได้จากการ Deploy Google Apps Script (ลงท้ายด้วย /exec)
 * มาวางแทนที่ค่าว่างใน GAS_API_URL ด้านล่างนี้
 * 
 * หมายเหตุ:
 * - หากเปิดผ่าน Iframe ของ Apps Script ระบบจะส่ง ?api=... มาให้อัตโนมัติ
 * - หากยังไม่ได้ใส่ URL ระบบจะทำงานใน "โหมดทดลองใช้งาน (Demo Mode)"
 *   โดยเก็บข้อมูลชั่วคราวไว้ในเบราว์เซอร์ (LocalStorage)
 */
window.APP_CONFIG = {
  // ตัวอย่าง: 'https://script.google.com/macros/s/AKfycbxxxxxxxxxxxxxxxxx/exec'
  GAS_API_URL: 'https://script.google.com/macros/s/AKfycby0WVqZzTkrJPRMZw9K6P0QHS5d5_GrkLThqfgWwKQm-P4WYTOgD65kHekcIUfWytslpQ/exec',
  APP_NAME: 'Tea Sensory Lab',
  APP_SUBTITLE: 'ระบบเก็บผลทดสอบชาและวิเคราะห์ข้อมูล'
};
