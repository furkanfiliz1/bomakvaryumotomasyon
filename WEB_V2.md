# Web V2 yerel kontrolü

`develop-v2` dalı, stok bütünlüğü ve dönem düzeltmeleriyle birlikte incelenir. Mobil uygulama bu dalın dışında.

## Başlangıç

1. Yerel değişiklikleri kendi dalında sakla. Ayrı bir çalışma dizini için `git fetch origin` ve `git worktree add --detach ../bom-v2 origin/develop-v2` çalıştır.
2. `cd ../bom-v2` ve `npm ci --legacy-peer-deps` ile bağımlılıkları hazırla.
3. Kayıt değiştireceksen Firebase ayarlarının ayrı test projesini gösterdiğini doğrula. Yerel sunucu kendiliğinden test veritabanı sağlamaz.
4. Ortak Firebase test ortamı için `npm run start-test` çalıştır. `http://localhost:3000/` adresinde test hesabınla giriş yap. Bu komut `bomakvaryum-test` projesini kullanır. `npm run dev` canlı Firebase projesine bağlanır.
5. Ortak test ortamının derlemesi için `npm run build-pages-firebase`, birim testleri için `TZ=Europe/Istanbul node --test tests/*.cjs` kullan.

## Kabul senaryoları

- Beyaz menüde grupları açıp kapat. Ctrl veya Cmd + K ile bir sayfaya git. Telefon genişliğinde menü sayfayı kaydırmadan kapanmalı.
- Hızlı işlemden gider aç. Modalı kapatıp geri dönünce ikinci kez açılmamalı. Tahsilat kısayolu açık satış seçimine yönlendirir.
- Alışlarda tür, adet, toplam, ödenen ve kalan tutarı doğrula. Satışlarda indirimli toplamı ve alacağı kontrol et. Liste ve Analiz arasında filtreler korunmalı.
- Tüm dönemler, yıl, ay ve boş dönemle dene. Kayıt sayfaları oluşturma tarihini, stoklar son güncelleme tarihini kullanır. Stok filtresi geçmişe dönük envanter anlık görüntüsü üretmez. Ana kasa güncel bakiyedir.
- Stok sayım türünü tahmini yap. Net toplamdan çıkarak tahmini gruba geçmeli. Eski kayıtlarda işaret yoksa net kabul edilir. Yeniden sayıp nete çevir. Stok raporunda ve CSV'de sayım türünü doğrula.
- Aylık marj satıştan dönem alış ve giderlerini düşer. Kâr-zarar raporu satılan balık ve hediyelerin maliyetini kullanır. Aynı türün iki kaynağını ve iskonto dağılımını dene.
- Ödemesi bulunan alışta düzenleme ve silme kapalıdır. Sürüm bilgisi olmayan eski tank hareketleri mutabakat gerektirebilir. Ayrıntılar P0_TESTING.md içinde.
- Üretim sekmesi mevcut tank stoklarını kullanır. Çift ve yavru modülleri için ayrı bilgisayardaki değişiklikler bekleniyor.
