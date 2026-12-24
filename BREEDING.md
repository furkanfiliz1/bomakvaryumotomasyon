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
