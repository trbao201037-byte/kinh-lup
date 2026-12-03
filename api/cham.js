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

  try {
    const MODEL = "gemini-3.5-flash"; // đổi nếu Google đổi tên mô hình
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
    if (!r.ok) {
      return res.status(502).json({ loi: data.error?.message || "Lỗi từ Gemini" });
    }

    const text = data.candidates[0].content.parts[0].text
      .replace(/```json|```/g, "")
      .trim();
    res.status(200).json(JSON.parse(text));
  } catch (e) {
    res.status(500).json({ loi: "Không chấm được, thử lại nhé." });
  }
}
