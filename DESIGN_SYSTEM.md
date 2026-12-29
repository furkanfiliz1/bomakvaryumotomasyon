# Bom Akvaryum web tasarım sistemi

- V4 referansı design/Bom-Akvaryum-V4.html. MUI teması, src/layouts/bom.css ve src/components/Workspace.tsx birlikte kullanılır.
- Zemin #f3f7fb, kart ve menü #fff, başlık #0c2742, metin #102c48, ikincil #526e88. Birincil işlem #006da6, grafik #008bd0, seçili sekme çizgisi #ff8024. Silme #bf4438 üzerinde açık #fff1eb zemin.
- Yerel Manrope 200–800, yedek Arial. Sayfa başlığı 27 px, telefonda 24 px. Kart başlığı 16 px, satır 13 px, yardımcı metin 11–12 px. Tutarlar tabular-nums, tr-TR.
- Menü 232 px, üst çubuk 60 px. İçerik en çok 1560 px, yan boşluk %3 veya 16 px. Paneller 16 px köşeli, 1 px açık kenarlı, hafif gölgeli. Aralık 16–18 px. Özet tek şerit, mobilde iki sütun.
- Başlıkta dönem ve ana eylem. Liste ve Analiz altında aynı özet ve filtreler. Masaüstünde satır içi arama ve alanlar, telefonda açılır Filtreler ve görünür Temizle. Aktif filtre sayısı ve sonuç adedi gösterilir.
- RecordTable başlığı #f2f7fc, satır vurgusu #edf8ff. Düzenle, sil ve detay için ayrı düğmeler. Mobilde etiketli kartlar ve sıralama seçimi. Raporlarda ResponsiveTable aynı etiket düzenini kullanır.
- Formlarda bom-editor sınıflı MUI Dialog, kısa form sm, çok kalemli işlem md. Başlık ve alt eylemler sabit, içerik kayar. Silme onayı ve işlem engelleri korunur.
