# develop-v2 • Veri girişli kabul testi

24 Aralık 2026 · Temel revizyon `110cba2`

Test verisiyle çalışın. Varsayılan yapılandırmada `npm run dev` ve `--mode test` canlı Firebase bağlantısını kendiliğinden değiştirmez. Gerçek dükkân envanterini açmayın. İlk beş bölüm için çevrimdışı kopya veya eşdeğer veri içeren ayrı bir test projesi kullanın. Son bölümde gerçek izinleri, işlemleri ve istemci çakışmalarını izole Firestore ortamında sınayın.

Hata kaydı için adım numarasını, tarayıcıyı, ekran boyutunu, girdi değerlerini, beklenen ve gerçekleşen sonucu kaydedin. Başka kullanıcı bilgileri ve gerçek müşteri adlarını paylaşmayın. P0 başarısızsa envanter geçişini erteleyin.

## Hazırlık ve güvenli başlangıç

- [ ] **01 · P0 · Deneme kopyasını aç** — Bom-Akvaryum-Deneme.html dosyasını bilgisayarına indir. Chrome veya Edge’de tek sekmede aç. Üstte Çevrimdışı deneme şeridini kontrol et.
  - Örnek veriler görünür. Canlı şifre ve gerçek müşteri bilgisi girme. Yeniden başlamak gerekirse yalnızca bu dosyada Denemeyi sıfırla düğmesini kullan.
- [ ] **02 · P0 · Başlangıç değerlerini not al** — Tüm dönemleri seç. Tanklar’da eski tank sayısını, Satışlar’da bir eski satışın tutarını ve kalan tahsilatını yaz.
  - Deneme kopyasında 6 eski tank var. Sonraki karşılaştırma için aynı satışın müşteri adını, tarihini ve bakiyesini sakla.
- [ ] **03 · P0 · Katalogları hazırla** — Balık türlerinde Silver ve L144, müşterilerde Mavi Pet, kullanıcılarda Dükkan kaydını bul. Ayrı test veritabanı kullanıyorsan eksikleri oluştur.
  - Kayıtlar seçime hazır. Örnek verileri üretim ortamına ekleme.
- [ ] **04 · P1 · İkinci kullanıcı ve tedarikçi** — Demo kullanıcısını ve Yunus türüyle eşleşen bir tedarikçiyi seç. İhtiyaç varsa QA Tedarikçi ekle.
  - Kullanıcı ve tedarikçi listelerinde seçim yapılır. İsmi ve türü not et.

## Kat, oda ve 3D yerleşim

- [ ] **05 · P0 · Alt katı çiz** — Üretim ve stok → Yerleşim. Alt katı 1200 × 900 cm, Oda 1’i 500 × 400 cm oluştur. Yanına Çift odası ekle.
  - Kat planında iki oda da görünür. 2D oda içinde Komşular seçeneği diğer odayı gösterir.
- [ ] **06 · P1 · Yamuk duvar ve boşluk** — Oda 1’de köşe ekle, dışarı sürükle ve bitir. Boş alan, merdiven ve malzeme rafını farklı konumlarda dene.
  - Köşeler ilk sınırı aşabilir. Kendi üzerinden geçen çizim kaydedilemez. Komşu oda değişmez.
- [ ] **07 · P0 · İki kapıyı yerleştir** — 500 cm’lik aynı duvara 25 ve 240 cm başlangıçlı, 90 cm genişliğinde iki kapı koy. İkinci kapıyı geçici olarak 50 cm’ye çek.
  - İki ayrı açıklık görünür. Çakışma uyarısı alırsın. 240 cm ile devam et.
- [ ] **08 · P0 · İlk seti kur** — Oda 1’de E önekiyle 200 × 60 cm set, 3 raf, her rafa 1 adet 200 × 50 × 50 cm akvaryum ve ortak sump ekle.
  - Önden görünümde E1, E2 ve E3 var. Her biri 500 L brüt. Dokuz tank çıkmamalı.
- [ ] **09 · P1 · Klavye, sürükleme ve geri alma** — 2D odada seti seç. Ok ve Shift + ok ile ilerle, R ile çevir, simgeyi de dene. Ctrl veya Cmd + Z ile önceki konuma dön.
  - Bir adım 1 cm, büyük adım 10 cm. Metin alanında Delete ve ok tuşları çizimi bozmamalı.
- [ ] **10 · P0 · Kopya set ve farklı ölçü** — Seti kopyala. Kopyayı boş yere sürükle. Delete ile kaldırıp geri al. E5’in enini 150 cm yap.
  - E4–E6 oluşur. E5 değişir, E2 aynı kalır. Kopya bağımsız ve balıksızdır.
- [ ] **11 · P1 · Üst kata geçip dön** — Üst kat ve Satış odası ekle. Aynı E önekiyle tek raf ve bir tank ekle. Tekerlekle uzaklaş, Kaydır ve Ortala’yı dene.
  - Üstte E7 oluşur. Alta dönünce E1–E6 durur. İki kat arasındaki çizimler birbirini etkilemez.
- [ ] **12 · P0 · Taslağı kaydet ve tekrar aç** — Taslağı kaydet. Sayfayı yenile ve Yerleşim’e dön. Geometriyi dışa aktar. Henüz Planı uygula’ya basma.
  - Kapılar, katlar, raflar, E5 ölçüsü ve konumlar korunur. Eski altı tank işlem listelerindedir, yeni tanklarda stok işlemi kapalıdır.
- [ ] **13 · P0 · İlk envanter geçişini dene** — Yalnızca çevrimdışı kopyada veya izole test projesinde Planı uygula’yı aç. Önce vazgeç, sayıları doğruladıktan sonra Yeni envanteri başlat.
  - Üst kat adımını yaptıysan 7, atladıysan 6 yeni tank açılır. Eski kimlikler arşivde kalır. Yeni stok sıfırdan başlar.
- [ ] **14 · P0 · Geçmişi karşılaştır** — Tanklar’da Eski tanklar · Arşiv filtresini seç. İlk not aldığın satışı, tahsilatı, stok raporunu ve yeni satış seçeneklerini kontrol et.
  - Eski satış ve tahsilat aynı. Eski bakiyeler yeni stok toplamlarına ve yeni satış seçimine girmez.
- [ ] **15 · P1 · 3D görünüm ve seçim** — Oda 1’i 3D aç. Sürükle, yakınlaş, E1 ve E2’ye sırayla tıkla. Odayı sığdır’a bas. Önden görünüme dön.
  - Aynı kodlar seçilir. Kamera stok seçince zıplamaz. WebGL açılamazsa Önden sekmesi çalışır. İki kapı izi zeminde görülür.

## Bölme, taşıma ve satış

- [ ] **16 · P0 · Tahmini balık girişi** — E1’de + Balık ekle ile Silver, Satış, Kendi üretim, Tahmini, 100 adet ve 25 TL gir.
  - Stok ekranı ve Yerleşim yaklaşık 100 gösterir. Net toplam artmaz. 3D görünümde temsili balıklar yüzer.
- [ ] **17 · P0 · Ayırıcı tak** — E1 → Akvaryumu böl. Sol genişlik 80 cm, mevcut stok solda kalsın. 3D’de iki tarafı seç.
  - A 80 cm ve yaklaşık 100 Silver, B 120 cm ve boş. Fiziksel tank sayısı değişmez.
- [ ] **18 · P0 · Bir kısmını sağa taşı** — A’daki Silver’da Taşı’ya bas. B’yi seç, Hedef seç ile miktarı 40 yap. Kaydet.
  - Yolda hangi balığın olduğu görünür. A yaklaşık 60, B yaklaşık 40. Toplam yaklaşık 100 korunur.
- [ ] **19 · P0 · Ayırıcıyı kaldır** — B’de soldaki ayırıcıyı kaldır. İki grubun özetini okuyup önce iptal et. Ardından onayla.
  - İptal iki alanı korur. Onaydan sonra tek 200 cm alan ve ayrı 60 ile 40 bakiyeleri görünür. Geçmiş maliyetler korunur.
- [ ] **20 · P0 · Sağ menü kilitlenmesin** — Yeni balık girişinden sonra sol taraftaki + Set ekle’yi aç, iptal et, tekrar aç. Sonra E1’e dön.
  - Sayfayı yenilemeden set formu açılır, sağ panel seçili nesneyi takip eder.
- [ ] **21 · P0 · Hediyeli satış** — E1’deki 60’lık gruptan Sat’a bas. Mavi Pet, 10 adet, 2 hediye, birim 25 TL, indirim 0 gir. Kaydet.
  - Satış 250 TL, stok çıkışı 12. Seçilen grup yaklaşık 48, ayrı grup yaklaşık 40, toplam yaklaşık 88. Satışın stok kaydı korunur.
- [ ] **22 · P0 · Limit ve iptal** — 48’lik gruptan 48 ücretli ve 1 hediye dene. Sonra formu iptal et.
  - Yetersiz stok uyarısı gelir. 40’lık gruptan otomatik düşmez, yeni satış oluşmaz.
- [ ] **23 · P0 · Tahsilat öncesi düzeltme** — Son 250 TL’lik satışı düzenle. Eski satırı çıkarıp aynı stoktan 6 adet, hediye 0, birim 25 TL gir. Sonra sadece bu test satışını sil.
  - Düzenleme sonrası 150 TL ve yaklaşık 94 balık, silince yaklaşık 100 balık kalır. Silme engellenirse tahsilat durumuna bak.
- [ ] **24 · P0 · Tahsilat koruması** — 60’lık gruptan 10 + 2 satışını yeniden gir. Tahsilatlar’da Mavi Pet’i seç ve bu satış için 100 TL tahsil et.
  - Kalan alacak 150 TL. Tahsilatlı satışı silme ve düzenleme engellenir. E1 toplamı yaklaşık 88 kalır.
- [ ] **25 · P1 · Tekrar böl ve konumu değiştir** — E1’i ikiye böl, bu kez mevcut balıkları sağda bırak. Ayırıcıyı aç. Set konumunu değiştirip güncel planı uygula.
  - İki grup sağda kalır, solda hayali stok oluşmaz. Konum değişince balıklar ve eski satış kaydı korunur.

## Boylama, stok, alış ve üretim

- [ ] **26 · P0 · Dört kaynak tankı hazırla** — E2, E3, E4 ve E5’e ayrı ayrı Silver, Karışık boy, Kendi üretim, Net 100 gir. E6’ya Net 60 Silver, Satış ve ayrıca Net 9 L144 ekle.
  - Bu beş tankın toplamı 460 net Silver ve 9 L144. E1 tahmini stokları ayrı kalır.
- [ ] **27 · P0 · Eksik dağıtım engeli** — Toplu boylama aç. Yalnız 4 adet 100’lük grubu seç. Satış üstü 90, Satış 150, Satış altı 120, Piç 39 gir. Dört hedef seç, kayıp 0 bırak.
  - Kaynak 400, dağılım 399. Net girdilerle işlem tamamlanmaz, stoklarda kısmi değişiklik olmaz.
- [ ] **28 · P0 · Dört boya dağıt** — E2’ye 90 Satış üstü, E6’ya 150 Satış, E3’e 120 Satış altı, E4’e 40 Piç ver. Dördünü de net bırak. Önizlemeyi onayla.
  - E2 90, E3 120, E4 40, E5 boş. E6’da 210 Silver ve 9 L144 var. Toplam hâlâ 460 net Silver.
- [ ] **29 · P1 · Sayılmamış stok ve kayıp** — E5’e sayılmamış 1 grup Yunus ekle. Sayımda kayıp öncesi net 30, yeni kayıp 2 gir.
  - Başta Sayılmadı görünür ve satışa kapalıdır. Sayım sonrası 28 net Yunus ve 2 kayıp kaydedilir.
- [ ] **30 · P0 · Alış ve ödeme** — E5’i ikiye ayır. Mevcut balıkları solda tut. Alışlar’dan sağa 10 Yunus, birim 20 TL, yol 0 gir. 80 TL ödeme yap.
  - Alış 200 TL ve borç 120 TL. Soldaki 28 değişmez. Sağdaki alış stokunda 10 adet bulunur. Ödemeli belgenin korumasını dene.
- [ ] **31 · P1 · Çift ve yumurta günü** — Damızlık çiftler’de yeni QA18 çifti oluştur. İki tarafta Silver ve E2 seç. + ile yalnız yumurtayı aldığın günü gir.
  - Yumurta tarihi saklanır. Sayılmamış yumurta sıfır yavru olarak yorumlanmaz. Stok kendiliğinden artmaz.
- [ ] **32 · P1 · Yavru ayır, taşı ve birleştir** — QA18’i serbest yüzüşe geçir, net 100 say. E3’e 40 ayır. E2’ye geri taşı, aynı türün iki partisini birleştir.
  - Önce 60 + 40, birleşince 100. Kaynak çift ve hareket geçmişi korunur. Bu işleme kadar satış stoku değişmez.
- [ ] **33 · P1 · Satış stokuna bir kez aktar** — Partiyi satışa hazır yap. 70 yavruyu E6’daki mevcut net, kendi üretim Silver grubuna aktar.
  - Parti 30, E6 Silver 280 ve L144 9 olur. Aynı 70 yavruyu tekrar aktarmaya izin verilmez.

## Aylık giderler ve filtreler

- [ ] **34 · P0 · Ayın eksiklerini kontrol et** — Genel bakış → Özet’e git. Dönemden geçmiş bir yıl seç ve Tüm dönemler’e dön.
  - Düzenli giderler kutusu İstanbul’da içinde bulunulan ayı izler. Denemede ilk açılışta 6 giriş bekler. Henüz ödeme yazılmaz.
- [ ] **35 · P0 · Kira ve tek kasa hareketi** — Kira’yı aç. 13.000 TL hazır gelsin. Önce vazgeç, sonra bugün, Nakit, Dükkan ile kaydet. Çift tıklamayı da dene.
  - Vazgeçince değişmez. Kayıt sonrası 5 uyarı kalır. Giderler ve kasa hareketleri birer kez 13.000 TL gösterir.
- [ ] **36 · P0 · Artemia ve yemi ayrı işle** — Artemia’yı kartla 625,50 TL gir. Yem için 1.500 TL gir. Formu tekrar açtığında tutarı kontrol et.
  - Yalnız kaydedilen kalem kapanır. Değişken tutar alanı boş başlar. Kart ödemesinde nakit kasa düşmez.
- [ ] **37 · P0 · Müşterili su gideri** — Giderler → Yeni gider. Müşteri Mavi Pet, kategori Su, bugün, 510 TL, Kart, kullanıcı Dükkan seç. Genel bakışa dön.
  - Su uyarısı da kaybolur. Doğalgaz ve Elektrik kalır. Gider formunda müşteri seçmek zorunlu değildir.
- [ ] **38 · P0 · Ayı tamamla** — Doğalgaz için 8.500 TL, elektrik için 2.250 TL gir. Bu ayı seç.
  - Altı örnek giderin toplamı 26.385,50 TL. Bu ay başka kayıt varsa başlangıç toplamına bu kadar eklenir. Eksik gider kalmaz.
- [ ] **39 · P0 · Müşteriyi seç ve temizle** — Giderler’de Mavi Pet, Su, Kart ve Dükkan filtrelerini birlikte seç. Temizle’ye bas.
  - Yalnız 510 TL’lik örnek satır eşleşir. Liste, analiz ve toplam aynı kapsamı gösterir. Temizleyince diğer satırlar döner.
- [ ] **40 · P1 · Silme ve tekrar giriş** — Sadece bu denemenin su giderini sil. Genel bakıştan yeniden gir. Ardından normal Giderler formundan ikinci bir yem gideri kaydet.
  - Su uyarısı silince geri döner ve girişle kapanır. Aynı ay birden çok normal yem alımına izin verilir.
- [ ] **41 · P1 · Katalog filtrelerini karşılaştır** — Tahsilatlar’da Mavi Pet, Müşteriler’de şehir, Tedarikçiler’de ad, Balık türlerinde Silver, Tanklar’da E1 kodu seç.
  - Her alanda listeden seçim yapılır. E1 ile E10 birbirine karışmaz. Genel arama ayrıca kısmi eşleşmeyi destekler.
- [ ] **42 · P1 · Rapor ve CSV kontrolü** — Müşteri satış, tedarikçi alış, bölge satış ve gider raporlarında sırasıyla müşteri, tedarikçi, şehir ve kategori seç. Dönemle birlikte CSV al.
  - Görünen kalemler ve CSV aynı kapsamdadır. Net ve tahmini stok raporda ayrı görünür.

## Yayına geçmeden önce

- [ ] **43 · P0 · İki oturumda stok yarışı** — İzole Firestore’da yeni bir net 100’lük gruptan iki ayrı oturumda aynı anda 70 ve 40 satmayı dene.
  - Yalnız bir satış geçer, stok 30 veya 60 kalır. Çevrimdışı deneme dosyası bu testi doğrulayamaz.
- [ ] **44 · P0 · Taslak, ayırıcı ve kira çakışması** — İzole ortamda iki istemcide aynı planı aç. Eşzamanlı plan değişikliği, aynı bölmeye ikinci işlem ve aynı ay için çift kira girişi dene.
  - Eski sürüm sessizce yeniyi ezmemeli. Aynı kira için yalnız bir hızlı kayıt ve bir nakit hareketi olmalı.
- [ ] **45 · P0 · Yetkiler ve eski istemci** — Test ortamında oturumsuz erişimi, eski mobil sürümün arşive yazmayı deneyip denemediğini ve yeni koleksiyon izinlerini kontrol et.
  - Yetkisiz işlemler reddedilir. Eski istemci aktif envanteri değiştiremez. Aksi halde canlı geçişi ertele.
- [ ] **46 · P0 · Bağlantı kesintisi** — Ayrı test ortamında plan veya stok kaydında bağlantıyı kes, geri bağlan ve sonucu kontrol et. Ay değişimini de dene.
  - Yarım veya mükerrer işlem yok. Eski ayın ödemesi yeni ayın uyarısını kapatmaz. Hata sonrası tekrar giriş mümkün.
- [ ] **47 · P1 · Telefon ve büyük oda** — iPhone 12 Safari ve Windows tarayıcısında seçimleri, modal kapanışını, zoom ve 3D’yi dene. Büyük test krokisinde 200 tankla oda değiştir.
  - Yatay sayfa kayması, kilitlenme veya kaybolan seçim yok. Donma görürsen oda, tank sayısı ve tarayıcıyı not et. Bu tur yalnız web içindir.

## Gider kategorileri

- [ ] Yönetim → Gider kategorileri. Mevcut `expenseCategories` belgeleri görünür. Yeni bir test kategorisi (ör. QA Bakım) ekle, Giderler'den seç. Yeni giderde kategori adı metin halinde saklanır.
- [ ] Kategoriyi pasife al ve yeni gider formunda görünmediğini doğrula. Eski gider ve filtresi korunur. Yeniden aktifleştir.
- [ ] Eski `doğalgaz` ve yeni `Doğalgaz` kayıtları aynı kategori filtresinde ve rapor toplamında görünür. Eski belgenin kategori değeri değişmez.
- [ ] Artemia gibi eksik düzenli kategori için Dashboard'daki Kategori ekle seçeneğinden yönetim ekranına git. Kaydet, Genel bakışa dön ve gideri gir. Uyarı kalkar.

### Oda, kat ve kontur

- [ ] Boş kat oluştur, kat sınırını düzenle, oda ekle.
- [ ] Oda seçip üstten Köşeleri düzenle; bir köşeyi tıkla, dışarı sürükle, ok/Shift+ok ile taşı, yeni köşe ekle ve Delete ile kaldır. Komşu odayı ve iki kapıyı kontrol et.
- [ ] Çizimi iptal et; ilk kontur dönmeli. Bitir ve Geri al ile önceki kontura dön.
- [ ] Setli odayı kaldırma uyarısı oda/set/tank sayılarını göstermeli. Vazgeç ile hiçbir şey değişmemeli; onayla ve Geri al. Canlı stoklar silinmemeli.
- [ ] Katı kaldır; başka kat varsa seçilebilir kalmalı. Son tankı kaldırdıysan taslağı kaydet, planı uygulamak için en az bir tank ekle.

- [ ] Seti Ctrl/Cmd+C ile kopyala, başka oda/katta Ctrl/Cmd+V ile iki kere yapıştır; ölçüler, raflar, sump ve malzeme korunmalı, kodlar devam etmeli, balıklar kopyalanmamalı.
- [ ] 140 cm sete 141 cm tank gir; reddedilmeli. 60 cm tank bulunan rafa en fazla 80 cm eklenebilmeli.
- [ ] Seti ve akvaryumu düzenle; sağ panelde alanlar açılmalı, çizim görünür kalmalı. İptal değişiklik yapmamalı, Kaydet taslağı güncellemeli.

- [ ] Oda, set ve akvaryuma sırayla tıkla; sağ panelde ilgili özellik alanları doğrudan görünmeli, Düzenle butonu veya modal olmamalı. Taslağa uygula, seçimi değiştir, geri dönerek kaydı kontrol et.
- [ ] 720 px ve daha kısa ekran yüksekliğinde Set ekle; içerik kaydırılırken İptal ve Taslağa kaydet düğmeleri görünür kalmalı.

- [ ] 175 cm üç raflı sette alt iki rafa 175 cm, üçüncü rafa ayrı ayrı 60/65/50 cm tank ekle; ölçüler farklı kalmalı, alt rafların tankları değişmemeli. Üst raf dolunca ekleme kapanmalı.
- [ ] Çizimde rafın + işareti ve sağ panelde ilgili rafın Akvaryum ekle butonu doğru rafı önceden seçmeli. Raf sayısını artırınca boş raf açılmalı; mevcut tanklar korunmalı.

- [ ] Yeni set formunda 150 × 50, 0/70/140 raf, 270° ve bir tank varsayılanları. Set enini 175 yapınca tank eni 175 olmalı; iki tank seçince 87,5 olmalı. Tekrar 150 en ve iki tankta 75 cm, derinlik 60 yapılınca tank derinliği 60 olmalı.

- [ ] 3D Genel bakış ve Gezinme modları arasında geç; WASD/oklar ve sürükleme ile aralardan yürü. Q/E kamera yüksekliğini, Shift hızı değiştirmeli. Esc genel bakışa dönmeli. Gezinirken yerleşim geometrisi değişmemeli.
- [ ] Sete git menüsü veya mini haritada set seç; uygun ön boşluğa geçmeli. Duvar/set içine tıklayınca geçmemeli; dar koridorda uyarı göstermeli. Kamera konumu mini haritada takip edilmeli.
- [ ] 3D tankı tıkla, sağ panelde stok bilgisi açılmalı; balık hareketi durdurulabilmeli. Mobil yön tuşlarını basılı tutarak gez; bırakınca durmalı.

- [ ] Masaüstünde ana menüyü, Kat / Oda / Set panelini ve Özellikler panelini bağımsız kapat/aç. Çizim/3D alanı genişlemeli; seçili nesne ve uygulanmamış özellik alanları korunmalı. Mobilde ana menü geçici çekmece olarak açılmalı.

- [ ] 3D görünümde su seviyesinin cam kenarından aşağıda olduğunu, üstte kapak olmadığını ve çift piponun arka ortada olduğunu kontrol et. Silver, Marble tül, Yunus, Sarı Prenses ve birden çok tür içeren akvaryumda doğru balık görünümü ve yüzme kontrolü; tanımsız türde temsili balık. Hareketi durdur ve yeniden başlat.

- [ ] Pages test ortamında test girişi, yeni oda/set/tank, balık türü ve stok kaydı; yenileme sonrası kayıt korunmalı. Canlı sistemle bağlantı yoktur. Doğrudan #/layout bağlantısı, assetler, mobil görünüm kontrol edilir.

## 25 Aralık · Otomatik regresyon

- Yerel Pages, canlı bağlantı olmadan 26 rota × 2 ekran genişliği × 2 veri durumu (boş/sentetik) ile kontrol edildi.
- `TZ=Europe/Istanbul node --test tests/end-to-end-finance.cjs` ile alış, stok, hediye, satış, tahsilat, ödeme, kira, kasa ve bakiye/tekrar/çakışma senaryoları çalıştırılır.
- Bu test yalnızca tarayıcı-local veri uyarlamasını kullanır; Firebase sunucu kuralı doğrulaması veya tüm manuel kabul listesinin tamamlandığı anlamına gelmez.

Tarayıcı regresyonunu tekrarlamak için (Python Playwright ve Chromium kurulu olmalı): `npm run build-pages`, Pages alt yolunda yerel HTTP sunucu, ardından `BOM_QA_URL=http://127.0.0.1:8765/bomakvaryumotomasyon/ python tests/browser/smoke.py`. Sentetik fixture için önce `BOM_QA_FIXTURE=/tmp/bom-qa-fixture.json TZ=Europe/Istanbul node --test tests/end-to-end-finance.cjs`, ardından aynı ortam değişkeni ile tarayıcı komutunu çalıştırın. Test yalnız localhost kabul eder; fixture uygulama paketine dahil edilmez.

## 25 Aralık · Ortak testte ek UI sonuçları

- [x] QA18 100→60+40 ayırma, hedef tanka taşıma, aynı tankta 100'e birleştirme; farklı tankta ret.
- [x] Net 1 kendi üretim hedefine 70 aktarım → stok 71 / parti 30; tekrar 70 girişine ret.
- [x] E3 75/75 bölme, 71 Silver'dan 20 taşıma, ayırıcı kaldırma, toplamların ve Fahris 3'ün korunması.
- [x] İki kaynak 51+20'yi dört boya dağıtma; 70/71 eksik girişe ret, 10+20+30+11 tam dağıtım.
- [x] Yerleşimden balık ekle → set ekle formunu aç; panel kilitlenmedi.
- [x] Düğmelerle set kopyala/yapıştır, okla 1 cm hareket, Delete onayı, geri alma.
- [ ] Ctrl/Cmd+C/V fiziksel klavye, iPhone/Safari, 3D/WebGL, 200 tank, gerçek ağ kesintisi, iki istemci eşzamanlı satış.

Bu sonuçlar üstteki farklı verili 47 senaryonun tamamlandığı anlamına gelmez. Akış kararları ve taslak etiketi düzeltmesi için AKIS_NOTLARI.md.

## Üretim geçmişi · yeni sürüm için manuel kabul (henüz yapılmadı)

Aşağıdakiler yalnız izole Pages/Firebase test ortamında denenmeli; eski QA kayıtlarını yeni ölçüm yok diye başarısız kabul etmeyin.

- [ ] Yeni QA çift oluştur, geçmiş günlü yumurta kaydı aç; 4–7. gün aralığında İş takibi ve dashboard özeti gelsin. Eski kayıtlar bildirim üretmesin.
- [ ] Henüz belli değil sonucu kaydet: başarısız sayılmasın; aynı gün görev yeniden görünmesin. Sonraki gün kontrol tekrar gelsin.
- [ ] Serbest yüzüş + tahmini 500 gir; sonra sayım 400 yap. İlk kontrol 500 kalsın; otomatik 100 kayıp oluşmasın.
- [ ] İlk büyütmeye çıkışta 400 tahmini ve hedef tank seç. Aynı işlem yeniden gönderilince tek ölçüm kalsın. Başka tanka normal transfer yeni çıktı üretmesin.
- [ ] İlk çıkıştan önce 100'ü 60+40 böl; her bölüm için çıkış kaydet. Toplam çıktı 100 olsun. Sonra birleştirip tekrar böl; toplam tekrar artmasın.
- [ ] Başka yaş ve çiftten 50'yi aynı tür/boya ekle. Tarih aralığı/Karışık yaş ve kaynaklar korunsun; toplam yavru 150, çift çıktıları ayrı kalsın.
- [ ] Net 100'ü çıkış formunda 101 yap: ret gelsin; sayı/ölçüm değişmesin. Açık sayım düzeltmesinden sonra tekrar dene.
- [ ] Üç ayrı yumurtaya açık başarısız sonucu gir: tek çift incelemesi görünsün. Sonuçsuz kaydı başarısız saymasın.
- [ ] Aynı türde erkek değiştir: yeni kodlu çift açılsın, eski çift kapansın, önceki yavrular eski çiftte kalsın. Yeni yumurta yalnız yeni eşleşmeden açılsın.
- [ ] Ölüm/satış/emeklilik ile kapat; tarih/neden/not geçmişte görünsün, eski eşleşme yeniden aktif edilemesin.
- [ ] Hazır planda Balıkları yönet: oda/set geometri araçları gizlensin. Tank tek tık seçilsin, sürükleme kamerayı kaydırsın; Delete/oklar geometri değiştirmesin. Düzenleme modunda önceki araçlar çalışsın.
- [ ] Satış formunda Satış boyundaki gruplar önerilsin. Aynı tankın diğer tür/boyları korunarak seçilebilsin. Kaleme 10+2 hediye ekleyince önerilen kalan miktar 12 azalsın.
- [ ] Tahmini satış fiyatı öneriye gelsin, düzenlenebilsin; açıkça sıfır verilen fiyat katalogdan dolmasın. Geçmiş satış değişmesin.

Otomatik testler bu kutuları tamamlanmış yapmaz. Gerçek ağ kesintisi, iki bağımsız istemci, 200 tank ve iPhone/WebGL kabulü ayrıca açık.


## Yeni üretim sürümü · Pages ve ortak Firebase UI sonucu

Kod revizyonu `488dd900a41e08d7db75d6813e29b7307914a57a`, Pages iş akışı `51813658473`: build ve deploy başarılı. 62 Node testi, TypeScript, lint ve Pages-Firebase izolasyon kontrolü GitHub'da da geçti.

- [x] Temiz yerleşimin balık modunda açılması, set/tank seçimiyle stok paneli; düzenleme modunda geometri formu. Plan değiştirilmedi.
- [x] QA Üretim 25 (Silver/Silver, E2) → 21 Aralık yumurta → 25 Aralık 4 günlük kontrol işi.
- [x] İşten serbest yüzüş ve tahmini 500 girişi; bekleyen kontrolün kapanması.
- [x] İlk büyütmeye tahmini 400 / E3: ilk kontrol 500 ve çıkış 400 ayrı kaldı; otomatik kayıp oluşmadı. Parti geçmişi açılarak okundu.
- [x] Aynı tür erkek değişimi → QA Üretim 25B. Eski çift kapandı, tarihli geçmiş/sonraki çift bağlantısı korundu. Yavru eski QA Üretim 25'e bağlı kaldı. Yeni yumurta düğmesi yalnız yeni eşleşmede açık.
- [x] Satış önerisinden E3 Silver 22 × 35 TL seçildi. Sepette 10+2 hediye sonrası öneri 10, toplam 350 TL. Form iptal edildi; yeni satış kaydedilmedi.

QA verileri yalnız bomakvaryum-test içinde bırakıldı. Canlıya yazılmadı. Bu ek tur, üstteki tüm manuel kabulün veya 3D/telefon/yük/eşzamanlılık testlerinin tamamlandığı anlamına gelmez. Ayrıntılar URETIM_GELISIM_PLANI.md içinde.

## Kullanım amacı · fiyat kapsamı kabulü

- [ ] Aynı tür ve Damızlık boyunda iki grup oluştur: Üretimde tutulacak damızlık ve Satışa ayrılan stok. Miktarlar ayrı görünsün.
- [ ] Üretim damızlığının tahmini satış değeri/potansiyel kâr katkısı sıfır olsun; satışlık damızlık fiyatı hesaba girsin. Stok maliyetleri ve fiziksel adetler korunmalı.
- [ ] Kullanım amacı işlemiyle eski bir grubu işaretle; miktar, net/tahmini/sayılmadı niteliği, maliyet ve stok kimliği değişmesin. Satışa geri alındığında değeri geri gelsin.
- [ ] Üretim damızlığını kısmi taşı; hedefteki satışlık grupla birleşmesin, amacı korunsun. Farklı amaçlı iki grubu birlikte boylamaya ret gelsin.
- [ ] Eski satış ve tahsilat tutarı değişmesin. Eski stoklar boy/tür/tank adına bakılarak otomatik sınıflandırılmasın.

## Hacim, üretim ve kullanım amacı kabulü

- [ ] Tank eklerken 150×50×50 gir; brüt 375 L, su seviyesi 40 cm ile 300 L gör. 51 cm su seviyesi kaydedilememeli. Kaydetmeden iptal et.
- [ ] Net/tahmini/sayılmamış stokla paneli aç. Tür/boy karışımı ve kullanıcı adet eşiği uyarılarını dene. Bölmede hacim payını ve tam tank eşiğinin paylaşılmadığı bilgisini kontrol et.
- [ ] Ekle/taşı/sayım/boylama hedeflerinde işlem sonrası uyarı, adet ve tahmin niteliğini kontrol et. Hedef değişince panel de değişmeli.
- [ ] Bir çifti veya yunus kolonisini üretim damızlığı olarak işaretle; stok/maliyet korunurken tahmini satış değerinden çıksın. Satışlık damızlık fiyat hesabında kalsın.
- [ ] Hazır tahmini yavru partisini stok açmadan boş tanka aktar. İki kez gönderimde tek artış, kaynakta azalış, hedefte tahmini adet ve kaynak yaş aralığı gör.
- [ ] Bilinmeyen yaşlı eski gruba ekle; bilinen aralıkla birlikte yaşın belirsiz kaldığı bilgisini gör.
- [ ] İş ertele, ertelenenleri göster, gerekçeyi gör, yeniden aç. Yavru kontrolü sonuç girmeden tamamlanmamalı.
- [ ] Kapalı partide çıkış sayısını gerekçeyle düzelt. Analiz düzelsin; mevcut stok adedi değişmesin. Geçmişte önce/sonra ve gerekçe görünsün.
- [ ] 50'den fazla kayıtlı dönemde sonraki sayfayı yükle. Arama/analiz kapsam uyarısını kontrol et. Dönem değişince cursor sıfırlansın.

Gerçek iPhone, WebGL, 200 akvaryum ve eşzamanlı iki istemci bu otomatik testlerin yerine geçmez; ayrıca denenmelidir.

## Kroki yükleme

- [ ] Ölçü envanteri JSON'unu Kroki aç ile seç; dosya adı ve tank/set/kat adetlerinin önizlemesini gör. Vazgeç çizimi korumalı.
- [ ] Taslakta aç → geçici konum notları, kaynak tank etiketleri ve eksik ölçü işaretlerini gör. Ortak plan Planı uygula olmadan değişmemeli.
- [ ] Eksik ölçülü tankta litre `—` olmalı; boyutları ölçüp teyit ettikten sonra hesap açılmalı.
- [ ] Başlangıçta bölmeli tank önizlemede bölmeli görünmeli; uygulamada yeni tankın bölmeleri korunmalı. Aynı tankın sonraki plan yayınında mevcut bölmeleri sıfırlanmamalı.
- [ ] Bozuk/yanlış format JSON'da Kroki açılamadı penceresi görünmeli; çizim korunmalı.
