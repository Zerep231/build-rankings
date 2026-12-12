# Sửa và mở rộng Pathways

Trang công khai: `pathways.html`. Không cần sửa JavaScript khi thay nội dung.

## Sửa thông tin nghề và kỹ năng

Mở `data/pathways.json` trong GitHub, bấm **Edit**, sửa rồi commit vào nhánh
`main`. Đợi GitHub Pages triển khai xong và tải lại trang Pathways.

Tệp này giữ nguyên cấu trúc của JSON được xuất từ plugin server:

- Khóa gốc và `id`: mã Con Đường, ví dụ `seer`. Hai giá trị phải giống nhau.
- `vi`, `en`: tên Con Đường.
- `desc_vi`: mô tả tùy chỉnh. Nếu để trống, trang dùng đoạn giới thiệu trong
  `pathways-display.json`.
- `seqs`: các Danh sách. Trang tự sắp xếp từ 9 xuống 0 và chỉ hiện bậc có dữ liệu.
- Mỗi Danh sách có `seq`, `vi`, `en`, `stats`, `acting`, `abilities`.
- `acting`: hướng dẫn nhập vai. `facts` là các mã hành động; tên dễ đọc được đặt
  trong `actionLabels` của tệp hiển thị.
- Mỗi kỹ năng có `id`, `type`, `vi`, `en`, `desc_vi`, `cost`, `cooldown`, `mental`.
- `type`: `active`, `toggle`, `passive` hoặc `reactive`.
- `cost.spirituality`: có thể giữ công thức gốc như `"3 * cost_scale()"`. Website
  chỉ đọc số gốc để hiển thị; không thực thi biểu thức.
- `cooldown`: ví dụ `"1.5s"`, `"8s"`, `"1m"`.
- `mental`: `true` để gắn nhãn kỹ năng tinh thần.

Kỹ năng trong mỗi `seqs` được giới thiệu là **mở khóa ở Danh sách đó**, không phải
danh sách toàn bộ kỹ năng đang sở hữu. `stats` được hiển thị theo đúng số liệu
trong tệp, không tự cộng dồn qua các bậc.

Nếu mô tả cũ ghi số hồi chiêu khác trường `cooldown`, website dùng `cooldown`
làm thông số và không lặp lại số mâu thuẫn trong phần mô tả. Công cụ kiểm tra
bên dưới sẽ báo vị trí cần sửa. Dữ liệu nhập ban đầu có một trường hợp:
`corpse_collector / 8 / corpse_collector_spirit_grasp`: trường số liệu là `7s`,
nhưng mô tả ghi `2 giây`. Hãy đối chiếu cấu hình plugin thật trước khi sửa.

## Sửa phần giới thiệu và cách trình bày

Mở `data/pathways-display.json`:

- `title`, `introduction`: tiêu đề và lời giới thiệu đầu trang.
- `updatedAt`: ngày cập nhật dữ liệu, dạng `YYYY-MM-DD`.
- `balanceNote`: thông báo về số liệu và cân bằng.
- `concepts`: các khái niệm cho người mới.
- `order`: thứ tự Con Đường. Nghề mới chưa có trong danh sách vẫn tự xuất hiện.
- `roleLabels`: các bộ lọc lối chơi.
- `typeLabels`, `statLabels`, `actionLabels`: nhãn dễ đọc cho các mã.
- `pathways.<id>`: `style`, `summary`, `suitedFor`, `roles`, `tone` của từng nghề.
- `tone`: `violet`, `gold`, `ember`, `night`, `tide` hoặc `rose`.

## Thêm Con Đường hoặc Danh sách

1. Sao chép một mục nghề trong `pathways.json`; đổi khóa và `id` sang mã mới.
2. Sửa tên, thêm các phần tử trong `seqs` và điền kỹ năng/nhập vai tương ứng.
3. Nếu muốn có giới thiệu riêng và lọc theo lối chơi, thêm mục cùng mã trong
   `pathways-display.json`. Ví dụ `roles: ["combat", "control"]`.
4. Kiểm tra JSON rồi commit. Số lượng nghề, số bậc, số kỹ năng và các nút chọn
   Danh sách tự cập nhật.

Giữ `id` ổn định để không làm hỏng liên kết đã chia sẻ, ví dụ
`pathways.html#seer/7`. Biểu tượng item chưa được hỗ trợ sẽ dùng biểu tượng chung;
việc này không ngăn nghề mới hiển thị.

## Kiểm tra trước khi đăng

Nếu có Node.js, chạy từ thư mục kho mã:

```sh
node scripts/validate-pathways.mjs
```

Lệnh này kiểm tra JSON, id, bậc trùng, loại kỹ năng và các mâu thuẫn hồi chiêu.
`data/pathways.schema.json` cũng có thể dùng trong trình biên tập hỗ trợ JSON
Schema. Không thêm khóa `$schema` vào `pathways.json`, vì mọi khóa gốc đều là nghề.

Lưu ý: sửa hai tệp JSON chỉ cập nhật **cẩm nang trên website**, không thay đổi cấu
hình kỹ năng của plugin Minecraft. Sau khi cân bằng trong game, cập nhật dữ liệu
web tương ứng hoặc thay `pathways.json` bằng bản xuất mới từ plugin.
# Vòng chọn biểu tượng

Vòng chọn xuất hiện đầu trang và tự lấy thứ tự từ `order`. Trong `pathways-display.json`, mỗi nghề có `symbol.src` trỏ tới ảnh PNG trong `assets/pathways/`, và `symbol.source` ghi trang nguồn. Thay ảnh hoặc nội dung bằng cách sửa các tệp này trong GitHub. Chỉ đường dẫn ảnh nội bộ dạng `assets/pathways/ten-anh.png` được chấp nhận. Nghề chưa có ảnh sẽ dùng biểu tượng dự phòng. Khi có hơn 16 nghề, bảng tự chuyển sang dạng lưới để tránh chồng biểu tượng.

Nguồn từng ảnh được ghi trong `assets/pathways/SOURCES.md`. Hình tải từ wiki được giữ nguyên; màu sáng ở màn chọn là hiệu ứng hiển thị của website. Vòng chọn hỗ trợ các phím mũi tên, Home, End và cài đặt giảm chuyển động của thiết bị.


## Bản công khai 035

Dữ liệu trên trang được trích từ bản 035 theo danh sách trường cho phép:
tên, vai trò, gợi ý chơi, Danh sách 9–5, chỉ số cộng và kỹ năng. Mục nhập vai chỉ công bố ở DS9–7.
Giữ ID Con Đường và liên kết dạng `#seer/7`. Mục **Đã có** cộng các kỹ năng
được mở ở bậc hiện tại và ở các bậc có số lớn hơn, loại ID trùng lặp.

Không commit gói bàn giao, công thức, nghi thức, hướng dẫn nhập vai DS6–5 hoặc
biểu tượng mới chưa rõ quyền sử dụng. Bốn Con Đường bổ sung dùng PNG tương ứng từ gói 035.
Cẩm nang vẫn đọc JSON tĩnh; cấu hình Supabase của xếp hạng giữ nguyên.
