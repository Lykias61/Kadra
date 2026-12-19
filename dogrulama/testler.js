/* Tarayıcıdan doğrulama/index.html ile çalışır; ağ veya ek paket kullanmaz. */
const Deney = (() => {
  const accepted=[
    ['Kırmızı alanları maviye çevir','recolor'],['MOR BÖLGELERİ SARIYA BOYA','recolor'],
    ['Goruntuyu bulaniklastir','blur'],['Görüntüyü keskinleştir','sharpen'],
    ['Kenarları bul','sobel'],['Doku haritasını çıkar','lbp'],['Kontrastı %25 artır','contrast'],
    ['Parlaklığı 10% azalt','brightness'],['Biraz aydınlat','brightness'],['Renkleri tersine çevir','negative'],
    ['Otsu ile eşikle, ardından maskeyi aç','otsu/open'],['Maskeyi kapat','close'],['Fotoğrafı siyah beyaz yap','gray'],
    ['Kontrastı yüzde 20 artır','contrast'],['Gri yap\nKenarları bul','gray/sobel'],
    ['Renkleri 5 kümeye indir','kmeans'],['Gri tonlamaya çevir ve kontrastı artır','gray/contrast']
  ];
  const rejected=['','Arka plana bir kedi ekle','Kenarları bulma','Parlaklığı %130 artır',
    'Renkleri 0 kümeye indir','Kırmızı alanları kırmızıya çevir','Kenarları bul ve gökyüzünü sil',
    'Kontrastı %-5 azalt','Arabayı kaldır','Kenarları bul ve','Gri yap, gri yap, gri yap, gri yap, gri yap, gri yap, gri yap'];
  // Reference labels were assigned by visual inspection of the unedited photo on a fixed grid.
  const ceramic=new Set([18,19,22,26,27,28,29,30,34,35,36,38,43,44,45]);
  function make(w,h,fn) {
    const im=Isleme.frame(w,h);
    for(let y=0;y<h;y++)for(let x=0;x<w;x++)im.data.set([...fn(x,y),255],4*(y*w+x));
    return im;
  }
  function score(ref,pred) {
    let tp=0,fp=0,fn=0,tn=0;
    ref.forEach((v,i)=>{ if(v && pred[i])tp++;else if(pred[i])fp++;else if(v)fn++;else tn++; });
    return {tp,fp,fn,tn,precision:tp/(tp+fp),recall:tp/(tp+fn),f1:2*tp/(2*tp+fp+fn),iou:tp/(tp+fp+fn)};
  }
  const plan=s=>Komut.parse(s);
  const run=(im,s)=>Isleme.execute(im,plan(s)).image;
  function changed(a,b,i) { const p=4*i;return [0,1,2].some(c=>a.data[p+c]!==b.data[p+c]); }
  function synthetic(kind) {
    const ref=[];
    const input=make(100,80,(x,y)=>{
      const target=x>=10 && x<50 && y>=20 && y<60;ref.push(target);
      if(target) return kind===2 && x>=40 ? [23,1,1]:[190,24,24];
      if(kind>=1 && x>=65 && x<85 && y>=30 && y<46)return [190,24,24];
      return [62,107,129];
    });
    const out=run(input,'Kırmızı alanları maviye çevir');
    return score(ref,ref.map((_,i)=>changed(input,out,i)));
  }
  function natural(im) {
    const out=Isleme.apply(im,plan('Kırmızı alanları maviye çevir')[0]), points=[];
    if(im.width!==600||im.height!==400)throw Error('Kahve örneği 600 × 400 olmalı.');
    for(let row=0;row<6;row++)for(let col=0;col<8;col++) {
      const id=1+8*row+col,x=37+75*col,y=33+67*row;
      points.push({id,x,y,reference:ceramic.has(id),predicted:changed(im,out.image,y*im.width+x)});
    }
    return {selected:out.selected,points,...score(points.map(p=>p.reference),points.map(p=>p.predicted))};
  }
  function tests() {
    const list=[];
    function add(name,fn){try{if(!fn())throw Error('Beklenen değerle eşleşmedi.');list.push({name,ok:true});}catch(e){list.push({name,ok:false,error:e.message});}}
    const rejects=fn=>{try{fn();return false;}catch{return true;}};
    for (const [cmd,target] of accepted) add('Kabul · '+cmd,()=>plan(cmd).map(p=>p.type).join('/')===target);
    for(const cmd of rejected)add('Ret · '+(cmd||'(boş)'),()=>rejects(()=>plan(cmd)));
    const flat=make(5,5,()=>[80,80,80]);
    const one=make(1,1,()=>[245,10,100]);
    const vals=im=>Array.from(im.data.filter((_,i)=>i%4===0));
    const same=(a,b)=>a.data.every((v,i)=>v===b.data[i]);
    add('Negatif iki kez özdeşliktir',()=>same(one,run(one,'Negatif yap, negatif yap')));
    add('Parlaklık uçta doyar',()=>run(one,'Parlaklığı %10 artır').data[0]===255);
    add('Kontrast −%100 ortada toplanır',()=>vals(run(flat,'Kontrastı %100 azalt')).every(v=>v===128));
    add('Saf kırmızının grisi 76',()=>run(make(1,1,()=>[255,0,0]),'Gri yap').data[0]===76);
    add('Sabit alanda Gauss özdeşliği',()=>same(flat,run(flat,'Yumuşat')));
    add('Keskinleştirme sabit alanı korur',()=>same(flat,run(flat,'Netleştir')));
    add('Sobel sabit alanda sıfırdır',()=>vals(run(flat,'Kenarları bul')).every(v=>v===0));
    const step=make(5,5,x=>x<2?[0,0,0]:[255,255,255]);
    add('Sobel basamakta kenarı bulur',()=>run(step,'Kenarları bul').data[4*(2*5+2)]===255);
    add('LBP sabit alanda 255',()=>vals(run(flat,'LBP')).every(v=>v===255));
    add('Otsu iki düzeyi ayırır',()=>same(step,run(step,'Otsu ile eşikle')));
    add('Otsu tek düzeyde sıfır maske üretir',()=>vals(run(flat,'Otsu')).every(v=>v===0));
    const dot=make(7,7,(x,y)=>x===3&&y===3?[255,255,255]:[0,0,0]);
    add('Açma tek beyaz noktayı kaldırır',()=>vals(run(dot,'Maskeyi aç')).every(v=>v===0));
    const hole=make(7,7,(x,y)=>x>=1&&x<=5&&y>=1&&y<=5&&!(x===3&&y===3)?[255,255,255]:[0,0,0]);
    add('Kapama tek piksellik deliği doldurur',()=>run(hole,'Maskeyi kapat').data[4*24]===255);
    add('İkili olmayan girişte morfoloji reddedilir',()=>rejects(()=>run(flat,'Maskeyi aç')));
    add('Zincir hatası girişi değiştirmez',()=>{const before=Array.from(flat.data);return rejects(()=>run(flat,'Aydınlat, maskeyi aç'))&&flat.data.every((v,i)=>v===before[i]);});
    const palette=make(12,3,(x,y)=>[x*18,y*100,(x*y*13)%256]);
    add('K-means en fazla K renk verir',()=>{const a=run(palette,'3 renge indir'),u=new Set();for(let i=0;i<a.data.length;i+=4)u.add(a.data.slice(i,i+3).join());return u.size===3;});
    add('K-means aynı girişte aynı sonucu verir',()=>same(run(palette,'3 renge indir'),run(palette,'3 renge indir')));
    add('Tek renkli girişte K bir merkeze düşer',()=>Isleme.apply(flat,plan('4 renge indir')[0]).centers===1);
    add('Gri pikseller renk seçiminin dışındadır',()=>same(flat,run(flat,'Kırmızı alanları maviye çevir')));
    add('Sıralama sonucu değiştirir',()=>!same(run(one,'Parlaklığı %30 artır, negatif yap'),run(one,'Negatif yap, parlaklığı %30 artır')));
    return list;
  }
  return {tests,synthetic,natural};
})();
