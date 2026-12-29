# Ortak test Firebase (yalnız develop-v2)

- Proje: `bomakvaryum-test`, varsayılan Firestore veritabanı, ayrı Firebase Authentication.
- [Firebase Firestore](https://console.firebase.google.com/project/bomakvaryum-test/firestore) → Create database gerekiyorsa Standard, production mode.
- [Authentication](https://console.firebase.google.com/project/bomakvaryum-test/authentication) → Sign-in method → Email/Password → Enable. Users → Add user: yalnız test hesabı. Giriş bilgileri repo, Firestore users koleksiyonu veya bundle içine konmaz.
- Firestore Rules sekmesinde aşağıdaki kuralı yalnız test hesabının UID'si ile düzenle ve Publish. Canlı proje kurallarına dokunma.

```rules
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /{document=**} {
      allow read, write: if request.auth != null
        && request.auth.uid in ['TEST_ACCOUNT_UID'];
    }
  }
}
```

İkinci test hesabı gerekiyorsa yalnız o hesabın UID'sini diziye ekle. Anahtar istemcide bulunan herkese açık Firebase web konfigürasyonudur; yetkiyi Auth ve Rules sağlar. Rules testinde oturumsuz okumayı **ve yazmayı**, başka UID ile okumayı/yazmayı reddet; yetkili UID ile sentetik belgeleri doğrula. Tüm gerçek kişisel/işletme verileri kapsam dışı.

- Authentication Settings → Authorized domains: gerekiyorsa `furkanfiliz1.github.io` ekle.
- `npm run build-pages-firebase` ayrı paylaşımlı Firebase bundle üretir. `npm run build-pages` önceki tarayıcı-local yedek moddur. Her ikisinin çıktısı `dist-pages` olduğundan aynı anda derleme yapma.
- Pages workflow değişkeni `BOM_TEST_FIREBASE_ENABLED=true` yalnız güvenli kurallar ve test hesabı hazır olunca etkinleştirilir. GitHub Settings → Secrets and variables → Actions → Variables. Varsayılan ortak mod. `false` değeri yerel yedek modu açar.
- Cloud modunda Firebase Auth giriş sonrası sunucu erişimini kontrol eder. Kullanıcının talebiyle açık test kuralları uygulamayı engellemez. Giriş ekranı açık veritabanına erişimi kısıtlamaz. Bu test projesinde yalnız sentetik kayıt kullanılır. Yukarıdaki UID kuralı sonraki güvenlik çalışması için önerilen yapılandırmadır.
- Testteki İşlem kullanıcıları ekranı işletme operatör kaydıdır, kimlik doğrulama parolası saklamaz. Canlı kullanıcı altyapısı değiştirilmez.
- Test projesi boşsa gerçek UI kayıtlarıyla önce test işletme operatörü, balık kategorisi/türü, müşteri, tedarikçi, gider kategorileri, kat/oda ve stok oluştur. Ardından DEVELOP_V2_TEST_PLANI.md senaryolarını yürüt. Test hesabı parolası kişisel paroladan farklı olmalıdır.
