'use strict';
// Original diagrams and synthesized cues: no copied game soundtrack or map assets.
const svg=(body)=>'data:image/svg+xml;base64,'+Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 300"><rect width="600" height="300" rx="18" fill="#111b32"/>'+body+'</svg>').toString('base64');
const pic=(row,body)=>Object.assign(row,{image:svg(body)});
const sound=(row,audio)=>Object.assign(row,{audio});
const text=(x,y,t)=>'<text x="'+x+'" y="'+y+'" text-anchor="middle" fill="#e9efff" font-family="sans-serif" font-size="32" font-weight="bold">'+t+'</text>';
const path=(d)=>'<path d="'+d+'" fill="none" stroke="#9b8cff" stroke-width="13" stroke-linecap="round" stroke-linejoin="round"/>';
const site=(x,y,t)=>'<circle cx="'+x+'" cy="'+y+'" r="34" fill="#24425c" stroke="#38bdf8" stroke-width="3"/>'+text(x,y+11,t);
const logo=[
 pic(['Bu dört kontrolcü sembolü hangi konsol ailesiyle özdeşleşir?','PlayStation','Xbox','Nintendo Switch','Steam Deck'],'<g fill="none" stroke-width="9"><path d="M110 75l-45 80h90z" stroke="#50d7a1"/><circle cx="240" cy="115" r="40" stroke="#fa8096"/><path d="M337 80l70 70m0-70l-70 70" stroke="#76a9ff"/><rect x="465" y="75" width="80" height="80" rx="4" stroke="#ed9ada"/></g>'),
 pic(['A B X Y düğme düzenindeki bu renk ve harflerden hangi klasik kontrolcü ailesi anlaşılır?','Xbox 360','PlayStation 2','Atari 2600','Sega Dreamcast'],'<g font-family="sans-serif" font-size="38" font-weight="bold" text-anchor="middle"><circle cx="300" cy="60" r="35" fill="#e7b536"/><text x="300" y="73" fill="#111">Y</text><circle cx="225" cy="135" r="35" fill="#3995eb"/><text x="225" y="148" fill="#111">X</text><circle cx="375" cy="135" r="35" fill="#e94f64"/><text x="375" y="148" fill="#111">B</text><circle cx="300" cy="210" r="35" fill="#3fc780"/><text x="300" y="223" fill="#111">A</text></g>'),
 pic(['Bu blok biçimli görsel ipucu hangi oyunu anlatır?','Minecraft','Portal','Hades','Celeste'],'<path d="M180 110l120-65 120 65-120 65z" fill="#58a24d"/><path d="M180 110v105l120 65V175z" fill="#825333"/><path d="M420 110v105l-120 65V175z" fill="#a17242"/>'),
 pic(['Bu sarı daire ve noktalardan oluşan özgün simge hangi arcade klasiğine gönderme yapıyor?','Pac-Man','Tetris','Pong','Galaga'],'<path d="M250 150L337 92A105 105 0 1 0 337 208Z" fill="#ffd166"/><g fill="#fff"><circle cx="380" cy="150" r="9"/><circle cx="425" cy="150" r="9"/><circle cx="470" cy="150" r="9"/></g>'),
 pic(['Bu iki farklı renkli oval geçit hangi oyun mekaniğine gönderme yapıyor?','Portal','Limbo','Hollow Knight','Braid'],'<ellipse cx="180" cy="150" rx="48" ry="100" fill="none" stroke="#2daaff" stroke-width="13"/><ellipse cx="420" cy="150" rx="48" ry="100" fill="none" stroke="#ff9c39" stroke-width="13"/>'),
 pic(['Bu düşen bloklardan oluşan görsel ipucu hangi bulmaca oyununa gönderme yapıyor?','Tetris','Pong','Frogger','Space Invaders'],'<g stroke="#111b32" stroke-width="3" fill="#a78bfa"><rect x="200" y="80" width="45" height="45"/><rect x="245" y="80" width="45" height="45"/><rect x="290" y="80" width="45" height="45"/><rect x="245" y="125" width="45" height="45"/></g><g stroke="#111b32" stroke-width="3" fill="#38bdf8"><rect x="340" y="160" width="45" height="45"/><rect x="385" y="160" width="45" height="45"/><rect x="340" y="205" width="45" height="45"/><rect x="385" y="205" width="45" height="45"/></g>')
];
const maps=[
 pic(['Bu üç hedefli temsili şema Valorant'ın çıkış haritalarından hangisinin ayırt edici özelliğidir?','Haven','Bind','Split','Ascent'],path('M100 75L300 150 500 75M300 150V235')+site(100,75,'A')+site(300,150,'B')+site(500,75,'C')),
 pic(['İki hedef bölgesi ve tek yönlü ışınlayıcılarla gösterilen bu temsili şema hangi Valorant haritasına gönderme yapar?','Bind','Haven','Ascent','Breeze'],path('M140 90H460M140 210H460')+site(140,90,'A')+site(460,210,'B')+text(300,160,'⇢')),
 pic(['Üç koridor, iki üs ve ortadaki nehirden oluşan bu temsili şema hangi oyun türünün klasik haritasıdır?','MOBA','Ritim oyunu','Kart oyunu','Platform oyunu'],path('M80 235V55H520V235M80 235H520M80 235L520 55')+'<path d="M80 55L520 235" stroke="#38bdf8" stroke-width="18" opacity=".7"/>'+site(80,235,'1')+site(520,55,'2')),
 pic(['Adalar arasında yarış çizgisi ve kontrol noktaları olan bu şema hangi oyun hedefini temsil eder?','Checkpoint yarışı','Kule savunması','Satranç','Kart destesi kurma'],path('M75 220Q120 30 290 60T525 220')+site(75,220,'1')+site(290,60,'2')+site(525,220,'3')),
 pic(['Bu temsili dünya şemasında merkezde güvenli alan, dışta daralan çember gösteriliyor. Hangi modla ilişkilidir?','Battle Royale','Deathmatch','Capture the Flag','Time Trial'],'<circle cx="300" cy="150" r="125" fill="#993c6940" stroke="#ef476f" stroke-width="6"/><circle cx="300" cy="150" r="65" fill="#38bdf840" stroke="#38bdf8" stroke-width="6"/><circle cx="300" cy="150" r="12" fill="#fff"/>'),
 pic(['Bu şema, bir başlangıç odasından seçimle ayrılan yollar ve sondaki boss düğümünü gösteriyor. Hangi oyun yapısına örnektir?','Roguelike oda ilerlemesi','Doğrusal yarış pisti','Serbest futbol sahası','Ritim çizelgesi'],path('M70 150L210 60 360 150 530 150M70 150L210 240 360 150')+site(70,150,'1')+site(210,60,'2')+site(210,240,'3')+site(530,150,'★'))
];
const speech=[
 sound(['Sesli ipucundaki oyun hangisi?','Portal','Half-Life','Doom','BioShock'],{kind:'speech',text:'Deney odalarında iki farklı renkli geçit açarak fizik bulmacalarını çözüyorsun.'}),
 sound(['Sesli ipucundaki oyun hangisi?','Stardew Valley','Terraria','Hades','Celeste'],{kind:'speech',text:'Dedenden kalan çiftliği canlandırıyor, kasaba sakinleriyle arkadaş oluyor ve mevsimlere göre ekin yetiştiriyorsun.'}),
 sound(['Sesli ipucundaki oyun hangisi?','Hollow Knight','Cuphead','Dead Cells','Ori and the Blind Forest'],{kind:'speech',text:'Yeraltındaki böcek krallığında küçük, maskeli bir şövalye olarak keşif yapıyorsun.'}),
 sound(['Sesli ipucundaki oyun hangisi?','Hades','Bastion','Transistor','Pyre'],{kind:'speech',text:'Yeraltı dünyasından kaçmaya çalışırken tanrıların geçici güçlendirmelerini alıyorsun.'}),
 sound(['Sesli ipucundaki oyun hangisi?','Rocket League','Forza Horizon','Gran Turismo','Trackmania'],{kind:'speech',text:'Roket itişine sahip arabalarla dev bir topu rakip kaleye göndermeye çalışıyorsun.'}),
 sound(['Sesli ipucundaki oyun hangisi?','Outer Wilds','No Man’s Sky','Starfield','Mass Effect'],{kind:'speech',text:'Küçük bir güneş sistemini keşfederken yaklaşık yirmi iki dakikalık zaman döngüsünü çözüyorsun.'})
];
const tones=[
 sound(['Oyun ses tasarımında kullanılan bu özgün kısa dizi kaç ayrı nota içeriyor?','Üç','İki','Dört','Beş'],{kind:'tones',notes:[262,330,392]}),
 sound(['Özgün ses dizisinin yönü nedir?','Yükselen','Alçalan','Sabit','İnişli çıkışlı'],{kind:'tones',notes:[262,294,330,392]}),
 sound(['Özgün ses dizisinin yönü nedir?','Alçalan','Yükselen','Sabit','İnişli çıkışlı'],{kind:'tones',notes:[523,440,392,330]}),
 sound(['Özgün ses dizisinde aynı nota toplam kaç kez çalıyor?','Dört','İki','Üç','Beş'],{kind:'tones',notes:[440,440,440,440]}),
 sound(['Bu özgün dizide sesler nasıl değişiyor?','İnce ve kalın dönüşümlü','Sürekli yükseliyor','Sürekli alçalıyor','Hiç değişmiyor'],{kind:'tones',notes:[262,523,262,523]}),
 sound(['Özgün ses dizisinin ilk ve son notası nasıldır?','Aynı','Son nota daha kalın','Son nota daha ince','Yalnız bir nota var'],{kind:'tones',notes:[330,440,523,330]})
];
// Identical visual/audio prompts are intentional: the media asset identifies the question.
const dynamic=()=>({'Logo ve Sembol İpuçları':()=>logo,'Harita Şeması Soruları':()=>maps,'Sesli Oyun İpuçları':()=>speech,'Müzik ve Ritim İpuçları':()=>tones});
module.exports={dynamic};
