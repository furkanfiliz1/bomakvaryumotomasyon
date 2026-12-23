# Satış ve stok kuralları

## İncelenen davranış

[Satış ekranı](src/pages/Sales/index.tsx) önce addSale ile satışı kaydeder. Tankı ve türü bulunan kalemde satış adedi ile hediye adedini toplar. Yetersiz stokta uyarı yazdıktan sonra düşümü yine dener. Satış ve stok ayrı yazıldığı için kısmi kayıt riski var. Düzenleme ve silme akışında ayrıca stok telafisi doğrulanmalı.

[Stok düzenleme](src/pages/Tanks/TankStocksPage.tsx) yeni ölümleri önceki toplamla birleştirir. setTankStock mutlak miktar alır. updateTankStock fark uygular. Mevcut kayıt sıfıra gelince ilk yöntem kaydı korur, ikinci yöntem siler. Bu ayrım geçmiş kayıpların raporlanmasını etkileyebilir.

## Karşılaştırma örneği

Aynı tank, tür ve boyda 100 balık varken 10 satış ve 2 hediye için webdeki yeni satış kuralı 88 bırakır. Mobilde aynı sonucu ve varsa sunucu etkisini doğrula. Aynı satış yeniden gönderildiğinde iki kez düşüm olmaması önerilen kabul ölçütüdür.

Çift, yumurta ve yavru parti ilişkileri henüz doğrulanmadı. Stok ölüm sayısını doğrudan bir çiftin yavru kaybına bağlama.

## Raporlarda dönem maliyeti

Webde src/pages/Reports/utils/reportCalculations.ts satılan kalemlerin maliyetiyle dönem alışlarını birlikte topluyor. Mobilde HomeScreen satışlardan dönem alışlarını ve giderleri çıkarıyor. Aynı dönem için farklı sonuçlar oluşabilir. [Web hesaplama testi](https://github.com/furkanfiliz1/bomakvaryumotomasyon/issues/4) ve [mobil karşılaştırması](https://github.com/furkanfiliz1/bomakvaryumMobile/issues/1) tamamlanana kadar bu iki sonucu eşdeğer kabul etme.
