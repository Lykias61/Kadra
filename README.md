# Kadra · Türkçe komutlarla görüntü düzenleme

Kadra, kısa Türkçe komutları tarayıcıda çalışan görüntü işleme algoritmalarına dönüştürür. Bir fotoğraf seçebilir, kameradan kare alabilir veya üç hazır örnekten biriyle başlayabilirsiniz. Görüntüler cihazda işlenir.

![Kahve fotoğrafında kırmızı seramik alanların sarıya dönüştürülmüş hali](dogrulama/kahve-sari.png)

## Çalıştırma

1. GitHub'da **Code → Download ZIP** ile projeyi indirin ve arşivi çıkarın.
2. [uygulama/index.html](uygulama/index.html) dosyasını bilgisayarınızdaki tarayıcıyla açın.
3. Kahve örneğinde **Kırmızı alanları sarıya çevir** yazıp **Komutu uygula** düğmesine basın. **Karşılaştır** sürgüsünü hareket ettirip sonucu **PNG indir** ile kaydedin.

Kamera için **Görüntü yükle → Kamerayı aç → Fotoğrafı çek ve kullan** yolunu izleyin. Tarayıcı yerel dosyada kamera izni vermiyorsa proje dizininde aşağıdaki komutu çalıştırıp [yerel düzenleyiciyi](http://localhost:8000/uygulama/) açabilirsiniz.

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

## Örnek komutlar

| Komut | Davranış |
| --- | --- |
| Kırmızı alanları maviye çevir | HSV renk uzayında seçilen bölgenin tonunu değiştirir. |
| Kırmızıyı #39B5A4 tonuna dönüştür | Özel hedef rengi gölgeleri koruyarak uygular. |
| Kontrastı %37,5 artır | RGB değerlerinin 128’den uzaklığını 1,375 ile çarpar. |
| Renkleri 32 kümeye indir | K-means ile en fazla 32 renkten oluşan bir palet üretir. |
| Otsu ile eşikle, ardından maskeyi aç | İkili maske çıkarır, 3 × 3 aşındırma ve yayma uygular. |
| Kenarları bul | Sobel gradyanının büyüklüğünü gösterir. |
| Doku haritasını çıkar | 3 × 3 komşuluklardan LBP kodları üretir. |

Komut rehberinde 13 işlem ailesi vardır. Bir komut 400 karaktere ve altı adıma kadar uzanabilir. Renk seçimi aynı tona sahip birden fazla nesneyi kapsayabilir. Nesne üretimi ve serbest metinden sahne oluşturma kapsam dışındadır. PNG, JPEG ve WebP dosyaları için boyut sınırı 20 MiB, çalışma görüntüsünün uzun kenarı en fazla 1.600 pikseldir.

## Doğrulama

Arşivdeki [dogrulama/index.html](dogrulama/index.html) sayfasını tarayıcıda açın. Sayfa 48 yazılım denetimini çalıştırır. Üç kontrollü sahne için piksel bazında, kahve fotoğrafı için elle etiketlenmiş 48 konumda kesinlik, duyarlılık, F1 ve IoU değerlerini hesaplar.

Ek renk ve parametre testleri için Node.js kullanın.

```sh
node --test dogrulama/renk.test.cjs dogrulama/ayarlar.test.cjs
```

Sanal kamera testi için Python, Playwright ve Chromium gerekir.

```sh
python3 -m pip install playwright
python3 -m playwright install chromium
python3 dogrulama/kamera_test.py
```

## Kaynaklar

- [Komut ayrıştırıcı](uygulama/src/komut.js), [piksel işlemleri](uygulama/src/isleme.js), [kamera](uygulama/src/kamera.js) ve [arayüz](uygulama/src/arayuz.js)
- Kahve fotoğrafı Rachel Michetti (CC0), astronot portresi NASA (kamu malı), Chelsea fotoğrafı Stefan van der Walt (CC0). [scikit-image örnek görüntüleri](https://scikit-image.org/docs/stable/api/skimage.data.html)
- [DM Sans yazı tipi lisansı](uygulama/src/font/OFL.txt)
