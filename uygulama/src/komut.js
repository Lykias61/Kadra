/* Aynı ayrıştırıcı tarayıcıda ve Node doğrulamasında çalışır. */
const Komut = (() => {
  const colors = {
    kirmizi: ['kırmızı', 0], turuncu: ['turuncu', 30], sari: ['sarı', 60],
    yesil: ['yeşil', 120], turkuaz: ['turkuaz', 180], mavi: ['mavi', 225],
    mor: ['mor', 280], pembe: ['pembe', 325]
  };
  const guide = [
    ['Ton ve ışık', 'Parlaklığı %15 artır', 'Her RGB kanalına tam ölçeğin %15’ini ekler. %1–100 arasında artırabilir veya azaltabilirsiniz.'],
    ['Ton ve ışık', 'Kontrastı %37,5 artır', 'İstediğiniz artış yüzdesini yazın. Azaltma en çok %100 olabilir. “Kontrastı 1,5 katına çıkar” da kullanılabilir.'],
    ['Ton ve ışık', 'Gri tonlamaya çevir', 'Renkli görüntüden ağırlıklı gri değer üretir.'],
    ['Ton ve ışık', 'Renkleri tersine çevir', 'Her kanalda 255 eksi kanal değerini kullanır.'],
    ['Filtre', 'Görüntüyü bulanıklaştır', '3 × 3 ağırlıklı Gauss çekirdeğiyle yumuşatır.'],
    ['Filtre', 'Görüntüyü keskinleştir', 'Gauss ile elde edilen ayrıntıyı görüntüye geri ekler.'],
    ['Renk', 'Kırmızı alanları maviye çevir', 'Temel ton adları gölgeleri korur. Bir HEX veya RGB hedefi seçili piksellere tam rengi verir. Sonraki komutta yalnızca “Lavanta yap” diyerek aynı alanı değiştirebilirsiniz.'],
    ['Renk', 'Kırmızıyı rgb(36, 180, 145) yap', 'Kaynağı fotoğraftan, hedefi renk seçiciden de alabilirsiniz. “Tüm görüntüyü #24B491 ile tonla” ışık ve gölgeleri koruyarak tüm fotoğrafı tonlar.'],
    ['Renk', 'Renkleri 24 kümeye indir', 'K değerini 1–4096 arasında seçebilirsiniz. Çıktıdaki farklı renk sayısı geçmişte gösterilir.'],
    ['Analiz', 'Kenarları bul', 'Sobel gradyan büyüklüğünü gri görüntü olarak verir.'],
    ['Analiz', 'Otsu ile eşikle', 'Gri histogramdan otomatik eşik seçer. Açık sınıf beyazdır.'],
    ['Analiz', 'Maskeyi aç', 'İkili görüntüde 3 × 3 aşındırma, ardından yayma uygular. Önce Otsu ile eşikleyebilirsiniz.'],
    ['Analiz', 'Maskeyi kapat', 'İkili görüntüde 3 × 3 yayma, ardından aşındırma uygular.'],
    ['Analiz', 'Doku haritasını çıkar', 'Sekiz komşunun merkezle karşılaştırılmasından LBP kod haritası üretir.']
  ];
  function normalize(s) {
    return s.toLocaleLowerCase('tr').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/ı/g, 'i').replace(/[’']/g, '').replace(/\s+/g, ' ').trim();
  }
  const fixed = [
    [/^(?:(?:gri(?: tonlamaya| tona)?|siyah beyaza) (?:cevir|donustur)|siyah beyaz yap|gri yap|grilestir)$/, 'gray', 'Gri tonlama'],
    [/^(?:renkleri tersine cevir|negatifini al|negatif yap)$/, 'negative', 'Negatif'],
    [/^(?:bulaniklastir|yumusat|gauss filtresi uygula)$/, 'blur', 'Gauss filtresi'],
    [/^(?:keskinlestir|netlestir)$/, 'sharpen', 'Keskinleştirme'],
    [/^(?:kenarlari (?:bul|cikar|goster)|sobel(?: ile kenarlari bul| uygula)?)$/, 'sobel', 'Sobel kenarları'],
    [/^(?:otsu(?: ile esikle| uygula)?|otomatik esikle|esikle)$/, 'otsu', 'Otsu eşikleme'],
    [/^(?:maskeyi ac|morfolojik acma uygula)$/, 'open', 'Morfolojik açma'],
    [/^(?:maskeyi kapat|morfolojik kapama uygula)$/, 'close', 'Morfolojik kapama'],
    [/^(?:doku haritasini (?:cikar|goster)|lbp(?: uygula)?)$/, 'lbp', 'LBP doku haritası']
  ];
  const maxClusters=4096;
  const shades = {
    siyah:'#000000', beyaz:'#ffffff', gri:'#808080', lacivert:'#000080', bordo:'#800020',
    'zümrüt yeşili':'#50c878', 'mint yeşili':'#98ff98', 'nane yeşili':'#98ff98', 'zeytin yeşili':'#808000',
    'orman yeşili':'#228b22', 'petrol mavisi':'#005f6a', 'gök mavisi':'#87ceeb', 'bebek mavisi':'#89cff0',
    'açık mavi':'#add8e6', 'koyu mavi':'#00008b', 'açık yeşil':'#90ee90', 'koyu yeşil':'#006400',
    kahverengi:'#8b4513', turkuvaz:'turkuaz', eflatun:'#c8a2c8', lila:'#c8a2c8', lavanta:'#e6e6fa',
    bej:'#f5f5dc', krem:'#fffdd0', mercan:'#ff7f50', fuşya:'#ff00ff', somon:'#fa8072',
    altın:'#ffd700', gümüş:'#c0c0c0', antrasit:'#383e42', füme:'#55585d', 'gül kurusu':'#b76e79',
    hardal:'#d4a017', 'adaçayı yeşili':'#9caf88', indigo:'#4b0082', tarçın:'#b5651d'
  };
  const shadeKeys=new Map(Object.entries(shades).map(([name,key])=>[normalize(name),key]));
  const colorNames=[...Object.values(colors).map(([name])=>name),...Object.keys(shades)];
  const colorLabel=key=>key==='tum' ? 'Tüm görüntü' : (colors[key]?.[0] ?? key.toUpperCase());
  function rgbToHex(r,g,b) {
    return '#'+[r,g,b].map(v=>v.toString(16).padStart(2,'0')).join('');
  }
  function replaceRGB(text) {
    return text.replace(/\brgb\s*\(([^()]*)\)/g,(_,inside)=>{
      const channels=inside.trim().split(/\s*,\s*|\s+/);
      if (channels.length!==3 || channels.some(c=>!/^\d{1,3}$/.test(c) || Number(c)>255))
        throw Error('RGB için 0–255 arasında üç tam sayı girin. Örnek: rgb(36, 180, 145).');
      return rgbToHex(...channels.map(Number));
    });
  }
  function resolveColor(text,allowModifier=true) {
    const s=replaceRGB(normalize(text)).replace(/\s+(?:rengine|rengini|rengi|renkli|renge|tonuna|tonunda)$/,'');
    const stems=[s,...['yi','yu','ya','ye','na','ne','ni','nu','a','e','i','u'].filter(end=>s.endsWith(end)).map(end=>s.slice(0,-end.length))];
    for (const word of stems) {
      if (Object.hasOwn(colors,word)) return word;
      const shade=shadeKeys.get(word) ?? shadeKeys.get(word.replace(/d$/,'t').replace(/g$/,'k'));
      if (shade) return shade;
      if (/^#[0-9a-f]{6}$/.test(word)) return word;
      if (/^#[0-9a-f]{3}$/.test(word)) return '#'+[...word.slice(1)].map(ch=>ch+ch).join('');
      const mix=word.match(/^(acik|koyu|pastel) (.+)$/);
      if (allowModifier && mix) {
        const base=resolveColor(mix[2],false);
        if (base) {
          const rgb=colorHex(base).slice(1).match(/../g).map(ch=>parseInt(ch,16));
          const weight=mix[1]==='pastel' ? 0.65:0.4, towards=mix[1]==='koyu' ? 0:255;
          return rgbToHex(...rgb.map(ch=>Math.round(ch+(towards-ch)*weight)));
        }
      }
    }
    return null;
  }
  function readColor(text) {
    const key=resolveColor(text);
    if(key) return key;
    throw Error('“'+text+'” rengini belirleyemedim. Bir renk seçin veya #24B491 gibi bir HEX kodu girin.');
  }
  function colorHex(key) {
    if (key.startsWith('#')) return key;
    const h=colors[key][1]/60;
    const middle=Math.round(255*(1-Math.abs(h%2-1)));
    const rgb=[[255,middle,0],[middle,255,0],[0,255,middle],[0,middle,255],[middle,0,255],[255,0,middle]][Math.floor(h)];
    return rgbToHex(...rgb);
  }
  function recolor(from,to,shaded=false) {
    if (from===to) throw Error('Kaynak ve hedef için farklı renkler seçin.');
    return {type:'recolor',from,to,shaded,name:colorLabel(from)+' → '+colorLabel(to)+(shaded?' (gölgeli)':'')};
  }
  function contrast(amount,level=null) {
    if (!Number.isFinite(amount) || amount < -100) throw Error('Kontrast en fazla %100 azaltılabilir. Artış için sonlu bir yüzde girin.');
    if(level!==null) return {type:'contrast',amount,level,name:'Kontrast seviyesi %'+String(level).replace('.',',')};
    return {type:'contrast',amount,name:'Kontrast '+(amount<0?'−':'+')+'%'+String(Math.abs(amount)).replace('.',',')};
  }
  function one(input,previousFrom) {
    const s = input.replace(/^(?:lutfen\s+)?(?:simdi\s+)?(?:goruntuyu|goruntunun|fotografi|fotografin|resmi|resmin)\s+/, '')
      .replace(/^(?:lutfen|simdi)\s+/,'').replace(/(?:mak|mek) istiyorum$/,'');
    for (const [pattern, type, name] of fixed) if (pattern.test(s)) return {type, name};
    const level=s.replace(/^kontrast(?:lik)?(?: seviyesini| degerini| oranini|ini|i)?\b/,'kontrast');
    let m=level.match(/^kontrast\s+(\d+(?:\.\d+)?)\s*(?:katina|kat|x)\s*(?:cikar|ayarla|yap|artir|arttir)?$/);
    if (m) return contrast(Number(m[1])*100-100,Number(m[1])*100);
    m=level.match(/^kontrast\s+(?:yuzde\s*|%\s*)?(\d+(?:\.\d+)?)\s*%?(?:ye|ya|e|a)?(?:\s+seviyesine)?\s+(?:ayarla|yap|cikar|getir)$/);
    if(m) return contrast(Number(m[1])-100,Number(m[1]));
    m=level.match(/^kontrast(?:\s+(?:yuzde\s*|%\s*)?(\d+(?:\.\d+)?)\s*%?(?:\s+oraninda)?)?\s+(artir|arttir|yukselt|azalt|dusur)$/);
    if (m) return contrast(Number(m[1] ?? 15)*(['azalt','dusur'].includes(m[2])?-1:1));
    m = s.match(/^(parlakligi)(?:\s+(?:%\s*|yuzde\s+)(\d+)|\s+(\d+)\s*%)?\s+(artir|arttir|yukselt|azalt|dusur)$/);
    if (m) {
      const value = Number(m[2] ?? m[3] ?? 15);
      if (value < 1 || value > 100) throw Error('Parlaklık için %1–100 arasında tam sayı girin.');
      const amount = ['azalt','dusur'].includes(m[4]) ? -value : value;
      return {type:'brightness', amount, name:'Parlaklık '+(amount>0 ? '+':'−')+'%'+value};
    }
    m = s.match(/^(biraz (?:daha )?)?(aydinlat|parlat|karart|koyulastir)$/);
    if (m) {
      const v = (m[1] ? 10:15) * (['karart','koyulastir'].includes(m[2]) ? -1:1);
      return {type:'brightness', amount:v, name:'Parlaklık '+(v>0 ? '+':'−')+'%'+Math.abs(v)};
    }
    m = s.match(/^(?:renkleri )?(\d+)\s*(?:kumeye|kume|renge|renk)(?: kadar)?\s+(?:indir|indirge|dusur|azalt|ayir|yap)$/)
      || s.match(/^(?:k|(?:kume|renk) sayisi(?:ni)?)\s*(?:=|:)?\s*(\d+)(?:ye|ya|e|a)?(?:\s+(?:yap|ayarla|indir|dusur|cikar))?$/);
    if (m) {
      const k=Number(m[1]);
      if (k<1 || k>maxClusters) throw Error('Küme sayısı 1–4096 arasında olmalı.');
      return {type:'kmeans', k, name:'K-means · K = '+k};
    }
    m=s.match(/^(?:(?:tum|butun) (?:goruntuyu|fotografi|resmi) )?(.+?) (?:ile )?tonla$/);
    if(m) return recolor('tum',readColor(m[1]));
    m=s.match(/^(.+?) (?:alanlari|bolgeleri|tonlari|yerleri|renkleri) (.+?) (?:cevir|donustur|boya|yap)$/);
    if(m) return recolor(readColor(m[1]),readColor(m[2]),m[2].endsWith(' tonuna'));
    m=s.match(/^(.+?) (?:cevir|donustur|boya|yap)$/);
    if(m) {
      const words=m[1].split(' ');
      for(let end=1;end<words.length;end++){
        const from=resolveColor(words.slice(0,end).join(' '));
        if(!from) continue;
        const to=resolveColor(words.slice(end).join(' '));
        if(to) return recolor(from,to,m[1].endsWith(' tonuna'));
      }
      const to=readColor(m[1]);
      if(!previousFrom) throw Error('Değişecek rengi bir kez seçin. Örneğin “Kırmızıyı lavanta yap” yazabilirsiniz.');
      return recolor(previousFrom,to,m[1].endsWith(' tonuna'));
    }
    throw Error('Şu adım tanınmadı: “'+input+'”. Komut rehberinden bir örnek seçebilirsiniz.');
  }
  function parse(text,previousFrom=null) {
    if (text.length>400) throw Error('Bir komut en fazla 400 karakter olabilir.');
    const s=replaceRGB(normalize(text.replace(/\r?\n/g, ','))).replace(/(?<=\d),(?=\d)/g,'.').replace(/[.!?]+$/, '').trim();
    if (!s) throw Error('Önce bir düzenleme komutu yazın.');
    if (s.length>400) throw Error('Bir komut en fazla 400 karakter olabilir.');
    const steps=s.split(/\s*(?:[,;](?:\s*(?:ve sonra|ardindan|sonra|ve)\b)?|\bve sonra\b|\bardindan\b|\bsonra\b|\bve\b)\s*/);
    if (steps.some(part=>!part)) throw Error('Bağlacın her iki tarafına da bir işlem yazın.');
    if (steps.length>6) throw Error('Bir seferde 1–6 işlem yazın.');
    return steps.map(part=>one(part,steps.length===1 ? previousFrom:null));
  }
  return {parse, guide, colors, colorNames, readColor, colorLabel, colorHex, rgbToHex, maxClusters};
})();
if (typeof module !== 'undefined') module.exports = Komut;
