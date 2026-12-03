export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).end();

  const { doanTrich, chiTietDangSo, baiLam } = req.body || {};
  if (!doanTrich || !chiTietDangSo || !baiLam) {
    return res.status(400).json({ loi: "Thiếu dữ liệu bài làm." });
  }

  const prompt = `Bạn là giáo viên Ngữ văn THPT chấm bài, giọng văn thân thiện, dễ hiểu với học sinh.

Đoạn trích:
${doanTrich}

Các chi tiết đắt giá (đáp án của giáo viên, kèm mục đích đúng): ${JSON.stringify(chiTietDangSo)}

Bài làm của học sinh (3 cụm + mục đích em đã chọn): ${JSON.stringify(baiLam)}

Cách chấm: tối đa 12 điểm, mỗi chi tiết em chọn được tối đa 4 điểm.
- 2 điểm cho mức độ chi tiết: "Đắt giá" = 2, "Có giá trị" = 1, "Chi tiết nền" = 0.
- 2 điểm cho mục đích em chọn: đúng hoàn toàn = 2, hợp lý một phần = 1, sai = 0.
Phần "boLo" là một chi tiết đắt giá trong đáp án mà em KHÔNG chọn (nếu em đã chọn hết các chi tiết đắt giá thì để boLo là {"cum": "", "giaiThich": ""}).
Viết lời giải thích ngắn gọn (1-2 câu mỗi chi tiết), bằng tiếng Việt.

Trả về JSON đúng dạng:
{"diem": số, "chiTiet": [{"cum": "...", "mucDo": "Đắt giá|Có giá trị|Chi tiết nền", "giaiThich": "..."}], "boLo": {"cum": "...", "giaiThich": "..."}}`;

  // Danh sách mô hình thử lần lượt. Nếu cái đầu quá tải thì chuyển sang cái sau.
  // Tên mô hình có thể đổi theo thời gian: kiểm tra trên aistudio.google.com
  const DANH_SACH_MO_HINH = ["gemini-3.1-flash-lite", "gemini-3.5-flash", "gemini-3.6-flash"];

  let loiCuoi = "Không chấm được, thử lại nhé.";

  const CAC_LUOT = [...DANH_SACH_MO_HINH, ...DANH_SACH_MO_HINH];
  for (let lan = 0; lan < CAC_LUOT.length; lan++) {
    const MODEL = CAC_LUOT[lan];
    if (lan === DANH_SACH_MO_HINH.length) {
      await new Promise(r => setTimeout(r, 2000)); // nghỉ 2 giây trước lượt thử thứ hai
    }
    try {
      const r = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": process.env.GEMINI_API_KEY,
          },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: {
              responseMimeType: "application/json",
              temperature: 0.3,
            },
          }),
        }
      );

      const data = await r.json();

      if (r.ok) {
        const text = data.candidates[0].content.parts[0].text
          .replace(/```json|```/g, "")
          .trim();
        return res.status(200).json(JSON.parse(text));
      }

      console.error("Gemini báo lỗi với", MODEL, ":", r.status, JSON.stringify(data));
      loiCuoi = data.error?.message || "Lỗi từ Gemini";

      // Quá tải (503), hết lượt (429), lỗi máy chủ (500) hoặc mô hình không có (404):
      // thử mô hình tiếp theo. Các lỗi khác (ví dụ khóa sai) thì dừng luôn.
      if (![503, 429, 500, 404].includes(r.status)) break;
    } catch (e) {
      console.error("Lỗi trong cham.js với", MODEL, ":", e);
      loiCuoi = "Không chấm được, thử lại nhé.";
    }
  }

  return res.status(502).json({ loi: loiCuoi });
}
