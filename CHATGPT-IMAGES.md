# Làm hình còn thiếu bằng ChatGPT — đợt 2026-12

Rà soát ngày 2026-12-28:

| Khoá | Số từ | Có hình | Thiếu |
|---|---|---|---|
| German 1500 — hình từ | 1.442 | 1.442 | 0 |
| German 1500 — hình định nghĩa | 1.442 | 1.442 | 0 |
| English | 1.340 | 1.340 | 0 |
| **Schritte A1** | 1.413 | 1.040 | **373** |

373 hình thiếu gồm 255 danh từ, 55 động từ, 48 tính từ (trừ đi phần vừa
đưa lên) và 46 từ trừu tượng (*montags, euch, war, zum…*). Phần lớn thuộc
Lektion 8–15.

## Tiêu chuẩn hình (giống các hình đang có trong app)

- Tranh hoạt hình đơn giản, **nền trắng**, màu tươi, nét đậm, kiểu thẻ học từ.
- Phóng đại, vui, dễ nhớ; **một ý duy nhất** thể hiện *nghĩa* của từ.
- **Không có chữ, số, nhãn** trong hình (dấu "?" được phép với từ để hỏi).
- Khổ ngang 3:2. Khi lưu vào app: file PNG, cạnh dài 512 điểm ảnh.

## Mẫu prompt

```
Generate a simple cartoon illustration for the German word "{từ tiếng Đức}"
(meaning: {nghĩa tiếng Anh}). Style requirements: simple cartoon scene on a
clean pure white background, colorful comic style like an educational
vocabulary flashcard, bold clean outlines and flat bright colors, exaggerated
funny and memorable, one clear idea — the image should help a learner
understand and remember the word. Wide landscape format (3:2). ABSOLUTELY NO
TEXT no labels no letters no words no numbers anywhere in the image. Create
the image right away without asking questions. {câu gợi ý cảnh}
```

Câu gợi ý cảnh theo loại từ: danh từ → vẽ đồ vật; động từ → nhân vật đang
làm hành động; tính từ → nhân vật/đồ vật thể hiện tính chất. 49 từ trừu
tượng có cảnh viết riêng trong
[scripts/a11-prompt-hints.json](scripts/a11-prompt-hints.json).

**373 prompt đầy đủ**, chia 11 file (mỗi file 35 hình = một ngày làm):
`C:\Users\ASUS\Documents\Claude\Projects\Image Gen\a11-image-prompts-2026-12\batch-1.txt` … `batch-11.txt`

## Lịch

Mỗi ngày 12:00 trưa, Claude tự chạy (lịch tên "Làm hình Schritte A1 bằng
ChatGPT"): mở ChatGPT trong Chrome → làm tối đa 35 hình → thu nhỏ, đặt tên
đúng → đưa lên app → ghi tiến độ. Khoảng 11 ngày chạy là xong; hết việc thì
lịch tự tắt.

Điều kiện: máy tính bật, app Claude mở, Chrome mở và đã đăng nhập ChatGPT,
tiện ích Claude in Chrome đang kết nối.

## Lệnh (cho Claude)

```
node scripts/a11-chatgpt-round.mjs status
node scripts/a11-chatgpt-round.mjs next --limit=35
node scripts/a11-chatgpt-round.mjs collect <idx> --since=<epoch-ms>
node scripts/upload-a11-images.mjs --round=2026-12 --dry
node scripts/upload-a11-images.mjs --round=2026-12
```

Thêm từ mới vào khoá rồi muốn làm đợt khác:
`node scripts/audit-a11-images.mjs` →
`node scripts/generate-a11-prompts.mjs --round=<tên> --batch-size=35`.
