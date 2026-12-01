# Add-in Word: Kiểm tra chính tả & thể thức văn bản

Add-in này chạy ngay trong Word: kiểm tra chính tả tiếng Việt và thể thức văn bản theo **Nghị định 30/2020/NĐ-CP** (văn bản hành chính) và **Hướng dẫn 05-HD/VPTW ngày 27/5/2026** (văn bản của Đảng), rồi sửa thẳng vào văn bản đang mở. Bộ máy kiểm tra giữ nguyên của công cụ "Kiểm tra chính tả tiếng Việt (ngoại tuyến)". Nội dung văn bản được xử lý ngay trên máy, không gửi đi đâu.

## 1. Đặt add-in lên mạng (làm một lần)

Word chỉ nạp add-in từ một địa chỉ **https://**. Cách đơn giản nhất là dùng GitHub Pages (miễn phí):

1. Tạo tài khoản tại github.com (ví dụ tên tài khoản `catphue-pv01`).
2. Bấm **New repository**, đặt tên `kiem-tra-van-ban`, chọn **Public**, bấm **Create repository**.
3. Bấm **uploading an existing file**, kéo toàn bộ các tệp và thư mục trong gói này vào (`taskpane.html`, `taskpane.js`, `taskpane.css`, `commands.html`, thư mục `lib`, thư mục `assets`, `HUONG-DAN.html`), bấm **Commit changes**.
4. Vào **Settings › Pages**, mục *Branch* chọn `main` / `(root)`, bấm **Save**. Đợi 1–2 phút.
5. Mở thử `https://catphue-pv01.github.io/kiem-tra-van-ban/taskpane.html`. Nếu thấy dòng "Công cụ này chạy bên trong Microsoft Word" là được.

Nếu đơn vị có máy chủ web nội bộ chạy HTTPS thì chép cả thư mục lên đó, không cần GitHub.

## 2. Sửa tệp manifest.xml

Mở `manifest.xml` bằng Notepad › **Edit › Replace**:

- Find what: `https://TEN-TAI-KHOAN.github.io/kiem-tra-van-ban`
- Replace with: địa chỉ thật, ví dụ `https://catphue-pv01.github.io/kiem-tra-van-ban`
- Bấm **Replace All**, rồi sửa tiếp `https://TEN-TAI-KHOAN.github.io` (dòng AppDomain) thành `https://catphue-pv01.github.io`. Lưu lại.

## 3. Cài vào Word

**Word trên máy tính (Windows):**

1. Tạo thư mục `C:\AddinWord`, chép `manifest.xml` vào đó.
2. Chuột phải thư mục › **Properties › Sharing › Share…** › **Share**. Ghi lại đường dẫn mạng, ví dụ `\\MAY-PV01\AddinWord`.
3. Mở Word › **File › Options › Trust Center › Trust Center Settings › Trusted Add-in Catalogs**.
4. Ô *Catalog Url* dán `\\MAY-PV01\AddinWord` › **Add catalog** › tích **Show in Menu** › **OK**. Đóng hẳn Word rồi mở lại.
5. **Insert › My Add-ins (Phần bổ trợ của tôi) › SHARED FOLDER** › chọn **Kiểm tra chính tả & thể thức VB** › **Add**.

Từ đó tab **Home (Trang đầu)** có nút **Kiểm tra VB**.

**Word trên web (Microsoft 365):** Insert › Add-ins › **Upload My Add-in** › chọn `manifest.xml`.

## 4. Cách dùng

- Bấm **Kiểm tra VB**: khung bên phải tự kiểm tra văn bản đang mở. Sau khi tự sửa trong văn bản, bấm **Kiểm tra** để kiểm tra lại.
- Bấm vào một lỗi: Word bôi chọn đúng chỗ đó trong văn bản. Bấm ô gợi ý màu xanh để sửa.
- **Sửa tất cả**: sửa mọi lỗi chữ theo gợi ý đầu tiên. Nên đọc lại các chỗ còn lại.
- **Bôi vàng**: tô vàng các lỗi còn lại ngay trong văn bản để rà bằng mắt.
- Khung **Thể thức**: lề trang, phông, cỡ chữ, căn lề, thụt đầu dòng, giãn dòng, số ký hiệu, ngày tháng, nơi nhận, quyền hạn ký… Nút **Sửa tự động** sửa ngay; **Xem** chọn đoạn bị lỗi.
- ⚙: chọn loại thể thức (tự nhận biết / NĐ 30 / HD 05), kiểu đặt dấu (hòa/hoà), bật tắt từng nhóm kiểm tra.
- Muốn hoàn tác: **Ctrl+Z** trong Word.

## Phần chính tả

- **Âm tiết sai cấu tạo:** "hoc", "truờng", "khôg", sai c/k, g/gh, ng/ngh, vần không có, hai dấu thanh. Gõ Telex/VNI chưa chuyển dấu ("tieengs", "vie65t"). Đặt dấu sai vị trí (chọn kiểu hòa hoặc hoà trong ⚙).
- **Từ hay nhầm:** gần 550 cặp, tập trung vào văn bản hành chính, Đảng, công an. Ví dụ: sử lý → xử lý, quán chiệt → quán triệt, cập nhập → cập nhật, sai xót → sai sót, đề nghĩ → đề nghị, kiễm tra → kiểm tra, trấn chỉnh → chấn chỉnh, cũng cố → củng cố (trừ "cũng cố gắng"). Các nhóm lỗi: s/x, ch/tr, d/gi/r, l/n, hỏi/ngã.
- **Kiểm tra theo cả câu:** từ điển khoảng 4.000 từ ghép, có thêm các nhóm hành chính, Đảng, công an, pháp luật. Bắt chữ đúng chính tả nhưng sai nghĩa trong câu.
- **Viết hoa (Phụ lục II NĐ 30):**
  - tên cơ quan, tổ chức, tên luật (Đảng Cộng sản Việt Nam, Ban Chấp hành Trung ương, Bộ Công an, Công an thành phố Huế, Luật Cư trú…);
  - địa danh (Huế, Kim Trà, Thuận Hóa…);
  - "phường, xã, thành phố, tỉnh" đứng trước tên riêng viết thường (trừ Thành phố Hồ Chí Minh);
  - chức vụ đi kèm tên cơ quan (Giám đốc Công an thành phố, Phó Trưởng phòng);
  - tên loại văn bản có số (Kế hoạch số 103-KH/ĐUCA);
  - "Đảng", "Nhà nước", "Trung ương";
  - danh từ chung bị viết hoa giữa câu (Cán bộ, Chiến sĩ…).
- **Dấu câu, dấu cách, viết hoa đầu câu, lặp từ, chú thích cuối trang.**

Chữ nào đúng mà add-in báo nhầm (tên người, từ địa phương, thuật ngữ): bấm **Bỏ qua** hoặc **Thêm vào từ điển**.

## Các luật thể thức add-in kiểm tra

Add-in tự nhận biết loại văn bản: có "ĐẢNG CỘNG SẢN VIỆT NAM" là văn bản Đảng, có Quốc hiệu là văn bản hành chính.

| Nội dung | Văn bản hành chính (NĐ 30/2020) | Văn bản Đảng (HD 05-HD/VPTW, QĐ 399-QĐ/TW) |
|---|---|---|
| Khổ giấy, phông, bảng mã | A4; Times New Roman; Unicode TCVN 6909:2001 (báo phông .VnTime/VNI, chữ Unicode tổ hợp) | như bên trái |
| Lề trang | trên, dưới 20–25; trái 30–35; phải 15–20 mm | trên 20, dưới 20, trái 30, phải 15 mm |
| Số trang | giữa lề trên, không hiện ở trang đầu | giữa, cách mép trên 10 mm, không hiện ở trang đầu |
| Tên cơ quan | in hoa 12–13; cơ quan ban hành đậm, có đường kẻ dài 1/3–1/2 dòng chữ | in hoa 14; cơ quan ban hành đậm; dưới là dấu `*` |
| Quốc hiệu, tiêu đề | Quốc hiệu in hoa 12–13 đậm; tiêu ngữ 13–14 đậm, có đường kẻ dài bằng tiêu ngữ | "ĐẢNG CỘNG SẢN VIỆT NAM" 15, in hoa, đậm, canh phải, đường kẻ dài bằng tiêu đề |
| Số, ký hiệu | "Số: 05/BC-PV01", cỡ 13; số dưới 10 thêm 0 | "Số 05-BC/ĐU" (không có dấu hai chấm), cỡ 14; số dưới 10 thêm 0 |
| Ngày tháng | nghiêng 13–14; ngày dưới 10 và tháng 1, 2 thêm 0; dấu phẩy sau địa danh | nghiêng 14; ngày dưới 10 và tháng dưới 3 thêm 0 |
| Tên loại, trích yếu | tên loại 13–14 đậm, căn giữa; trích yếu 13–14 đậm, có đường kẻ dưới; V/v 12–13 đứng | tên loại 15–16 đậm; trích yếu 14–15 đậm, dưới có "-----"; V/v 12 nghiêng |
| Kính gửi | 13–14 đứng, có dấu hai chấm; nhiều nơi: mỗi dòng ";", dòng cuối "." | 14 nghiêng |
| Nội dung | 13–14; căn đều; thụt 1–1,27 cm; cách đoạn ≥ 6pt; dòng 1–1,5; căn cứ in nghiêng, mỗi căn cứ ";" căn cứ cuối "."; kết thúc "./." | 14–15; căn đều; thụt ~10 mm; cách đoạn ≥ 6pt; dòng Exactly 18–22pt; kết thúc dấu chấm "." |
| Ký | TM., KT., TL., TUQ., Q.; in hoa đậm 13–14; không ghi học hàm, học vị | T/M, K/T, T/L, Q.; cỡ 14 đậm; không ghi học hàm, học vị, quân hàm |
| Nơi nhận | "Nơi nhận:" 12 đậm nghiêng; danh sách cỡ 11, mỗi dòng ";"; "Lưu: VT, …." | "Nơi nhận:" 14, có đường kẻ bên dưới; danh sách cỡ 12, mỗi dòng ";", dòng cuối "." |
| Chú thích | chữ đầu viết hoa, kết thúc dấu chấm, cùng phông, không gõ số mũ bằng tay | như bên trái |

Luật riêng của Phòng: không dùng gạch chân chữ (Underline) cho tên cơ quan, tiêu ngữ, tiêu đề; add-in thay bằng đường kẻ 0,5pt sát dưới dòng chữ.

## 5. Lưu ý theo phiên bản Word

- **Microsoft 365 (bản cập nhật gần đây):** sửa tự động được tất cả, kể cả giãn dòng "Exactly", lề trang và chèn đường kẻ. Khi sửa định dạng, add-in ghi lại toàn văn bản đã sửa vào Word (một thao tác, Ctrl+Z để hoàn tác).
- **Đang bật Track Changes:** add-in sửa định dạng từng đoạn để Word ghi vết bình thường, không ghi lại toàn văn bản.
- **Word 2016/2019:** kiểm tra đầy đủ như nhau. Riêng giãn dòng "Exactly", chèn đường kẻ, lề trang và lỗi chữ trong chú thích cuối trang thì add-in ghi rõ cần sửa tay ở đâu.
- Add-in cần mạng để Word tải giao diện (từ GitHub và thư viện Office của Microsoft). Văn bản không bị gửi đi.
