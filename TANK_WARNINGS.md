# Akvaryum hacmi ve yerleşim uyarıları

- Ölçüler cm; brüt litre = en × derinlik × yükseklik / 1000. İsteğe bağlı su seviyesinde aynı hesap yükseklik yerine su seviyesiyle yapılır. Bunlar geometrik hacimdir; cam kalınlığı/ekipman/sump düşülmüş net su ölçümü değildir.
- Bölmede hacim, planın kayıtlı bölme payıyla hesaplanır. Ana tank için girilen adet uyarısı bölmeye güvenli kapasite gibi paylaştırılmaz.
- Net, tahmini, sayılmamış ayrı gösterilir. Sayılmamış grup sıfır kabul edilmez. Farklı tür/boy, eksik boy ve üretim damızlığı için gözlem hatırlatmaları vardır; özel türün uyumuna otomatik karar verilmez.
- Özelliklerde `waterDepthCm` ve `fishWarningLimit` isteğe bağlıdır. İkinci alan kullanıcının kendi hatırlatma eşiğidir. Sistem bu sayının biyolojik olarak güvenli olduğunu söylemez. Eski planlara değer atanmaz.
- Tank ekleme/düzenlemede hacim, balık panelinde mevcut yük, ekle/taşı/sayım ve toplu boylamada işlem sonrası ön kontrol gösterilir. Uyarılar stok işlemini keyfi biçimde bloke etmez; mevcut miktar/bölme/işlem doğrulamaları sürer.
- Litre başına evrensel balık sayısı kullanılmaz: tür, balık boyu, yemleme, filtre, havalandırma ve su değişimi yükü etkiler. Oksijen, amonyak ve nitrit bu uygulamada ölçülmüyor. Uyarı yokluğu güvenlik onayı değildir.

Teknik dayanak: FAO, fish health / environmental conditions, stocking density and oxygen: https://www.fao.org/4/ac264e/AC264E05.htm . Kaynaktaki sayısal yetiştiricilik eşikleri melek veya diğer süs balıklarına doğrudan uygulanmadı.

## Kontrol

- 150×50×50 = 375 litre; su seviyesi 40 = 300 litre; %50 bölme = brüt 187,5 / geometrik su 150 litre.
- Su seviyesi tank yüksekliğini aşarsa kayıt reddedilir.
- Net 10 + tahmini 5 + sayılmamış bir grup tek bir net 15 diye sunulmaz.
- Özel adet eşiği 12 ise tahmini toplam aşımı ve belirsiz sayım belirtilir; bölmede ana tank eşiği paylaşılmaz.

Serbest yüzüşe geçmiş ve henüz satış stokuna çıkmamış açık yavru partileri de yerleşim yüküne dahildir. Yumurta sayısı balık adedi yapılmaz; stok çıkışı sonrası kapanan parti ayrıca sayılıp çift yük oluşturmaz. Yerleşim açık partileri canlı dinler. Genel bakım metni katlanır, risk uyarıları görünür kalır.
