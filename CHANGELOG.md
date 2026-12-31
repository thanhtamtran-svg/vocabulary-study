# Changelog

Mọi feature mới và thay đổi quan trọng được ghi lại ở đây.

Format: mới nhất lên trên. Mỗi entry có ngày và mô tả ngắn bằng ngôn
ngữ thân thiện (không phải commit message kỹ thuật).

**Quy tắc:** Claude phải cập nhật file này sau mỗi commit không-tầm-thường
(Tier 1 trong [DEFINITION_OF_DONE.md](DEFINITION_OF_DONE.md)).
Các thay đổi nhỏ kiểu typo, comment, format không cần ghi.

---

## 2026-12-31 — Vòng hoàn thiện cuối trước 14 ngày dùng thật (phát hành 2026-12-31, từ nhánh `final-polish`)

PM duyệt phát hành 2026-12-31. Điểm quay lại an toàn nếu cần: `0989515` (bản trước đó).

Theo bản đánh giá UI/UX vòng cuối (12 nhận xét). Sửa 3 lỗi ưu tiên cao và
1 điểm ở trang Today; các nhận xét còn lại giữ nguyên hoặc hoãn có lý do.

- **Undo không còn để lại ngày học "ảo" (nhận xét 01).** Trước đây, vào đúng
  ngày máy nhận bản cập nhật chuỗi ngày, chỉ cần một câu trả lời là ngày đó
  được tính và Undo không rút lại được (lịch ghi "Study day" với 10/15 điểm).
  Nay ngày cập nhật chỉ được giữ theo luật cũ nếu người học **đã học trước
  khi** bản mới chạy lần đầu; còn lại theo luật điểm như mọi ngày. Máy đã
  nhận bản cập nhật từ trước giữ nguyên cách hiển thị cũ cho đúng một ngày
  đó. Lịch ghi rõ lý do khi một ngày được tính mà chưa đủ 15 điểm (làm hết
  kế hoạch / luật cũ / giữ lại khi đặt lại khoá).
- **Chọn Respond thì nút chính mở đúng Respond (nhận xét 02).** Bộ chọn
  Speak / Listen / Respond nằm trước nút chính. Bài kế tiếp không có câu hỏi
  nào để đáp → nút chính là "Practise N replies" (N là số thật), ghi rõ là
  luyện thêm, không làm xong hay đổi chỗ bài chính; bên dưới có "Switch to
  Speak and start the lesson". Bài đang dở thì ghi rõ bao nhiêu câu sẽ luyện
  kiểu Speak.
- **Câu gợi ý tiếng Anh không còn lẫn tiếng Đức (nhận xét 03).** Sửa 35 câu
  ở nguồn dữ liệu ("I come from Deutschland." → "I come from Germany."),
  thêm dấu chấm bị thiếu. Tên riêng, thành phố Đức, câu tiếng Đức, khoá lưu
  tiến độ và âm thanh giữ nguyên. Có kiểm thử chặn lỗi này quay lại.
- **Đang có bài dở mà có thẻ đến hạn ôn (nhận xét 04–05):** thêm một lối
  "Review N due words first" ngay dưới nút Resume; ôn xong bài dở vẫn ở
  nguyên chỗ cũ. Ô chuỗi ngày vẫn ở trên cùng theo quyết định trước đó của PM.
- Nút kết phiên ghi "Done for today" khi kế hoạch ngày đã xong.
- Việc đánh dấu "làm hết kế hoạch ngày" chuyển về một chỗ dùng chung, để
  Today, màn kết phiên và lịch luôn khớp nhau ngay sau Undo.

Kiểm tra: 462 kiểm thử tự động qua, dựng bản phát hành thành công, bấm thử
trên bản thử riêng (khoá Hören & Sprechen A1 và Schritte A1, rộng 320 và 1024).

---

## 2026-12-30 — Hệ thống chuỗi ngày học và động lực mỗi ngày (ST-01 … ST-18) (phát hành 2026-12-30, từ nhánh `streak-system`)

PM duyệt phát hành 2026-12-30. Điểm quay lại an toàn nếu cần: `11636fb` (bản trước đó).

- **Luật giữ chuỗi ngày mới:** một ngày được tính khi trả lời và tự đánh giá
  5 từ, hoặc 3 câu, hoặc trộn (từ = 3 điểm, câu = 5 điểm, đủ 15 điểm). Ngày
  mà khoá học giao ít hơn thế và người học làm hết thì vẫn được tính. Mở
  app, nghe, xem đáp án, duyệt từ không tính. Một mục chỉ tính một lần mỗi
  ngày cho mỗi kỹ năng.
- **Một chuỗi ngày cho cả Voca** (mọi khoá cộng lại), tách riêng với "Daily
  goal" là kế hoạch của từng khoá. Chuỗi ngày có sẵn từ trước được giữ
  nguyên; ngày cập nhật vẫn tính theo luật cũ.
- **Freeze:** bắt đầu có 1, cứ 7 ngày học thật được thêm 1, tối đa 3. Bỏ lỡ
  một ngày thì tự dùng 1 Freeze và chuỗi giữ nguyên; hết Freeze thì chuỗi
  dừng nhưng kỷ lục, huy hiệu và tổng số ngày học vẫn còn. Ngày nghỉ đã hẹn
  và kỳ nghỉ không tốn Freeze.
- **Quick practice:** một nút trên Today, 5 từ hoặc 3 câu đã học (thẻ đến hạn
  trước, rồi thẻ hay bấm Again/Hard). Thẻ đến hạn là lượt ôn thật; thẻ chưa
  đến hạn là luyện thêm, không đổi ngày ôn; trên thẻ ghi rõ là loại nào. Lưu
  riêng, không đụng bài đang học dở.
- **Ô chuỗi ngày trên Today** nói đúng điều còn thiếu ("2 more words today"),
  số Freeze, dải 7 ngày có ký hiệu riêng cho từng trạng thái; trang Courses
  có chỉ báo nhỏ. **Trang "Your streak"**: lịch tháng, chi tiết từng ngày,
  huy hiệu 1–365 ngày, theo từng ngôn ngữ, tổng kết tháng và năm, lịch sử
  Freeze, giải thích luật.
- **Cuối phiên:** một tin vui gộp (giữ được chuỗi / huy hiệu / Freeze mới),
  chỉ hiện một lần, tắt được chuyển động; một nhận xét cá nhân từ dữ liệu
  thật, tắt được.
- **Chào quay lại** sau khi vắng: nói Freeze đã giữ chuỗi hay chuỗi đã dừng,
  kèm thành quả còn nguyên, không nhấn vào số 0.
- **Nghỉ phép (Take a break)** trong Settings; **tổng kết tuần** trên trang
  Progress; nhắc học nói đúng điều đang chờ, có ba lựa chọn giờ nhanh và gợi
  ý giờ (phải bật mới có).
- **Sao lưu:** tệp sao lưu mang theo sổ chuỗi ngày; tệp cũ vẫn nhập được.
  Xoá một khoá không làm mất những ngày đã học.
- Chưa làm được, cần sửa phần máy chủ: chặn hẳn thông báo khi đang nghỉ hoặc
  đã học xong; nhắc lần hai cuối ngày; đồng bộ kỳ nghỉ giữa các máy.

## 2026-12-30 — Ô chuỗi ngày học lên đầu trang Today, sinh động hơn (phát hành 2026-12-30, từ nhánh `streak-card-first`)

- Ô "days in a row" là thứ đầu tiên trên trang Today, ngay dưới ngày tháng.
- Con số chuỗi ngày to và có màu; biểu tượng ngọn lửa sáng màu cam-vàng và
  lay nhẹ khi đang có chuỗi; các ngày đã học nối với nhau bằng một vạch xanh;
  ô của hôm nay có vòng sáng nhấp nháy nhẹ khi chưa học và viền vàng khi đã
  học.
- Thêm một dòng lời nhắn theo đúng số liệu ("Study today to make it 4.",
  "Today is done. Come back tomorrow to make it 4."). Chưa học ngày nào thì
  ghi "Start your streak today" thay cho "0 days in a row".
- Người bật "giảm chuyển động" trên máy sẽ không thấy hiệu ứng động. Cách
  tính chuỗi ngày không đổi.

## 2026-12-30 — Rà soát vòng 2: lịch ôn đúng lời hứa, Continue một lần bấm, ứng dụng độc lập (phát hành 2026-12-30, từ nhánh `review-round-2`)

Làm theo tài liệu "Review Round 2". Đường lui nếu cần: bản trước vòng này là
`b295744`.

- **Phạm vi:** Voca App là ứng dụng học ngoại ngữ độc lập. Đã gỡ hẳn phần
  liên kết với Unis World (mục trong Settings, công tắc, ô nhập, nút xuất
  tệp, mã và kiểm thử đi kèm). Tệp sao lưu cũ có trường này vẫn nhập được
  toàn bộ dữ liệu học; tệp sao lưu mới không còn chứa nó; dữ liệu đang nằm
  trên máy người học không bị xóa, chỉ không còn được dùng.
- **Sửa lỗi lịch ôn (quan trọng nhất):** luyện thêm (Custom Practice, "luyện
  lại từ khó") trước đây có thể làm đổi ngày ôn trong vài trường hợp: bấm
  Again/Hard lên một từ đã ở tầng Strong kéo lần ôn từ 14 ngày về 7 ngày, bấm
  Easy có thể đẩy lên Mastered. Nay luyện thêm không bao giờ đổi lịch, đúng
  như lời ứng dụng nói.
- **Màn hình tổng kết:** không còn câu "they come back tomorrow" đi kèm câu
  "does not change your review dates". Bài học / ôn tập ghi ngày ôn thật đọc
  từ dữ liệu ("2 words tomorrow · 4 words in 3 days"). Chỉ một từ khó thì
  ghi "That word took some effort. Try it once more?" và nút "Practise it
  again".
- **Continue ở trang Courses:** một lần bấm mở thẳng thẻ đang dở. Khối
  Continue chọn theo bài đang dở có câu trả lời gần nhất, không còn bị "cướp"
  khi chỉ mở xem một khóa khác. Bài dở không mở lại được (nội dung khóa đổi)
  thì Today nói rõ lý do.
- **Số liệu, chữ:** "14 Lektionen + extras" thay cho "16 Lektions"; đơn vị
  học nhỏ gọi thống nhất là "part" (không còn "180 lessons"); "practised"
  thay cho "learned today"; sửa "Stat", "about 8 new a study day", "Practise
  the 1 hard one again", các chỗ dùng nhầm practice/practise.
- **Today:** gọn hơn, không lặp tên bài ba lần; danh sách từ sắp học đóng
  sẵn và giấu nghĩa; khóa Hören & Sprechen có ô chọn Speak / Listen / Respond
  ngay dưới nút chính và không lộ câu trả lời; bài dở ghi số thẻ còn lại và
  thời gian ước lượng.
- **Tự chấm theo kỹ năng:** câu hỏi và bốn mô tả đổi theo việc vừa làm (nhớ
  từ / nghe hiểu / nói / đáp lời). Mỗi câu trả lời ghi lại kỹ năng thật sự đã
  luyện; câu trả lời cũ giữ nguyên là "chưa xác định". Lịch ôn vẫn dùng
  chung một lịch cho mỗi câu.
- **Respond:** nói rõ bài sắp học có bao nhiêu câu có lời hỏi để đáp (cả khóa
  có 46 đoạn hai lượt), thêm nút luyện riêng 10 đoạn hội thoại thật; câu đơn
  hiện là thẻ Speak và được ghi là Speak. Nghĩa của câu hỏi được giấu cho
  đến khi người học muốn xem.
- **Hình trên thẻ:** khung hình gọn hơn; ngay dưới thẻ có mục "Something
  wrong with the picture?" để ẩn hình hoặc đánh dấu cần xem lại (dùng chung
  dữ liệu với Manage pictures).
- **Progress / Settings:** "Learning garden" thành một kiểu xem của mục "By
  Lektion" (List | Garden), không còn là mục lặp lại; Settings chia nhóm theo
  việc cần làm, phần Reset ghi rõ tên khóa.
- **Kiểm thử:** 399 kiểm thử tự động đạt (thêm 20 cái cho vòng này), dựng
  bản chạy thành công, đã bấm thử trên trình duyệt ở bề ngang 320 / 390 /
  768 / 1365 / 1440 và chế độ tối. Ảnh trước / sau:
  `docs/screenshots/2026-12-30-round2/`.

## 2026-12-30 — Làm lại trải nghiệm học: kế hoạch hôm nay, thẻ học, tiến độ (phát hành 2026-12-30, từ nhánh `ux-overhaul-2026-12`)

Thay đổi lớn theo tài liệu rà soát UI/UX. Nằm trên nhánh riêng, chưa đưa
lên web thật. Máy chủ và dữ liệu trên mạng **không đổi**.

**Người học thấy gì khác**

- **Trang chọn khóa mới:** "Choose what you'd like to practice", bốn khóa có
  tên + mục đích rõ, số từ/câu lấy thật từ dữ liệu, trạng thái từng khóa, và
  nút **Continue** một chạm về khóa đang học. Màn hình mật khẩu và màn hình
  bắt đầu khóa có nút **Back to courses**.
- **"Today's plan" thay cho Dashboard cũ:** luôn có đúng một việc nên làm
  (học tiếp buổi dở → ôn → học mới → xong). Người mới thấy "Your first lesson
  is ready", không còn bị báo "chậm 1 buổi" hay "All reviews completed" khi
  chưa học gì. Ngày nghỉ (mặc định Chủ nhật, đổi được) không bị tính là lỡ.
- **Nhịp học tự chọn:** Light 4 / Regular 6 / Intensive 10 mục mới mỗi ngày,
  hoặc giữ kiểu cũ "mỗi ngày một bài". Người đang học giữ nguyên lịch cũ cho
  tới khi tự đổi.
- **Buổi học không mất khi thoát:** thoát giữa chừng / tải lại trang → "Resume
  from card N" hoặc "Start over". Có **Undo last answer**, kể cả thẻ cuối.
- **Thẻ học:** mặt sau hiện nghĩa trước tiên; bốn nút Again / Hard / Good /
  Easy có mô tả và ngày ôn tiếp theo thật; phím Enter/Space lật, 1–4 chấm.
  Khi ôn, hình và nghĩa được giấu, có "Show a hint". Nút nghe tách khỏi nút
  lật. Trình đọc màn hình không còn đọc lộ đáp án.
- **Hören & Sprechen:** ba chế độ Speak / Listen / Respond, có nút Stop.
- **Progress:** "Practised X of Y" (Y = số mục không trùng), giải thích từng
  con số, bấm vào từng mức nhớ để xem từ, danh sách "cần chú ý" có lý do từ
  dữ liệu thật, biểu đồ tuần, khu vườn (tùy chọn), 3 câu hỏi nhìn lại tuần.
- **Browse:** tìm không cần gõ dấu (heissen → heißen), lọc kết hợp, ghi chú,
  đánh dấu yêu thích, xem quá 100 kết quả, luyện riêng nhóm từ đã chọn
  (không làm đổi lịch ôn).
- **Settings:** nhịp học, ngày nghỉ, sao lưu/khôi phục có bản an toàn, quản
  lý hình (ẩn / dùng hình riêng / đánh dấu, chỉ trên máy), đặt lại khóa bằng
  cách gõ RESET.
- **Giao diện:** bộ màu mới (sáng + tối) đạt chuẩn tương phản AA, vùng bấm
  tối thiểu 44px, chạy từ màn hình 320px tới 1440px.
- **Màu sắc (làm lại sau góp ý "xấu hơn bản cũ"):** nền kem ấm như bản cũ,
  khung việc-cần-làm màu xanh navy với nút vàng, mỗi khóa một màu riêng
  (xanh navy / xanh lá / cam / tím), logo UniqueS lớn ở trang chọn khóa, bốn
  nút đánh giá có nền màu, con số ở Progress mỗi ô một màu.
- **Màu thương hiệu UnIqueS:** toàn bộ màu lấy từ bộ nhận diện ("UnIqueS
  Branding.pdf"): nền kem #F5EBDC, thanh trên #2E3033, xanh navy #324A84,
  cam #D67635, vàng #E9B746, xanh xám #7E9470, xanh lục đậm của logo. Chữ nhỏ
  dùng sắc đậm hơn của cùng màu để vẫn dễ đọc. Font chữ giữ nguyên.
- **Sửa lỗi "Could not load explanation" (ĐÃ triển khai lên máy chủ thật
  2026-12-30):** mẫu AI cũ `claude-sonnet-4-5` không còn được phục vụ (dịch vụ
  trả 404). Ba phần máy chủ explain-word, generate-ipa-def, generate-sentences
  chuyển sang `claude-sonnet-5-6`; tên mẫu nằm một chỗ ở
  `supabase/functions/_shared/ai-model.ts`. Khi dịch vụ AI từ chối, máy chủ
  giờ ghi rõ mã lỗi để lần sau chẩn đoán nhanh.

**Dữ liệu**

- Tiến độ cũ đọc được nguyên vẹn; ID từ không đổi; cách tính mức nhớ không đổi.
- Lần đầu mở bản mới, app tự giữ một bản sao trạng thái cũ
  (`<khóa>_pre_v2`) trên máy để quay lại được.
- Tệp sao lưu lên phiên bản 2 (chỉ thêm trường; tệp cũ vẫn nhập được; nhập
  hai lần không nhân đôi).
- Yêu thích, ghi chú, nhìn lại tuần, thời gian học, hình riêng: lưu trên máy
  và trong tệp sao lưu, **chưa** đồng bộ giữa các máy.

**Quay lại bản cũ** (bản chính trước đợt này là `b71e5d8`):
hoàn tác lần gộp đó; bản cũ đọc được dữ liệu mới (nó bỏ qua trường lạ).

## 2026-12-28 — Rà soát hình: chỉ Schritte A1 còn thiếu; lịch làm hình bằng ChatGPT

- **Rà soát:** German 1500 (hình từ + hình định nghĩa) và English đủ 100%.
  Schritte A1 thiếu 404 hình; đã cứu 31 hình làm dở từ đợt tháng 9 (nằm
  trên máy, chưa lên app) → còn thiếu **373**.
- **Bộ prompt cho ChatGPT:** 373 prompt theo đúng tiêu chuẩn hình của app
  (hoạt hình, nền trắng, không chữ, khổ ngang), chia 11 ngày × 35 hình. 49 từ
  trừu tượng (*montags, euch, war, zum…*) — đợt trước phải bỏ — nay có mô tả
  cảnh riêng. Xem [CHATGPT-IMAGES.md](CHATGPT-IMAGES.md).
- **Lịch tự chạy 12h trưa mỗi ngày:** Claude mở ChatGPT trong Chrome, vẽ
  tối đa 35 hình, thu nhỏ + đặt tên đúng, đưa lên app, ghi tiến độ; hết hình
  thiếu thì tự tắt.
- **Sửa lỗi gốc "hình mắc kẹt":** trước đây hễ thêm/chuyển từ trong khoá là
  cả thư mục hình đã làm bị từ chối (tên file tính theo số thứ tự của từ).
  Giờ công cụ đưa hình lên tra theo sổ ghi "file nào vẽ cho từ nào", nên
  hình đã làm không bị bỏ phí nữa.

## 2026-11-09 — Khung ảnh: "Đang tìm ảnh…" khác với "Đang tạo ảnh…"

- Lúc app chỉ đang tìm ảnh đã lưu, khung ảnh từng hiện "Đang tạo ảnh…"
  (hoặc "Generating image..." ở mặt trước), trông như app tự vẽ. Giờ hiện
  **"Đang tìm ảnh…"**; chữ "Đang tạo ảnh…" chỉ hiện sau khi PM bấm
  "✨ Tạo ảnh". Cách làm không đổi: có ảnh thì hiện, chưa có thì hiện nút,
  chỉ vẽ khi bấm (máy chủ cũng không vẽ lại nếu đã có ảnh).

## 2026-11-05 — Chuyển hết cụm từ Schritte A1 sang Hören & Sprechen A1; Schritte A1 chỉ giữ từ gốc

- **Cụm từ:** cả 156 thẻ loại "Expression" còn lại trong Schritte A1 (vd
  *mit dem Bus, Hunger haben, links abbiegen, am Wochenende, danke*) đã
  chuyển sang Hören & Sprechen A1. 12 cụm đã có sẵn bên đó (vd *danke* →
  "Danke.", *es regnet* → "Es regnet.") được ghép vào thẻ cũ; 143 thẻ mới (hai thẻ trùng *von...bis* gộp làm một)
  được xếp vào đúng tình huống (Nach dem Weg fragen, Uhrzeit, Gesundheit…).
  Thay đổi so với quyết định 2026-10-20 (khi đó giữ cụm kiểu *mit dem Bus*
  ở Schritte A1).
- **Từ gốc:** 7 cặp số ít/số nhiều gộp còn thẻ số ít (*Speise, Getränk,
  Nachricht, Hausaufgabe, Schmerz, Haar, Medikament*); thẻ số ít lấy bài
  học sớm hơn của cặp. 3 thẻ đổi sang số ít: *die Nudel, die Süßigkeit,
  der High Heel*. Cố ý giữ số nhiều: *die Leute, Ferien, Nebenkosten,
  Spaghetti* (không có số ít), *die Kleider, Papiere* (khác nghĩa), nhóm
  *-schmerzen* (cách nói tự nhiên).
- **Tiến độ học không mất:** thẻ đã thuộc ở Schritte A1 tự tính là đã thuộc
  ở khoá mới; tiến độ thẻ số nhiều dồn sang thẻ số ít. Có kiểm thử tự động.
- Schritte A1 còn 1.413 thẻ. Trang Browse ẩn nút lọc "Expression" (giờ trống).
- Ảnh/phát âm đã lưu cho 3 thẻ đổi tên sẽ tạo lại khi cần.

## 2026-11-05 — Nút "Tạo ảnh": đổi sang AI vẽ rẻ hơn 4 lần + sửa lỗi

- Đổi mẫu AI vẽ ảnh từ Gemini 2.5 Flash Image (~0,04 USD/ảnh) sang
  **FLUX 3 Image Klein** (~0,009 USD/ảnh). Chọn sau khi vẽ thử 3 từ
  (*die Getränke, schwimmen, müde*) bằng 3 mẫu rẻ: FLUX 3 Klein rõ nghĩa
  nhất và không chèn chữ; FLUX.2 Klein 4B chèn chữ sai chính tả nên loại;
  Recraft V4.1 Flash rẻ hơn chút nhưng ảnh "schwimmen" khó hiểu.
- Thay khoá OpenRouter mới trên máy chủ.
- Sửa lỗi: từ có ä/ö/ü (vd *Getränke*) không lưu được ảnh vào kho vì kho
  từ chối tên file có dấu → ảnh bị nhét vào cơ sở dữ liệu. Giờ tên file
  được đổi sang chữ không dấu.
- Sửa lỗi: nút không gửi thông tin đăng nhập nên bị giới hạn chung 2
  ảnh/phút, bấm lần hai hay báo lỗi. Giờ người đã đăng nhập được 5 ảnh/phút.
- **Chưa kiểm chứng:** chưa tạo lại ảnh qua app sau bản sửa cuối (PM bảo
  không cần tạo thử). Thẻ *die Getränke* đang trống ảnh, bấm "Tạo ảnh" là có.

## 2026-11-03 — Luyện thi: thêm 6 bộ thẻ theo đề mẫu Goethe

- Thêm 4 bộ **Teil 2**: Wochenende, Schule (theo đề Übungssatz 01), Sport
  và Beruf (theo đề Übungssatz 02). Thẻ trong mỗi bộ giữ đúng như đề thật.
- Thêm 2 bộ **Teil 3** với các món đồ lấy từ đề mẫu: vở, bút chì, ghế,
  cặp, radio, đĩa nhạc / dao nĩa, chai, cấm hút thuốc, lịch hẹn, bản đồ,
  đồng hồ báo thức.
- Tổng cộng A1 giờ có 12 bộ Teil 2 và 5 bộ Teil 3 để bốc ngẫu nhiên.

## 2026-11-03 — Luyện thi: chỉ bốc ngẫu nhiên, chia theo cấp độ

- Bỏ các nút chọn chủ đề (Freizeit, Familie…). Giống lúc thi, người học
  không tự chọn chủ đề: ô luyện thi giờ chỉ có **cấp độ** (hiện có A1) và
  hai nút **🎲 Teil 2** / **🎲 Teil 3**. Mỗi lần bấm, app bốc ngẫu nhiên
  một bộ 6 thẻ của cấp độ đó.
- Mỗi bộ thẻ có ghi cấp độ, nên sau này thêm A2 chỉ cần thêm thẻ: một
  hàng "A2" sẽ tự hiện ra.
- AI tutor bắt buộc A và B nói xen kẽ; lời giải sai thứ tự không được lưu
  và tự tạo lại.

## 2026-11-03 — Thẻ thi to hơn; AI tutor xếp theo từng đoạn hội thoại

- Thẻ luyện thi giống đề Goethe (nền trắng, viền đen, "Thema: …", đề bài
  tiếng Đức) và giờ **to hơn**: rộng ~550px, chữ 68px trên máy tính; trên
  điện thoại tự co vừa màn hình.
- AI tutor không còn tách "cách hỏi" và "cách trả lời" thành hai danh
  sách. Giờ là **6 đoạn hội thoại nhỏ**, mỗi đoạn một khối: A hỏi, B trả
  lời, vài đoạn có thêm câu hỏi tiếp và câu đáp. Teil 3 tương tự: lời nhờ
  đi cùng câu đáp (3 đồng ý, 3 từ chối lịch sự).
- Câu lệnh cho AI yêu cầu thêm: câu tiếng Đức phải đúng và tự nhiên như
  người bản xứ (lần trước có câu sai kiểu *Sehen Sie gern Fernsehen…*).
  Lời giải dạng cũ không hiện nữa; lời giải mới được tạo khi bấm nút.

## 2026-11-03 — AI tutor của thẻ luyện thi: nhiều cách hỏi và trả lời

- Trên thẻ luyện thi Goethe, nút AI giờ là **"AI tutor: more ways to ask
  and answer"**, với lời giải riêng (không còn dùng lời giải mẫu câu):
  - **Teil 2:** 6 cách hỏi khác nhau (đều dùng từ trên thẻ, trộn câu hỏi
    W- và câu Ja/Nein, có cả dạng Sie), 6 cách trả lời (ngắn, dài có lý
    do, "Nein, …", có thời gian, "gern/lieber"), 2 câu hỏi lại để nói
    tiếp, và lỗi cần tránh.
  - **Teil 3:** 6 cách nhờ (Können Sie…?, Kannst du…?, câu mệnh lệnh có
    bitte, Ich möchte…, Darf ich…?, Haben Sie…?) và 6 cách đáp (3 đồng ý,
    3 từ chối lịch sự), kèm lỗi cần tránh.
- Mỗi câu tiếng Đức có nút nghe. Lời giải được lưu dùng chung, lưu riêng
  với lời giải mẫu câu; máy chủ chỉ nhận một trong vài loại cố định, nên
  không ai chèn được nội dung lạ vào lời giải dùng chung.

## 2026-11-03 — Luyện thi nói Goethe A1: Teil 2 và Teil 3

- PM sẽ thi **Goethe A1** (không phải ÖSD) và muốn luyện giống phần thi
  nói. Thêm **66 thẻ thi** vào khoá Hören & Sprechen A1:
  - **Teil 2 (hỏi và trả lời theo chủ đề):** 8 chủ đề × 6 thẻ: Freizeit,
    Essen und Trinken, Familie, Wohnen, Einkaufen, Arbeit, Reisen, Stadt
    und Verkehr. Mặt trước giống thẻ thi thật: "Thema: Freizeit" kèm một
    từ (Wochenende…). Người học đặt câu hỏi có từ đó, rồi tự trả lời.
  - **Teil 3 (nhờ vả và đáp lại):** 3 nhóm × 6 thẻ hình (Am Tisch, Im Kurs
    und im Büro, Bitten im Alltag). Mặt trước là hình (🍞 das Brot…).
- Lật thẻ để xem một câu hỏi/câu nhờ mẫu và câu đáp mẫu, có nút nghe,
  kèm mẹo thi (Teil 2: câu hỏi phải dùng đúng từ trên thẻ; Teil 3: phải
  nói thành câu nhờ, không chỉ nói mỗi từ).
- **Bài luyện riêng** (PM yêu cầu tách khỏi lộ trình học cùng ngày): trên
  trang chính của khoá có ô **"🎓 Goethe A1 Sprechen — exam practice"**.
  Bấm một chủ đề, hoặc bấm **🎲 Random** để bốc ngẫu nhiên như lúc thi,
  là được 6 thẻ xáo trộn, mỗi thẻ bấm "Next card".
- Thẻ thi **không** nằm trong các nhóm học hằng ngày, lịch ôn, bài tập
  hay số mẫu câu đã học (vẫn 73 nhóm như trước). Luyện xong vẫn được tính
  là một ngày học cho chuỗi ngày học.
- Câu mẫu do Claude soạn ở trình độ A1, dựa theo cách thi Goethe A1 mô
  tả công khai; chưa đối chiếu với đề thật.

## 2026-11-03 — Phân tích mẫu câu: bấm vào động từ để ôn lại

- Trong phần **Pattern breakdown** của AI Tutor, mỗi động từ (kể cả dạng
  đã chia như *ist*, *kommt*, *lebt*) giờ là một link gạch chân chấm.
- Bấm vào mở **thẻ từ của động từ gốc** (*sein*, *kommen*, *leben*) ở
  tab mới; nếu đang dùng app cài trên máy/điện thoại thì mở ra trình duyệt.
- Ưu tiên thẻ trong khoá A1.1 (mở không cần mật khẩu), không có thì lấy
  từ khoá A1 đầy đủ. Thẻ tra cứu giờ mở được cả khi khoá đó chưa bấm
  "Start" lần nào. "bitte" không bị nhận nhầm thành động từ.

## 2026-10-21 — Thẻ mẫu câu trên máy tính: chữ to hơn, thẻ gọn hơn, không phải cuộn để chấm

- PM thấy chữ nhỏ trên máy tính. Thực tế thẻ cao cố định 500px mà chữ
  chỉ 22px, nút chấm "Nhớ đến đâu?" bị đẩy xuống dưới mép màn hình.
- Thẻ mẫu câu giờ **cao vừa với nội dung** (khoảng 300–340px, tự giãn
  khi gặp hội thoại dài), nên nút chấm và ghi chú nằm ngay dưới thẻ.
- **Chữ to theo màn hình:** câu Đức/câu gợi ý 22px trên điện thoại →
  28px máy tính bảng → 36px máy tính → 40px màn lớn; nghĩa 14 → 22px.
- Mặt sau xếp lại: câu Đức → nghĩa → hàng nút nghe (trước đây hàng nút
  chen giữa câu và nghĩa). Nút loa có chữ "Play", nút cao hơn cho dễ bấm.
  "8 word streak" → "8 in a row" ở khoá mẫu câu. Thẻ từ vựng không đổi.

## 2026-10-21 — Rà lại 515 mẫu câu: sửa câu không tự nhiên, gộp trùng

- PM phát hiện *Was sprechen Sie?* (nghĩa đời thường là "Ông/bà đang nói
  gì?") → rà toàn bộ bộ mẫu câu theo tiêu chí: tự nhiên trong văn nói,
  không gây hiểu nhầm, không trùng, nghĩa tiếng Anh khớp. Kết quả: 502
  mẫu câu.
- **Sửa câu (10):** *Was sprechen Sie?/Was sprichst du?* gộp vào *Welche
  Sprachen …*; *Buchstabieren Sie, bitte.* → *Können Sie das bitte
  buchstabieren?*; *Ich freue mich.* → *Ich freue mich schon darauf.*;
  câu hỏi Oliven giờ trả lời đúng Oliven; *bei dem Hotel* → *beim Hotel*;
  *1 Kilo* → *ein Kilo*; *Oh, wie dumm!* → *Oh, wie blöd!*; *Ist hier
  auch…* → *Gibt es hier auch…*; *Wenden Sie!* → *Bitte wenden.* (câu
  máy chỉ đường, chuyển sang nhóm chỉ-nghe cùng với *Heute im Angebot*);
  bỏ *Fahren Sie zurück!*.
- **Gộp thẻ gần trùng (11):** *Stimmt./Ja, stimmt.* vào *Das stimmt.*,
  *Ich weiß nicht.* vào *Ich weiß es nicht.*, *Das tut mir leid.* vào *Tut
  mir leid.*… — cách nói cũ vẫn được chấp nhận khi làm bài tập.
- **Sửa nghĩa tiếng Anh (5)** và **thêm lưu ý sắc thái (4):** *Wer sind
  Sie?* (nghe như chất vấn), *Na und?* (hơi hỗn), *Nein, falsch.* (cụt).
- **Tiến độ không mất:** câu đã học bị đổi chữ/gộp thì tiến độ chuyển
  sang câu mới, trên mọi máy (kể cả bản trên mây do app cũ ghi). Thẻ mẫu
  câu *Was kostet das?* chuyển từ "Hỏi đường" sang "Mua thực phẩm".

## 2026-10-20 — Đóng nốt lỗ hổng cùng loại ở phần giải thích AI

- Ô "loại từ" (Noun, Verb…) do trình duyệt gửi lên từng được đưa nguyên
  văn vào câu lệnh cho AI, rồi lời giải thích được lưu cho mọi người
  học. Giờ máy chủ chỉ nhận đúng các loại từ có sẵn trong khoá học; chữ
  lạ bị bỏ. Đã thử thật: gửi lệnh độc trong ô này → AI làm lơ. Bạn
  không thấy gì khác trên app.

## 2026-10-20 — Đóng một lỗ hổng: bản dịch tiếng Việt do AI viết

- Máy chủ từng có một "cửa phụ" dịch tiếng Việt cho khoá tiếng Anh, nhận
  luôn đoạn chữ do trình duyệt gửi lên rồi lưu bản dịch cho **mọi người
  học** dùng chung. Người cố ý có thể gửi chữ xấu và làm hỏng bản dịch.
- App đã thôi hiện bản dịch tiếng Việt từ tháng 4/2026, nên cửa này được
  **đóng hẳn**: máy chủ từ chối mọi yêu cầu dịch tiếng Việt. Các bản
  dịch cũ vẫn nằm yên, không ai sửa được.
- Bạn không thấy gì khác trên app. Đã đưa lên máy chủ và thử thật:
  yêu cầu dịch tiếng Việt kèm chữ độc bị từ chối, bản dịch cũ còn
  nguyên; giải thích tiếng Đức, tiếng Anh và AI tutor mẫu câu vẫn chạy.

---

## 2026-10-20 — Thẻ mới "Hören & Sprechen A1": học mẫu câu nói theo tình huống

- Trang chủ có thẻ thứ tư **Hören & Sprechen A1** (mở tự do, không cần
  mật khẩu, như Schritte A1): **515 mẫu câu** chia 22 tình huống (tự
  giới thiệu, mua sắm, quán ăn, hẹn giờ, bác sĩ, tàu xe…), học theo lượt
  6–8 câu, ôn theo lịch như các bộ khác.
- Nguồn: tài liệu *Hören & Sprechen A1 – Sentence Patterns* (111 track
  âm thanh của sách; số track ghi trên thẻ) + **toàn bộ câu và câu cảm
  thán chuyển từ Schritte A1** (344 mục, ví dụ *Wie heißen Sie?*,
  *Aha!*, *Guten Tag*). Câu trùng giữa hai nguồn được gộp làm một. Cụm từ
  (*mit dem Bus*, *Hunger haben*) vẫn ở lại Schritte A1.
- **Tiến độ không mất:** câu nào bạn đã học bên Schritte A1 thì hiện là
  "đã học" ở thẻ mới (trên mọi máy, kể cả máy chỉ có tiến độ trên mây).
  Vì các câu đã rời đi nên số từ của Schritte A1 giảm xuống — bình thường.
- Cách học (dựa trên Pimsleur, Glossika, nghiên cứu "nói to thì nhớ
  lâu"): mặt trước là tình huống tiếng Anh → bạn **tự nói tiếng Đức**,
  bấm 🔊 *Check by ear* để nghe so sánh (thẻ không lật), rồi lật xem chữ.
  Mặt sau: câu Đức (phần thay được tô vàng), nút 🐢 đọc chậm và 🔁 nghe
  ×3 để đọc theo, gợi ý thay từ, ghi chú ngữ pháp, cách nói đời thường,
  nút **AI tutor** (lưu lại như phần từ vựng).
- Cài đặt → *Card direction*: đổi sang chiều nghe (Đức → Anh) khi muốn
  luyện nghe.
- Bài tập riêng cho mẫu câu, khó dần theo mức nhớ: chọn câu / nghe chọn
  nghĩa → điền chỗ trống, **xếp lại trật tự từ** → đổi du↔Sie, trả lời
  hội thoại, thay từ, nói cả câu → tự viết câu theo tình huống (AI chấm).
  Gõ ae/oe/ue/ss thay ä/ö/ü/ß, thiếu dấu câu vẫn tính đúng; cách nói
  khác cũng đúng (*Wie spät ist es?* = *Wie viel Uhr ist es?*).
- Bảng điều khiển nhắc nhẹ "ôn trước, học mới sau" (không khoá).

## 2026-10-20 — Sửa "Could not load explanation" cho thẻ có dấu "…" + chữ "Tạo ảnh"

- PM gặp "Could not load explanation" ở thẻ *Ich nehme …*. Chẩn đoán
  lần đầu SAI (tưởng dịch vụ AI trục trặc — vì thử bằng "..." ba dấu
  chấm thì chạy). Nguyên nhân thật: thẻ dùng ký tự "…" (một ký tự), bộ
  lọc đầu vào trên máy chủ không cho phép → từ chối ngay. Ảnh hưởng 12
  mẫu câu A1 (*Ich nehme …*, *… tut weh*, *von … bis …*…) và 10 cụm
  tiếng Anh có dấu "=" — ở cả phần giải thích, tạo câu luyện tập và tạo
  ảnh. Giờ ba phần dùng chung một bộ lọc, có bài kiểm tra tự động chạy
  **mọi từ trong cả 3 khoá** qua bộ lọc → từ mới thêm sau này mà bị chặn
  sẽ bị phát hiện ngay khi kiểm tra. Đã thử thật trên web: *Ich nehme …*
  ra giải thích; nội dung rác vẫn bị chặn.
- Giữ thêm: máy chủ tự thử lại một lần (sau 1,5 giây) khi dịch vụ AI
  báo bận/lỗi.
- Nút tạo ảnh trên thẻ hiện ký tự lạ thay vì "✨ Tạo ảnh" (và "Đang tạo
  ảnh…" lúc chờ). Đã sửa; quét toàn bộ giao diện không còn chỗ tương tự.

## 2026-10-17 — Mặt sau thẻ: câu ví dụ + từ đồng nghĩa/trái nghĩa

PM thấy dòng định nghĩa tiếng Đức ("Eine Person, die Sachen in einem
Geschäft an Kunden gibt.") khó hơn chính từ cần học, trình A1 đọc không
hiểu. Giờ mặt sau thẻ (khoá German và Schritte A1) hiện:

- **Một câu ví dụ A1 ngắn** (có nút 🔊), nút **Translate** để xem bản
  dịch tiếng Anh. Bản dịch ẩn sẵn để bạn tự thử hiểu trước.
- **≈ Similar / ↔ Opposite**: từ đồng nghĩa / trái nghĩa, **chỉ hiện từ
  có trong danh sách từ của khoá** (cùng trình độ), kèm nghĩa; từ đã
  học có dấu ✓. Không có thì không hiện.

Mỗi từ chỉ gọi AI một lần (lần đầu mở thẻ), rồi lưu vĩnh viễn; dùng lại
câu ví dụ đã có của phần bài tập. Thẻ trên điện thoại cao hơn một chút
để vừa nội dung. Đã thử trên điện thoại, máy tính bảng, máy tính.

## 2026-10-16 — Bài tập kiểu mới: ít lặp hơn, có tự đặt câu

PM thấy bài tập lặp từ tới phát chán. Nguyên nhân: mỗi buổi chỉ 6 từ,
mỗi từ hỏi 3 lần liền; từ từng sai một thời gian bị coi là "yếu" mãi;
và các lựa chọn sai lúc nào cũng là mấy từ đầu danh sách. Thiết kế lại
theo nghiên cứu về ôn tập (PM đã duyệt):

- Mỗi buổi **10 từ**, mỗi từ **1 câu** theo độ khó hợp với nó: từ mới
  → chọn nghĩa, từ khá → tự gõ từ tiếng Đức, từ vững → điền vào câu.
- **Đúng ngay → xong cho hôm nay.** Sai → từ đó quay lại sau 3–5 câu
  (tối đa 2 lần hỏi lại), có dòng báo "This word will come back".
- Yếu/mạnh tính theo **5 lần trả lời gần nhất**.
- Lựa chọn sai **bốc ngẫu nhiên trong cùng bài/chủ đề**, đổi mỗi lần.
- **Bỏ dạng gõ nghĩa tiếng Anh.**
- **Mới: tự đặt câu** với 2 từ mới nhất của buổi. AI chấm câu bạn viết,
  đưa ra câu đã sửa và giải thích lỗi (ví dụ "Das Unfall" → "Der Unfall").

Áp dụng cho cả 3 khoá. Đã thử: hỏi lại sau 3–5 câu, giới hạn số lần, AI
chấm câu đúng/sai (trên máy chủ thật).

## 2026-10-16 — Link ôn lại từ ngay trong bài tập

PM muốn: trong bài tập, mỗi từ có một đường link mở tab mới tới đúng từ
đó để ôn lại. Giờ sau khi bấm "Check Answer", dưới câu trả lời có dòng
"📖 Review "<từ>" ↗" — bấm vào mở tab mới hiện thẻ của từ đó (lật được,
nghe phát âm, xem giải thích AI). Màn hình kết quả cuối bài cũng có
link ở từng từ. Link chỉ hiện **sau** khi trả lời để không lộ đáp án.
Tab mở ra chỉ để xem, không có nút chấm mức nhớ, nên không làm lệch
tiến độ của tab bài tập. Áp dụng cho cả 3 khoá (German, Schritte A1,
English). Đã thử trên máy.

## 2026-10-15 — Bấm Enter để chấm đáp án trắc nghiệm

PM báo: chọn đáp án rồi bấm Enter thì không có gì xảy ra. Nguyên nhân:
bấm chuột vào một đáp án làm nó "được chọn" bên trong trình duyệt, nên
Enter chỉ chọn lại đáp án đó thay vì chấm. Giờ Enter khi đang đứng ở
một đáp án sẽ chấm luôn; Enter lần nữa sang câu sau. Áp dụng cho mọi
dạng trắc nghiệm, cả khoá tiếng Đức và tiếng Anh. Đã thử trên máy.

## 2026-10-13 — Máy chủ gộp tiến độ thay vì ghi đè (B-028)

PM báo: học hôm thứ Hai 12/10 nhưng streak không ghi nhận. Kiểm tra máy
chủ: dữ liệu A1.1 chỉ có tới thứ Sáu 9/10, và bị một thiết bị gửi bản
cũ lên lúc 13:26 hôm nay. Nguyên nhân: mỗi lần gửi, máy chủ **ghi đè
toàn bộ** — một tab mở từ lâu chưa tải lại có thể xoá mất buổi học trên
thiết bị khác.

Giờ máy chủ **gộp** bản gửi lên với bản đang có: ngày học, từ đã thuộc,
lượt ôn, bài tập chỉ có thể tăng, không bao giờ mất. Ngày bắt đầu vẫn
giữ ngày sớm hơn (như B-017). Có 7 bài kiểm tra tự động; đã thử thật
trên máy chủ bằng tài khoản thử nghiệm (gửi bản cũ sau bản mới → cả hai
còn nguyên), khoá đăng nhập cho khoá German vẫn chặn đúng (401).

Lưu ý: buổi 12/10 đã mất khỏi máy chủ trước khi sửa — chỉ lấy lại được
nếu thiết bị đã học hôm đó còn giữ dữ liệu (mở app trên thiết bị đó là
tự gộp lên). Nút "Reset All Progress" vốn đã không xoá được bản trên
máy chủ (từ trước tới giờ), sửa lần này không làm khác đi.

## 2026-10-06 — Thêm 83 từ & mẫu câu nhà hàng, giờ giấc, khám bệnh

PM đưa bảng tổng hợp 9 chủ đề (ga tàu, nhà hàng, gọi món, thanh toán,
thời gian rảnh, giờ giấc, cơ thể, sức khoẻ, nhà ở). 226 mục; **142 đã
có sẵn**; **83 mục mới**; bỏ 1 mục gần trùng (*Das macht … Euro.* — app
đã có *Das macht... Euro.*, chỉ khác dấu ba chấm).

Phân bổ: Lektion 3 (món ăn + 16 mẫu câu gọi món / trả tiền như *Was
darf ich Ihnen bringen?*, *Stimmt so.*) 33 · Lektion 10 (cơ thể + mẫu
câu khám bệnh *… tut weh*, *Was ist los?*, *Du solltest …*) 24 ·
Lektion 5 (giờ giấc, *einen Termin vereinbaren*) 11 · Lektion 6 (hoạt
động rảnh rỗi) 9 · Lektion 4 và 11 mỗi bài 3.

Tổng A1: 1837 → 1920, không trùng, không thẻ thiếu nghĩa.

## 2026-10-05 — Thêm 48 từ nhà ở / nội thất + sửa nghĩa `ausziehen`

PM đưa bảng tổng hợp 8 mục (nội thất, tính từ cặp đối lập, màu, tìm
nhà, động từ, danh từ bài tập, giới từ, mẫu câu). 169 mục; **121 đã có
sẵn**; **48 mục mới**. Lektion 4 Meine Wohnung nhận 25 (tính từ
*niedrig, sauber, gemütlich, praktisch…*; từ tìm nhà *Nebenkosten,
Kaution, Vermieter, Mitbewohner, einziehen…*; 4 mẫu câu xem nhà).
Lektion 11 nhận 11 (*mit dem Bus / Zug / Fahrrad…*, *zu Fuß gehen*,
dạng rút gọn *zum, zur, vom*). Còn lại rải theo chủ đề.

"warm ↔ kalt (Miete)" thêm thành hai từ chuẩn *die Warmmiete* / *die
Kaltmiete*, không ghép vào thẻ *warm/kalt* (đang mang nghĩa nhiệt độ).

**Làm giàu thẻ cũ:** `ausziehen` "to take off (clothes)" → "to take
off (clothes); to move out (separable)" — đi cặp với *einziehen /
umziehen* vừa thêm.

Lektion 4: 163 → 188 · Lektion 11: 133 → 144. Tổng A1: 1789 → 1837,
không trùng.

## 2026-09-21 — Thêm 33 từ lễ hội (Feste.docx)

PM đưa file Word *Feste* (Lễ hội): 51 mục, 18 đã có sẵn, **33 mục
mới**. 32 vào Lektion 14: Feste — ngày lễ (*Silvester, Weihnachten,
Ostern, Advent, Oktoberfest, Valentinstag, Muttertag…* và ba ngày lễ
Việt Nam gọi bằng tiếng Đức: *Kindertag, Frauentag, Lehrertag*), đồ
vật lễ (*Kerze, Weihnachtsbaum, Adventskranz, Feuerwerk, Sekt, Torte*),
động từ *dekorieren, anstoßen*, và 4 mẫu câu hỏi ngày tháng / chúc
mừng. *ein besonderes Ereignis* → Lektion 15 (A2) theo quy tắc từ trên
trình độ. Lektion 14: 69 → 101 từ. Tổng A1: 1756 → 1789, không trùng.

## 2026-09-21 — Chọn một Lektion để tập trung học (B-026)

**Trước:** app đi thẳng một đường từ Lektion 1 → 15; lớp đang học bài
11 thì vẫn phải cày hết 1→10 mới tới.
**Sau:** trên ô "New Words" ở trang chính có chỗ chọn *Focus on a
Lektion…*. Chọn một lần, app ghim bài đó: mỗi ngày đưa nhóm 8 từ chưa
xong **kế tiếp của bài đó**, hiện rõ *📌 Focus: Lektion 11 · 5/17
batches done*, kèm nút *Back to normal order*. Học hết bài → app tự
báo một dòng và quay về thứ tự sách.

Ba cách đã cân nhắc (nhảy một lần · tập trung một bài · mục lục tự
chọn); PM chọn **tập trung một bài** vì khớp cách học theo lớp và giữ
kỷ luật "xong nhóm này rồi mới nhóm khác".

**Không đổi gì ở chỗ khác:** lịch ôn từng từ và chỉ số "đi trước /
chậm tiến độ" tính như cũ — học nhảy bài không bị phạt. Danh sách
chọn bỏ qua "Anweisungen im Kurs" vì 33 câu lệnh đó vốn được rải kèm
vào 33 nhóm đầu, không có nhóm riêng.

**Cắt có chủ đích (v1):** lựa chọn Lektion **nhớ theo từng máy**,
không đồng bộ PC ↔ điện thoại. Đưa vào gói đồng bộ sẽ đụng phần
merge/edge function (Tier 3, lịch sử sự cố 29/05). Tiến độ từ vẫn đồng
bộ nên bên điện thoại chỉ cần chọn lại bài một lần là ra đúng nhóm kế
tiếp. Nếu thấy phiền → mở B-027.

Kỹ thuật: logic chọn nhóm theo Lektion là hàm thuần
`lektionProgress()` trong `lib/streak.ts`, có 3 test mới (42/42 đạt).
Giao diện chỉ dùng token màu sẵn có; đã kiểm tra cỡ điện thoại không
tràn ngang.

## 2026-09-21 — Thêm 95 từ quần áo/so sánh + dạy dạng so sánh trên thẻ cũ

PM đưa bản tổng hợp 11 mục từ vựng (tính từ so sánh, quần áo, màu sắc,
bài đọc Weltrekord, Präteritum). 160 mục; 65 đã có sẵn; **95 mục mới**.

Phân bổ: Lektion 13 (quần áo, màu, so sánh, Weltrekord) 82 · Lektion 14
(Präteritum *war/hatte* + trạng ngữ quá khứ) 10 · *die Leute*, *die
Ferien* 2 · *edel* → Lektion 15 (từ văn chương, trên A1).

**Làm giàu 25 thẻ tính từ đã có, không tạo thẻ mới.** Bảng của PM dạy
so sánh có biến âm (*alt → älter*), nhưng những tính từ đó đã nằm sẵn
trong app với nghĩa trơn, nên học xong vẫn không biết dạng biến đổi.
Nay mặt sau thẻ ghi luôn: `alt` → "old (älter, am ältesten)". Áp dụng
cho 25 từ gồm cả nhóm biến âm (*groß, jung, kalt, kurz, lang, gesund,
krank, warm*) và nhóm bất quy tắc (*gut, gern, hoch, teuer, dunkel*).

**Sửa một lỗi trong cách lọc trùng.** Bước lọc cũ cắt mạo từ trước khi
so sánh, nên `arm` (nghèo) bị coi là trùng với `der Arm` (cánh tay) và
bị bỏ. Đổi sang so khớp chính xác — app vốn đã có những cặp hợp lệ như
*morgen*/*der Morgen* và *fernsehen*/*das Fernsehen*. Quy tắc mới ghi
vào `.claude/vocab-routine.md`. Nhờ sửa mà `arm`, `intelligent`,
`viel`, `fix` được thêm đúng.

Thuật ngữ ngữ pháp (mục XI: *der Komparativ, der Umlaut, das
Präteritum*…) vẫn bỏ như quy tắc đã chốt.

Tổng từ A1: 1661 → 1756. Không có từ trùng.

## 2026-09-05 — Thêm 153 từ chỉ đường & khám bệnh + mở bài A2 mới

PM đưa 4 nguồn: tài liệu tự soạn về *Weg beschreiben* (chỉ đường), và
3 file Word — *Orte in der Stadt Wortschatz*, *Gesundheit und
Krankheit*, *Beim Arzt* (hội thoại mẫu). Tổng 178 mục; 25 đã có sẵn
trong app; **153 mục mới**.

**Mở Lektion 15: A2 — Über A1 hinaus.** Trong đợt này có một nhóm từ
rõ ràng vượt trình độ A1 (từ bệnh lý B1–B2 như *Krebs, Diabetes,
Tuberkulose, Fettleber*; cấu trúc A2 *beim + động từ danh hoá*). Trước
đây những từ như vậy bị bỏ hẳn. PM chốt hướng mới: **giữ lại nhưng để
riêng một bài**, để chúng không chiếm chỗ của từ vựng A1 cần cho kỳ thi
mà vẫn học được khi muốn. *die Armut* — bị bỏ ở đợt 17/08 vì lý do
này — nay được đưa vào bài 15.

Phân bổ 153 từ: Lektion 11 (chỉ đường, địa điểm trong phố) 74 · Lektion
10 (bệnh, triệu chứng, khám bệnh) 34 · Lektion 6 (giải trí, thể thao) 9
· Lektion 8 (công việc) 7 · Lektion 3 (mua sắm) 4 · **Lektion 15 (A2)
22** · các bài khác 3.

Trong đó có **23 mẫu câu hoàn chỉnh** cho phần thi Nói — 10 câu hỏi và
chỉ đường (*Entschuldigung, wie komme ich zum Bahnhof?*, *Es sind
ungefähr zehn Minuten zu Fuß.*) và 13 câu khám bệnh (*Was fehlt
Ihnen?*, *Seit wann haben Sie Schmerzen?*, *Ich möchte gern einen
Termin machen.*).

Thuật ngữ ngữ pháp vẫn bị bỏ như cũ — đó là thứ để tra cứu, khác với
"vượt trình độ", nên không đưa vào bài 15.

Tổng từ A1: 1508 → 1661. Không có từ trùng.

## 2026-08-18 — Dọn 19 từ bị trùng lặp trong danh sách A1

Phát hiện khi rà soát đợt thêm từ hôm trước: 19 từ nằm hai lần trong
danh sách, nghĩa là PM gặp cùng một thẻ hai lần khi học. Nguyên nhân:
một đợt thêm từ về sau (khối "Additional food & shopping vocabulary" ở
Lektion 3) đã dán lại các từ đã có sẵn phía trên — *das Brot, der
Apfel, die Flasche, das Fleisch, die Tomate*…

**Quy tắc dọn:** giữ bản xuất hiện trước, xóa bản về sau. Với 5 từ nằm
ở hai bài khác nhau, giữ bản ở bài học trước (nơi PM gặp từ đó đầu
tiên): *Tut mir leid.* → Lektion 1; *die Verkäuferin* → Lektion 3;
*Sag mal, ...* và *doch* → Lektion 4; *Hast du Zeit?* → Lektion 5.

*die Verkäuferin* có hai nghĩa hơi khác nhau ở hai chỗ nên gộp lại
thành "saleswoman, shop assistant (f.)", không mất thông tin nào.

**Tiến độ học của PM không bị ảnh hưởng** — app lưu tiến độ theo tên
từ, không theo vị trí trong danh sách.

Tổng từ A1: 1527 → 1508. Không còn từ trùng nào.

## 2026-08-17 — Thêm 65 từ A1 từ tài liệu Kasus & Präpositionen

PM đưa tài liệu tự soạn *Wortschatz — Kasus · Präpositionen ·
Personalpronomen* (264 mục). Đối chiếu với app: **172 mục đã có sẵn**,
còn **92 mục mới**.

Trong 92 mục mới, bỏ **27 mục** không hợp kiểu học thẻ ghi nhớ:

- 22 thuật ngữ ngữ pháp (*der Nominativ, das Subjekt, maskulin,
  trennbares Verb*…) — đây là thứ để tra cứu, không phải để học thuộc.
- 2 câu lệnh lớp học (*Übersetzen Sie, Bestimmen Sie*).
- *die Armut* (sự nghèo đói) — trên trình độ A1, lọt vào từ một câu ví dụ.
- 2 mục trùng chỉ khác chữ hoa (*Sie, Ihnen* so với *sie, ihr*) — nếu
  thêm sẽ sinh hai thẻ trông y hệt nhau.

**65 từ còn lại rải theo đúng chủ đề từng Lektion**, không dồn một chỗ:
đại từ tân ngữ (*mich, mir, dir, ihm*…) vào Lektion 2 nơi đã có
*er/sie/wir*; giới từ vào bài chúng xuất hiện tự nhiên (*für, ohne,
gegen* → Einkaufen; *von, zu* → Mein Tag; *durch* → In der Stadt);
đồ dùng học tập → Kinder und Schule; *schenken, der Blumenstrauß* →
Feste. Cách này giữ các bài dài đều nhau thay vì phồng một bài lên gấp đôi.

Tổng từ A1: 1462 → 1527.

## 2026-07-27 — Nới lại thang streak: chịu 5 ngày lỡ (trước 3)

PM thấy mức "chịu 3 ngày" (làm hôm 20/7) quá gắt so với nhịp học thật.
Nới lên: 0–1 ngày im lặng, 2–4 ngày cảnh báo vàng, 5 ngày báo đỏ (cơ
hội cuối), **6 ngày trở lên mới mất chuỗi** (trước là 4). Chủ nhật vẫn
nghỉ tự do. Với dữ liệu hiện tại của PM, chuỗi hiển thị tăng 15 → 20.

## 2026-07-20 — Thang cảnh báo streak nghiêm hơn + câu cảnh báo có số cụ thể

PM hỏi "tại sao lỡ 1 ngày mà không thấy cảnh báo gì" → hoá ra thang cũ
quá dễ dãi (2-4 ngày mới vàng, 5-6 mới đỏ, 7+ mới mất). PM chốt thang
mới, chặt hơn:

- **0–1 ngày lỡ:** im lặng, chuỗi giữ nguyên (châm chước như cũ)
- **2 ngày:** ⚠️ vàng — "2 days missed — study today to keep your
  39-day streak!" (số ngày lỡ + độ dài chuỗi là **số thật**, không còn
  câu chung chung "at risk")
- **3 ngày:** 🚨 đỏ — "Last chance! One more missed day and your
  39-day streak resets to zero."
- **4 ngày trở lên:** mất chuỗi, về 0 — kèm câu động viên quay lại,
  không trách móc.
- Chủ nhật vẫn là ngày nghỉ tự do, không bao giờ bị tính lỡ.
- **Lưu ý cho PM:** thang mới "phạt" chuyến đi dài — vắng quá 3 ngày
  thường là mất chuỗi (trước đây chịu được 6). Đây là chủ đích tạo áp
  lực giữ nhịp, PM đã cân nhắc và xác nhận.
- Bộ kiểm thử luật streak cập nhật theo (39/39 đạt) — lần đầu đổi luật
  khu vực này có lưới an toàn từ B-005. Sửa kèm 4 màu nền ghi cứng của
  thẻ streak lọt lưới đợt dark mode.

## 2026-07-17 — Giọng đọc mới: giọng AI bản xứ, đọc một lần lưu vĩnh viễn

PM phản hồi giọng đọc trên PC kém (đường Google Dịch không chính thức,
không chọn được giọng, có thể sập bất cứ lúc nào; iPhone thì lấy giọng
Đức đầu tiên trong máy — thường là giọng robot).

- **Cửa đọc từ mới trên máy chủ:** dùng giọng AI Neural2 của Google
  (nữ Đức bản xứ, đọc chậm nhẹ hợp A1; nữ Mỹ cho tiếng Anh). Mỗi từ
  chỉ sinh tiếng **một lần** rồi lưu MP3 vĩnh viễn — mọi lần nghe sau,
  trên mọi thiết bị, lấy từ kho. PC và điện thoại giờ nghe y hệt nhau.
- **Chi phí:** 0đ trong dùng bình thường (kho từ ~65k ký tự so với hạn
  mức miễn phí 1 triệu/tháng, và chỉ tốn một lần). Có giới hạn lượt
  chống kẻ lạ đốt hạn mức; PM đã dán khoá Google vào Supabase (không
  qua chat).
- **Giọng dự phòng thông minh hơn:** nếu cửa mới trục trặc, app rơi về
  giọng trong máy — và giờ biết **xếp hạng chọn giọng tốt nhất**
  (natural/neural/Google) thay vì lấy giọng đầu tiên như trước.
- Đã kiểm chứng trực tiếp: "der Tisch" (Đức) và "reliable" (Anh) sinh
  file thành công, lần gọi thứ hai lấy từ kho. Đây cũng là lần đầu
  bộ tự-deploy (B-013) tự đưa một cửa máy chủ hoàn toàn mới lên
  production không cần thao tác tay.

## 2026-07-17 — Dark mode bản chuẩn (thay bản v1 đảo màu)

PM phản hồi bản v1 "nâu bùn, không tương phản" → nghiên cứu chuẩn
Material Design + WCAG và làm lại từ gốc:

- **Toàn bộ màu của app quy về một bảng tên màu** (CSS variables) với hai
  bộ giá trị sáng/tối — giao diện sáng giữ nguyên như cũ, không đổi gì.
- **Bảng tối theo chuẩn Material:** nền xám gần đen #121212 (không đen
  tuyền, không nâu), thẻ sáng hơn nền để phân lớp, chữ chính ~87% trắng,
  chữ phụ ~60%, màu nhấn làm dịu (xanh thương hiệu → periwinkle nhạt,
  đỏ → hồng nhạt #F28B82, xanh lá → #81C995...).
- **Kiểm chứng tương phản bằng script: 20/20 cặp màu đạt chuẩn WCAG AA**
  (tối thiểu 4,5:1; đa số 7–12:1). Nút màu trong dark mode tự đổi chữ
  sang tối để không chìm.
- Màn bài tập, hộp phản hồi đúng/sai, nhãn loại từ, hộp mẹo... đều có
  cặp màu tối riêng (không còn mảng sáng chói giữa nền tối).
- Đã gỡ hoàn toàn kỹ thuật đảo màu của v1. Nút bật/tắt và ghi nhớ lựa
  chọn giữ nguyên.

## 2026-07-16 — Batch 7 việc: tự động deploy, dark mode, biểu đồ tuần, sync rõ ràng...

**B-013 — Tự động deploy cửa máy chủ:** Từ giờ mỗi lần đẩy code có sửa
hàm máy chủ, GitHub tự deploy — hết cảnh "sửa rồi quên deploy, bug âm
thầm". ⚠️ **Cần bạn làm 1 lần:** tạo mã truy cập Supabase và dán vào
GitHub (hướng dẫn trong báo cáo). Chưa có mã thì bước tự deploy báo lỗi
rõ ràng, không hại gì.

**B-005 — Logic chuỗi ngày học giờ có kiểm thử:** Tách phần tính streak
và số batch hoàn thành (thứ từng gây sự cố 2026-05-29) ra chỗ riêng, kèm
10 bài kiểm thử tự động (nghỉ Chủ nhật, lỡ 2-4 ngày, lỡ 7+ ngày, batch
không liền nhau...). Hành vi không đổi — chỉ là từ nay sửa gì quanh đây
sẽ có lưới an toàn.

**B-006 — Đồng bộ lỗi là biết ngay:** Trước đây tự-đồng-bộ lỗi thì im
lặng (từng khiến tưởng mất 5 ngày học). Giờ thanh trạng thái chuyển đỏ
"Sync failed — tap to retry", và **bấm vào thanh sync ở bất kỳ màn nào**
là đồng bộ lại ngay.

**B-007 — Biểu đồ tuần trong Progress:** Cột số từ ôn/học mỗi ngày 7
ngày qua, đường kẻ đứt là kế hoạch (8 từ/ngày, Chủ nhật nghỉ) — nhìn một
phát biết tuần này học đủ hay hụt.

**B-010 — Dark mode (bản v1 thực dụng):** Nút bật/tắt trong Settings,
nhớ lựa chọn. Dùng kỹ thuật đảo màu thông minh nên toàn bộ màn hình tối
ngay, ảnh/cờ vẫn hiển thị bình thường. *Đánh đổi đã cân nhắc:* màu
thương hiệu lệch nhẹ ở chế độ tối; bản "chuẩn từng màu" tốn nửa ngày,
để dành khi cần.

**B-019 — Nút X của AI Teacher xoá được thật:** Trước bấm X chỉ xoá trên
màn hình, bản lưu máy chủ còn nguyên (bị chặn ngầm). Giờ X xoá thật (cần
đăng nhập) → bấm Explain lại là có bản mới. Dọn luôn 267 bản lưu format
cũ trên máy chủ (đã kiểm chứng còn 0). Sửa kèm một lỗi ngầm: app trước
gửi nhầm loại vé khi gọi AI nên người đăng nhập vẫn bị tính giới hạn
"khách" — giờ đúng bậc 10 lượt/phút.

**B-008 — Hết cảnh báo vặt khi lưu code** (chuẩn hoá xuống dòng).

## 2026-07-14 — Đưa nốt các cửa máy chủ sang bộ đếm bền (B-024)

Nối tiếp B-022. Toàn bộ 8 cửa máy chủ còn lại (giải thích AI, sinh câu
ví dụ, sinh phiên âm/định nghĩa, sinh ảnh, đồng bộ tiến độ, upload ảnh,
đăng ký nhắc học, chuyển ảnh) trước đây vẫn đếm lượt trong bộ nhớ tạm —
cùng lỗ hổng "reset khi máy chủ bật lại" nên gần như không chặn được.
Giờ tất cả dùng chung một bộ đếm bền trong cơ sở dữ liệu.

- Gom logic đếm vào **một tệp dùng chung** (`_shared/rate-limit.ts`) thay
  vì chép tay ở từng hàm — sau này chỉnh một chỗ là xong.
- Đếm **tổng thể theo từng cửa + bậc** (khách / đã đăng nhập), không theo
  địa chỉ máy (đã biết địa chỉ máy không ổn định trên hạ tầng Supabase).
- Kiểm chứng trực tiếp: cửa giải thích AI chặn đúng sau 6 lượt khách,
  cửa sinh câu ví dụ chặn đúng sau 2 lượt khách. Đồng thời xác nhận
  không làm hỏng gì: đồng bộ A1.1 vẫn mở, đồng bộ khoá Đức vẫn yêu cầu
  đăng nhập, upload ảnh vẫn yêu cầu đăng nhập.

## 2026-07-14 — Chống dò mật khẩu (B-022) + màn thiết lập hiện đúng khoá (B-023)

**B-022 — chống dò mật khẩu thật sự:** Cơ chế "giới hạn số lần thử/phút"
cũ đếm trong bộ nhớ tạm của máy chủ, mà máy chủ tắt/bật liên tục nên bộ
đếm bị xoá — thực tế gần như không chặn được ai (kiểm chứng: 15 lần thử
liền không dính lần nào). Giờ đếm trong cơ sở dữ liệu (dùng chung, không
bị xoá).
- Cửa đăng nhập (`verify-password`) giờ chặn cứng sau **12 lần thử/phút
  tính chung** — kiểm chứng trực tiếp: đúng 12 lần rồi bị chặn (429).
- Đếm chung (không theo địa chỉ máy) vì hạ tầng Supabase cho thấy địa chỉ
  máy thay đổi mỗi lần gọi → đếm theo máy không đáng tin. Với app một
  người dùng, đếm chung lại chắc hơn: kẻ xấu đổi máy bao nhiêu cũng vẫn
  bị chặn, còn bạn gõ sai vài lần thì không sao.
- Hàm đếm được khoá chỉ cho phía máy chủ gọi (trước đó khoá công khai
  trong trình duyệt cũng gọi được).

**B-023 — màn thiết lập hiện đúng tên/số của từng khoá:** Máy mới vào
khoá Schritte A1.1 trước đây thấy nhầm "German 1500 / 28 weeks / 2357
Reviews" (số của khoá 1.500 từ). Giờ tên khoá, số tuần và số từ mỗi ngày
được tính đúng theo từng khoá. Bỏ luôn con số "2357 Reviews" bịa cứng —
thay bằng mô tả lịch ôn (không phải con số sai).

## 2026-07-14 — Gói polish từ đợt review (B-021): emoji đúng từ, nới AI, nút không kẹt

- **Emoji minh hoạ đúng từng từ:** Phát hiện thêm khi sửa — mặt trước
  thẻ (khi từ chưa có ảnh) **luôn** hiện 📚 cho mọi từ do một lỗi nhỏ,
  dù dự án có sẵn bộ 1.500 emoji chọn tay theo từng từ. Giờ hiện đúng
  emoji của từ (🍎 cho Apfel, 🌅 cho Guten Morgen...). Khoá A1.1 dùng
  bộ từ khác (emoji không khớp số thứ tự) nên giữ 📚 trung tính — tránh
  hiện emoji sai nghĩa.
- **Nới giới hạn AI cho khoá A1.1 công khai:** Người chưa đăng nhập
  trước đây chỉ được hỏi AI 2 lượt/phút — lướt thẻ nhanh là bị chặn.
  Nâng lên 6 lượt/phút; vẫn đủ chặn lạm dụng chi phí.
- **Nút "Enabling..." không còn kẹt vĩnh viễn:** Khi bật nhắc học mà
  trình duyệt treo (hộp xin quyền bị bỏ quên...), nút trước đây quay
  mãi. Giờ sau 30 giây nút tự trở lại kèm hướng dẫn; nếu sau đó trình
  duyệt phản hồi thì việc bật vẫn hoàn tất bình thường.

## 2026-07-14 — Sync không còn làm mất ngày "ôn lần cuối" của từ (B-020)

- **Bug:** Khi 2 máy (PC ↔ điện thoại) gộp tiến độ, nếu một máy có ngày
  "ôn lần cuối" của một từ còn máy kia chưa có, phép so sánh chọn nhầm
  bên *thiếu* — ngày ôn thật bị xoá lặng lẽ. Cùng họ với loạt bug lệch
  streak PC↔phone hồi 2026-05-29.
- **Fix:** So sánh có phòng thủ: bên nào thiếu thì lấy bên còn lại; cả
  hai có thì lấy ngày muộn hơn. Kèm 4 test hồi quy (test đầu tiên tái
  hiện đúng bug — chạy với code cũ sẽ fail).
- **Ảnh hưởng:** Ngày ôn đã mất trước đây không tự quay lại (không còn
  dữ liệu), nhưng từ giờ không mất thêm. Lịch ôn tập và streak ổn định
  hơn giữa các máy.

## 2026-07-10 — Khoá 2 cửa hậu bảo mật + sửa 2 bug khoá tiếng Anh

Kết quả đợt review toàn dự án (PM duyệt "fix priority batch").

- **Khoá cửa đồng bộ tiến độ (sync):** Trước đây ai biết email của bạn
  là có thể đọc hoặc ghi đè tiến độ học của bạn từ bên ngoài. Giờ server
  yêu cầu "vé đăng nhập" (cấp khi bạn nhập mật khẩu app) cho khoá tiếng
  Đức đầy đủ và tiếng Anh. **Khoá A1.1 công khai vẫn sync tự do như cũ**
  — không đổi gì với người dùng A1.1.
  - *Lưu ý lịch sử:* ngày 2026-06-12 PM từng quyết định gỡ chốt này để
    sync chỉ cần email (bỏ ý tưởng Magic Link). Lần này khác: không bắt
    đăng nhập thêm bước nào — dùng lại đúng phiên đăng nhập mật khẩu mà
    khoá Đức/Anh vốn đã bắt buộc, nên trải nghiệm không đổi.
- **Khoá cửa upload ảnh:** Trước đây bất kỳ ai trên mạng cũng có thể
  ghi đè ảnh minh hoạ từ vựng. Giờ chỉ script của chủ dự án (có mật
  khẩu app trong file `.env` trên máy) upload được. 3 script upload
  ảnh đã được nâng cấp để tự đăng nhập.
- **Tiếng Anh — giờ nhắc học không lưu:** Đổi giờ nhắc trong Settings
  của khoá tiếng Anh bị trả về giờ cũ sau khi mở lại app (màn hình
  Settings dùng chung lưu nhầm vào ô của khoá Đức). Đã lưu đúng ô.
- **Tiếng Anh — phím Enter nhảy câu:** Bug "Enter khi đang focus nút
  bấm làm nhảy 2 bước trong bài tập" đã sửa cho tiếng Đức từ 2026-06-29
  nhưng chưa áp cho tiếng Anh. Đã áp cùng một bản sửa.

**Việc bạn cần làm 1 lần:** tạo file `.env` ở gốc dự án với nội dung
`APP_PASSWORD=mật-khẩu-app` để các routine upload ảnh ("english images",
"a11 images", "def images") tiếp tục chạy được. File này git bỏ qua,
không bao giờ bị đưa lên mạng.

## 2026-06-23 — AI Teacher: vá nốt đường tự-hiện bản giải thích cũ

- **Bug:** Từ đã học (vd "der kuchen") khi mở thẻ vẫn hiện **format cũ**
  ("Key Grammar Point / Word Family"). Lý do: app **tự đọc thẳng bản đã
  lưu** rồi hiện luôn (badge "Saved"), không gọi server — nên cơ chế
  tự-nâng-cấp ở server (chỉ chạy khi bấm "Explain") không với tới. Còn
  **278 từ** dính tình trạng này.
- **Fix:** Khi đọc cache, nếu bản giải thích tiếng Đức là **format cũ**
  thì coi như chưa có → app hiện nút "🤖 Explain this word". Bấm một
  cái là sinh lại **format mới** và ghi đè vĩnh viễn (lần sau tự hiện).
- **Vì sao chọn cách này:** không tự gọi AI hàng loạt khi lướt thẻ
  (tiết kiệm chi phí) — chỉ sinh lại đúng từ bạn chủ động mở. Tiếng
  Anh/Việt không bị ảnh hưởng.

## 2026-06-23 — Flashcard mặt sau: chữ chính to/đậm/dễ đọc hơn

- **Trước → Sau:** Trên mặt sau, từ "das Obst" trước đây nhỏ (15px) và
  màu xám nhạt — khó đọc, lại nằm dưới định nghĩa. Giờ **từ chính làm
  tiêu điểm**: to 24px, in đậm, màu đậm dễ đọc, đặt **lên trên**; phiên
  âm rõ hơn; định nghĩa lùi xuống làm phần phụ (chữ dịu, nhỏ hơn).
- Sửa đúng "thứ tự ưu tiên + tương phản" đã bàn. Chỉ là CSS/giao diện,
  không đụng dữ liệu.

## 2026-06-23 — Flashcard mặt sau: ảnh to hơn, không còn trống

- **Trước → Sau:** Mặt sau thẻ tiếng Đức trước đây chỉ hiện "def image"
  (ảnh minh hoạ câu định nghĩa) — loại gần như không có (chỉ ~128/3.100
  ảnh), nên hầu hết thẻ bị trống một mảng lớn. Giờ:
  - **Fallback ảnh:** ưu tiên def image, nếu không có thì **dùng word
    image** (gần như mọi từ đều có) → mặt sau gần như luôn có ảnh.
  - **Ảnh to hơn + lên trên ở điện thoại:** màn hình hẹp xếp ảnh lên
    trên cùng (to hơn, 168px), chữ ở dưới; màn hình rộng giữ ảnh bên
    cạnh chữ. Thẻ cao hơn (240→300px) để chứa.
  - **Từ chưa có ảnh nào:** hiện khung placeholder gọn gàng + nút
    **"Tạo ảnh"** (gọi Gemini sinh ảnh ngay tại thẻ, lưu cache).
- **Kỹ thuật:** ảnh gốc 716×716 nên phóng tới 440px vẫn nét.
- **Cần kiểm tra:** đây là thay đổi giao diện (Tier 2) — nên xem lại
  trên cả PC và điện thoại sau khi deploy.

## 2026-06-23 — Phiên âm: bỏ ký hiệu glottal stop (ʔ) cho dễ đọc

- **Trước → Sau:** Phiên âm trên flashcard hiện ký hiệu ʔ trước nguyên
  âm đầu từ (vd "das Obst" = /ˈʔoːpst/, "arbeiten" = /ˈʔaʁbaɪ̯tən/).
  Ký hiệu này đúng về ngữ âm (âm bật thanh hầu) nhưng trông giống dấu
  hỏi và gây rối cho người học A1. Giờ đã bỏ → /ˈoːpst/, /ˈaʁbaɪ̯tən/
  (giống từ điển Hueber/Langenscheidt).
- **Phạm vi:** 18/128 từ đang lưu có ký hiệu này. Sửa ở 2 lớp cho chắc:
  (1) quy tắc sinh phiên âm bỏ ʔ + hàm tự dọn cache khi từ được sinh
  lại; (2) app cũng tự bỏ ʔ ngay lúc hiển thị — nên cả những từ cũ đã
  lưu đầy đủ (IPA + định nghĩa, không gọi lại server) vẫn hiện sạch
  ngay. Không cần thao tác tay.
- **Verify live:** das Obst → /ˈoːpst/, arbeiten → /ˈaʁbaɪ̯tən/, cache
  đã ghi đè sạch ✅.
- **Kèm theo:** Lần deploy này cũng đẩy luôn bản sửa model ID
  (claude-sonnet-4-5) của `generate-ipa-def` còn treo từ 2026-06-17.
- **Trade-off:** Mất một chút độ chi tiết ngữ âm (ʔ là âm có thật),
  đổi lấy phiên âm gọn dễ đọc — không ảnh hưởng việc học phát âm A1.

## 2026-06-23 — AI Teacher: format giải thích tiếng Đức mới (ÖSD A1)

- **Trước → Sau:** Bấm "Explain this word" cho từ tiếng Đức trước đây
  hiện "Key Grammar Point / Word Family / Example Sentences". Giờ đổi
  sang bố cục mới, dễ đọc và sát kỳ thi ÖSD A1 hơn:
  - **Simple explanation** — giải thích ngắn gọn (tiếng Anh).
  - **At a glance** — Tone / Mode / Register / Nuance / Dialect (ký hiệu
    gọn N/F/S… + giải thích trong ngoặc).
  - **Plural form** kèm phiên âm — chỉ hiện với danh từ.
  - **Conjugation** Präsens + Perfekt — mỗi dạng 1 dòng có nút đọc 🔊
    riêng (chỉ hiện với động từ).
  - **ÖSD-style example**, **Similar words** (xếp từ ít → trang trọng),
    **Nuance differences**, **Usage tips**.
- **Tự nâng cấp từ cũ:** 300 từ tiếng Đức đang lưu cache theo format cũ
  sẽ tự sinh lại theo format mới ngay lần mở tiếp theo — không cần xoá
  tay (key ẩn danh không xoá được cache do RLS chặn). Tiếng Anh / Việt
  không bị ảnh hưởng.
- **Verify live:** der Tisch (danh từ) + duschen (động từ) ra đúng
  format mới; kochen (đang cache format cũ) tự nâng cấp và lưu lại đúng
  format mới ✅. Build + 15/15 test pass.
- **Trade-off:** Mỗi từ cũ tốn 1 lần gọi AI khi mở lại lần đầu (rất nhỏ,
  chỉ khi xem). Các dòng cache cũ còn sót vô hại, dọn sau (B-019).

## 2026-06-17 — Fix "Could not load explanation" (model ID hết hạn)

- **Bug:** Bấm "No idea" trong phiên luyện A1.1 → hiện "Could not load
  explanation. Try again." Nguyên nhân: Anthropic đã retire model
  `claude-sonnet-4-20250514` (beta cũ), API trả về 404.
- **Fix:** Cập nhật model ID sang `claude-sonnet-4-5` (stable hiện tại)
  trong 3 edge function: `explain-word`, `generate-ipa-def`,
  `generate-sentences`. Deploy + verify live: giải thích trả về thành
  công.
- **Note:** `generate-ipa-def` và `generate-sentences` đã update code
  nhưng chưa re-deploy do network block JSR registry ở thời điểm commit.
  Sẽ deploy lần sau.

## 2026-06-12 — B-017 phần 2: chặn ghi đè startDate ở SERVER

- **Phát hiện:** Fix client (pickEarlier) chưa đủ — browser còn cache
  bundle cũ qua service worker, tiếp tục push startDate=today và ghi
  đè cloud ngay sau khi restore. Vicious cycle.
- **Fix:** `sync-progress` edge function giờ tự giữ startDate sớm hơn
  giữa bản đang có và bản được push. Server không bị cache nên guard
  này miễn nhiễm với client cũ.
- **Verify:** Push giả lập startDate=2026-06-12 đè lên 2026-04-19 →
  cloud giữ nguyên 2026-04-19 ✅
- **Service worker bump v12→v13** để browser tự lấy bundle mới có
  client-side fix.

## 2026-06-12 — Bug fix: incognito Sync ghi đè startDate (B-017)

- **Bug:** User mở tab incognito, bấm Sync, sync chạy thành công nhưng
  dashboard hiển thị "Day 1 Week 1" + "34 batches ahead" sai. Nguyên
  nhân: `mergeFullState` ưu tiên `local.startDate` (= hôm nay trong
  incognito) hơn `remote.startDate` (= 2026-04-19 thực tế). Cloud A1.1
  bị ghi đè startDate về 2026-06-12.
- **Khôi phục:** Restore startDate trên cloud về 2026-04-19 (script
  `scripts/restore-startdate.mjs` để tham khảo nếu tái diễn trong
  tương lai).
- **Code fix:** `mergeFullState` giờ pick `earlier` của local/remote
  startDate. ISO date string so sánh đúng vì format `YYYY-MM-DD`.
- **Test:** Thêm 4 test trong `sync.test.ts` cover các edge case
  (local older / remote older / one missing). 15/15 tests pass.

## 2026-06-12 — Sync: email-only (rollback security check)

- **Quyết định:** User chọn UX đơn giản hơn bảo mật chặt. Sync giờ
  chỉ cần email, không cần token. Bất kỳ ai biết email đều có thể
  pull/push progress. Trade-off này được user xác nhận sau khi
  hiểu rủi ro. Magic Link (B-016) bị scrap.
- **Code:** Bỏ `validateAuthToken` check trong `sync-progress`. Thay
  vào đó: rate-limit 30 req/min theo IP + validate email format.
- **Config:** Phát hiện `sync-progress`, `push-subscription`,
  `migrate-images` chưa có trong `config.toml` → Supabase gateway
  block 401 cho incognito. Thêm `verify_jwt = false` cho 3 function
  này.
- **Verify:** Curl pull không token → HTTP 200 (sync OK).

## 2026-06-12 — English images batch 56-77 uploaded (172 ảnh)

- Upload thêm 172 ảnh English cho batch 56-77 (Cowork tạo trong tuần
  trước). Đợt đầu fail ở ảnh 148/166 do lỗi network ECONNRESET, đã
  retry và 25 ảnh còn lại upload thành công nhờ skip-existing logic
  tự nhận diện 147 ảnh đã xong từ đợt trước.
- Supabase giờ có 613 ảnh English (46% của 1340 phrase).

## 2026-06-08 — English image upload script: skip-existing default

- Script `upload-english-images.mjs` giờ mặc định bỏ qua những phrase
  đã có ảnh trên Supabase (giống script A1.1 tuần trước). Lệnh
  "english images" sẽ chỉ upload phần mới, không re-upload toàn bộ.
  Pass `--force` nếu cần refresh hết.
- Audit hôm nay: 440/440 phrase English đã có ảnh → không có gì để
  upload.

## 2026-06-08 — Edge function manual deploy + sync-progress secured (B-001 closed)

- **Bảo mật:** Phát hiện edge function trên Supabase không tự
  auto-deploy từ GitHub. Tất cả thay đổi edge function trong ~7 tuần
  qua chưa thực sự active. Deploy thủ công 10 functions qua Supabase
  CLI. Code `sync-progress` yêu cầu session token giờ mới thực sự
  chạy.
- **Verify:** Curl-probe `sync-progress` không có token → HTTP 401.
  Với token sai → HTTP 401. Lỗ hổng đã đóng hoàn toàn.
- **Process:** Từ giờ mỗi lần sửa edge function phải chạy
  `npx supabase functions deploy`. Sẽ tự động hoá bằng GitHub Actions
  trong sprint sau.

## 2026-06-08 — A1.1 images coverage 100%

- Upload nốt 161 ảnh A1.1 cuối cùng (Lektion 6 & 7). Toàn bộ 958 từ
  A1.1 giờ đều có ảnh trên Supabase. 0 failure trong batch cuối.

## 2026-06-08 — Scrum process documents

- Thêm 3 file ở repo root: PRODUCT_BACKLOG.md (việc cần làm),
  CHANGELOG.md (lịch sử thay đổi — chính là file này), RETROSPECTIVE.md
  (rút kinh nghiệm 2 tuần). DoD Tier 1 giờ yêu cầu cập nhật
  CHANGELOG + BACKLOG sau mỗi commit không-tầm-thường.

## 2026-06-08 — Security hardening + Definition of Done

- **Bảo mật:** Bật Row-Level Security trên tất cả 7 bảng database.
  Trước đây bất kỳ ai biết URL Supabase đều có thể đọc / ghi data
  của bạn. Giờ chỉ edge function (server) mới đụng được dữ liệu cá
  nhân; các bảng nội dung chia sẻ (hình ảnh, định nghĩa, IPA) vẫn
  cho phép đọc công khai.
- **Bảo mật:** `sync-progress` edge function bây giờ yêu cầu session
  token. Trước đây chỉ cần biết email là pull/push được data người
  khác.
- **Bảo mật:** Tách `SESSION_SECRET` khỏi `APP_PASSWORD`. Việc đổi
  password không còn invalidate token và ngược lại.
- **Process:** Thêm [DEFINITION_OF_DONE.md](DEFINITION_OF_DONE.md)
  với 3 tier (mọi commit / UI / data-sync-security). Security checks
  là non-skippable.
- **Process:** Set up Vitest test framework + 11 regression test cho
  data-merge logic. Chạy bằng `npm test`.

## 2026-06-02 — A1.1 images skip-existing

- Script upload ảnh A1.1 mặc định bỏ qua những từ đã có ảnh trên
  Supabase. Lần upload tiếp theo chỉ làm phần mới Cowork đã generate,
  không re-upload toàn bộ. Pass `--force` nếu muốn refresh hết.

## 2026-06-01 — Color-coded gender (der/die/das)

- Trên flashcard, icon ở vị trí emoji được thay bằng chấm tròn màu:
  **der = xanh dương**, **die = đỏ**, **das = xanh lá**. Áp dụng tự
  động cho mọi danh từ có article (335 từ A1.1). Từ không có article
  (tên nước, ngôn ngữ) giữ emoji cũ.

## 2026-05-30 — A1.1 image pipeline

- Trio script mới để keep ảnh A1.1 đồng bộ với vocab:
  `audit-a11-images.mjs` (xem từ nào thiếu),
  `generate-a11-prompts.mjs` (tạo prompt cho Cowork),
  `upload-a11-images.mjs` (đẩy lên Supabase).
- Bạn nói "a11 images" → mình tự chạy upload script.
- Lần audit đầu: 522 từ A1.1 chưa có ảnh, đã chia thành 66 batch
  cho Cowork generate.

## 2026-05-29 — Sự cố streak sync (đã sửa)

- **Bug:** Streak trên phone hiển thị 0 dù PC vẫn đang học. Auto-sync
  bỏ sót field `studyDates` ở mọi push trừ initial sync, nên cloud
  thiếu các ngày học mới của bạn.
- **Bug:** Bộ đếm "batches completed" dừng ở batch không-hoàn-thành
  đầu tiên — một từ mới chưa học có thể "ẩn" 28 batch đã hoàn thành
  trước đó. Đó là lý do dashboard hiện "10 batches behind" sai.
- **Sửa:** Mọi sync push bây giờ gồm `studyDates`; bộ đếm tính tất cả
  batch hoàn thành chứ không chỉ contiguous; tolerance từ 3 missed
  weekdays nâng lên 6 (busy week không phá streak).
- **Khôi phục:** Đã restore 4 ngày học 25–28/05 vào cloud của bạn.

## 2026-05-29 — A1.1 vocabulary expansion

- Thêm 46 từ A1.1 mới qua 2 batch (19 + 27 từ) cho Lektion 2–7.
  Chủ đề: ẩm thực, thời tiết, công việc, gia đình, sở thích.

## 2026-05-23 — German typing UX

- Phím 1–4 trở thành shortcut nhanh cho 4 ký tự đặc biệt (ä ö ü ß)
  trong bài tập gõ.
- Bên cạnh nút umlaut có gợi ý cách viết bằng phím ASCII
  (ae / oe / ue / ss) cho ai không có bàn phím Đức.

## 2026-05-22 — Accept trailing punctuation

- Đáp án có hay không có dấu câu cuối câu (`.`, `?`, `!`) đều được
  chấp nhận. Trước đây bạn nhập "Wie geht's" sẽ bị chấm sai vì
  thiếu dấu chấm.

## 2026-05-20 — Bigger flashcard images

- Ảnh mặt sau flashcard hiển thị to hơn trên màn hình lớn,
  responsive layout side-by-side với text. IPA prompt được tinh
  chỉnh theo chuẩn Standard German.

## 2026-05-15 — Image upload tooling

- Hai script mới: `upload-english-images.mjs` (IELTS phrases),
  `upload-def-images.mjs` (German definition images). Trước đây
  phải dùng inline Node script.

## 2026-05-12 — Codified vocab routine

- Thêm `.claude/vocab-routine.md` mô tả workflow chuẩn để thêm từ
  A1.1. Bạn dán list từ → Claude tự extract, classify, dedupe, show
  preview, sau khi duyệt thì edit → build → commit → push.
- Strip ra các annotation kiểu `(formal)` trong prompt / TTS để
  không bị đọc nhầm.
- Thêm `COMMUNICATION.md` ghi lại style giao tiếp project.

## 2026-04-20 — Schritte Plus Neu A1.1 variant

- App giờ có 2 khoá tiếng Đức song song: 1500-word German và
  Schritte Plus Neu A1.1. Mỗi variant có vocab data riêng nhưng
  share streak / study dates qua cloud sync.
- A1.1 không cần password (mở công khai), 1500-word vẫn yêu cầu.
- Bài tập của A1.1 loại trừ Anweisungen im Kurs (lệnh giáo viên)
  cho đỡ phiền.
- Anweisungen im Kurs được rải đều vào các batch Lektion thay vì
  dồn vào đầu khoá.

## 2026-04-08 → 2026-04-09 — Cloud sync ổn định

- Một chuỗi commit sửa race condition khi sync giữa PC và phone.
  Pull-first thay vì push-before-pull; merge lock chống ghi đè
  trong lúc sync; `studyDates` được derive từ progress data thay
  vì sync rời.

## 2026-04-02 — Image generation cost cut

- Đổi image generation từ Gemini direct sang OpenRouter (rẻ hơn
  ~14×).
- Generate ảnh trở thành on-demand (bấm nút) thay vì auto. Tiết
  kiệm tiền API khi học bị skip nhiều từ.
- Thêm `upload-image` edge function cho batch upload từ máy local.

## 2026-04-02 — Streak grace period

- Cho phép miss 3 ngày liên tiếp trước khi streak break (thay vì 2).

## 2026-03-30 → 2026-03-31 — English (IELTS) flashcards

- Mặt sau flashcard tiếng Anh hiển thị nghĩa tiếng Việt + ảnh AI.
- Validator chấp nhận ký tự đặc biệt trong IELTS phrase (`+`, parens).
- Lời giải thích AI cho từ tiếng Đức được viết bằng tiếng Anh (phù
  hợp người học IELTS hơn là tiếng Việt).

## Trước 2026-03-30 — Foundation

- 1500-word German vocabulary với spaced repetition.
- Daily plan / streak / weekly calendar.
- Cloud sync giữa PC ↔ phone qua Supabase.
- Multiple choice + typing exercises với feedback chi tiết.
- AI explain (Claude API) cho từ khó, AI image cho mnemonic.
- IELTS Speaking phrases course (1340 cụm từ).
- Service worker / PWA install / push notification.
- Password-gated access (rate-limited).

---

*Generated 2026-06-08 từ git log. Các entry cũ hơn nén thành topic
groups để khỏi quá dài. Sửa thoải mái nếu thấy cần làm rõ.*
