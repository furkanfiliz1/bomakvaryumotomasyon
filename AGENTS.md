# Bom Akvaryum web

- Önce git durumunu, WEB_V2.md, P0_TESTING.md ve REFACTOR_PLAN.md dosyalarını oku. Kullanıcının yerel değişikliklerini ve design/Bom-Akvaryum-V4.html dosyasını koru. Açık izin olmadan commit, push, merge veya deploy yapma.
- V4 görsel referanstır. Beyaz, katlanabilir menü, mevcut logo, sayfa içi Liste ve Analiz sekmeleri, ortalanmış modal formlar ve ayrı işlem ikonları son kararlardır. Gerçek alanlar, kurallar ve yetkiler uygulamadan gelir. Örnek kayıt, iframe veya HTML enjeksiyonu kullanma.
- React, TypeScript, MUI tema ve mevcut responsive yapısını kullan. Sayfalar src/pages, ortak sayfa düzeni src/components/Workspace.tsx, kabuk src/layouts altında. Mevcut rota, Redux, servis ve React Hook Form ile Yup altyapısını koru. Gereksiz bağımlılık ekleme.
- Firebase bağlantılarını ve veri şemasını değiştirme. Canlı kayıtları test için kullanma. Yazma testlerini yalnızca izole ortamda çalıştır. Tank bağlı satış ve alış işlemlerini mevcut servislerin transaction yolundan geçir. Eski kayıt ve ödemeli işlem kısıtlarını gevşetme.
- Para için tr-TR ve TRY kullan. Takvim günü Türkiye saatine göredir. Tahsilat oranını satış kimliğiyle eşleştir. Dönem marjı ile satılan mal maliyetini kullanan kâr-zarar raporunu ayrı tut. Tahmini sayımı nete ekleme.
- Değişiklikten sonra TZ=Europe/Istanbul node --test tests/*.cjs, npm run ts-check, npm run lint ve npm run build-test çalıştır. Masaüstü ve mobil webi kontrol et. İlerlemeyi REFACTOR_PLAN.md içinde güncelle. Mobil uygulama ve 3D proje kapsam dışı.
