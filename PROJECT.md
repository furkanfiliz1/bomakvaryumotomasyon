# Bom Akvaryum · Web

İncelenen [main sürümü](https://github.com/furkanfiliz1/bomakvaryumotomasyon/tree/221068ddf95f7b31d9e2af621975ea5039e94c9d) · `221068d`. Bu harita kaynak koduna dayanır. Yayındaki sürüm ve canlı veriler incelenmedi.

React 18, TypeScript ve Vite tabanlı web istemcisi. [Komutlar](package.json) test, QA, demo ve production modlarını ayırır. Yerel test sunucusu `npm run start-test` ile 3000 portunda ve ağ erişimine açık başlar. Önce ortam hedefini kontrol et.

- [Router](src/router/router.tsx) giriş, çıkış, hata sayfaları ve ana yönlendirmeyi tanımlar. [Menü](src/layouts/partials/NavSection.tsx) ile birlikte incele.
- src/pages altında satış, alış, tahsilat, kasa, gider, müşteri, tedarikçi, tank ve rapor sayfaları var.
- [PR #1](https://github.com/furkanfiliz1/bomakvaryumotomasyon/pull/1) küçük ekranlar için web alt menüsünü ele alıyor. İnceleme sırasında açıktı.

## Satış ve stok akışı

[Satış ekranı](src/pages/Sales/index.tsx) → [satış servisi](src/services/salesService.ts) → Firestore. [Tank stok ekranı](src/pages/Tanks/TankStocksPage.tsx) ayrı bir [tank servisi](src/services/tankService.ts) kullanır. İki akışın kesişimi [iş kurallarında](BUSINESS_RULES.md) açıklanıyor.

İncelenen sürümde ayrı bir melek çifti veya yavru parti ekranı tespit edilmedi. Yeni kaynaklar geldiğinde [yol haritasını](ROADMAP.md) güncelle.

## Ekran kapsamı

| Alan | Mevcut akış | Kontrol edilecek konu |
| --- | --- | --- |
| Ana sayfa | Satış, alış, gider ve kasa özeti | Dönem maliyeti |
| Satış ve alış | Kalem ekleme, düzenleme, silme | Stok farkları ve iptal |
| Müşteri ve tedarikçi | Kayıt ve düzenleme | Cari geçmiş |
| Tahsilat | Kısmi ve tam tahsilat ekranı | Kalan borç |
| Kasa ve gider | Hareket ve kullanıcı bazlı bakiye | Tekrarlayan giderler |
| Tank ve stok | Boy, miktar, maliyet, kayıp | Transfer geçmişi |
| Kategori ve tür | Tanım ekleme ve düzenleme | Parti bağlantısı |
| Raporlar | Satış, müşteri, bölge, tedarikçi, stok, gider, kasa ve kâr-zarar | İstemciler arası tutarlılık |
