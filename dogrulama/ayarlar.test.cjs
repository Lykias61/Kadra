const test = require('node:test');
const assert = require('node:assert/strict');
const Komut = require('../uygulama/src/komut.js');
const Isleme = require('../uygulama/src/isleme.js');

function state(rgb) {
  return {image:Isleme.frame(rgb.length,1,new Uint8ClampedArray(rgb.flatMap(c=>[...c,255])))};
}
function edit(previous,text) {
  const plan=Komut.parse(text,previous.colorEdit?.from);
  return Isleme.execute(previous.image,plan,previous.colorEdit,previous.adjustment);
}
const input=state([[200,20,10],[240,240,240],[0,64,255]]);
test('RGB ve HEX hedefleri aynı kesin piksel değerini üretir',()=>{
  const result=edit(input,'Kırmızıyı rgb(42, 97, 226) yap');
  assert.deepEqual(result.image,edit(input,'Kırmızı alanları #2a61e2 yap').image);
  assert.deepEqual([...result.image.data.slice(0,4)],[42,97,226,255]);
  assert.deepEqual(result.image.data.slice(4),input.image.data.slice(4));
});
test('Hedef tek başına yazıldığında önceki bölge yeniden kullanılır',()=>{
  const result=edit(edit(input,'Kırmızıyı siyaha çevir'),'Lavanta yap');
  assert.deepEqual([...result.image.data.slice(0,3)],[230,230,250]);
  assert.equal(result.colorEdit.selected,1);
});
test('Aynı özel hedefte gölgeli seçenek ışık farkını korur',()=>{
  const src=state([[200,0,0],[100,0,0]]);
  const flat=edit(src,'Kırmızıyı #00ff00 yap');
  const shaded=edit(flat,'#00ff00 tonuna dönüştür');
  assert.deepEqual(flat.image,state([[0,255,0],[0,255,0]]).image);
  assert.deepEqual(shaded.image,state([[0,200,0],[0,100,0]]).image);
});
test('RGB kaynak uzaklığı, yakın tonu seçer ve uzaktakini korur',()=>{
  const src=state([[10,20,30],[55,20,30],[56,20,30]]);
  const r=edit(src,'#0a141e alanları beyaza çevir');
  assert.equal(r.colorEdit.selected,2);
  assert.deepEqual(r.image,state([[255,255,255],[255,255,255],[56,20,30]]).image);
});
test('RGB ve ondalık virgüller zinciri bölmez',()=>{
  const plan=Komut.parse('Kırmızıyı rgb(0, 128, 255) yap, ardından kontrastı %37,5 artır');
  assert.equal(plan.length,2);assert.equal(plan[0].to,'#0080ff');assert.equal(plan[1].amount,37.5);
});
test('Tüm görüntüyü tonlarken farklı ışık değerleri korunur',()=>{
  const result=edit(state([[255,255,255],[128,128,128],[0,0,0]]),'Tüm görüntüyü #804020 ile tonla');
  assert.deepEqual(result.image,state([[128,64,32],[64,32,16],[0,0,0]]).image);
});
test('Kontrast seviyesi seçimi başlangıcı referans alır, yüzde artışlar birikir',()=>{
  const first=edit(input,'Kontrastı %20 artır');
  assert.deepEqual(edit(first,'Kontrastı %137,5 seviyesine ayarla').image,edit(input,'Kontrastı %37,5 artır').image);
  assert.deepEqual(edit(first,'Kontrastı %100 seviyesine ayarla').image,input.image);
  assert.notDeepEqual(edit(first,'Kontrastı %20 artır').image,first.image);
  assert.equal(Komut.parse('Kontrastı %175 oranında artırmak istiyorum')[0].amount,175);
  assert.equal(Komut.parse('Kontrastı 1,5 katına çıkar')[0].level,150);
});
test('K birden yükseltildiğinde önceki tek renkli çıktı paleti sınırlamaz',()=>{
  const distinct=state(Array.from({length:64},(_,i)=>[i*3,i,250-i]));
  const one=edit(distinct,'K=1');
  assert.equal(new Set(one.image.data.filter((_,i)=>i%4===0)).size,1);
  assert.deepEqual(edit(one,'Küme sayısını 64’e çıkar').image,distinct.image);
  assert.deepEqual(edit(distinct,'K=4096').image,distinct.image);
});
test('Açık ve koyu tonlar, iki kelimeli adlar ve aralık denetimleri',()=>{
  assert.equal(Komut.parse('Kırmızıyı zümrüt yeşiline dönüştür')[0].to,'#50c878');
  assert.equal(Komut.readColor('pastel turuncu'),Komut.readColor('pastel turuncuya'));
  for(const cmd of ['K=4097','K=0','2,3 kümeye indir','Kontrastı %100,1 azalt','Kırmızıyı rgb(256,0,0) yap','Kırmızıyı #12XZ45 yap'])
    assert.throws(()=>Komut.parse(cmd),cmd);
});
