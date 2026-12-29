# Üretim ve kullanım akışı · görüşme kararları

Durum: onaylanan ilk uygulama tamamlandı; aşağıdaki planın sonunda uygulananlar ve kalanlar ayrıldı. Canlı kayıtlar değiştirilmedi. İzole bomakvaryum-test ortamında QA Üretim 25 / 25B kayıtları arayüzden oluşturularak aşağıdaki kabul turu yapıldı. Önceki UI testleri REFACTOR_PLAN.md ve DEVELOP_V2_TEST_PLANI.md içinde.

## Uygulama öncesi kod incelemesindeki bulgular

- Çiftte maleFishId/femaleFishId tür kataloğudur; bireysel damızlık değildir. Aynı türde eş değişimi mevcut alanlarla izlenemez. savePair güncel belgeyi değiştirir; tarihli eşleşme geçmişi yok.
- Yavru birleştirme kaynak kimliklerini korur; farklı çiftlerde Karışık olur. En eski tarih saklanır; yaş aralığı ayrıca bulunmuyor.
- Transfer ilk büyütmeye çıkan adedi ve sayım türünü bağımsız ölçüm olarak sabitlemiyor. Sonraki transferleri çıktı diye toplamak yanlış olur.
- Çift/yavru sayfası ilgili koleksiyonları tamamen çekiyor; dönemli sorgu ve sayfalama gerekli.
- TankStock.estimatedPrice zaten var; satış formunda öneri olarak kullanılıyor. Yeni eş alan açılmayacak. Sıfır fiyatın `||` ile katalog fiyatına dönmesi ayrıca incelenecek.
- Yavrudan satış stokuna aktarım şu an net sayım ve mevcut sıfır maliyetli kendi üretim hedefi istiyor. Tahmini büyütme akışı için bu kısıtlar sessizce kaldırılmayacak.

## Öncelik 1 · Çift geçmişi ve iki ölçüm

Öneri: eş değişiminde mevcut eşleşme kapanır, yeni çift kaydı açılır; önceki/sonraki çift bağlantısı saklanır. Yumurtalar kaynak eşleşmede kalır. Ölüm, satış, emeklilik ve eş değişimi tarih/nedenle kaydedilir. Tank değişimi çift kimliğini değiştirmez. Bireysel damızlık kimliği başlangıçta zorunlu değildir. Eski belgeler otomatik dönüştürülmez veya silinmez.

| Ölçüm | Kayıt | Sınır |
| --- | --- | --- |
| İlk kontrol | Yumurta alımından 4–7 gün sonra gözlem günü, serbest yüzüş sonucu, isteğe bağlı adet/sayım türü ve not | Çıkım ile serbest yüzüş ayrı; sonuç girilmemesi başarısızlık değildir |
| İlk büyütmeye çıkış | İlk fiziksel karışım öncesi gerçek transfer günü, kaynak çift/parti, adet/sayım türü ve hedef | Sonraki transfer yeniden üretim sayılmaz |

- Transfer sabit 22. günde yapılmaz; 15. gün de gerçek günüyle kaydedilir.
- 500 tahmini → 400 tahmini farkı otomatik ölüm değildir. Sayım düzeltmesi ile açık kayıp ayrı tutulur.
- Üç ardışık açıkça olumsuz kontrol tek bir çift inceleme işi üretir; eksik veriden başarısızlık veya biyolojik sebep çıkarılmaz.
- Analiz: kontrol kapsamı, serbest yüzüş sonuçları, ilk büyütmeye çıkan tahmini/net adet, transfer yaşı ve gözlenen dönem. Tek bir verim puanıyla başlanmaz. Isıtma/havalandırma değişimi dönem notuyla karşılaştırılabilir.

## Öncelik 2 · Karışım, boylama ve yaş

- Aynı boydaki farklı yaşlar birleştirilebilir: 350 + 400 + daha genç 50 örneği geçerlidir.
- Kaynak bağlantıları ve tarih aralığı korunur; tek kesin yaş veya kesin soy oranı gösterilmez. Yumurta alımı, serbest yüzüş ve tanka giriş günü farklıdır.
- Karışım sonrası kayıp ve satışlar kaynak çiftlere kesin oranlarla dağıtılmaz. Çift çıktısı ilk karışım öncesi ölçümde kalır.
- Fiziksel tank ile tür/boy/kaynak grubu ayrı kimliklerdir. Üretimden stoka geçiş tek transaction ile devreder; aynı balık iki toplamda sayılmaz.

## Öncelik 3 · İş takibi ve sade ekran

- Ayrı İş takibi sayfası; dashboard kısa bekleyen iş özeti ve bağlantısı.
- Kontroller yumurta olayına bağlıdır; tank değişimi takvimi sıfırlamaz. Eski tüm kayıtlara topluca uyarı üretilmez.
- Olay/kontrol türü başına tek görev kimliği; tekrar yükleme çoğaltmaz. Sonuç bilinmiyorsa bekler. Erteleme/kapatma geçmişi korunur.
- Yerleşimi düzenle ve Balıkları yönet modları ayrılır. Sağ panel yalnız seçili nesnenin ilgili özelliklerini gösterir; seçim yokken alan kaplamaz. Boş planda ilk oda adımı net olur. Mevcut bileşen mimarisi korunur.

## Öncelik 4 · Hızlı satış

- Satış boyundaki stok grupları üstte önerilir; tankın tamamı satışlık kabul edilmez.
- Tür, boy, kalan adet ve mevcut tahmini fiyat seçimden gelir; fiyat değiştirilebilir. 3D ve normal satış aynı servis kurallarını kullanır.
- Çok kalemli 300 balık gönderisiyle kabul yapılır. Geçmiş satış fiyatları değişmez. 25 → 30 TL görüşme örneğidir; otomatik zam talimatı değildir.

## Öncelik 5 · Finans kabul turu

Önceki UI turunda kısmi alış ödemesi, 10 ücretli + 2 hediye satış, kısmi tahsilat ve kasa bağlantısı doğrulandı. Yeni kapsamda aşağıdakiler yeniden kontrol edilecek:

- 1.000 TL satış, 400 TL tahsilat: alacak 600 TL, kasa +400 TL; yeni tahsilat stok değiştirmez.
- Alış borcu ile ödeme ayrılır; kasa yalnız ödenen kadar düşer. Gider/ödeme aynı çıkışı iki kez oluşturmaz.
- Ödemeli belge düzenle/sil engelleri korunur; iade/iptal ayrı ters işlem tasarımı gerektirir.
- Çift tık, ağ kesintisi, yeniden gönderim ve iki istemcide aynı işlem tek etki yaratır. Yenileme sonrası işlem kimliği korunması ayrıca tasarlanır.

## Firestore ve güvenli geçiş

1. Alanlar sürümlü ve isteğe bağlı eklenir; eski kayıtlar otomatik yazılmaz.
2. Açık çiftler, dönemli yumurtalar, aktif partiler ve seçili parti hareketleri ayrı sorgulanır. Geçmiş cursor ile sayfalanır; gerçek where/orderBy birleşimlerine göre indeksler hazırlanır.
3. Yeni ölçümler değişmez anlık görüntü taşır; çift/tank adının değişmesi geçmiş ölçümü değiştirmez. Özetler ham olaylardan yeniden üretilebilir; net/tahmini/bilinmeyen ve veri kapsamı ayrı tutulur.
4. Önce bomakvaryum-test üzerinde servis ve gerçek UI kabulü; canlıda otomatik migrasyon yapılmaz.
5. Başka üretimhane ayrı Firebase yapılandırmasıyla çalışır; veriler projeler arasında paylaşılmaz.

## Açık tasarım kararları ve test sınırları

- Yedinci gün sonucunun yeniden kontrol/kapama davranışı netleştirilecek; zaman aşımı tek başına başarısızlık değildir.
- İlk büyütmeye kısmi çıkışlar tek üretim çıktısına tekrar sayılmadan eklenmeli; karışan bölümün sonraki hareketi çifte yazılmamalı.
- Tahmini büyütme devri mevcut net satışa aktarımından ayrı tasarlanmalı. Karışık yaş aralığı boylamada korunmalı; kesin bireysel soy takibi vaat edilmez.
- İlk şema, görev listesi, ekran modları ve seçili kayıt geçmişi sorguları uygulandı. Aşağıdaki uygulama durumu ve doğrulama sınırları geçerlidir.


## Onay sonrası uygulama durumu

- Uygulandı: tarihli eşleşme kapatma/değiştirme, değişmeyen geçmiş bağlantısı, ilk kontrol ve ilk büyütmeye çıkış anlık görüntüleri, 4–7. gün iş listesi, üç açık olumsuz sonuç için tek inceleme satırı, dashboard özeti, çift analizinde ayrı net/tahmini çıktılar.
- Uygulandı: karışımda yumurta ve serbest yüzüş tarih aralığı, kaynak çift/tarih anlık görüntüsü, ilk çıkış sonrasında bölünmüş çocukta ölçümün kopyalanmaması. Kısmi ilk çıkış için önce parti bölünür; her bölüm ayrı ölçülür. Yeni takipli partiler karıştırılmadan önce çıkış ölçümü gereklidir.
- Uygulandı: Yerleşimi düzenle / Balıkları yönet, balık modunda geometri kısayollarını ve sürüklemesini engelleme, seçili tank paneli ve genişleyen stok alanı. Hazır ve temiz planda balık modu, boş/kirli taslakta düzenleme modu açılır.
- Uygulandı: stok grubu bazlı Satış önerileri, satırda kalan miktar/hediye hesabı ve açıkça sıfır girilen fiyatı koruma. Mevcut fiyat alanı kullanıldı.
- Uygulandı: tüm hareket koleksiyonu yerine yalnız genişletilen parti/çiftin geçmişine eşitlik sorgusu. Dashboard yalnız yeni takipli partileri ve aktif çiftleri dinler.
- Kaldı: çift/parti ana listelerinde cursor sayfalama, önceden hesaplanan özetler, görev erteleme/inceleme tamamlama geçmişi, kayıtlı ölçüme düzeltme olayı, ilk boş satış stokunu aktarımda oluşturma, karışık yaş bilgisini tankStocks boylamasına taşıma, koşul dönemi notlarının ekranı.
- Finans servislerinin mevcut işlem kısıtları korunur; genişletilmiş manuel UI kabul turu açık. Eski kayıtlar otomatik dönüştürülmez.
- Bu turdaki otomatik testler servis/bellek ve DOM simülasyonudur; gerçek Firebase yazması, tarayıcı UI kabulü, iPhone, WebGL, 200 tank ve gerçek eşzamanlılık testi yerine geçmez.


## Yayın sonrası gerçek arayüz kontrolü

- Pages'ta temiz Plan v2 balık moduyla açıldı. Set ve E3 seçimi stok panelini gösterdi; düzenleme modunda stok araçları yerine geometri formu açıldı. Plan değiştirilmedi.
- QA Üretim 25 çifti, QA Silver/QA Silver, E2 olarak oluşturuldu. 21.12.2026 yumurta kaydı 25.12.2026 tarihinde 4 günlük kontrol işi üretti. Eski QA18 partileri bu listeyi doldurmadı.
- Kontrol işinden serbest yüzüş ve tahmini 500 girildi. Bekleyen iş kapandı. İlk büyütmeye çıkışta tahmini 400 ve E3 seçildi; ilk kontrol 500, çıkış 400, güncel parti 400 olarak ayrı kaldı. Hareketlerde otomatik kayıp yok.
- Aynı türde erkek değişimiyle QA Üretim 25B açıldı. Eski eşleşme Erkek değişti olarak kapandı, tarihli olay ve sonraki çift bağlantısı göründü. ai6ILDaR partisi eski QA Üretim 25'e bağlı kaldı. Eski yumurta düğmesi kapalı, yeni çiftinki açıktı.
- Satış önerisi E3 / QA Silver / 22 adet / 35 TL gösterdi. Sepete 10 ücretli + 2 hediye eklenince öneri 10 kaldı, tutar 350 TL oldu. Satış kaydedilmeden form iptal edildi.
- Bu kontrol tüm manuel kabul kutularını tamamlamaz. Erteleme, tam sayfalama, ilk boş satış stokuna aktarım, gerçek ağ kesintisi, eşzamanlı istemci ve cihaz/WebGL testleri açık kalır.

## Üretim damızlığı ile satışlık damızlık ayrımı

Kullanıcı kararı: üretimde tutulacak çiftler ve yunus damızlık grupları tahmini satış değerine katılmayacak. Damızlık boyunda satışa ayrılmış balıklar ise katılacak. Bu nedenle boy veya tür adına göre otomatik eleme yapılmaz.

- `tankStocks.purpose`: `breeding` (üretimde tutulacak damızlık) veya `sale` (satışa ayrılan stok). Yeni girişlerde seçim var; eski kayıtlarda eksik alan satış değeri davranışını korur. Otomatik veri dönüşümü yok.
- Yerleşim balık paneli ve Stok Yönetimi'ndeki Kullanım amacı işlemi grubu tek tek işaretler. Üretim çift/kolonilerini kullanıcı açıkça seçmelidir; tankın tamamı veya bütün Damızlık boyu otomatik dışlanmaz.
- Tahmini satış değeri, stok raporundaki potansiyel kâr ve hızlı satış önerileri üretim damızlıklarını dışlar. Gerçek alış maliyeti ve geçmiş satış/tahsilat hesapları korunur. Satışlık damızlık değer hesabında kalır.
- Kullanım amacı değişikliği miktarı, net/tahmini/sayılmadı durumunu, maliyeti ve stok kimliğini değiştirmez. Hareket geçmişine yazılır ve sürüm kontrolü kullanır.
- Taşıma amacı korur. Aynı tür/boyda farklı amaçlar tek gruba otomatik eklenmez. Farklı amaçlı kaynakların birlikte boylanması, amaç açıkça düzeltilene kadar reddedilir.
- Yavruyu satış stokuna aktarma hedefi üretim damızlığı olamaz. Satışa ayrılmış uygun hedef gerekir.

## Sonraki uygulama turu: hacim ve üretim takip araçları

Önceki kalan maddelerden kullanım amacı/fiyat ayrımı, boş tanka doğrudan yavru stoku, kaynak/yaş metadata'sı, iş erteleme/yeniden açma, inceleme tamamlama ve gerekçeli ölçüm sayısı düzeltmesi uygulandı. Ölçüm düzeltmesi stok hareketi değildir; tarih/sonuç/soy bağı düzeltmesi bu turda yoktur. Tank hacmi ve stok işlemi uyarıları TANK_WARNINGS.md içinde açıklanır.

Yavru listesinde gerçek Firestore cursor/limit ve dönem sınırları var. Tüm projede okuma optimizasyonu tamamlanmış değildir: çift analizleri/iş özeti hâlâ ilgili üretim kayıtlarını topluca okur. Sonraki geliştirme, kalıcı özetler ve diğer ana listelerin sayfalamasıdır; mevcut analizler eksik sayfa varsa açıkça kısmi olarak gösterilir.

Yerel doğrulama: 79 Node testi, TypeScript, lint, build-test, build-pages-firebase geçti. Büyük JS paket uyarısı devam eder. Otomatik testler fiziksel iPhone, WebGL, 200 tank veya gerçek iki istemci rekabet kabulü değildir. Yayın sonrası yeni UI senaryoları ayrıca kaydedilecektir.

## Yeni tur gerçek test ortamı kabulü

Kod `cf234fc3c0ed1dd66c3d0dd25efee33abc9bc5af`, Pages run `51823721075`: build/deploy başarılı. GitHub CI'da 80 Node testi, TypeScript, lint ve Pages-Firebase izolasyon kontrolü geçti.

Ekran butonlarıyla yalnız bomakvaryum-test üzerinde:
- QA Hacim 25 / QA Silver eşleşmesi E2'de oluşturuldu; 21 Aralık yumurta tarihiyle 4 günlük iş oluştu.
- İş 26 Aralık'a gerekçeyle ertelendi, bekleyenlerden çıktı; ertelenenleri gösterince tarih/not görüldü. Yeniden açma da kaydedilip doğrulandı.
- İlk kontrol tahmini 500; ilk büyütmeye çıkış E4 / tahmini 400; hazır aşaması, ardından boş QA Silver stok grubuna 100 aktarım. Kaynak 300 kaldı; satış stokunda tahmini 100 ve bilinen serbest yüzüş aralığı göründü.
- Yavru listesinde 4 kayıt ve kapsam uyarısı görüldü. Çok sayfalı 102 kayıt testi otomatik testte yapıldı; gerçek UI'ya yüzlerce örnek belge doldurulmadı.
- E4 paneli 375 L brüt ve toplam tahmini 410 gösterdi: 300 açık yavru + 100 yeni stok + 10 mevcut Marble. Tür/boy/tahmini uyarıları görünür, bakım bilgisi katlanırdı.
- Balık ekleme formunda tahmini 25 önizlemesi toplamı 435 yaptı. İptal edildi; bu 25 kayıt edilmedi.
- Geometri formunda 40 cm su seviyesi 300 L; 51 cm sınır uyarısı. Vazgeçildi, Plan v2 güncel kaldı; taslak veya yayınlanmış plan değiştirilmedi.
- Kullanım amacı modalı açıldı ve mevcut satış amacı doğrulandı; iptal edildi. Kalıcı amaç değişimi ve mali etki otomatik servis testlerinde doğrulandı.

Gerekçeli ölçüm düzeltmesi ve inceleme tamamlamanın servis testleri geçti; bu tur bu iki işlemin yeni gerçek UI kabulü ayrıca yapılmadı. Cloud WebGL kapalı olduğundan 3D görsel performans, gerçek iPhone ve eşzamanlı iki istemci sınamaları açık kalır. Çift/iş analizi için sunucu özetleri ve diğer ana listelerin sayfalaması sonraki optimizasyondur. Canlıya yazılmadı.
