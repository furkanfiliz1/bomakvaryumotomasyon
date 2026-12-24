# Akvaryum yerleşimi, stok ve 3D entegrasyon planı

24 Aralık 2026 · Teknik plan ve uygulama durumu · Web `develop-v2` / `110cba2` ve yerel çift-yavru çalışması

## Geçiş kararı

Eski tanklar farklı bir amaçla açılmış. Yeni fiziksel envanter sıfırdan başlar. Eski tank kodu, adı, oda veya sıra numarası eşleştirme için kullanılmaz. Geçmiş tank ve stok belgeleri, eski satış ve alış kalemleri, tahsilatlar ve ödemeler olduğu gibi kalır. Balık türü kataloğu, müşteriler ve tedarikçiler kullanılmaya devam eder.

## Uygulama durumu

Aşağıdaki tasarım maddeleri ilk incelemedeki hedefleri ve o zamanki açıkları kaydeder. Mevcut çalışma kopyasındaki uygulama durumu ve farklar burada özetlenmiştir. Manuel kontroller `DEVELOP_V2_TEST_PLANI.md` içindedir.

- `/layout` üzerinden kat, çokgen oda, kapılar, raf, sump ve akvaryum düzenlenir. Planın çizim birimi cm. 3D, sekme açıldığında yüklenir ve yalnızca seçilen odayı gösterir. Fare ve dokunmayla kamera, yakınlaşma, bölme seçimi ve temsili balıklar kullanılabilir. Oyun tarzı serbest yürüme, tüm katı aynı anda çizme veya türe özel dosya yönetimi yok.
- `aquariumDrafts/user-…` ve cihazdaki taslak, canlı stok miktarı tutmaz. `aquariumLayouts/current` etkin envanter ve revizyonu, `aquariumLayoutVersions/{operationId}` uygulanan planı tutar. İlk geçişte eski tankların belgeleri ve satış referansları yerinde kalır. Yeni kimlikler uygulanırken aktif kapsam değişir. Geçmiş istemciler bu kapsama kendiliğinden uymaz.
- Akvaryumdaki ayırıcılar doğrudan `tanks` belgesindeki `partitions` ve `partitionVersion` alanlarında saklanır. Bölmelerin genişlik payları toplamı 10.000 birimdir. Aynı tankta en fazla 12 bölüm olur. Görünen A ve B etiketleri konumsaldır. Kaynak stok, yavru ve çift belgelerinin sabit bölüm kimlikleri korunur. Birleştirmede eski kimlikler aynı fiziksel alan altında çözülür. Satış, kalemdeki stok belgesine göre işlenir.
- Balık girişleri, sayım, kayıp, boylama, taşıma ve ayırıcı geçmişi `tankMovements` içinde tutulur. Satış ve alışlar kendi belgelerindeki stok etkilerini kullanır. Uyumlu gruplar birikir. Maliyeti, kaynağı veya önceki bölmesi farklı gruplar ayrı kalabilir. Boşaltılmış tank, henüz sayılmamış grup ve sayılmış sıfır farklıdır.
- Bir tankın plandan çıkarılması stoklarını silmez. Aynı etkin envanterdeki tankı Yerleştirilmemiş alanından tekrar bağlayın. JSON içe aktarımı yeni tank kimlikleri üretir. Kullanıcı geometrisi dışındaki stok, fiyat ve bölme hareketlerini geri yüklemez.
- Otomatik olarak her kuralın uygulanması, tüm çakışmaların geometrik olarak engellenmesi, canlı kurallar ve cihaz performansı doğrulanmış değildir. Yapısal çizim doğrulamaları ve raf ızgarası ölçü kontrolü vardır. Farklı ölçülü tekil tankların elle konumlandırılmasında taşma olabilir.
- Plan ve stok geçişini üretim ortamında başlatmadan önce iki istemci, bağlantı kesilmesi, kural ve izin testlerini izole Firestore ortamında bitirin. Burada veri geçişi veya izin dağıtımı yapılmadı.

## İlk tasarımdaki hedefler

1. Geçişten önce sadece okuyan bir döküm üret. Eski tank sayısı, stoklar, açık çift ve yavru bağlantıları, bulunamayan kimlikler ve bekleyen finans kayıtlarını göster. Arşive alınacak stoklar için kayıp, satış, sıfırlama veya devir hareketi üretme. Aktif çift ya da yavru eski bir tanka bağlıysa ayrıca göster ve kullanıcı seçiminden önce yeni bir tank atama.
2. İlk çizim ve V3 içe aktarma yalnız geometrik taslak oluşturur. Örnek grupları, geçmişi, stok miktarlarını, sayaçları ve eski veritabanı kimliklerini alma. İçe aktarmada ilişkileri taslak içinde yeni kimliklere çevir. Önizlemede yeni tank sayısı ve kodlarını göster. Balık girişi için önce ilgili tank kesinleşmeli.
3. İlk kullanımda yeni bir envanter kimliği oluştur. Her fiziksel akvaryuma tek yeni `tanks` belge kimliği ver. Taslak yuvası ile kesinleşen kimliğin bağını tekrar denemelerde koru. İlk sayım ayrı ve takip edilebilir bir hareket olsun. Boş tank, sayılmamış grup ve net sıfır farklı durumlar.
4. Geçişi yönetici önizlemesi ve açık onayla yap. Hazır olmayan belgeler işlem listelerine girmesin. Geçişten sonra önceki envanter arşiv kabul edilir. Kayıtları topluca silme veya satış referanslarını güncelleme. Geçmiş adı önce belge üzerindeki kayıttan, eksikse eski tank kimliğinden çöz. Eski satışların kalan tahsilatları ve alışların ödemeleri işlemeye devam etsin.
5. Eski belgeye dayalı stok düzeltmesini aktif envantere bağlama. Eski hareket kısıtları devam eder. Yeni arayüzü kapatmak gerekirse aynı stok verisini kullanan listeye dön. Yeni satışlardan sonra eski envantere otomatik geri dönme.

## İlkeler

Katlar ve odalar serbestçe çizilir. Üç odalı dükkân ilk kullanım örneğidir. Set ölçüleri yaklaşık olabilir. 5–10 cm düzeltme yerleşim verisini değiştirir, tank ve balık kimliklerini değiştirmez. En, derinlik ve yükseklik cm cinsinden tutulur. Yaklaşık ölçüye göre hacim yaklaşık olarak işaretlenir.

Yeni tank kimliği liste, çift, yavru partisi, satış stoku ve 3D seçim için ortak kimliktir. Görünen tank kodu veya konum kayıt anahtarı olarak kullanılmaz. Bir tank taşınınca kayıtları aynı tankId ile kalır. Planın geri alınması hiçbir mali işlemi, stok hareketini veya ilk sayımı geri almaz.

## Yerleşim modeli önerisi

| Veri | Alanlar |
| --- | --- |
| Aktif envanter ve plan | İşletme ayarında activeInventoryId ve activePlanRevision ayrı tutulur. Sonraki plan değişikliklerinde envanter kimliği sabit kalır. Geçiş öncesi etiketsiz tanklar eski envantere aittir. |
| Plan sürümü | id, baseRevision, inventoryId, status, changedBy, changedAt. Taslak ve yayımlanmış görünüm ayrıdır. |
| Katlar | id, ad, sıralama, cm cinsinden çokgen sınırı ve yaklaşık ölçü işareti |
| Odalar ve alanlar | id, floorId, ad, tür, konum, açı, yükseklik, köşeler ve kalıcı kimlikli duvarlar |
| Kapılar | Oda içinde doors[] öğeleri, id, wallId, offsetCm, widthCm ve isteğe bağlı komşu oda bağlantısı |
| Setler | id, roomId, önek, ölçüler, konum, açı, raf yükseklikleri, malzeme, sump |
| Yerleşimler | Sürüm altında tankId başına tek belge, rackId, raf, ofset, dönüş ve bağımsız tank ölçüleri |
| Tanklar ve stoklar | tanks ve tankStocks kullanılır. Yeni belgelerde inventoryId, aktiflik ve sabit kimlikler bulunur. Plan balık miktarı taşımaz. |

### Plan kaydı

- Sürükleme devam ederken yalnız ekran güncellenir. Bırakınca veya formu kaydedince kişisel taslak saklanır. Kaydediliyor, kaydedildi, çevrimdışı ve çakışma durumlarını göster. Stok işlemi için sunucu onayı bekle.
- “Planı uygula” öncesinde yeni, taşınan ve kaldırılan tank listesini göster. Büyük planın sürüm belgelerini taslakta hazırla. Yeniden denemede aynı hazırlık kimliğini kullan. Tüm kayıtlar doğrulanıp sürüm değişime kapandıktan sonra etkin sürüm işaretçisini transaction içinde, beklenen sürümü kontrol ederek değiştir. İki kişi aynı temelden değişiklik yaparsa eski taslağı koru, farkı göster. Okuyucu eksik sürüm göstermez.
- Yeni envanterde kod sayacı önek başına bütün katlarda ortaktır. E1–E3 sonrası diğer set E4 ile başlar. Sayacı ve benzersiz kod rezervasyonunu birlikte koru. Kopyada yeni kimlik ver, stok ve üretim bağlarını kopyalama. Onaylı kodu silme sonrası tekrar dağıtma.
- Plandan kaldırmak tankı konumsuz bırakır. Yeni envanterdeki “Yerleştirilmemiş” listesinde görünür ve güncel stok toplamına bir kez girer. Arşiv tankları burada görünmez. Stoklu, sayılmamış gruplu, aktif çiftli veya açık partili tankı pasife alma. Onaylı tanklar için kalıcı silme menüsünü kaldır.
- Kapı sayısı 0, 1, 2 veya daha fazla olabilir. Aynı duvardaki açıklıkları başlangıca göre sırala. Kesişim ve duvardan taşmayı reddet. Köşe eklenince duvar bölünürse konumu koru veya yeniden seçtir. Eski V3 tek kapısını tek öğe olarak aç. İki görünüm aynı duvar parçalarını kullanır. Düzenlerken komşuları göster.

## Önce düzeltilmesi gerekenler

| Alan | Mevcut davranış ve yapılacak iş |
| --- | --- |
| V3 sağ panel | Hızlı ekle, work değerini fish ve mode değerini front yapıyor. Soldaki Set ekle etkin görünüyor ancak createRack sessizce dönüyor. Hızlı form kapanınca önceki bağlama dön. Kat, oda, set ve tank seçimlerini tek yerden yönet. İki Set ekle komutu da hedef odayı seçip yerleşim modunda aynı modalı açsın. Açık taşıma veya bitmemiş çizim sessizce silinmesin. |
| Satış fiyatı | Sales/index.tsx içinde ücretli adet için hediye ikinci kez çıkarılıyor. Ücretli adet 10 ve hediye 2 için birim fiyat 25 TL ise gelir 250 TL, çıkış 12, maliyet 12 × birim maliyet. Satır, sepet, kaydetme, düzenleme, dashboard ve raporlarda aynı hesap kullanılmalı. Eski belgeler otomatik yeniden hesaplanmaz. |
| Satış düzenleme | Seçilen stockId kaydetme sırasında atılıyor. Düzenleme sırasında tankId ve maliyet bilgisi de taşınmıyor. İzin verilen düzenlemelerde stok kimliği ile kalem bilgilerini koru. Önceki etkiyi inventoryEffects üzerinden yalnızca bir kez tersine çevir. |
| Stok ekleme | TankStocksPage yeni giriş ve sayım için aynı setTankStock metodunu kullanıyor. Mevcut 60 üzerine 15 eklemek 75, yeniden sayıp 15 yazmak 15 olmalı. Maliyet ve ölüm geçmişini sıfırlama. Eşzamanlı hareketi ezebilecek mutlak sayımlarda eski sürümü reddet. |
| Aktif kapsam | Satış, alış, stok, tanklar, rapor, dashboard ve çift-yavru ekranlarında tüm tankları veya tüm stokları alan çağrılar var. Ortak güncel kapsam filtresi ve yazım kontrolü ekle. Sadece isActive değiştirmek yeterli olmaz. Geçmiş finans sorgularına bu filtreyi uygulama. |

### Stok hareketi sözleşmesi

- Satış ve alış için inventoryDocumentService, üretim için breedingService kullanılmaya devam eder. Liste, plan, önden görünüm ve 3D aynı formları ve servisleri çağırır. Demo groups dizisi uygulamaya taşınmaz.
- Yeni satış kalemi stockId, tankId, tür, boy grubu, kaynak ve maliyet bilgilerini korur. Mevcut üçlü sorgu (tank, tür, small/medium/large) sekiz üretim boyunu ve kaynaklarını ayıramaz. Yeni gruplarda bağımsız gradeId, kaynak (kendi üretim veya alış) ve sayım niteliği kullan. Eski size alanı uyumluluk için saklanır. Üç eski boydan otomatik grup tahmini yapma. Aynı türün farklı kaynaklarını veya net ve tahmini gruplarını kendiliğinden birleştirme.
- Yeni gruplarda sayılmadı durumu için countKind ve null miktar planla. tankService içindeki sayısal dönüşümün bu durumu sıfıra çevirmesini engelle. Eski kayıtlarda mevcut estimated yorumunu koru. Yeni boy seçenekleri Damızlık, Damızlık altı, Satış üstü, Satış, Satış altı, Satış altının altı, Piç üstü ve Piç. Boylama öncesinde Karışık boy da seçilebilir.
- Stok ekleme, sayım, kayıp, transfer, boylama ve satış işlemlerinde kalıcı işlem kimliği kullan. Aynı gönderimi yenileme ve ağ dönüşünde ikinci kez uygulama. Kaydı açarken seçilen stok kimliği, aktif envanter, tank, tür, boy, bakiye ve maliyeti transaction içinde tekrar doğrula. Pasif veya eski envanterden gelen yazımları servis ve kurallar düzeyinde reddet. Aynı kalemi içeren satırların çıkışlarını topla. Stok sıfır olsa da geçmişe bağlı belgeyi koru.
- Tahmini stoktan satış yapılır. Satılan ve hediye edilen adetler tam sayıdır, kalan tahmini kalır. Tahmini bakiye de negatife düşmez. Eksikse önce sayım düzeltme öner. Hiç sayılmamış grubu sıfır sayma. Net/tahmini özetlerini ayır. Tahmini satış stoku kuralı, yavrudan satış stokuna ilk aktarımın net sayım koşulunu değiştirmez.
- Kısmi taşıma hedefe onay anında kaydedilir. Hedef seçilene kadar taşıma çubuğu miktarı gösterir. Kaynakta stok düşümü veya rezervasyon yapılmaz. Dört kaynaklı boylama tek işlemde tamamlanır. Net kaynaklarda dağıtılan + açık kayıp = kaynak zorunludur. Tahmini sayım farkını açıklamalı kaydet. Diğer türleri, kaynak bilgisini, maliyeti ve parti bağlarını koru. Yavru aktarımında boş hedefe uygun kendi üretim stokunu aynı işlemde açabilme gereksinimini ele al.
- Ekranlar açıkken ortak abonelik üzerinden değişen stok kayıtlarını güncelle. Her tank için ayrı sorgu açma. Plan sürümü değişince önceki abonelikleri temizle. Plan ve satıştaki bakiye anlık durumu gösterir. Tarih filtreli raporun kapsamını etiketle. Eski veya çevrimdışı bilgiyle satış tamamlandı gösterme.

## Ekranlar ve aşamalar

1. P0 · Arşiv, hediye, düzenleme, tahmini satış ve tekrar deneme testlerini önce yaz. Ortak aktif envanter sorgularını ve servis kontrollerini hazırla.
2. P0 · V4 kabuğunda Üretim ve stok altında Yerleşim sayfası aç. Mevcut React, TypeScript, MUI, yönlendirme ve form düzenini koru. İlk denemede bir oda, iki kapı ve üç tankla taslak, kaydetme, yeniden açma ve panel geçişlerini doğrula.
3. P0 · Bir tanka ilk sayımı gir. Plandan ve listeden aynı stoğu oku. Satışı iki yönde dene. Hediye, düzeltme, iptal, tahsilat kilidi ve iki açık istemci kontrolü geçince kapsamı genişlet.
4. P1 · Serbest kat ve oda konturu, komşular, alan türleri, raflar, değişken tank ölçüleri, şablonlar, kısayollar, kopyalama, sürükleme, döndürme ve V3 geometrisini içe aktarma.
5. P1 · Damızlık çiftler, yavru partileri, gruplar, taşıma ve toplu boylama. Üretim stokuna geçişte çift sayımı ve açık parti bağlantılarını denetle.
6. P2 · Aynı konum ve canlı stok verisi üzerinden 3D görünümü isteğe bağlı yükle. Yetki, performans ve geri dönüş testlerinden sonra pilotu değerlendir. Canlı geçiş ayrı bir işlemdir.

## Aynı tankın birden fazla kullanımı

Tankta hem bir çift hem birden fazla yavru partisi veya stok bulunabilir. Kullanımı yalnızca tek bir renk ya da sabit tankType ile belirleme. Seçimde tankId ile eşleşen çiftler, açık partiler ve stoklar gösterilsin. Kullanıcı işlem yapacağı kaydı seçsin.

Bölünmüş yavrular farklı tankPlacements üzerinde aynı kaynak partiye bağlı olabilir. Birleştirilmiş partide kaynak çiftlerin kimlikleri korunur. Oda veya set değişimi kendi başına stok transferi değildir. Gerçek balık transferi ayrı hareket olarak kaydedilir.

## Performans ve etkileşim

Odalar ayrı yüklenir. Büyük oda ilk aşamada tek oda kalır. Görüş alanı dışındaki balık animasyonları durur. Balıklar temsili sayıda çizilir. Geometri paylaşımı, instancing ve sınırlı piksel oranı kullanılır. Gerçekçi su fiziği bu aşamada eklenmez.

Ölçümde ihtiyaç görülürse büyük odada oda içi bölgeler devreye girer. Bölgelere geçiş balık ve tank kimliklerini değiştirmez.

Tıklama ve sürükleme ayrılır. Modal açılınca kamera, klavye hareketi ve sahne animasyonu durur. Modal kapanınca kullanıcı aynı konumda kalır. WebGL desteklenmeyen cihazlar liste veya üstten yerleşim görünümünü kullanabilir.

Kabul hedefi tipik cihazda gezinirken 30 FPS, tıklamada doğru tank ve modal kapanışında aynı kamera konumudur. Bu bir ölçüm hedefidir, cihaz garantisi değildir. Sahnede kare süresi, draw call, görünür tank ve bellek ölçülerek doğrulanmalıdır.

## Gerekli girdi

Her oda için girişleri ve set kodlarını gösteren kroki yeterli. Her setin kat sayısı, katta kaç tank olduğu, farklı tank ölçüleri ve sump durumu belirtilmeli. Ölçüler yaklaşık olabilir. Fotoğraf veya kesin oda ölçüsü ilk demoyu başlatmanın koşulu değildir.

## Kabul listesi

- [ ] Yeni E1 ile arşivdeki E1 farklıdır. Eski satışın tankı, toplamı ve tahsilatı değişmeden görünür. Eski tankın bakiyesi güncel özet, CSV ve yeni işlem seçimlerinde yoktur.
- [ ] Taslakta planı iki kez uygula, ikinci kez tank oluşmasın. Eşzamanlı eski sürüm sessizce baskın çıkmasın. Kaydetme ortada kesilirse önceki sürüm açılsın.
- [ ] Aynı ve farklı duvarda iki kapıyı dene. Köşe değiştir, 2D ve 3D’de kapı aralıklarını doğrula. Komşu, kapı ve malzeme rafı yeniden açıldığında korunur.
- [ ] Balık ekle → kapat → farklı oda → soldan veya üstten set ekle. Yenilemeden doğru oda açılır. Sağ panel, oda ve görünüm tutarlı kalır.
- [ ] Yaklaşık 100 stoktan tanesi 25 TL’ye 10 ücretli ve 2 hediye verilirse toplam 250 TL, kalan yaklaşık 88 olur. İzinli düzeltmeyle 6 ücretli ve 0 hediye için 150 TL ve yaklaşık 94, iptalde yaklaşık 100 kalır. Üretim ve alış kaynakları birbirini etkilemez.
- [ ] Satıştan sonra eski plan taslağını uygula veya geri al. Güncel adet ve maliyetler sabit kalır. Seti taşı ve kopyala. Orijinal tankta stok korunur, kopya boştur.
- [ ] İki istemci 100’den aynı anda 3 ve 4 satarsa 93 kalır. 70 ve 40 satışından yalnız biri geçer. Tekrar gönderimde tek belge ve tek hareket oluşur. Eski istemcinin arşiv kaydına yazması engellenir.
- [ ] Dört kaynaktaki 400 Silver için 90 + 150 + 120 + 40 dağıt. Uyumlu 60 bulunan hedef 210, aynı tanktaki L144 miktarı değişmeden kalır. Geçersiz tek hedefte hiçbir kısmi hareket oluşmasın.
- [ ] İzole Firestore üzerinde erişim, eşzamanlılık, kopma ve eski mobil sürüm davranışlarını doğrula. Gerçek telefon ve masaüstünde 3D ile üstten planı karşılaştır.
