# UI testinden konuşulacak akışlar

25 Aralık 2026 · bomakvaryum-test / develop-v2. Bunlar tasarım kararı gerektiren gözlemlerdir; bu turda akış yeniden tasarlanmadı.

1. **Yavrudan ilk satış stokuna geçiş:** Hedefte aynı türde net kendi üretim stok kaydı yoksa liste boş kalıyor. Boş tanka doğrudan aktarım yok; önce Stok Yönetimi'nde pozitif adetle hedef oluşturmak gerekiyor. İlk üretimi kaydederken yapay başlangıç adedi gerektirmemeli. Öneri: aktarım formunda tank/bölme ve boy seçerek sıfırdan hedef stok oluşturmak; miktarı yalnız partiden düşmek. Karar bekliyor.
2. **Yavru “Boylama / böl”:** Sadece tank ve adet var, boy sınıfı yok. Mevcut işlem bir partiyi ayırıyor; stoktaki Toplu boylama ise gerçek boy sınıflarıyla çalışıyor. İsimleri ayırmak veya yavruya da boy sınıfı eklemek konuşulmalı.
3. **Ayırıcı kaldırılınca aynı görünen gruplar:** Geçmiş anahtarları korununca aynı tür/boy/maliyetli iki grup aynı fiziksel alanda ayrı satırlar halinde kalıyor. Testte Silver 51 ve 20 korundu. Görünümde gruplanmış toplam + ayrıntı düşünülebilir; geçmişi birleştirmek gerekmiyor.
4. **Geri alma / taslak etiketi:** Kopyala, hareket ettir, kaldır işlemleri geri alınınca görünür plan ilk haline döndü; “Yayımlanmamış değişiklikler” etiketi ve yerel taslak kaldı. Geometri kaybolmadı; kayıtlı plan değiştirilmedi. Kaynakta undo daima dirty=true yapıyor. Yayındaki planla içerik eşitliğine göre etiket düzeltildi; temiz geri alınan plan da yerel kurtarma kopyasına yazılır. Böylece yeniden açılış eski kirli kopyayı geri getirmez.
5. **Yavru parti hedefleri:** Uygun olmayan hedef de listeleniyordu, kayıtta reddediliyordu. Aynı aktif tank/bölme, tür ve sayılmış açık parti süzgeciyle düzeltildi.
6. **Boylama kontrol sırası:** Eksik dağıtımda önce onay çıkıp sonra hata veriyordu. Ortak servis doğrulaması onaydan önce çağrılacak şekilde düzeltildi.

## Doğrulama sınırları

Bulut tarayıcı WebGL açamıyor. 3D kamera, balık animasyonu ve 200 tank performansı cihazda kontrol edilmeli. Fiziksel iPhone/Safari, ağ kesintisi ve iki bağımsız istemcide aynı anda satış henüz UI'dan doğrulanmadı. Açık Firestore kurallarıyla yetki testi geçemez; güvenlik işini kullanıcı ayrı aşamaya bıraktı.
