export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return res.status(500).json({ error: "ยังไม่ได้ตั้งค่า GEMINI_API_KEY บน Vercel" });
    }

    const appPin = process.env.APP_ACCESS_PIN;
    const clientPin = req.headers["x-app-pin"];
    if (appPin && clientPin !== appPin) {
      return res.status(401).json({ error: "รหัส PIN สำหรับใช้งาน AI ไม่ถูกต้อง" });
    }

    const { imageBase64, mimeType, categories } = req.body || {};
    if (!imageBase64) {
      return res.status(400).json({ error: "ไม่พบข้อมูลรูปภาพ" });
    }

    const categoryList =
      Array.isArray(categories) && categories.length > 0
        ? categories.join(", ")
        : "อาหาร, เดินทาง, ช้อปปิ้ง, บิล/น้ำไฟ, รายรับ/เงินเดือน, อื่นๆ";

    const prompt = `วิเคราะห์รูปสลิปโอนเงินหรือใบเสร็จนี้ แล้วตอบกลับเป็น JSON เท่านั้น ห้ามมีข้อความอื่นปนเด็ดขาด:
{
  "type": "expense หรือ income (หากผู้รับโอนเป็นชื่อเจ้าของบัญชีหรือมีคำว่ารับเงินให้เป็น income นอกนั้นเป็น expense)",
  "amount": ตัวเลขทศนิยมไม่มีลูกน้ำ เช่น 150.50,
  "date": "YYYY-MM-DD (แปลง พ.ศ. เป็น ค.ศ. เสมอ เช่น 2569 -> 2026 หากไม่พบให้ใช้วันที่ปัจจุบัน)",
  "time": "HH:MM (รูปแบบ 24 ชั่วโมง เช่น 14:30)",
  "merchant": "ชื่อร้านค้า หรือ ชื่อผู้รับโอน/ผู้โอน",
  "category": "เลือก 1 ค่าที่เหมาะสมที่สุดจาก [${categoryList}]",
  "ref_id": "เลขที่อ้างอิงสลิปหรือเลขที่ใบเสร็จ (หากไม่มีให้ใส่ค่าว่าง)"
}`;

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${apiKey}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                { text: prompt },
                {
                  inline_data: {
                    mime_type: mimeType || "image/jpeg",
                    data: imageBase64,
                  },
                },
              ],
            },
          ],
          generationConfig: {
            responseMimeType: "application/json",
            temperature: 0.1,
          },
        }),
      }
    );

    const data = await response.json();
    if (!response.ok) {
      return res.status(500).json({ error: data.error?.message || "Gemini API Error" });
    }

    const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text || "{}";
    const cleanedText = rawText.replace(/```json|```/gi, "").trim();
    const parsed = JSON.parse(cleanedText);

    return res.status(200).json({ result: parsed });
  } catch (error) {
    return res.status(500).json({ error: error.message || "เกิดข้อผิดพลาดในการอ่านสลิป" });
  }
}