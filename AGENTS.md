# bomakvaryumotomasyon için çalışma rehberi

Önce [proje haritasını](PROJECT.md) ve değiştirilecek akışın [iş kurallarını](BUSINESS_RULES.md) oku. Çalışma ağacındaki mevcut değişiklikleri koru. Bu belgeler belirli bir commit üzerine yazıldı. Yeni branch'teki kodu incelemeden özellikleri yeniden oluşturma.

- Sayfayı src/pages, yönlendirmeyi src/router ve veri işlemlerini src/services ile birlikte incele. Tasarım örnekleri src/pages/DesignGuide altında.
- Firestore alanlarını değiştirmeden önce bomakvaryumMobile istemcisinin aynı alanları nasıl okuduğunu kontrol et. Eski kaydı yeni istemcide, yeni kaydı eski istemcide dene.
- Gerçek müşteri verisi kullanma. Test veritabanı doğrulanmadan yazma işlemi yapma. Günlüklere anahtar veya kişisel veri ekleme.
- Test modunda derlemek için `npm run build-test` kullan. Bu komut tek başına iş kurallarını sınamaz. Stok senaryoları BACKLOG.md içinde.
- Teslimde değişen dosyaları, çalıştırılan kontrolleri ve doğrulanamayan davranışları belirt. İş kuralı değiştiyse ilgili belgeyi güncelle.

## İş seçimi

[Görev dizini](BACKLOG.md) ve [yol haritası](ROADMAP.md) üzerinden ilgili issue’nun kabul ölçütlerini kontrol et. [Veri haritasını](DATABASE.md) ve [teknik kararları](DECISIONS.md) dikkate al. Mevcut davranış ile öneriyi ayrı belirt.
