# Web V2 çalışma kaydı

- [x] origin/main ile develop-v2 arasındaki üç commit, P0, dönem, V4 kaynak ve tarayıcı incelemesi
- [x] Tema, menü, başlık, ortak filtreler, tablolar ve modallar
- [x] Dashboard, finans hesapları ve stok özeti
- [x] Satışlar, alışlar ve ödeme geçmişi
- [x] Tahsilatlar, giderler ve kasa
- [x] Tanklar ve stok yönetimi
- [x] Müşteriler ve tedarikçiler
- [x] Kategoriler, türler, kullanıcılar ve giriş
- [x] Raporlar ve sekiz detay
- [x] Responsive ilk kontrol, testler ve dashboard görsel karşılaştırması (izole örnek veri)
- [ ] İzole Firebase üzerinde P0_TESTING.md kabul senaryoları


## Son doğrulama

GitHub üzerindeki 110cba2 commit'i esas alındı. V4 tasarım referansı ve mevcut dosya düzeni korundu.

- 18 otomatik test geçti.
- npm run ts-check, npm run lint ve npm run build-test başarılı.
- Build, 500 kB üzerindeki paketler için uyarı veriyor. Paketleri bölmek ayrıca değerlendirilecek.
- Canlı Firebase bağlantısı bulunmayan, servis işlemlerini bellekte tutan geçici önizlemede 14 ana ekran ve 8 rapor detayı 1440 ve 390 px genişlikte açıldı.
- Liste ve Analiz sekmeleri, dashboard sekmeleri ve satış, alış, gider, tank ve stok ekleme pencerelerinin açılması kontrol edildi.
- 1920, 1366, 768 ve 320 px genişliklerde dashboard, satış, alış, gider, kasa, stok, raporlar ve satış raporunda yatay sayfa taşması bulunmadı.
- Dashboard masaüstü ve mobil görüntüleri incelendi. Bu kontrol tüm sayfaların V4 ile piksel düzeyinde eşleştiği anlamına gelmez.
- Gerçek cihaz ve Firestore emülatörü üzerinde test yapılmadı. Transfer, eşzamanlı stok değişimi, gerçek yazma izinleri ve tam form gönderimleri için P0_TESTING.md senaryoları açık.
- Commit, push ve deploy yapılmadı. Bu doğrulama uygulama kaynak kodunu değiştirmedi.

## Devam sırası

- [ ] İzole Firebase ortamında P0 kabul senaryolarını tamamla.
- [ ] Kullanıcının yerel inceleme notlarına göre ekran ayrıntılarını düzelt.
- [ ] Eski spawnEvents alanları veya önceki yerel kod ulaştığında geçmiş olayları yeni yapıyla eşleştir.


## Çift ve yavru modülü

- [x] Son işlevsel kontrolde tank bazlı stok okumada eksik ölüm sayısı ve ölüm zararı alanlarını düzelt.
- [x] Pasif tankı düzenlerken aktif duruma dönmesini engelle.
- [x] Mevcut form bileşenlerinde metin/seçim etiketlerini girişlerle ilişkilendir. Tarih ve sayı giriş türlerini uygula.
- [x] Mevcut breedingPairs alanlarını koruyan çift listesi, ekleme/düzenleme ve pasife alma.
- [x] + ile yumurta alma günü, isteğe bağlı yumurta sayısı ve hedef tank.
- [x] Yumurta sayımını yavru adedinden ayır, yavru yaşını serbest yüzüşten hesapla.
- [x] Net/tahmini/sayılmadı ayrımı, sayım, kayıp, tank değişimi ve kapatma.
- [x] Atomik boylama, birleştirme, kaynak bağlantıları ve hareket geçmişi.
- [x] Net sayımlı, satışa hazır yavrudan mevcut kendi üretim satış stokuna atomik aktarım.
- [x] Liste ve Analiz, filtre, dönem seçimi ve mobil kart görünümü.
- [x] Dashboard üretim sekmesinden çift ve yavru ekranlarına erişim.
- [x] BREEDING.md veri modeli ve kabul senaryoları.
- [x] AQUARIUM_3D_PLAN.md oda/set/tank eşlemesi ve entegrasyon aşamaları.
- [ ] Yeni koleksiyonlar için gerçek Firestore erişim kurallarını doğrula.
- [ ] İzole Firestore üzerinde eşzamanlı işlem, yetki ve ağ kesintisi kabul testleri.
- [ ] Eski spawnEvents kayıtlarını doğrulanmış alan eşlemesiyle bağla. Henüz toplu migrasyon yok.
- [ ] Genel yerleşim editörüyle yeni fiziksel envanterin taslağını oluştur. 3D henüz uygulamaya gömülmedi.

### Bu aşamanın kontrolleri

26 otomatik test geçti. TypeScript, lint ve build başarılı, büyük paket uyarısı devam ediyor. İzole bellek verisiyle çift oluşturma, yalnızca yumurta günüyle parti başlatma, serbest yüzüş ve sayım gönderimleri tarayıcıda tamamlandı. Yeni iki ekran 1920, 1440, 1366, 768, 390 ve 320 px genişlikte açıldı, Liste/Analiz geçişi ve sayfa taşması kontrol edildi. Ortak form değişikliğinden sonra kira ekleme regresyonu geçti.

Atomik aktarım testleri bellek taklidiyle yapılmıştır. Gerçek Firebase yazması ve kural dağıtımı yapılmadı. Commit, push, merge ve deploy yapılmadı. Kaynak değişiklikleri mevcut develop-v2 çalışma kopyasındadır.

## 24 Aralık 2026 · Yerleşim ön incelemesi

- [x] V3'te hızlı balık ekleme sonrasında set ekleme sorunu 1440 ve 390 px genişlikte incelendi. Balık işlemleri aktif kalıyor. Masaüstünde sol düğme yanıt vermiyor, üst düğme her iki genişlikte de kapalı. Yerleşimi düzenle ile yenilemeden devam edilebildi.
- [x] İzole web önizlemesinde pasif tankın satış seçimine girdiği ve 10 ücretli + 2 hediye için birim fiyat 25 TL iken toplamın 200 TL kaydedildiği doğrulandı. Başlangıçtaki tahmini 100 adet, işlem sonrasında tahmini 88. Kalemde stockId eksik.
- [x] AQUARIUM_3D_PLAN.md içinde eski tankları arşivde bırakma, sıfırdan fiziksel tank oluşturma, sürümlü plan, birden fazla kapı ve ortak işlem kuralları tanımlandı.
- [x] Satış hesabı, stok kimliği, aktif envanter kapsamı ve işlem tekrarı testleri izole ortamda geçti.
- [x] İki kapılı oda, üç yeni tank, tekrar açılabilen plan, sağ panel ve ortak satış akışı izole ortamda doğrulandı.
- [x] 2D editör, setin ön görünümü ve 3D oda aynı plan ile stoklara bağlandı.

## 24 Aralık 2026 · Yerleşim, düzenli gider ve filtre çalışması

- [x] Mevcut akvaryumu bölme, ayırıcıyı kaldırma ve aynı tankın farklı bölmeleri arasında taşıma. Eski tank kimliklerine ve ödeme belgelerine toplu yazma yapılmaz.
- [x] Kopyalama, kod devamı, klavye, hareketli balıklar, çok türlü stok, çok kaynaklı boylama, plan sürüm kontrolü ve stok yenilemesi.
- [x] Satışta 10 ücretli ve 2 hediye, 25 TL üzerinden 250 TL gelir ve 12 adet çıkış yapar. Tahmini bakiye tahmini kalır. Birleştirilmiş stokta işlem eski satır kimliğini korur.
- [x] Dashboard Özet ve Finans sekmeleri İstanbul’daki güncel ay için kira, Artemia, yem, doğalgaz, elektrik ve su kaydını denetler. Düzenli giderler dönem filtresinden bağımsızdır. Kira 13.000 TL ile açılır, kaydetmeden değiştirilebilir. Otomatik ödeme veya arka plan görevi yoktur. Eski Yem veya Diğer kayıtlarında açıklamada Artemia geçen satırlar yalnız Artemia gereksinimini karşılar.
- [x] Hızlı kayıtlar için `expenseMonths/{ay}-{kategori}` altında son belgeye işaretçi tutulur. Bir gider silindiğinde veya değiştiğinde bağlı belge yeniden kontrol edilir. Normal gider formu birden fazla yem alımını destekler. Yeni nakit gider ile bağlantılı `cash_transactions` kaydı tek işlemde yazılır. Eski bağlantısız nakit hareketleri otomatik eşleştirilmez.
- [x] Giderler formunda isteğe bağlı müşteri ve `relatedPartyId` filtresi, tahsilat müşteri seçimi, müşteri/şehir, tedarikçi, balık ve tank seçicileri. İlgili raporlarda kayıt seçimi ve dönem daraltma bir arada çalışır.
- [x] 35 izole otomatik test, TypeScript, lint ve test derlemesi geçti. 25 web rotası 1440 ve 390 pikselde açıldı. 22 sayfanın Liste ve Analiz geçişi denendi. Sayfa genişlikleri ekrana sığdı. Gerçek Firebase yazması yapılmadı.
- [ ] Yetki, kural, iki istemcide eşzamanlılık, eski mobil istemci uyumluluğu ve kesinti senaryolarını test Firestore üzerinde çalıştırın. Üretim bağlantısı test modunda da kullanılabilir.
- [ ] Fiziksel cihazlarda Safari ve 200 tanklık oda performansını ölçün. Giriş paketinin yaklaşık 4,15 MB, sonradan yüklenen 3D paketinin yaklaşık 530 kB olması derleme uyarısı üretir.
- [ ] Pilot öncesinde geçmişteki açık çift, yavru ve bağlantısız nakit kayıtlarını gözden geçirin. Eski stokların yeni tanklara otomatik aktarımı yoktur.
- [ ] Uygulama kabulü için `DEVELOP_V2_TEST_PLANI.md` içindeki adımları test ortamında işaretleyin.

## Gider kategorileri

- Yönetim menüsünde mevcut `expenseCategories` koleksiyonu kullanılmaktadır. Ad, açıklama ve aktiflik düzenlenebilir. Pasif kategoriler yeni girişlerde listelenmez. Eski giderlerdeki kategori yazısı korunur. Yeni giderler kategori adını metin olarak saklar.
- Düzenli giderler aktif katalog adını büyük/küçük harf ve Türkçe karakter eşleştirmesiyle bulur. Eksik kategori için yönetim ekranını açar. Kategori otomatik oluşturulmaz. Eski/yeni aynı adlı giderler aynı filtre ve rapor altında toplanır.

## Yerleşim editörü: oda ve köşe düzeltmeleri

- Oda/kat kaldırma işlemi görünür bir etiket ve açık onay penceresi ile çalışır. Alt set ve tankların yalnızca geometrisi kaldırılır; stok belgeleri ve sıra sayaçları korunur. Geri al desteklenir.
- Köşe düzenleme üst araç çubuğunda da erişilebilir. Seçilen köşe ve takip eden kenar vurgulanır; sürükleme, sayısal giriş, oklar (1/10 cm), ekleme ve silme desteklenir. Kapı bağlı duvarın topolojisi değiştirilmeden önce kapı taşınmalıdır.
- Boş katın çizim alanı açılır; kat sınırları ve yeni oda ekleme erişilebilir. Komşu oda görünümü korunur.

## Yerleşim editörü: set kopyalama ve ölçüler

- Ctrl/Cmd+C ve Ctrl/Cmd+V, ayrıca görünür Kopyala/Yapıştır düğmeleri seçili setin geometrisini yeni oda/katta yeni tank kimlikleri ve devam eden önek numaralarıyla oluşturur. Canlı stoklar kopyalanmaz; Ctrl+D mevcut çoğaltma kısayolu olarak kalır.
- Set ve akvaryum düzenleme formları çizim görünürken sağ panelde açılır. Ekleme formları modal kalır. Kaydet ya da iptal etmeden başka nesneye geçilmez.
- Set eni, derinliği ve raf başına toplam tank eni denetlenir; tank girişinde kalan en gösterilir. Eski fazla ölçülü taslaklar açılabilir ve düzeltilebilir, geçersiz plan uygulanamaz.

## Yerleşim editörü: doğrudan özellikler

- Kat, oda, set ve akvaryum seçildiğinde sağ panelde özellikleri doğrudan düzenlenebilir. Düzenle düğmesi veya modal gerekmez. Değişiklikleri Taslağa uygula ile kaydet; yeni nesneye geçilebilir, çizim kilitlenmez.
- Ekleme modallarında kaydırılabilir içerik ile İptal/Kaydet eylemleri ayrıldı; kısa ekranlarda da eylemler görünür.

## Raf bazında akvaryum yerleşimi

- Set ön görünümünde ve sağ panelde her raf için bağımsız Akvaryum ekle, tank listesi ve kalan en. Aynı rafta farklı en/derinlik/yükseklik girilebilir. Raf bazında ekleme sonrasında set seçili kalır.
- Mevcut setin raf adedi/yükseklikleri değiştirilirken mevcut tanklar yeniden şablonlanmaz. Yeni raflar boş açılır; tank bulunan rafı kaldırmak engellenir. İlk kurulumdaki eş ölçülü hızlı şablon korunur.
- Yeni tankın varsayılan otomatik konumu uygun boşluğu kullanır; alan parçalıysa sadece hedef raftaki tankları hizalar. Kimlikler, numaralar ve diğer raflar değişmez.

- Yeni set varsayılanları: 150 × 50 cm, metal, 3 raf, ilk raf 0 cm, aralık 70 cm, dönüş 270°, raf başına 1 tank. Konum odaya göre hesaplanır. Set eni/derinliği ve tank adedi değiştiğinde otomatik tank ölçüleri güncellenir; ardından kullanıcı kendi ölçüsünü girebilir.

## 25 Aralık 2026 · 3D gezinme

- Genel bakış (orbit) korunur; gezinme modunda WASD/oklar, sürükleyerek bakış, Q/E kamera yüksekliği, Shift hızlı hareket ve Esc ile genel bakış. Mobil webde basılı tutulan yön/yükseklik butonları var. Gezinmede geometri kısayolları devre dışıdır.
- Gerçek oda konturunda, döndürülmüş setlerin ayak izinde ve 15 cm kamera yarıçapıyla çarpışma denetimi. Dar/kapalı noktaya geçiş engellenir. Mini harita oda içi geçiş ve set önüne güvenli hızlı konumlanma sağlar. Odalar arası geçiş şu aşamada oda seçicisinden yapılır.
- Akvaryum seçimi ve canlı stok işlemleri korunur. Balık animasyonu durdurulabilir; WebGL açılmazsa önden görünüm kullanılabilir.

- Ana uygulama menüsü üst çubuktan masaüstünde de açılıp kapatılabilir. Yerleşimde Kat / Oda / Set ve Özellikler panelleri bağımsız gizlenebilir; çizim alanı genişler, paneldeki taslak form korunur.

## 3D görsel iyileştirme
- B görünümü: üstü açık cam, çerçeveden aşağıda şeffaf dalgalı su yüzeyi, taban ve arka ortada çift pipo temsili. Paylaşımlı malzeme/geometri ve iki WebP atlasıyla 16 balık görünümü; tür adı/kategori eşleme, boyuta göre temsil ve mevcut yüzme hareketi. Tanımsız türde veya görsel yüklenemediğinde eski geometrik balık kullanılır. Stok miktarını değiştirmez.

## İzole web test ortamı
- develop-v2 GitHub Pages için ayrı Vite modu, HashRouter, alt yol asset çözümlemesi ve yalnızca test build'inde çalışan tarayıcı-local Firestore uyarlaması. Canlı Firebase SDK/yapılandırması paketlenmez; connect-src 'none' ile veri bağlantıları ayrıca engellenir. Test verileri tarayıcıya özeldir, gerçek Firebase kurallarını veya cihazlar arası senkronizasyonu doğrulamaz. Ayrı Firebase projesi daha sonra güvenli kimlik doğrulamasıyla eklenebilir.

## 25 Aralık 2026 · Uçtan uca kontrol / finans veri bütünlüğü

- Pages izole derlemesindeki 26 iş rotası, boş ve sentetik finans kayıtlarıyla 1440 px ve 390 px tarayıcıda açıldı. Dış bağlantı ve sayfa istisnası gözlenmedi.
- Tedarikçi → 100 adet × 20 TL alış → 800 TL ödeme → 10 ücretli + 2 hediye × 35 TL satış (350 TL, stok 88) → kısmi tahsilat → kasa → kira ve kartlı su gideri senaryosu gerçek servisler ve Pages bellek uyarlamasıyla test edildi.
- Tahsilat/alış ödeme ve bağlı kasa belgesi aynı transaction içinde kaydedilir. İşlem kimliğiyle tekrar kaydetme tekilleşir, belge bakiyesi doğrulanır, eşzamanlı yeni istemciler belge revizyonu üzerinden çakışır. Tahsilatı silmek yeni bağlı kasa hareketini atomik kaldırır; eski bağlantısız veride ters hareket korunur.
- Ödemesi olan satış ve alış belge servisi seviyesinde düzenlenemez/silinemez. Bağlı yeni kasa kayıtları doğrudan kasa sayfasından silinemez. Kısmi ödeme/tahsilat formu tekrar gönderime karşı korunur.
- Ayrı Firebase kurulmadığından gerçek güvenlik kuralları, gerçek ağ kesintisi, eski mobil istemci eşzamanlılığı ve Firestore sorgu/index gereksinimleri henüz doğrulanmadı. Fiziksel iPhone/Safari, 200 tank yükü ve bütün 47 manuel kabul senaryosu ayrı aşamadır.
- Form düzeyinde yeni 20 balık alış ve satış, kısmi alış ödemesi ve kısmi tahsilat ile kasa ekranı da doğrulandı. 47 Node testi, TypeScript, lint, test build ve Pages build geçti; büyük paket uyarısı sürüyor.

## Ortak Firebase test modu

- `pages-firebase` modu ayrı `bomakvaryum-test` projesi için eklendi. HashRouter ve alt yol korunur. Canlı konfigürasyon alias dışında kalır, build doğrulaması canlı proje kimliğini reddeder. Yerel-only Pages yedeği korunur.
- Cloud modunda Firebase Authentication oturumu Redux kaynağıdır; sahte token veya URL parametresi ile oturum açılamaz. Oturumsuz erişim kontrolü ve giriş sonrası sunucu erişim kontrolü eklendi. İşlem kullanıcısı ile giriş hesabı ayrıdır; yeni test operatörü parola saklamaz.
- `TEST_FIREBASE.md` kurulum, UID bazlı kural ve etkinleştirme adımlarını içerir. Gerçek Firebase hesabı ve Rules doğrulanmadan ortak mod etkinleştirilmez. Gerçek Firebase yazma ve uçtan uca ortak test henüz yapılmadı.

## Paylaşımlı testin etkinleştirilmesi
- Kullanıcı mevcut açık test kurallarıyla ilerlemeyi seçti. Cloud girişinde gerçek Authentication korunur; oturumsuz okuma nedeniyle uygulamayı durduran ön kontrol kaldırıldı. Bu, veritabanı yetkilendirmesi sağlamaz. Yalnız sentetik test verileri kullanılacak. Canlı kurallar değiştirilmedi.
- Bağlantı kontrolünde ayrılmış belge adı yerine qa-access-probe kullanıldı. Pages varsayılanı ortak test modudur; BOM_TEST_FIREBASE_ENABLED=false ile yerel yedek açılabilir.

## 25 Aralık · Ortak Firebase üzerinde gerçek arayüz turu
- Pages cloud sürümünde giriş yapılarak QA Ekran Pet müşteri eklendi; arama 3→1 kayıt, şehir Ankara→İzmir düzenlendi; müşteri filtresi temizlendi.
- Ekrandan QA Alt kat / QA Üretim odası / QA E seti (E1–E3) oluşturuldu, taslak kaydedildi, yeni envanter uygulandı. 150 cm sete 151 cm tank HTML doğrulamasınca reddedildi.
- Alış formu: QA Tedarikçi, E1, 100 Silver × 20 TL = 2.000 TL. Kısmi ödeme 800 TL; kalan 1.200 TL. Ödemeli belgenin düzenle/sil düğmeleri kapandı.
- Satış formu: QA Ekran Pet, 10 ücretli + 2 hediye × 35 TL = 350 TL; maliyet 240 TL, brüt kâr 110 TL. Tahsil et kısayolu üzerinden 100 TL alındı; kalan 250 TL. Stok sayfası 88 adet / 1.760 TL. Kasa −700 TL; iki bağlı hareket.
- İşlem kullanıcısı QA Operatör eklenip Dashboard kira formunda 13.000 TL nakit kaydedildi. Uyarı 6→5. Giderler listesi ve analiz 13.000 TL. Müşteri filtresinde 0 kayıt, temizleyince 1. Kasa akış raporu toplam −13.700 TL (QA Operatör gideri dahil tüm kullanıcılar).
- Sekiz rapor kartı açıldı; satış/kâr/stok/müşteri/tedarikçi/gider/kasa/bölge örnek rakamları karşılaştırıldı. Müşteri raporunda 2025 filtresi sıfır; tüm dönemlere dönüş denendi.
- QA18 çift oluşturuldu, + ile yalnız yumurta tarihi girildi, yavru sayılmadı olarak göründü. Serbest yüzüş ve net 100 sayım formları tamamlandı. Satış stoku ayrı kaldı.
- QA Ekran Tedarikçi ve QA Ekran Tropikal kategori eklendi. QA Ekran Lepistes türü kategori + Medium ile eklendi, bağlantısız test türü arayüzden silindi. QA Bakım gider kategorisi eklendi ve pasife alındı.
- Bulunan eksik: alış kaleminde kategori adı stok kaydına taşınmıyordu. Yeni alışta kategori metni saklanır; eski boş stok etiketleri katalogdan yalnız okuma sırasında tamamlanır. Tarihçe yeniden yazılmaz.
- Sınırlar: cloud tarayıcı WebGL Disabled hatası verdi; 3D gezinme testi yapılamadı, fallback mesajı görüldü. Aynı plan başka oturumda değişince Günceli aç uyarısı çıktı; başka oturumun çizimi ezilmedi. Fiziksel iPhone, 200 tank, tüm taşıma/boylama/bölme ve ağ kesintisi senaryoları bu UI turunda tamamlanmadı. Bütün sayfa/işlem kombinasyonları bitmiş sayılmaz.

## 25 Aralık · Fahris test maskotu
- Kullanıcının paylaştığı fotoğraftan şeffaf PNG balık maskotu üretildi. Pages/Pages-Firebase sahnesinde yalnız tam “Fahris” tür adıyla eşleşir; diğer modlarda normal balık fallback'i korunur. Paylaşımlı doku ve mevcut instanced yüzme animasyonu kullanılır.
- Tür kaydı ve E3'e 3 net adet stok, ortak test Firebase ortamında gerçek arayüz formlarından eklendi ve başarı mesajları/listedeki kayıt doğrulandı. Canlı kayıt yazılmadı.
- 49 Node testi, TypeScript, lint, test ve Pages-Firebase derlemesi kontrol edildi. Cloud tarayıcının WebGL kısıtı nedeniyle sahnedeki görsel/yüzme doğrulaması kullanıcının cihazında yapılmalı; bu ekleme kalan uçtan uca senaryoları tamamlamış sayılmaz.

## 25 Aralık · Yavru / fiziksel bölme / boylama UI kabul turu
- Ortak Firebase testinde QA18 net 100: 40 E3'e ayrıldı (60+40), E2'ye taşındı. Farklı tankta birleştirme reddedildi; aynı tankta 60+40=100 oldu, kaynak parti kapandı.
- Satışa hazır partiden 70, E3'te ekrandan oluşturulan net 1 kendi üretim Silver hedefine aktarıldı. Parti 30, stok 71. Tekrar 70 aktarımı yetersiz adet hatasıyla reddedildi.
- E3 fiziksel olarak 75/75 cm bölündü. Fahris 3 ve Silver 71 solda kaldı, sağ boştu. Silver 20 sağa taşındı: 51+20. Ayırıcı kaldırılınca 3+51+20 tek fiziksel alanda ve ayrı geçmiş anahtarlarında korundu.
- İki Silver kaynak grubu (51+20), 10 Satış üstü / 20 Satış / 30 Satış altı / 11 Piç olarak dağıtıldı; son grup E1'e gitti. 70/71 eksik net dağıtım reddedildi; tam dağıtım toplamı korudu. Bu tur dört kaynak tank senaryosunun birebir tekrarı değildir.
- Yerleşimden 2 net Silver eklenince Satış grubu 20→22 oldu; ardından Set ekle formu açıldı, eski panel kilitlenmesi tekrarlanmadı.
- Set kopyala/yapıştır düğmeleri E7–E9 kodlu stok taşımayan taslak kopya oluşturdu. Sağ ok X=310→311; Delete silme onayını açtı. Kopya kaldırıldı, üç geometri işlemi geri alındı; kayıtlı plan uygulanmadı. Ctrl+V bulut aracının sanal pano kısıtından doğrulanamadı.
- Düzeltmeler: yavru birleştirme hedefleri yalnız aynı aktif tank/bölmedeki sayılmış açık partiler; işlem değişince eski hedef seçimleri temizlenir. Boylama ortak doğrulaması hem serviste hem onaydan önce çalışır.
- Konuşulacak akışlar AKIS_NOTLARI.md içinde. Fiziksel telefon, WebGL/3D, 200 tank, ağ kesintisi ve iki bağımsız istemcide eşzamanlı yazma bu turda doğrulanmadı. Açık test kuralları sebebiyle yetki kabulü yapılmış sayılmaz.
- Geri alma etiketi düzeltmesi: yayımlanmış planla sıralamadan bağımsız içerik karşılaştırılır. Tüm değişiklikler geri alınca plan güncel görünür; temiz yerel kurtarma kopyası da yazılır. Gerçek geometri ve kod sayacı değişiklikleri hâlâ değişiklik sayılır.

## Üretim geçmişi ve kullanım akışı · planlama

- Görüşmede kararlaştırılan çift yaşam döngüsü, 4–7. gün kontrolü, ilk büyütmeye çıkış ölçümü, karışım sonrası analiz sınırı, İş takibi, sade yerleşim modları ve hızlı satış URETIM_GELISIM_PLANI.md içine yazıldı.
- Kod incelemesi: çift kimlikleri tür kataloğunu gösteriyor; eş değişimi geçmişi yok. Transferde bağımsız ilk çıkış ölçümü yok. Koleksiyonlar tümüyle çekiliyor. estimatedPrice alanı ve satış önerisi zaten mevcut.
- Bu aşamada yalnız dokümantasyon oluşturuldu; yeni özellik uygulanmadı, Firebase kaydı değiştirilmedi, commit/push/deploy ve uygulama testi yapılmadı.

## Onay sonrası · üretim geçmişi ve hızlı kullanım

- Çiftte tarihli ölüm/satış/emeklilik kapatması ve aynı türde de çalışabilen eş değişimi eklendi. Eski çift kapanır, farklı kodlu yeni çift açılır; yumurta kayıtları eski eşleşmede kalır. Normal düzenleme eş/durum geçmişini değiştiremez.
- Yeni partiler takip sürümü taşır. İlk kontrol bekliyor/serbest yüzüş/başarısız olarak kaydedilir; sonradan sayım ilk ölçümü değiştirmez. Mevcut adet biliniyorsa ilk kontrol girişi güncel miktarı sıfırlamaz. İlk büyütmeye çıkış net/tahmini miktarı ve kaynak çift/gün/hedefi sabitler. Net toplam farklıysa önce açık sayım düzeltmesi gerekir.
- Bölme öncesi/sonrası ilk çıkış ve birleştirmede çift sayım engellendi. Karışım tarih aralığı ve kaynak ölçümleri korunur; sonradan kayıp/satış çiftlere kesin oranla dağıtılmaz.
- İş takibi rotası ve dashboard özeti eklendi. 4–7. gün kontrolü, ertesi güne bırakılan belirsiz sonuç ve üç açık olumsuz sonuca tek inceleme satırı var. Eski belgeler otomatik dönüştürülmez veya uyarı üretmez. Görev erteleme/tamamlama geçmişi ayrı aşama.
- Yerleşimi düzenle / Balıkları yönet ayrıldı. Balık modunda sürükleme kamera kaydırır, seçim/çift tık korunur; geometri kısayolları ve ekleme araçları gizlenir. Balık paneli tank seçilince açılır, daha geniştir. Temiz uygulanmış planda balık modu, yeni/kirli taslakta düzenleme modu açılır.
- Satış boyundaki stok grupları kalan adet ve önerilen fiyatla üstte sunulur. Hediye dahil sepetteki miktar öneriden düşer. Mevcut estimatedPrice kullanılır; açık sıfır fiyat korunur.
- Hareketler ve eşleşme olayları yalnız açılan detayın kimliğiyle sorgulanır. Ana listelerin tam sayfalaması ve özetler henüz yapılmadı.
- 62 Node testi geçti; bunlardan biri DOM simülasyonunda balık modunda seçim/çift tık, sürükleyerek kaydırma ve geometriyi değiştirmemeyi doğrular. Servis testleri çift yaşam döngüsü, iki ölçüm, belirsiz sonuçlar, karışık yaş ve çift sayım sınırlarını kapsar.
- Yeni manuel kabul kutuları DEVELOP_V2_TEST_PLANI.md içinde; uygulanan/kalan ayrımı URETIM_GELISIM_PLANI.md içinde. Bu turdaki testler gerçek Firebase/UI/ağ/iki istemci/iPhone/WebGL kabulü değildir. Canlı veriye yazılmadı.
- Son kontroller: 62/62 Node testi, TypeScript, lint, build-test ve build-pages-firebase geçti. Büyük paket/dinamik import uyarıları sürüyor. Yayın sonrası arayüz kabulü aşağıda ayrıca kaydedilecek.


## Yeni üretim sürümü · Pages ve ortak Firebase UI sonucu

Kod revizyonu `488dd900a41e08d7db75d6813e29b7307914a57a`, Pages iş akışı `51813658473`: build ve deploy başarılı. 62 Node testi, TypeScript, lint ve Pages-Firebase izolasyon kontrolü GitHub'da da geçti.

- [x] Temiz yerleşimin balık modunda açılması, set/tank seçimiyle stok paneli; düzenleme modunda geometri formu. Plan değiştirilmedi.
- [x] QA Üretim 25 (Silver/Silver, E2) → 21 Aralık yumurta → 25 Aralık 4 günlük kontrol işi.
- [x] İşten serbest yüzüş ve tahmini 500 girişi; bekleyen kontrolün kapanması.
- [x] İlk büyütmeye tahmini 400 / E3: ilk kontrol 500 ve çıkış 400 ayrı kaldı; otomatik kayıp oluşmadı. Parti geçmişi açılarak okundu.
- [x] Aynı tür erkek değişimi → QA Üretim 25B. Eski çift kapandı, tarihli geçmiş/sonraki çift bağlantısı korundu. Yavru eski QA Üretim 25'e bağlı kaldı. Yeni yumurta düğmesi yalnız yeni eşleşmede açık.
- [x] Satış önerisinden E3 Silver 22 × 35 TL seçildi. Sepette 10+2 hediye sonrası öneri 10, toplam 350 TL. Form iptal edildi; yeni satış kaydedilmedi.

QA verileri yalnız bomakvaryum-test içinde bırakıldı. Canlıya yazılmadı. Bu ek tur, üstteki tüm manuel kabulün veya 3D/telefon/yük/eşzamanlılık testlerinin tamamlandığı anlamına gelmez. Ayrıntılar URETIM_GELISIM_PLANI.md içinde.

## Üretim damızlığı · fiyat kapsamı

- Boy grubu ile kullanım amacı ayrıldı. Çift/koloni için `purpose=breeding`, satışa ayrılan damızlık dahil stok için `purpose=sale`. Mevcut belgeler otomatik dönüştürülmedi.
- Stok ekleme formlarında seçim ve Yerleşim/Stok Yönetimi'nde atomik kullanım amacı değişimi eklendi. Miktar, sayım niteliği, maliyet ve tarihsel stok kimlikleri korunur; amaç değişimi hareket olarak kaydedilir.
- Dashboard/akvaryum özeti/stok raporu tahmini satış değeri ve potansiyel kârda üretim damızlıklarını dışlar. Hızlı satış önerilerine girmezler. Geçmiş finans belgeleri değişmez; satışlık damızlık fiyat hesabında kalır.
- Taşıma amacını korur, yeni alım anahtarları farklı amaçları karıştırmaz. Farklı amaçlı grupların sessiz boylama birleşimi ve yavrudan üretim damızlığına satış stoku aktarımı engellendi.
- 69 otomatik test geçti. TypeScript ve lint geçti. Yeni UI kabulü aşağıda ayrıca kaydedilecek; canlı kayıtlar değiştirilmedi.

## Hacim uyarıları ve üretim takibinin devamı

- Tank geometrisine isteğe bağlı su seviyesi ve kullanıcı adet eşiği; form/panel ve stok işlem ön kontrollerine brüt/geometrik su litresi ile tür/boy/sayım belirsizlik uyarıları eklendi. Evrensel litre/balık kapasitesi üretilmez. Ölçü/yerleşim verisi değiştirilmedi.
- Boş tanka doğrudan yavru stok aktarımı, tahmini niteliği ve kaynak/yaş aralığını koruma; bilinmeyen yaşlı grupla karışımda belirsizlik işareti eklendi.
- İş erteleme, inceleme tamamlama, yeniden açma ve gerekçeli durum geçmişi; eski ölçümün orijinalini koruyan sayım düzeltmesi eklendi.
- Yavru listesinde 50 kayıtlık sunucu cursor sayfalaması ve kısmi analiz kapsam uyarısı var. Yerleşim yalnız açık yavru partilerini sorgular. Çift analizi/iş özetlerinde tüm ilgili kayıt okuması henüz sunucu özetine dönüşmedi; tüm projede sayfalama bitti diye değerlendirilmemeli.
- Kabul listesi DEVELOP_V2_TEST_PLANI.md, biyolojik sınırlar TANK_WARNINGS.md içindedir. Bu turda canlı veriye ve diğer sohbetin ölçü krokisine yazılmaz. Yeni gerçek UI kabulü ve yayın sonucu doğrulanınca ayrıca kaydedilecek.
- Son yerel doğrulama: 79/79 Node testi, TypeScript, lint, build-test ve build-pages-firebase geçti. Özel adet eşiği hiçbir yerde otomatik güvenli balık kapasitesi olarak sunulmaz. Büyük JS paket uyarısı sürer.
- Ek doğrulama: açık serbest yüzen yavrular yerleşim yüküne katıldı, yumurta ve kapanmış parti dışarıda kaldı. 80/80 test, TypeScript, lint ve build-test geçti. İlk CI gönderiminde iki tip/form dosyası eksik olduğundan dağıtım yapılmadı; tamamlanıp kaynak dosyaları uzak ağaçla karşılaştırıldı.

## Yayın ve ekran kabulü

`cf234fc3c0ed1dd66c3d0dd25efee33abc9bc5af` / `51823721075` başarılı. 80 Node testi, TS, lint ve Pages-Firebase derleme/izolasyon GitHub CI'da geçti. Gerçek test UI'da QA Hacim 25 için ertele/yeniden aç, 500 kontrol → 400 büyütme → 100 satış stoku / 300 kalan doğrulandı. E4 paneli stok+yavru toplam 410; ekleme önizlemesi 435; 375 L brüt, 40 cm suyla 300 L ve 51 cm uyarısı görüldü. Geometri denemesi ve 25 balık önizlemesi iptal edildi; plan değiştirilmedi. Ayrıntılı kabul/sınırlar URETIM_GELISIM_PLANI.md içinde.

## Kroki JSON yükleme düzeltmesi

- Ölçü envanteri (kat → oda → bölge → set → raf → tank) ile düz çizim JSON formatı ayrıldı. İkisi de Kroki aç ile alınır; bozuk/uyumsuz dosya açık hata penceresi gösterir. Tarayıcının native confirm penceresi yerine dosya adı, adetler ve belirsizlikleri gösteren uygulama içi önizleme var. Taslakta aç onayına kadar çizim değişmez.
- Kullanıcının tercihiyle koordinatsız odalar/setler geçici düzende oluşturulur. Bilinen ölçüler ve kaynak etiketleri korunur. Eksik boyutlar yalnız çizimde temsili 60×40×30 ile doldurulur, işaretlenir; litre hesabı ölçü teyidine kadar kapalıdır. Başlangıç bölme sayıları yeni tanklarda korunur; eski stok/bölmeler değişmez.
- Mevcut ölçü dosyası yerelde 2 kat, 5 alan, 43 set, 202 fiziksel tank ve 12 eksik ölçülü tank olarak doğrulandı. 43 setin kapasite kontrolü geçti. Kullanıcının kaynak JSON'u repoya eklenmedi. 84 Node testi, TS ve lint geçti; Pages sonucu ayrıca doğrulanacak. Kayıtlı ortak plan bu düzeltmeyi hazırlarken değiştirilmedi.

## Raf hesabı
- Otomatik setlerde tank tabanı yüksekliği ayak, tahta, üst boşluk ve raftaki en yüksek tanktan hesaplanır. Başlangıç ölçüleri 5, 10 ve 20 cm. Boş rafın tank yüksekliği düzenlenebilir.
- Kayıtlı manuel raflar kendiliğinden değişmez. Yeni yavru odası setlerinde manuel giriş varsayılandır. JSON ayarları içe aktarma ve kopyalamada korunur.
- Tarayıcıda 390 ve 1366 piksel genişlikte izole form ile FF9 düzenleme, yavru raflarının korunması ve yeni set hesabı denendi.

## 26 Aralık 2026 · Yerleşim editörü ve Kroki 40

- Katı çoğalt ile oda, kapı, set ve tank geometrisi yeni kimliklerle kopyalanıyor. Raf ekleme ve üstte raf çoğaltma ayrı işlemler. Stok ilişkileri kopyalanmıyor.
- Kat, oda, set ve akvaryum araması, tıklanabilir konum yolu, görünüm değiştirirken tankı geri seçme ve 2D ön yüz işareti eklendi. Yeni tank ve sette başlangıç bölmeleri seçilebiliyor. Üst çubuktaki Akvaryumu böl taslakta eşit bölmeleri, uygulanmış tankta mevcut stok bağlantılı işlemi açıyor.
- Kroki 40 temelindeki dosyada FF4–FF16 ve O1–O2 çevrildi. FY9 üç rafa çıkarıldı. Yeni iki tank için 200 × 40 × 40 cm ve yedişer göz varsayımıyla 43 set, 201 tank, 231 alan. 39 otomatik ve 4 manuel set doğrulandı.
- 88 Node testi, TypeScript, lint, test ve Pages derlemeleri geçti. İzole Pages ortamında 1440 ve 390 pikselde içe/dışa aktarma, kat ve raf işlemleri, bölmeli tank ekleme, kaydetme ve yeniden yükleme, uygulama, bölme, arama ve 2D/3D geçişleri denendi.
- Saha kontrolü bekleyen ölçüler cm cinsinden FF13–FY4 270 (bildirilen en çok 170), K5–kapı 249 (bildirilen 79), FF15–FF17 130, FF10–FF7 115, FF4–FF1 105, FY6–FY2 195, FY7–FY1 180. FF9 yanı kolon ve havuz temsili.

## Test envanterini yeniden başlatma
- Yerel Pages ve bomakvaryum-test ortamlarında Yeni test envanteri başlat ile yüklenen plan ayrı bir envanterde açılır. Eski tanklar arşivlenir. Kodlar bölge öneki, dosyadaki set sırası, raf ve soldan sağa konuma göre yeniden üretilir. Aktif stok veya üretim bağlantısı varsa uyarı gösterilir; kullanıcı “Anladım, yine de başlat” kutusunu işaretlerse başlatılır. Eski kayıtlar silinmez.
- Kullanıcı onayı öncesinde eski ve yeni adetler gösterilir. Güncel stok ya da aktif üretim bağlantısı varsa ek onay kutusu işaretlenmeden işlem başlamaz. Normal Kroki aç mevcut sayaçlardan devam eder.
- İzole tarayıcıda 1440 ve 390 px genişliklerde 403 aktif tank, iptal, 201 tanklı yeni envanter, yeniden yükleme ve tekrarlı işlem denendi. Y1–Y48 dahil bütün kodlar ve geometri karşılaştırıldı. Ortak Firebase ortamına yazılmadı.

## Plan uygulandıktan sonra çalışma modu
- İlk kurulum, plan güncellemesi ve yeni test envanteri başarıyla tamamlandığında Balıkları yönet açılır. Taslağı kaydet, Vazgeç ve başarısız yazma durumlarında düzenleme sürer.
- İzole tarayıcıda 1440 ve 390 pikselde ilk uygulama, güncelleme, iptal, taslak kaydı, yazma hatası ve tekrar deneme kontrol edildi.

## Listelerde silme ve toplu silme
- Tanklar, tank stokları, çiftler, yavru partileri, balıklar, balık kategorileri, satışlar, alışlar, müşteriler, tedarikçiler, giderler, gider kategorileri, tahsilat geçmişi ve kasa hareketlerinde satır silme, onay kutusu, Tümünü seç ve Seçilenleri sil var.
- Kullanımdaki kayıtlar silinmez ve nedeni gösterilir. Stok yalnız 0 adet, sayılmış, ölümsüz ve satış/alışta geçmiyorsa silinir. Ödemeli, mutabakat bekleyen ve bağlı kasa kısıtları korunur.
- `tests/delete.cjs` ve yerel Pages modunda stok sayfası kontrol edildi. Diğer sayfalar tarayıcıda tek tek denenmedi. Ortak Firebase ortamında silme izinleri doğrulanmadı.
- Not: Aynı klasörde ikinci bir Vite sunucusu açmak ortak `node_modules/.vite` önbelleğini bozar; çalışan sunucuda 3D görünüm `504` verir.

## Analiz listelerinde ilk 5
- Panel Stok sekmesinde net ve tahmini tür listeleri tank listelerinden önce. Ortak analiz listeleri ilk 5 satırı gösterir; fazlası Daha fazla ile sağ drawer'da açılır.
- `tests/breakdown.cjs` eklendi. Testler, TS, lint, derleme ve masaüstü/mobil web kontrolü henüz çalıştırılmadı; editörde değişen kaynak dosyalarda hata görünmüyor.

## Modal işlem düğmeleri
- Form ile sarılı modallarda (balık ekle/taşı/sat, gider kategorisi, aylık gider) alttaki düğmeler kırpılıyordu. Ortak `bom-editor` stilinde düzeltildi.
- Yerel Pages statik derlemesinde 390 ve 1280 px genişlikte balık ekle ile diğer ekleme modalları denendi. Tahsilat, kısmi ödeme ve düzenleme modalları ayrıca açılmadı; bunlarda düğmeler formun içinde değil.

## 27 Aralık · Açılış stoku, üretim girişi ve kroki kullanım kolaylığı
- Yerleşim ve stok sayfası ortak giriş formunu kullanır. Kategoriye göre tür, boy, net/tahmini/sayılmadı ve kaynak bilgisi; tarih ve çift zorunlu olmayan açılış stoku. Çift modunda gerçek çift belgesi ve iki balık; koloni modunda satış değerinden ayrı damızlık stoku ve kalıcı koloni işareti. Eski kayıtlar değiştirilmez.
- Tür kataloğunda boy bazlı fiyatlar; stok girişi sırasında isteğe bağlı fiyat hatırlatma stok transaction'ına dahil. Satış önerisinde varsa katalog boy fiyatı önceliklidir; eski stok değerleri topluca yeniden fiyatlandırılmaz.
- Ortak seçim alanları ve tank/bölme seçimleri yazıyla aranır. Mevcut fiziksel bölüm iki özel genişlik veya üç ve daha fazla eşit alana tek transaction ile bölünür; eski slot kimliği seçilen alanda korunur.
- 2D setlerde dolu/toplam alan ve çift/damızlık grubu özeti, önden ve 3D görünümlerde tür/adet/boy etiketi, temsili yoğunluk ve mevcut tür görselleri. Çift/yavru verileri yalnız fiziksel görünümde stoklara eklenir; satış stoku oluşturulmaz.
- Sağ panelde net/tahmini adet, boy ve üretim etiketleri; ölçü notları ve tank bilgisi ikon ile açılır. Balık ve bölme işlemleri sağa, gezinme tuşları sahne içine taşındı.
- Otomatik testler: 96 (açılış fiyatı, koloni taşıma, üçlü bölme, çift ve yoğunluk dahil). Gerçek Firebase yazması yapılmadı; fiziksel telefon ve büyük yerleşim performansı ayrıca doğrulanmalı.

## 27 Aralık · Yerleşim kullanım geri bildirimleri
- 2D set gövdesi nötr; dolu alanlar bölmeli yeşil/gri çubuk ve dolu/toplam etiketiyle ayrılıyor. Etiketler set ölçüsüne uyarlanıyor. Balık modunda komşu oda tıklanarak doğrudan seçilebiliyor.
- Önden görünüm mevcut tür görselleriyle hareketli, duraklatılabilir akvaryumlar gösteriyor. 3D ve önden görünümde temsili balık sayısı yoğunluğa, balık boyutu boy grubuna bağlı; gerçek sayılar etikette, çizim bütçesi sınırlı.
- Balık yönetiminden onayla akvaryumu plandan kaldırma doğrudan güncel planı uyguluyor; stok, çift ve satış bağlantıları korunuyor, tank yerleştirilmemiş kalıyor. Son tankı kaldırmak desteklenmiyor. Aramalı seçimde iç çerçeve kaldırıldı.
- Kullanıcı talebiyle varsayılan oda yüksekliği set ekleme/düzenleme ve üst raf işlemlerinde engel değil; raflar arası çakışma, en ve derinlik kontrolleri devam ediyor. Oda ölçüsü değiştirilmedi.
- 98 otomatik test, TypeScript ve lint geçti. Ortak Firebase'e yazılmadı; gerçek tarayıcı/WebGL ve fiziksel telefon kontrolü yapılmadı.

## 27 Aralık · Odalar arası hızlı seçim ve raf etiketleri
- Balık yönetiminde 2D komşu oda setleri doluluklarıyla görünür ve seçilebilir. Bir set seçildiğinde ön görünüm açılır; tek tanklı setin tankı otomatik seçilir. Düzenleme modunda komşu setler hareket ettirilemez; Komşular kapalıysa diğer oda setleri gizlenir.
- 3D stok tabelaları rafın koridor tarafındaki ön yüzüne taşındı. Raf tahtası sığ tank etiketlerini örtemez; etiket tıklaması kendi tank bölmesini seçer. Çok satırlı tabelada en-boy oranı korunur ve tekrar eden damızlık sözcüğü kaldırıldı.
- 99 otomatik test (komşu set dönüşümü, seçim, komşu görünürlüğü ve etiket geometrisi dahil). Firebase verileri değiştirilmedi. Gerçek tarayıcı/WebGL ve fiziksel cihaz kontrolü Chromium kurulum eksikliği nedeniyle yapılmadı.

## 27 Aralık · Çoklu balık girişi, yanlış stok düzeltme ve animasyon
- Yerleşim ve stok listesi tek hedef için 1–20 grup girişini paylaşır. Her grubun türü, boyu, sayımı, amacı, kaynağı ve fiyatı ayrı; kartlar katlanabilir. Bir üretim çifti ve stok/koloni grupları tek transaction içinde doğrulanıp kaydedilir. Aynı stok kimliğine gelen satırlar ağırlıklı maliyetle birleşir, fiyat hatırlatma birleştirilir; hatalı satır/çift tüm yazmayı durdurur.
- Stok kartındaki silme ikonu yalnız seçilen yanlış stok miktarını düşürür; sıfırlanan belge geçmiş kimliğiyle korunur. Ölüm, satış ve alış oluşturulmaz; düzeltme tankMovements kaydına yazılır. Sayılmamış grup da kaldırılabilir. Çift kartı mevcut silme kısıtlarıyla yalnız bağlantısız yanlış çiftin kaldırılmasını sağlar.
- TextField etiketinin boş/dolu/fokus dönüşümü kaldırıldı ve etiket sabit dış konuma alındı. Önden görünümde temsili örnek sayısı en fazla 24, 3D'de en fazla 30 (sahne bütçesine göre daha az). Daha uzun, kavisli yüzme ve dönüş yönü eklendi; gerçek stok miktarı etikette korunuyor. Ön görünümde çoklu grup satırları üst üste binmez.
- 103 otomatik test (tek transaction, tekrar deneme, fiyat/çift çakışması, stok düzeltmesi, çoklu form etkileşimi dahil). Firebase üzerinde çalışma yapılmadı; gerçek tarayıcı/WebGL ve fiziksel cihaz kontrolü Chromium kurulum eksikliği nedeniyle yapılmadı. Hızlı seçim kutuları kullanıcı isteğiyle yalnız tasarım görüşmesi aşamasındadır.

## 27 Aralık · Gold melek ve yüzme sınırları
- Yeni şeffaf 512×512 WebP Gold melek görseli; beyaz gövde, altın sarı kafa, açık yüzgeçler. Gold/Golden/Altın Melek isimleri 2D ön ve 3D görünümlerinde bu görsele bağlanır; mevcut görseller değişmez.
- Önden görünümde her tank bölümünün su alanı ayrı SVG clipPath ile sınırlandı, ayna dönüşü balığın kendi viewport merkezinde. 3D yüzme eksenleri, gövde ölçüsü ve cam payı dahil edilerek genlik sınırlandırılıyor.
- Otomatik testlerde görsel eşleşmesi, clipPath ve her eksenin sınırı kontrol edildi. Gerçek tarayıcı/WebGL ve fiziksel cihaz doğrulaması yapılmadı; Firebase'e yazılmadı.

## 27 Aralık · Seri stok girişi
- Stok/çift/koloni, kategori, tür ve boy grubu kısa seçim kutularına dönüştürüldü. Türler üç sütun; uzun tür listelerinde arama var. Sayı alanı elle düzenlenebilir, ±1 ve +10/+50/+100 kısayolları var; sayım, amaç ve kaynak özetin altından açılır.
- İsteğe bağlı sonraki tank/bölmeye geçiş, başarılı kayıttan sonra doğal isim sırasındaki hedefi açar. Tek grubun seçimleri korunur, adet/çift kodu ve fiyat hatırlatma sıfırlanır; çoklu gruptan sonra yeni boş grup açılır. Bir sonraki kaydetme yeni işlem kimliği kullanır.
- Canlı stok ve çift verileri değiştirilmedi; bölmelerin bağımsız D1/D2 isimlendirmesi ayrı eşleştirme/onay gerektirir.
- 105 otomatik test, TypeScript, lint ve test derlemesi başarılı; gerçek tarayıcı ve fiziksel mobil cihaz kontrolü yapılamadı.

## 27 Aralık · Bölme numaralandırma, deneme çiftleri ve kompakt giriş
- Güncel odada Bölme numaraları önizlemesi fiziksel tank kodu sırasına göre bölmelere D1, D2… etiketleri verir. Açık onaydan sonra yalnız tank bölme etiketleri, versiyonu ve odanın sıralı numara kuralı değişir; stok, yumurta, çift kimlikleri ve fiziksel tank kodları değişmez. Yeni bölmeler mevcut etiketleri değiştirmeden yeni numara alır. Stok okuma, arama, önden ve 3D görünüm yeni etiketi kullanır.
- Yeni çift girişinde Deneme çifti ve tarih; mevcut aktif çiftte Deneme başlat. 20/30. gün kontrol notu, 40. gün kapanmayan karar uyarısı; üretime alma tarihi sonrası yumurtalar üretim performansına dahil edilir. Eş değişiminde devam eden deneme yeni eşleşme için yeniden başlar. Yumurta/yavru kayıtları silinmez.
- Seçili kategori, tür ve boy tek satıra katlanır ve yeniden açılabilir. Adet/fiyat yan yana, çiftte dişi/kod ayrıntı altında; farklı tür/kod değiştirilebilir. Önceki toplu giriş, hızlı adet ve sonraki tanka geçme korunur.
- Canlı Firebase verisi değiştirilmedi. Bölme numarası uygulaması kullanıcıya bırakıldı.
- 107 otomatik test, TypeScript, lint ve test derlemesi başarılı. Gerçek masaüstü/mobil tarayıcı ve fiziksel cihaz doğrulaması Chromium eksikliği nedeniyle yapılmadı.

## 27 Aralık · Tank ataması filtresi
- Damızlık çiftlerde Tank durumu: tümü, atanmış ve atanmamış (adetli). Yalnız tankId bulunmayan kayıtlar atanmamış sayılır; eski/mükerrer olduğu varsayılmaz. Var olan tank kimliği silinmiş/arşivlenmiş olsa bile otomatik olarak atanmamış sayılmaz.
- Tank filtresi değiştiğinde tablo seçimi sıfırlanır; toplu silme yalnız görünür ve silme engeli bulunmayan kayıtları kapsar. Mevcut yumurta/yavru/eşleşme geçmişi korumaları korunur. Canlı kayıt silinmedi.
- 2D kat/oda/ön görünüm kamerası aynı yerleşim ekranı oturumu boyunca envanter, mod, görünüm, kat, oda ve set anahtarıyla ayrı saklanır. Oda → set/3D → oda dönüşünde zoom, kaydırma ve komşu seçimi geri yüklenir; Ortala açıkça kamerayı sıfırlar. Diğer odaların farklı koordinatları etkilenmez. DOM testinde gerçek remount, zoom, pan, komşu ve sıfırlama doğrulandı.
- 108 otomatik test, TypeScript, lint ve test derlemesi başarılı; gerçek masaüstü/mobil tarayıcı kontrolü Chromium çalıştırılamadığı için yapılamadı.

## 27 Aralık · Boy grubu hızlı seçim
- Balık girişinde boy grubu üç sütunlu ve her zaman açık; seçince katlanmaz. Kategori/tür özetleri, fiyat ve çoklu giriş korunur. DOM testinde 9 seçenek ve seçim sonrası açık kalması doğrulandı.
- 108 otomatik test, TypeScript, lint ve test derlemesi başarılı; gerçek tarayıcı/telefon doğrulaması yapılamadı.

## 27 Aralık · Yavru boy grupları ve bağımsız stok kopyalama
- Piç ekranda Yeni yavru, Piç üstü Yavru olarak gösterilir. Eski stok kimlikleri, fiyat anahtarları ve geçmiş kayıtlar değişmez. Küçükten büyüğe Yeni yavru → Yavru → Sırtlanmış; yeni boy bağımsız stok/fiyat anahtarı ve temsili balık boyutuyla desteklenir. Stok filtresi, boylama, satış, rapor, fiyat tanımı, yavrudan stoğa alım ve yerleşim ortak etiketleri kullanır.
- Stok kartı ve stok listesinde Kopyala seçilen grubun tür, boy, sayım, adet, amaç, kaynak, maliyet ve fiyat bilgilerini yeni giriş formuna doldurur. Kaynak tank/bölme hedef seçiminde bulunmaz. Yeni hedef seçimi ve kaydetme zorunludur; kaynak miktarı, çift/yumurta/yavru geçmişi değişmez. Aynı hedefte aynı stok kimliği varsa normal giriş kurallarına göre birleşir. Kopya modunda sonraki tanka geçiş adet ve fiyatı korur; her kayıt yeni işlem kimliğiyle yazılır.
- Canlı Firebase verisi değiştirilmedi; gerçek tarayıcı ve fiziksel cihaz kontrolü yapılamadı.
- 109 otomatik test, TypeScript, lint ve test derlemesi başarılı.

## 27 Aralık · Tek stokta boy değiştirme ve taşıma sırasında boylama
- Yerleşim stok kartı ve stok listesinde Boy değiştir seçili sayılmış grubu aynı tank/bölmede yeni boy grubuna geçirir. Adet varsayılanı tüm grup; bir kısmı da seçilebilir. Taşı ekranında boy seçenekleri açık, mevcut boy varsayılan; farklı boy seçilirse tek transaction içinde taşıma ve boylama yapılır. Mevcut boyla aynı fiziksel bölmeye işlem engellenir.
- Stok miktarı, maliyet, sayım kesinliği, kullanım amacı, koloni ve yavru kaynak/yaş bilgisi korunur; yeni boyda tanımlı satış fiyatı varsa uygulanır. Eski stok ID'si ve geçmiş hareketler korunur, uyumlu hedef grubu varsa bakiye birleşir. Sayılmamış grupta önce sayım gerekir. Toplu boylama değişmedi.
- Servis testi kısmi boylama, hedefle birleşme, taşıyarak boylama, fiyat, maliyet, soy geçmişi ve tekrar işlem kontrollerini; DOM testi iki formdaki seçim ve gönderimi doğrular. Canlı Firebase verisi değiştirilmedi.

## 27 Aralık · Üretim filtre çubuğu ve toplu silme kapsamı
- Çift/yavru listesinde arama, durum, tank durumu ve temizleme masaüstünde tek satıra sığar. Mobilde arama/filtre/temizleme tek satır, açılan filtreler alt satırdadır; diğer ekranların filtreleri değişmedi.
- Çift tablosunda arama/durum/tank filtresi değişince seçim sıfırlanır. Tümünü seç bütün filtrelenmiş sayfalardaki yalnız silinebilir kayıtları alır; atanmış ve yumurta geçmişiyle korunan kayıtlar atanmamış çiftlerin toplu silmesinden dışarıda kalır. DOM testinde 30 kayıt, filtre dışı kayıt ve silme engeli doğrulandı; canlı silme yapılmadı.
- 112 otomatik test, TypeScript, lint ve test derlemesi başarılı. Chromium çalıştırıcısının ikili dosyası bulunamadığı için gerçek masaüstü/mobil tarayıcı doğrulaması yapılamadı.

## 27 Aralık · Eksik tarihle yavru sayımı, çift geçmişi ve kuluçka girişi
- Yavru sayımı serbest yüzüş tarihi olmadan başlayabilir; yumurta adedi ayrı kalır, bilinmeyen yaş uydurulmaz. Sayım günü düzenlenebilir; tarih sırası uyarısı hareket kaydında tutulur. Sayılmış parti doğrudan stok aktarabilir; negatif/eksik adet, mevcut stok ve bağlı geçmiş kontrolleri korunur. Büyütme çıkışı bilinmeyen serbest yüzüş tarihiyle kaydedilebilir; bu gözleme yaş hesaplanmaz.
- Çift ayrıntılarında çift/ kaynak çift kimliğine ve doğrulanmış olay bağlantısına göre yeni yavru partileri ile eşleşen eski yumurtalama kayıtları listelenir. Parti hareketleri açılabilir. Bağlantısız eski olaylar tek tek onayla kaldırılabilir; yeni olaylar, işlenmiş partiler ve bağlı kayıtların mevcut silme koruması devam eder. Doğrulanmamış eski tarih/adet alanları yeni performans hesabına sokulmaz.
- Yavru takibinde Yavru / kuluçka ekle: çift ataması, tank ve yumurta tarihi zorunlu değil; 1–20 tür grubu aynı transaction ile ayrı partiler olur. Sayılmadı null olarak, tahmini ve net ayrı tutulur. Kuluçka girişinde varsa yumurta adedi ayrıdır; çıkış sonrası her türün sayımı bağımsızdır. Bu girişler yapay çift/yumurta olayı üretmez. Belirsiz tarihler giriş gününe göre listelenir, yaş hesabına eklenmez.
- Marble ve Marble Tül için siyah ağırlıklı, Mavi Zebra için ayrı şeffaf WebP sprite. 2D ön ve 3D ortak fiziksel boy ölçeği kullandığından dar bölmedeki damızlık gereksiz küçülmez. Görsel alan sınırına sığma korunur; aşırı küçük bölmelerde fiziksel sınır önceliklidir.
- Yerel/izole test dışında canlı Firebase kaydı değiştirilmedi.
- 118 otomatik test, TypeScript, lint ve test derlemesi başarılı. Gerçek tarayıcı/WebGL ve fiziksel mobil cihaz kontrolü yapılamadı.

## 27 Aralık · Bağımsız balık hareketi ve yüzey canlıları
- Önden ve 3D görünümde bireysel tank/bölme/stok kimliğiyle kararlı, farklı başlangıç pozisyonu, yüzme fazı, tur süresi ve rota oluşturulur. Yeniden render animasyonu rastgele sıçratmaz; aynı raftaki çiftler eş zamanlı hareket etmez. Su ve cam sınırları korunur.
- Cüce vatoz, L144 ve nerite salyangoz için ayrı şeffaf WebP görselleri, yavaş dip gezinmesi ve cam üzerinde hareket. Diğer vatoz/salyangoz türleri şimdilik temsili görsel olarak tanımlanır. Balık türleri sayfasında Özel görsel / Benzer görsel / Görsel yok filtreleri ve katalog sayıları eklenir.
- Canlı Firebase kayıtlarına müdahale edilmedi. Gerçek tarayıcı/WebGL ve fiziksel cihaz kontrolü yapılamadı.
- Güncel dalın analiz testi de birleştirildi; JSDOM'daki Map yayılımı için test transpile hedefi ES2022 ve DocumentFragment tanımlandı. 121 otomatik test başarılı; TypeScript ve lint başarılı.

## 27 Aralık · Eski yavrulama kayıtlarını listeden toplu silme
- Yavru Takibi'nde Eski kayıtları göster kısayolu ve Eski yavrulama kayıtları durum filtresi. Eski spawn belgeleri yeni partilerden ayrı tablo ve seçim kümesinde; çift, tür, çiftin güncel tankı, varsa eski tarih/adet ve belge kimliği görünür.
- Eski kayıt görünümünde tankı atanmış/atanmamış çift filtresi, arama ve dönem süzgeci birlikte çalışır. Tüm dönemlerde tarihsiz kayıtlar da görünür; çift ataması bilinmeyen olaylar atanmamış çift sayılmaz.
- Tümünü seç, filtrelenmiş tüm sayfalardaki yalnız silinebilir eski olayları kapsar. Mevcut spawn silme servisi ve onay kullanılır; yeni partiler, stokla veya yavru hareketiyle bağlı olaylar ve mevcut çiftler silinmez. Testler filtre ve stok/parti korumalarını doğrular. Canlı veriye yazılmadı.
- Gerçek tarayıcı ve fiziksel mobil cihaz kontrolü Chromium ikili dosyası eksikliği nedeniyle yapılamadı.
- 123 otomatik test başarılı.

## 27 Aralık · Stok analizinde tür bazlı tahmini satış değeri
- Stok yönetimi Analiz bölümüne net sayım ve tahmini sayım stokları için ayrı tür bazlı tahmini satış değeri kartları eklendi. Her stok grubunun gerçek kayıtlı birim tahmini fiyatı kendi adediyle çarpılıp türe göre birleştirilir. Üretim damızlığı, bilinmeyen adet ve fiyatı olmayan/parasal değeri sıfır gruplar dışarıda kalır. Satışa ayrılmış damızlık boyundakiler dahil edilir.
- Kartın sağ üstündeki toplam ilk beş değil tüm filtrelenmiş türleri kapsar; Daha fazla drawer'ında da gösterilir. Ortak analiz bileşeninde toplam opt-in; diğer kartlara yeni toplam eklenmedi. Mevcut filtreler ve dönem korunur. Canlı veriye yazılmadı.
- Hedefli DOM ve hesap testleri başarılı. Gerçek tarayıcı/telefon kontrolü Chromium ikili dosyası bulunamadığından yapılamadı.
- 124 otomatik test başarılı.

## 27 Aralık · Tür kataloğundaki eksik balık görselleri (inceleme paketi)
- Kullanıcının paylaştığı 45 katalog adı doğrulandı; 28 yeni şeffaf WebP dosyası ile 14 lepistes varyantı, Oranda, Plati, Moli, Kılıç Koi/Marble, Transgenetik Tetra, Beta, albino melek, kara vatoz, çöpçü, elma salyangozu ve karides görselleri tamamlandı. Genel japon ve albino koi melek için de ayrı görsel hazırlandı. Sürmeli Yunus mevcut Yunus görselini, iki albino melek adı aynı görseli kullanır; çizimler temsili fenotiptir.
- Karışık Lepistes 14 renk varyantını, Karışık Melek farklı melek varyantlarını kullanır; Blue Glass/Neon/Moscow, Albino Koi ve Kılıç(Marble) artık yanlış melek görseline düşmez. Ön ve 3D görünüm ortak eşleştirme ve fiziksel boy ölçeği kullanır.
- Çöpçüler yalnız dipte gezinir; vatoz, salyangoz ve karides yavaş yüzey/dip rotalarına sahiptir. 3D yalnız odada kullanılan görselleri yükler ve önbellekte tutar. Her adın eşleştirmesi, görsel dosyası ve önden görünüm DOM senaryosu test edildi. Canlı Firebase verisine müdahale edilmedi.
- Görseller ayrı önizleme halinde hazırlandı ve kullanıcı tarafından onaylandı. Gerçek tarayıcı/WebGL veya fiziksel mobil cihaz kontrolü yapılamadı.

## 27 Aralık · Kompakt tür bazlı stok değeri ve satış satırı toplamı
- Net/tahmini sayım kartları korunur; ayrı iki satış değeri kartı kaldırıldı. Tür satırı adet / satış değeri, açılır boy grupları adet / değer, fiyat çarpımları, üretim ve tanımsız fiyat adetlerini gösterir. Kart toplamı ve Daha fazla paneli ilk beşle sınırlanmaz; tüm filtrelenmiş türlerin değerini sayım kesinliğine göre ayrı toplar. Üretim stoku adette kalır, satış değerine eklenmez; bilinmeyen adet ve fiyatlar değer üretmez. Eski boy etiketleri ortak dönüştürücü ile gösterilir. Sıfır adetli satırlar tür grafiğini kalabalıklaştırmaz.
- Satış seçimindeki her stok kartında adet ve fiyat değiştikçe satır toplamı güncellenir. Hediye satış tutarına dahil edilmez; sepet hesabıyla aynı yuvarlama kullanılır. Mevcut stok doğrulamaları ve yazma işlemleri değişmedi.
- Canlı veriye yazılmadı; gerçek masaüstü/mobil tarayıcı kontrolü Chromium ikili dosyası bulunamadığından yapılamadı. Yeni DOM testleri boy detayları, fiyat hesapları, filtreli toplam ve satış satırının anlık güncellenmesini doğrular.
- 128 otomatik test, TypeScript, lint ve test derlemesi başarılı. Kullanıcı görsel paketi dahil develop-v2 gönderimini onayladı.

## 27 Aralık · Uygulama genelinde çok tanklı satış sepeti
- Yetkili web kabuğunda ortak satış sepeti, sağ drawer ve küçük sepet kısayolu bulunur. Önden/3D yerleşim ve stok listesinde Sat seçilen stok için yerinde adet, hediye, fiyat formunu açar; eklemeden sonra oda/set/kamera korunur. Stok kartı sepetindeki toplam adedi gösterir. Satış sayfasının Yeni satış ve hızlı işlem kısayolu aynı drawer'ı açar; geçmiş satış düzenleyicisi ayrı ve mevcut güncelleme servisine bağlı kalır.
- Drawer üzerinden tank/balık araması, önerilen satış grupları, stok kaynağına göre kalem düzenleme/kaldırma, müşteri/tarih/indirim/not ve toplam fiyat gösterilir. Hediye satış bedeline dahil edilmez; aynı stok için farklı fiyattaki kalemler ayrı kalır. Üretim stoğunun açık seçimi uyarı verir. Bilinmeyen, pasif ve arşiv stoklar eklenmez.
- Kullanıcı ve uygulama ortamına göre ayrılmış sessionStorage taslağı sayfa geçişi/yenilemede korunur; ayrı sekmeler/cihazlar arasında rezervasyon yapılmaz. Sepet fiziksel stoktan düşmez. Tamamlama öncesi canlı stok, stok kimliği, tank/bölme, boy, maliyet, sayım kesinliği ve toplam adet yeniden doğrulanır. Güncel bölüm adı ile her kalemin tankId, sectionId, stockId, grade ve maliyet bilgisi ayrı saklanır. Mevcut satış servisi tüm tankların etkisini tek transaction ile yazar veya tamamını reddeder.
- Gönderimden önce operasyon kimliği ve değişmez satış içeriği birlikte yerel taslağa yazılır. Belirsiz bağlantı sonucunda aynı kimlikle yeniden deneme yapılır; başarılı satışın tekrar stok düşmesi engellenir. Satış sayfası sepet tamamlama bildiriminde listesini yeniden yükler. Canlı Firebase üzerinde deneme/yazma yapılmadı; gerçek tarayıcı kontrolü Chromium ikili dosyası eksik olduğundan yapılamadı.
- İzole testler iki ayrı tankta aynı türün ayrı kimlikleri, toplu stok yetersizliği, hediye, maliyet/boy/sayım değişimi, sayfa geçişi ve yenileme sonrası sepetin korunması, belirsiz satış sonucunda aynı kimlik/içerikle yeniden deneme senaryolarını kapsar.
- 132 otomatik test, TypeScript, lint ve test derlemesi başarılı. Kullanıcı develop-v2 gönderimini onayladı.

## 27 Aralık · Set grupları ve kompakt tank durumları
- Setleri grupla: oda haritasında veya listesinde birden fazla set seç, grup adı/önek gir. İlk açık onayda tüm envanterde FF/FY/D/O ve diğer mevcut önekler ayrılır; set adı FY ile başlasa da fiziksel FF kodu değişmez. Her sette alt raftan üst rafa ve soldan sağa numaralandırılır. Sonraki işlemlerde değişmeyen grupların mevcut numaraları korunur; grup sayacı yeni bölme/tank için ilerler.
- Önizleme ve isteğe bağlı JSON eşleştirme dışa aktarımı; uygulanırken plan ve grup sürümü, bütün bölüm kimlikleri ve eski/yeni isimler transaction içinde yeniden karşılaştırılır. Yalnız tank bölüm etiketleri, bölüm versiyonu ve yerleşim grup metadatası yazılır. Önceki bölme dizileri, eski kurallar ve tüm eşleştirme aynı atomik işlemde audit belgesine yazılır. Tank kodları, stok/çift/yavru/satış/taşıma kimlikleri ve belgeleri değiştirilmez. Canlı envantere otomatik migrasyon yoktur.
- Önden ve 3D: tank numarası üst sol, en öncelikli durum üst sağ (ek durum adedi), kompakt tür/boy/adet alt bantta. Sağ panel ve önden tooltip tüm durumları gösterir. Tahmini veya sayılmamış Satış/Satış altı satış stoğunda sayım uyarısı; gerçek serbest yüzüş ve stok yaş bilgisi, yumurta, deneme 20/30/40 gün renkleri, yerel sepet adedi. Bilinmeyen yaş uydurulmaz; etiketlerin 3D tank/raf geometrisine sığması sınırlandırılır.
- İzole servis testleri 205 tank, 29 YT hedefi, benzersiz isimler, stok/çift/yavru/satış belgelerinin değişmemesi, geçmiş slot bağlantıları, eski önizleme reddi, yeni bölüm ve tank sayacı; DOM testi etiket, yüzme ve seçim davranışı. Canlı Firebase'e yazılmadı. Chromium yürütülebilir dosyası eksik olduğundan gerçek WebGL ve fiziksel mobil cihaz kontrolü yapılamadı.
- Son doğrulama: 137 otomatik test, TypeScript, lint ve test derlemesi başarılı. Derlemede mevcut büyük paket uyarısı devam eder. Kullanıcı develop-v2 gönderimini onayladı.

## 27 Aralık · Eski manuel tanklar ve yıl sonu stok mutabakatı
- Stok yönetiminde Eski stoklar ve tanklar ekranı, aynı Firestore belgelerini mevcut tank/stok kimlikleriyle ayrı okuyarak manuel eski tankları ve kalan adetleri gösterir. Güncel envanter, 2D/3D yerleşim, stok analizi ve aktif stok sorguları ayrı kalır. Önceki sürümlü envanterler salt okunur.
- Açık eski manuel tanktan Sat seçeneği ortak sepete bağlanır. Eski ve güncel stok kalemleri ayrı satış belgelerinde tutulur. Gerçek tarih, müşteri, fiyat, hediye, tank ve stok kimliği korunur. İşaretli eski satış yalnız ilgili eski stoktan düşer; transaction, tekrar deneme, ödeme ve eski satış korumaları korunur.
- Eksik eski stok girişi açık manuel tankta denetlenebilir stok hareketi oluşturur; alış/satış belgesi, gelir veya güncel envanter girişi oluşturmaz. Tankı kapat/reopen işlemi geçmiş stok/satış ve bağlantıları silmeden çalışma listesinden ayırır. Otomatik veya toplu stok temizleme yoktur.
- Canlı Firebase verisi okunmadı veya değiştirilmedi; doğrulama izole kayıt ve DOM testleriyle yapıldı. Gerçek tarayıcı/mobil kontrolü Chromium ikilisi eksik olduğu için yapılamadı.
- Doğrulama: 141 otomatik test başarılı; yeni eski stok sepeti DOM senaryosu ve dört eski stok transaction testi ayrı tekrar doğrulandı. TypeScript, lint ve test derlemesi başarılı. Kullanıcı develop-v2 gönderimini onayladı.

## 28 Aralık · Grup setlerinin görünen adları
- Kullanıcı YT1–YT29 tank etiketlerinin doğru uygulandığını doğruladı. 2D kat/oda görünümü eski fiziksel set adını gösteriyordu. Düzeltme, farklı öneke atanmış setlerin mevcut bölüm etiketlerinden kısa bir numara aralığı üretir (YT1–5, YT6–26, YT27–29). Sonraki bölme eklemeleri aralığı yanıltıcı biçimde genişletmez; ek bölüm adedi gösterilir. Liste, gezinme, arama, 2D ve 3D set seçicileri aynı görünen adı kullanır. Fiziksel set adı, kayıt kimlikleri ve plan verisi değişmez.
- Kullanıcı bu gösterim biçiminin develop-v2'ye gönderilmesini onayladı. Canlı veri yazması ve deploy yapılmadı.

## 28 Aralık · Tahsilat satırlarından satış detayları
- Açık alacaklar ve tahsilat geçmişinde Detaylar oku açıldığında bağlı satışın türü, boyu, tankı, ücretli adedi, hediye, birim fiyat, kayıtlı kalem tutarı, ara toplam, indirim ve satış toplamı görüntülenir. Tahsilat geçmişinde satış kimliği eşleştirilir; eksik belge için açık uyarı gösterilir. Tahsilat işlemleri, satış/ödemeler ve stok belgeleri değiştirilmez.
- Mobil genişlikte kalemler iki sütunlu olarak görünür; geniş ekranda beş sütunlu liste. Aynı müşterinin farklı satışları karışmaz. 142 otomatik test, TypeScript, lint ve test derlemesi başarılı. Gerçek tarayıcı/mobil cihaz kontrolü Chromium ikilisi eksik olduğundan yapılamadı. Kullanıcı develop-v2 gönderimini onayladı.

## 28 Aralık · 3D kamera, mobil gezinme ve kontrol turu
- Genel bakış, serbest uçuş ve yürüme ayrı kamera modlarıdır. Masaüstünde WASD/oklar, uçuşta Q/E ve Shift, fareyle bakış ve isteğe bağlı fare kilidi; mobilde analog joystick ile hareket, ayrı parmakla bakış ve uçuş yüksekliği. Yürüme oda sınırları ve setlerle çarpışır; uçuş setlerin üzerinden güvenli yükseklikte geçer, içine inmez. Set ve tank hedefleri güvenli yaklaşım noktasına odaklanır.
- Kat/oda seçicileri, mini harita konum ve yön işareti, tank arama, set kısayolu, hareket hızı, görüntü kalitesi ve duvar görünürlüğü. Oda başına kamera konumu ve kat başına son oda oturum içinde korunur. Tam ekran desteklenirse belge düzeyinde kullanılır, aksi halde sabit ekran alanı; yatay yön kilidi yalnız tarayıcı izin verirse uygulanır. Tam ekranda mevcut tank işlemleri ve satış sepeti ulaşılabilir kalır.
- Sayım gerekli, boş, deneme, yavru ve satışa hazır tank filtreleri; ilgili stok, çift ve yavru verileri hazır olmadan tur başlatılmaz. Kontrol turu hedefleri kat/oda/set/raf sırasına alır; kullanıcı tamamla, atla, geri dön veya sonlandır ile yönetir. Tur işaretleri yalnız yerel oturum durumudur; stok, sayım veya üretim kayıtlarını değiştirmez.
- 147 otomatik test, TypeScript, lint ve test derlemesi başarılı. Yeni motor testi gerçek Three.js matematiğini sahte WebGL çiziciyle, DOM testi mobil kontrol ve kat geçişini izole ortamda doğrular. Chromium ikili dosyası eksik olduğundan gerçek WebGL, fiziksel telefon ve yön kilidi testi yapılmadı. Mevcut büyük paket uyarısı sürer. Canlı Firebase verisi okunmadı/değiştirilmedi. Kullanıcı develop-v2 gönderimini onayladı.

## 28 Aralık · Üretim özeti, sayım ve büyüme tahmini
- Dashboard güncel aktif stoktan satış/satış altı tahmini veya bilinmeyen grupları ayrı sayım kontrolünde gösterir. Önceki en kalabalık tank dağılımları kaldırılır. Aylık yumurta sayısı yeni ana üretim kayıtlarından net, tahmini ve bilinmeyen ayrımıyla hesaplanır; bölünen partiler veya eski doğrulanmamış kayıtlar tekrar sayılmaz.
- Tahmin geçmiş tank hareketlerinden aynı türün gerçek yukarı boy geçişlerini, tek bilinen serbest yüzüş tarihi ve bağımsız kaynak parti ile öğrenir. En az üç başka parti gereklidir. Aynı parti bölünürse tekrarlı örnek olmaz. Yaşı bilinmeyen, karma yaşlı ya da satın alınan grup modelin dışında kalır. Güncel satış boyuna hazır adetler gelecek ay tahmininden ayrı, net/tahmini ayrı; tahmini değer yalnız katalogdaki Satış boyu fiyatından hesaplanır. Bu gelir tahmini değil, potansiyel stok değeridir. Boylama önerisi stok değiştirmez.
- İzole büyüme çekirdeği 4 test başarılı. Yerel tam checkout/bağımlılık ve gerçek cihaz bulunmadığı için tam TypeScript, lint, build ve regresyon doğrulaması GitHub Actions sonucuna bağlı. Önceki kayıp yerel paketin birebir geri getirildiği iddia edilmez. Kullanıcı develop-v2 gönderimini onayladı; canlı veriye yazma yok.



## 28 Aralık · Kompakt dashboard uyarı şeridi
- Sayım, eksik düzenli gider, boylama, yavru, deneme ve çift inceleme uyarıları aynı yatay şeritte tıklanabilir küçük sayaçlardır. Sıfır sayaç ve boş şerit gizlenir; dar ekranda satır yatay kaydırılır. Bağlantı hataları gizlenmez. Gider kutusu mevcut modalı, sayım/boylama satırı güncel stok kimliği üzerinden mevcut işlem modalını açar; otomatik stok değişimi yoktur. Üretim işi detayları kendi iş takibi ekranına gider.
- Aylık yumurta ve gelecek ay tahmini sadece Üretim sekmesindedir; uzun açıklamalar bilgi ikonlarına taşınır. Üretim tahmini kuralları, sayım ve gider işlemlerinin mevcut transaction'ları korunur.
- Yerel 8 odaklı test (4 yeni) başarılı; tam TypeScript, lint ve derleme GitHub Actions tarafından yapılacak. Gerçek fiziksel cihaz ve canlı veriyle işlem yapılmadı. Kullanıcı develop-v2 push onayı verdi.


## 28 Aralık · Tank listesi ile gerçek yerleşimin eşleştirilmesi
- Tanklar varsayılan görünümü yayımlanmış yerleşim ve güncel bölüm numaralarından hesaplanır: fiziksel E kodları ayrı tank sayılmaz, D/FF/FY/YT görünen etiketleri kullanılır. Yerleşim dışında kalan güncel kayıtlar ve eski envanter ayrı filtrelenir; plan dışı tankta Planda aç düğmesi yoktur. Fiziksel kimlik ve bölüm kimliği bağlantıda korunur, kayıtlar değiştirilmez.
- Kullanım analizi yalnız seçili kapsamı ve gerçek bölümleri sayar; stok (bilinmeyen adet dahil), aktif çift ve açık yavru partisi boş kabul edilmez. Bölmesi belirsiz geçmiş bağlantılar kontrol gerekli sayılır. Silme koruması mevcut eski stok, kapanmış çift/yavru ve hareket referanslarına genişletilir. Hiçbir otomatik silme veya migrasyon yok.
- Yerel bağımsız tank listesi testleri başarılı; tam regresyon, TypeScript, lint ve test derlemesi GitHub Actions üzerinden doğrulanacaktır. Gerçek canlı kayıtlar okunmadı/değiştirilmedi; kullanıcı develop-v2 gönderimini onayladı.

## 28 Aralık · Tank odaklı üretim ve yavru hedefleri
- Damızlık listesi ve günlük işlerde güncel tank etiketi öne çıkar, çift kodu detayda ve mevcut aramada korunur. Yeni yumurta kaydında kaynak tank/bölme kimliği ve kayıt anındaki etiketi ayrı saklanır; parti hareketleri hedefi değiştirir ancak kaynağı değiştirmez. Eski kayıtta doğrulanmış kaynak yoksa bilinmiyor gösterilir; çiftin bugünkü konumundan eski kaynak uydurulmaz.
- Tanklar ekranında bölüm bazında yavru tankı işareti açılır/kapatılır; YT etiketi başlangıçta önerilen yavru tankı sayılır. Boş ve yavru tankları yeni yumurta/parti hedeflerinde önceliklidir. Aynı tankta farklı çiftlerden bağımsız birden fazla parti serbesttir; işaretleme stokları, tank türünü veya mevcut partileri değiştirmez. Hedef listesi gerçek yayımlanmış planla sınırlı, tüm güncel açık partiler üzerinden doluluk hesaplanır.
- Canlı veri değişikliği yapılmadı. Tam CI ve gerçek cihaz kontrolü ayrıdır. Kullanıcı develop-v2 push onayı verdi.

## 28 Aralık · Tank araması ve eski manuel tankları kaldırma
- Tanklar sayfasında varsayılan Plandaki bölümler, plan dışı, açık eski ve kapalı eski kapsamları görünür düğmelerdir. Güncel tank sayısı dönem ve arama filtrelerinden bağımsızdır; fiziksel yerleşim adedi ve doğrulanmış bölüm adedi ayrı, eksik plan kaydı varsa uyarı gösterilir. Tam kod araması başka kodla çakışmaz, E fiziksel kodu güncel D/FF/FY/YT bölümüne arama takma adı değildir. Dönem seçimi güncel envantere uygulanmaz.
- Boş eski manuel tanklar kullanıcı onayıyla listeden kaldırılabilir; bu geri alınabilir görünüm işaretidir, kalıcı veri silme değildir. Plan üyeliği, stok (bilinmeyen adet dahil), aktif çift ve açık yavru kontrolleri korunur. Satış ve tahsilat detayında kaldırılmış eski tank adı görünmez; satış/alış/stok kimlikleri, adet, tutar ve geçmiş kayıtları değişmez. Eski satış iptaliyle stok geri dönerse tank kapalı listede tekrar görünür; yeniden açma kaldırma işaretini temizler.
- Canlı veriye yazılmadı; kullanıcı develop-v2 push onayı verdi. Yerel odaklı testler ve GitHub Actions üzerinden tam regresyon.

## 28 Aralık · Eski stok sayımı ve ölüm
- Eski manuel stokta kalan adet, ölüm, sayım türü ve birim satış fiyatı ayrı güncellenir. Eski ve güncel satış sepetleri ayrı kalır; güncel sepet doluysa eski stok ekranında uyarı ve sepet kısayolu görünür.
- Kapalı fakat stoklu eski tank varsayılan listeden kaybolmaz; işlemden önce yeniden açılır. Sayım transaction'ı eski manuel tank ile sınırlı, güncel ve önceki yerleşim arşivleri korunur; işlem kimliği, stok sürümü ve hareket kaydı korunur. Ölüm kalan adetten ikinci kez düşülmez, satış/gelir oluşturulmaz.
- Yerleşimden kaldırılmış stoklu tanklar günlük Tanklar listesine karışmaz; yalnız eski kayıt temizliği görünümünde tür ve adetleriyle incelenir. Açık onaylı yanlış kayıt düzeltmesi ölüm/satış değildir. Boş kalan plan dışı güncel tank plan üyeliği ve canlı bağlantılar transaction içinde kontrol edilerek pasife/arşive alınır; geçmiş korunur.
- Plan dışı tank temizliğinde tekli ve toplu Sil işlemi: bir transaction içinde tankın mevcut deneme stoklarını sıfırla, tankı arşive al ve düzeltme hareketini sakla. Plan üyeliği, aktif çift/açık yavru, stok sürümü ve sepet rezervasyonu kontrolleri; satış/ölüm geçmişine dokunulmaz.
- Eski stok satışı formu stok satırından doğrudan açılır, var olan ortak sepet kalemi formu ve doğrulaması kullanılır. Sepet kaydı sırasında rezervasyon ve kapsam ayrımı, satış tamamlanırken güncel Firestore doğrulaması korunur.

## 28 Aralık · Oda bazlı fiziksel kapasite
- Tank listesinde varsayılan fiziksel akvaryum görünümü ve ayrı bölüm görünümü. Çoklu bölüm etiketleri fiziksel ID altında birleşir; bölüm işlemleri ve numaraları korunur. Oda/kat/set görünümü, kullanım filtresi ve fiziksel tankın bölümlerini açma.
- Oda bazlı analizde tamamen boş, kısmen dolu, tam dolu, pasif, belirsiz ve eksik fiziksel tanklar ayrılır. Boş bölüm fiziksel boş tank değildir. Oda başına boş tank/bölüm sayısına tıklayarak ilgili liste açılır. Eksik/konumu belirsiz kayıt boş sayılmaz.


## 28 Aralık · Web son sadeleştirme
- Güncel stok ve tank listeleri artık finansın dönem seçiminden bağımsızdır. Stok filtreleri kat/oda, gerçek tank/bölüm, tür, kategori, boy, sayım, kullanım amacı, kaynak ve stok durumu ayrımını destekler. Sayım gerekliliği mevcut dashboard koşulunu kullanır.
- Satış, alış, gider, müşteri, tedarikçi ve tahsilat filtreleri ortak aranabilir seçim bileşenine geçer; RHF filtre durumu ve temizleme davranışı korunur. Geniş filtre grupları açılır/kapanır. Sık işlemler görünür, ikincil stok/çift işlemleri üç nokta menüsündedir. Tablo parasal değerleri, tarihleri ve adetleri bölmez; boş toplu işlem satırı ve 0 eski stok sayacı gizlenir.
- Analizlerde verisi olmayan kartlar, 0 değerli satırlar, tank başına net/tahmini sıralamalar, kategori kayıt yılı ve tedarikçi başına tür sayısı kaldırılır. Tür/boy, kullanım amacı ve oda kapasitesi bilgileri korunur. Alış maliyetinin gerçek üretim maliyeti olmadığı etiketlerle netleştirilir.
- Faz 2: aylık maliyetlerin analizde otomatik görünümü ve üretim maliyetlerinin giderlerden türetilmesi ayrı iş olarak değerlendirilecek; bu tur yeni muhasebe kaydı, maliyet dağıtımı ya da geçmiş veri migrasyonu yok.
- Canlı ana/yönetim sayfaları ve analiz sekmeleri salt okunur incelendi. Gerçek cihazda kayıt oluşturma/silme ve canlı deployment yapılmadı.


- Çiftler için dar ekranda tek satır ve arama, yerleşimden yavru alma / taşıma / ilk kontrol, bekleyen yumurtada çapraz fayans ve başarısız partide güvenli kapanış.

## Yerleşim ve damızlık iş akışları
- Güncel stok özetini dönem filtresinden ayır. Yerleşimde stoku plan üzerinden veya hedef seçerek taşı. Aynı bölmedeki yumurta partilerini ayrı fayanslarla göster. Eş değişiminde yeni eşleşmenin denemesi işlem tarihinde başlar.
- Sonraki paketler. Kolonide erkek, dişi ve belirsiz adetleri. Kaynak stoktan çift ayırma, tek eşin ölümü veya gönderilmesi, yeni eş ekleme, iki balığı aynı ya da ayrı tanka geri gönderme ve çift fiyatıyla satış. Stok, kasa ve geçmiş için bağlı düzeltme işlemleri.
- Ardından yerleşimde uygun hedefler ve hızlı işlemler, yavrudan damızlığa geçiş, veri tutarlılığı ve hareket geçmişi, cari hesap ve kasa, üretim ve kapasite analizleri, mobil 3D ve cihaz kabul testi. Bağımsız Firebase kurulumu en sonda. Üretim maliyeti Faz 2 kapsamında.
- Çiftin akvaryumunda kalan yumurta, kaynak tank ve bölümle ayrı bir parti olur. Fayans kayıtlarıyla aynı kontrol akışını kullanır. Web 2D görünümü iki parmakla yakınlaşır ve yakınlaştırma sonrası sürüklenir.

## Expo yerleşim · Ortak Önden ve 3D görüntüleyici

- Expo, Önden ve 3D için webin tank çizimini ve gezinme motorunu kullanır. Sahne, seçilen tank ve bölüm kimliğini mobil işlem kartına iletir. GitHub Pages görüntüleyicisi ayrı bir girişten paketlenir, kendi Firebase oturumu veya kayıt yazma API'si yoktur.

## 29 Aralık · Ortak işlem deneyimi
- Web tema renkleri ve dashboard kartları Expo ile uyumlu hâle getirildi. Stok girişinde sayım tipi adet öncesine alındı. Mobil tank bağlam menüsüyle aynı işlerin erişilebilir olması hedeflendi.
- Stok/yavru hedefi kat, oda, set, önden tank ve fiziksel bölüm ile seçilebilir; liste seçimi korunur. İki platform aynı geometri yardımcılarını kullanır.
- Koloniden bilinen adetli iki balığı ayırma ve uygun çifti kaynak koloniye geri alma, stok ve geçmiş kayıtlarıyla tek transaction üzerinden uygulanır. Eski çiftler ve tek eş senaryoları ayrıca ele alınmalıdır.
- Yerel regresyon: web 188/188, mobil 97/97; web TypeScript/lint ve Expo TypeScript başarılı. Fiziksel cihaz, Firebase entegrasyon ve kullanıcı kabul testi açık. Faz 2 öncesi bu kapılar doğrulanmalıdır.

## Faz 1 kabul turu
- Yerel Pages veritabanı üzerinde 26 ekran, 1440 ve 390 px genişlikte toplam 52 tarayıcı kontrolü; ağ isteği yapılmadı. 2D set ve önden tank seçimi üzerinden koloniden çift ayırma, kaynak adet ve hedef çift kaydı tarayıcıda doğrulandı.
- Mobil Expo kroki editörü ve set grupları erişilebilir. Taslakta kat/alan/set/tank kaldırılabilir, envanter kayıtları silinmez. Mobil gelişmiş geometrik köşe/ölçü araçları web ile birebir değildir.
- Finans sözleşmesi: web ve mobilde 100 alış, 10 satış + 2 hediye, 800 ödeme, 200 kalan tahsilat, 13.000 nakit ve 510 kart gideri, tekrar/fazla ödeme koruması. Yerel sonuçlar aynı. Mobil 98/98, web 188/188; CI'da iki test paketi zorunlu.
- Gerçek Firebase yetki/eşzamanlılık doğrulaması ve fiziksel cihaz kabulü ayrı kalır. Üretim verilerine yazılmadı.
- Görsel hedefleme tarayıcı testi `tests/browser/visual-target.py`: 2D set/önden hedef ile koloniden çift ayırma (88 → 86, hedefte çift) ve ayrı senaryoda 4 stok balığı taşıma (88 → 84, hedef 4). Yerel finans fixture'ı kullanır; gerçek ortama bağlanmaz.

## 30 Aralık · Yerleşim işlem testi
- Çiftten yavru alma formunda adedi girilen yumurta varsayılan olarak net kaydedilir. Adet boşsa parti sayılmadı olarak açılır. Adet girilip Sayılmadı seçilirse form seçim ister.
- Yerel tarayıcı testinde E1 çiftinden alınan 50 yumurta D2'ye kaydedildi ve E3'e taşındı. Parti adedi, kaynak akvaryum, çift bağlantısı ve tek yumurta alım kaydı korundu.
- E1'den D1'e kısmi stok taşıma 88 → 84, hedef 4. Set doluluğu 0/2 → 1/2. Sayım ve ölüm kaydı 88 − 3 = 85. Akvaryumu ikiye bölüp birleştirme stok miktarını ve aktif çift bağlantısını korudu.
- Bu senaryolar web ve Expo web arayüzünde bağımsız yerel veriyle çalıştırıldı. Fiziksel cihaz testi açık.

- Koloniden çift ayırırken önden hedef seçiminde stoklu, yavrulu ve çiftli bölümler dolu görünür. Aktif çift bulunan bölüm seçilemez. Kullanıcıya aynı kontrol listeden hedef seçerken de uygulanır.

- Yavru al formunda fayans hedefi 2D plan → set → önden akvaryum/bölüm üzerinden seçilebilir. Liste seçimi ve yumurtaları çiftin kendi akvaryumunda bırakma seçeneği de kullanılabilir.
