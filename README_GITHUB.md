# NGỰ YÊU — Remote Data v0.1

Đây là repository dữ liệu remote cho card **Ngự Yêu**.

## Có gì trong gói

- `manifest.json` — danh sách file + SHA-256.
- `runtime/ngu-yeu-runtime.js` — runtime lazy-fetch.
- `data/bestiary/species-index.json` — index 3.224 species.
- `data/bestiary/shards/` — 13 shard species, tối đa 256 loài/shard.
- `data/world/ecological-anchors.json` — 230 ecological anchors.
- `docs/BUILD_AUDIT.json` — audit build.

## Push lên GitHub

1. Tạo repo mới, ví dụ `ngu-yeu-data`.
2. Giải nén ZIP.
3. Mở thư mục `NGU_YEU_REMOTE_DATA_v0.1`.
4. Push **toàn bộ nội dung bên trong thư mục này** lên root của repository.
5. Nếu branch là `main`, base URL raw sẽ là:

```text
https://raw.githubusercontent.com/<USER>/<REPO>/main
```

Fallback jsDelivr:

```text
https://cdn.jsdelivr.net/gh/<USER>/<REPO>@main
```

## Cấu hình runtime

Loader/card cần đặt cấu hình trước khi gọi runtime:

```js
globalThis.__NGU_YEU_REMOTE_CONFIG__ = {
  baseUrls: [
    "https://raw.githubusercontent.com/<USER>/<REPO>/main",
    "https://cdn.jsdelivr.net/gh/<USER>/<REPO>@main"
  ]
};
```

Sau đó load:

```text
/runtime/ngu-yeu-runtime.js
```

và gọi:

```js
await NguYeuRuntime.init();
await NguYeuRuntime.getSpeciesById("WL-0004");
await NguYeuRuntime.detectAnchors("Ta đang ở Cửu Phong Khẩu");
await NguYeuRuntime.recallFromText("Ta nhìn thấy Cùng Kỳ", { maxSpecies: 6 });
```

Sau khi bạn push repo xong, gửi link GitHub cho tôi. Tôi có thể patch URL thật + SHA-256 của runtime thẳng vào card `EXTERNAL_CORE` để import và test fetch trong SillyTavern.

## Canon v0.1

- 3.224 species đã migration taxonomy + geography mới.
- 230 ecological anchors.
- `species_grade` vẫn là `null`: chưa tự suy Chủng Giai từ rank cũ.
- Section `Tu luyện`, `Tam Thế`, quan hệ/phe phái Tây Du không được đưa vào dữ liệu species mới.
