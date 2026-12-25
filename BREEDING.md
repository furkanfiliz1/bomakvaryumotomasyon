# Çift ve yavru takibi

## Kapsam

Çift listesi, + ile yumurta alımı, yavru partileri ve hareket geçmişi mevcut V4 düzenini kullanır. Tarih yumurtanın çiftten alındığı gündür. Yavrunun yaşı serbest yüzüş başlangıcından hesaplanır. Serbest yüzüş kaydı yoksa yavru yaşı gösterilmez.

Eski breedingPairs alanları korunur. Erkek ve dişi kimlikleri mevcut balık türü kimlikleridir. Aynı tür kimliği iki alan için de geçerlidir. Bireysel damızlık kimliği olarak yorumlanmaz. Tank ataması isteğe bağlıdır. Çift geçmişini korumak için silme yerine pasife alma kullanılır.

## Koleksiyonlar

| Koleksiyon | İçerik |
| --- | --- |
| breedingPairs | Mevcut alanlar ve isteğe bağlı tankId |
| breedingPairCodes | Yeni yazımlarda çift kodunu eşzamanlı benzersiz tutan indeks |
| spawnEvents | Yeni kayıtlarda schemaVersion=1, pairId, eggCollectedOn, fryBatchId, createdAt |
| fryBatches | Çift, tür, yumurta tarihi, serbest yüzüş tarihi, tank, sayım ve aşama |
| fryMovements | İşlem kimliği, parti, işlem türü, gün, adet ve not |

Eski spawnEvents kayıtlarının alanları doğrulanmadı. Uygulama bu kayıtları silmez, değiştirmez veya otomatik dönüştürmez. Ekranda eski kayıt sayısını bildirir. Yeni dönem ve yaş hesapları yalnızca schemaVersion=1 olaylarını içerir. Eski alanlarla eşleme için örnek belge veya önceki yerel kod gerekir. Kullanıcı şema eklemelerine izin verdi, mevcut geçmiş verinin toplu migrasyonu yapılmadı.

## Akış

1. Çift ekle veya mevcut çifti aç. Erkek, dişi türü ve çift kodu gir.
2. + ile yumurtanın alındığı günü kaydet. Yumurta adedi ve hedef tank isteğe bağlıdır. Bu işlem tek transaction içinde olay, parti ve başlangıç hareketini oluşturur.
3. Serbest yüzüş başladığında tarihini gir. Yumurta adedi yavru toplamına aktarılmaz.
4. Yavru sayımı yap. Net ve tahmini adet ayrı değerlendirilir. Sayılmamış miktar null olarak tutulur.
5. Kayıp, bütün parti tank değişimi veya kısmi boylama uygula.
6. Aynı türde, aynı tankta bulunan sayılmış partileri birleştir. Kaynak kapanır, hedef toplam artar. Kaynak kimlikleri korunur. Farklı tarihlerdeki partilerde tek yaş yerine Karışık yaş gösterilir.
7. Net sayım yapıp satışa hazır işaretle. Seçilen adedi aynı türde, sıfır maliyetli, net sayımlı mevcut satış stoku kaydına aktar.

Hareketler bugünün tarihiyle yazılır. Yumurta alımı ve serbest yüzüş geçmiş tarihle girilebilir. Gelecekteki günler ve yumurta tarihinden önceki serbest yüzüş reddedilir. Geçmiş günlü envanter hareketi için ayrıca mutabakat akışı gerekir.

## Sayım ve toplamlar

Yumurta sayımı eggQuantity ve eggCountKind içinde tutulur. Yavru quantity ve countKind bu sayımdan bağımsızdır. Sayılmamış parti sıfır yavru anlamına gelmez. Net ve tahmini toplamlar ayrı gösterilir. Kapalı partiler açık üretim toplamlarına katılmaz.

Bölme kaynak adedini azaltır, aynı türde yeni bir parti oluşturur. Yeni partinin parentBatchId alanı kaynağı gösterir. Yumurta sayısı çocuk partilere kopyalanmaz. Birleştirmede herhangi bir kaynak tahminiyse hedef tahmini olur. Kaynaklar ve hareketler korunur, karma partinin satışını çiftler arasında kesin oranlarla dağıtan bir hesap yapılmaz.

Satışa aktarım parti miktarını azaltır ve tankStocks miktarını aynı transaction içinde artırır. Böylece aynı balık üretim ve satış toplamında çift sayılmaz. Satışlar mevcut stok servisinden devam eder. Üretim özeti ile satış stoku toplamları ayrı gösterilmelidir.

## Tekrar deneme ve tutarlılık

Yeni olay ve hareket kimliği form açılınca üretilir, aynı gönderimin tekrarında korunur. Kaydet düğmesi işlem sırasında kapanır. Hareket kimliği Firestore içinde tekrar kontrol edilir. Tarayıcı yenilenmesi sonrası yeni formun önceki işlemle aynı kimliği taşıması henüz sağlanmaz.

Birleştirme, bölme ve satışa aktarım atomiktir. Sayılmamış miktardan kayıp veya kısmi aktarım yapılmaz. Negatif miktar, yetersiz adet, yanlış tür, ücretli alış stoku, tahmini satış stoku ve pasif hedef tank reddedilir.

Hedef satış stokunun önceden mevcut olması gerekir. Tek tıkla yeni hedef satış kaydı oluşturma bu sürüme dahil değildir. Var olan manuel stok servisinin eşzamanlı yazım riskleri P0_TESTING.md içinde açık kalır.

## Doğrulama

tests/breeding.cjs izole bellek taklidiyle olay oluşturma, tekrar deneme, sayım, bölme, birleştirme, stok aktarımı ve hata durumlarını sınar. Gerçek Firestore emülatörü, güvenlik kuralları ve ağ kesintisi testi yerine geçmez.

Firestore kuralları yeni fryBatches, fryMovements ve breedingPairCodes erişimlerini desteklemelidir. Mevcut giriş sistemi ve Firebase ayarları değiştirilmedi. Kurallar dağıtılmadı.

İzole Firebase kabul senaryosu:

- 18 numaralı çift için sadece yumurta günü gir, sayı Sayılmadı görünmeli.
- Serbest yüzüş tarihi ekle. Yaş yumurta gününden hesaplanmamalı.
- 100 net yavru say. 5 kayıpla 95 kalmalı.
- 40 yavruyu ikinci tanka böl. Kaynak 55, yeni parti 40 olmalı.
- Yeni partiyi aynı tanka taşı ve birleştir. Açık toplam 95 kalmalı.
- Net sayılmış partiyi satışa hazır yap, 30 adedi kendi üretim satış stokuna aktar. Parti 65 ve satış stoğu +30 olmalı.
- Aynı hareket kimliğiyle tekrar dene. İkinci kez miktar değişmemeli.
- Net ve tahmini parti birleştir. Sonuç tahmini olmalı. Farklı tarihlerde Karışık yaş görünmeli.
- Yetkisiz erişim, iki istemcide aynı anda aktarım ve ağ kesintisi sonrası yeniden gönderimi doğrula.

## Onaylanan üretim geçmişi · yeni takip sürümü

Yeni açılan partiler `trackingVersion: 1`, `sourcePairId` ve `sourceEggCollectedOn` taşır. Kaynak kimliği ve günü, birleştirmede güncel pairId/tarih değişse de korunur. Eski belgeler otomatik dönüştürülmez; eski geçmişten topluca kontrol görevi üretilmez.

Çift detayında Erkeği değiştir / Dişiyi değiştir, farklı kodlu yeni eşleşme açar ve eski kaydı kapatır. Aynı türde yeni erkek de yeni eşleşmedir. Eski yumurtalar eski çiftte kalır. Ölüm, satış veya emeklilik nedenleriyle tarihli kapatma `breedingPairEvents` içine yazılır. Normal düzenleme eşleri/durumu değiştiremez; kapanmış eşleşme yeniden açılmaz. Tür kimlikleri bireysel balık kimliği değildir.

`check` işlemi: bekliyor, serbest yüzüş veya başarısız sonuç. Bekliyor, başarısızlık değildir; ertesi gün yeniden listelenebilir. Sonuç verilmiş ilk ölçüm saklanır; sonraki sayım onu değiştirmez. Kontrol tarihi 4–7. gün aralığında önerilir; geç kayıt engellenmez. Yeni takipli kaynak partiler için İş takibi bu aralığı ve yedinci gün sonrasındaki beklemeyi gösterir. Üç ardışık açık olumsuz sonuç, aktif çift için tek inceleme satırıdır. Ayrı iş belgesi üretmeden kaynak kayıtlardan hesaplanır; erteleme ve inceleme tamamlandı kaydı henüz yoktur.

`growout` işlemi: bütün partinin ilk büyütmeye çıkışını gerçek gün, serbest yüzüş günü, çift/kaynak, hedef tank ve net/tahmini adetle sabitler; tankı/adedi aynı transaction içinde günceller. Aynı tankta büyütmeye geçiş de kaydedilebilir. Bu aşama henüz satış stokuna aktarım değildir. Önceki tahmini sayımdan fark otomatik ölüm olmaz. Önceki sayı netse farklı sayı için önce açık sayım düzeltmesi gerekir. Kısmi çıkışta önce parti bölünür; her bölüm bir kez çıkış verir. Çıkışı kaydedilmiş partinin sonraki bölünmesi yeni üretim ölçümü oluşturmaz.

Yeni takipli partiler karıştırılmadan önce çıkış ölçümü gereklidir. Kaynak belgeler kapalı da olsa ölçümleri korunur. Karışımda ilk/son yumurta ve serbest yüzüş tarihleri saklanır; satış/kayıp kaynak çiftlere kesin oranla dağıtılmaz. Çift analizinde üretim dönemi yumurta günüyle süzülür; çiftin oluşturulma günü eski diye güncel üretimden dışlanmaz. Net/tahmini çıktı, kontrol kapsamı ve serbest yüzüşten çıkışa yaş aralığı ayrıdır.

Parti hareketleri ve eşleşme olayları yalnız detay açılınca ilgili kimliğe göre sorgulanır. Ana çift/parti listeleri henüz tüm kayıtları okur; tam sayfalama ve özet indeksleri sonraki aşamadır. Yeni `breedingPairEvents` erişimi kurallarda desteklenmelidir; bu tur kural dağıtmaz.

## Örnek üretim şeması

Sayılar örnektir; ilk kontrol ve ilk büyütmeye çıkış iki ayrı ölçümdür.

```mermaid
flowchart TD
    A["C2: yumurta alındı, Y3'e kondu"]
    B["4–7. gün: serbest yüzüş, yaklaşık 500 yavru"]
    C["İlk büyütmeye çıkış: yaklaşık 400, D2'ye taşıma"]
    D["Başka kaynak: aynı boyda yaklaşık 50 yavru"]
    E["D2: yaklaşık 450 yavruluk karışık grup"]
    F["Boylama: satış boyu"]
    G["Boylama: küçük boy"]
    A --> B
    B --> C
    C --> E
    D --> E
    E --> F
    E --> G
```

Çiftin ilk kontrol/çıkış ölçümleri korunur. 500 → 400 otomatik ölüm değildir. Karışık grupta kaynaklar ve tarih aralığı saklanır; sonraki kayıp/satışlar çifte kesin oranla geri yazılmaz.

## Takip devamı

- Satışa hazır, sayılmış parti boş tank/bölmeye doğrudan satış stoku oluşturabilir. Tür, boy, sayım niteliği ve kullanım amacı stok anahtarında korunur. Mevcut stok seçimi de mümkündür. Tahmini adet nete dönüşmez; açık sıfır fiyat korunur.
- Stok, kaynak parti kimliklerini ve bilinen serbest yüzüş tarih aralığını taşır. Yaşı bilinmeyen eski grupla karışırsa `ageUncertain` kalır. Sonraki taşıma/boylama bu aralığı korur; satış/kayıp çiftlere kesin oranla dağıtılmaz.
- İşler gerekçe ile ertelenir; tarihte tekrar görünür. Çift incelemesi tamamlanıp yeniden açılabilir. Yavru kontrolü ölçüm girmeden tamamlanamaz. Durum ve işlem geçmişi ayrı belgelerde atomik yazılır.
- İlk kontrol/ilk büyütmeye çıkışın sayım hatası gerekçe ile düzeltilebilir. Orijinal ölçüm silinmez, önce/sonra hareket geçmişinde kalır; analiz son düzeltmeyi kullanır. Bu işlem mevcut parti/stok adetlerini değiştirmez. Sonuç, tarih veya soy bağı düzeltmesi bu araca dahil değildir.
- Yavru ana listesi seçilen dönemle Firestore'dan 50'şer yüklenir. Arama ve analiz yüklenen sayfaları kapsar, eksik kapsam üst uyarıda belirtilir. İş takibi ve çift verim analizi henüz tüm ilgili üretim kayıtlarını okur; tam sunucu özetleri ayrı optimizasyondur.
