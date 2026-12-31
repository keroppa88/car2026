import { ROOF } from './wakkanai-palette.js';
import { EM, glyphs } from './wakkanai-hana-glyphs.js';
import { glyphs as haruGlyphs } from './wakkanai-haruyama-glyphs.js?v=1';
import { EM as RAMEN_EM, glyphs as ramenGlyphs } from './wakkanai-yamaoka-glyphs.js?v=20261224-boku';
import * as T from '../lib/three.module.js';

// Local +Z faces the highway. Keys are centres in the decimetre town data.
const stores = new Map([
  ['-26115,4413', ['au', 8.8, 16, -1, -0.29]],
  ['-25918,3987', ['Seicomart', 12, 10, 1, -0.19]],
  ['-27297,4212', ['COROLLA', 24, 34, -1, -0.28]],
  ['-23953,4210', ['shoes', 16.3, 25.9, 1]],
  ['-23569,4898', ['daiso', 11.9, 29.1, -1]],
  ['-23078,4889', ['aoyama', 29.9, 32, -1]],
  ['-21341,5117', ['burger', 17.4, 19.6, -1]],
]);
const red = 0xb42134,
  blue = 0x203987,
  pink = 0xd32461,
  white = 0xf3f4ee,
  zinc = 0xa8a9a9,
  black = 0x2b2e34,
  orange = 0xea4927;
const eneos = orange, tsuruha = 0xa20e2a, sukiya = 0xc2192a;
const signImages = new Map([
  ['GEO', 'geo.png'],
  ['AUTOBACS', 'autobacs.png'],
  ['山岡家', 'yamaoka.png'],
  ['ベストホーム', 'besthome.png'],
  ['SUBARU', 'subaru.png'],
  ['三菱自動車', 'mitsubishi.png'],
  ['伊藤商会', 'ito-shokai.png'],
  ['MAZDA', 'mazda.png'],
]);
const cache = new Map();
function signFace(style) {
  if (cache.has(style)) return cache.get(style);
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const c = canvas.getContext('2d');
  let glow = null;   // 日陰でも白く見せたい文字だけを描いたもの
  function fill(color, x = 0, y = 0, w = 1024, h = 512) {
    c.fillStyle = '#' + color.toString(16).padStart(6, '0');
    c.fillRect(x, y, w, h);
  }
  function label(str, x, y, size, max, col = '#fff') {
    c.fillStyle = col;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = '900 ' + size + 'px sans-serif';
    c.fillText(str, x, y, max);
  }
  if(style!=='花いちもんめ' && dining.some(site=>site.name===style)){
    fill(0x5c5c5c);
    label(style,512,256,271,910);
  }else switch (style) {
    case '〒':
      fill(0xd83229);
      label('〒',512,73,107,864);
      for(let i=0;i<3;i++)label('郵便局'[i],512,181+i*104,86,806);
      break;
    case '水夢館':
    case 'SURFEEL HOTEL WAKKANAI':
    case 'NTT':
    case '稚内市役所':
    case '稚内郵便局':
    case '稚内総合文化センター':
      fill(style==='稚内総合文化センター'?0x352e36:0x555555);
      label(style,512,260,311,915);
      break;
    case '靴':
      fill(red);
      label('靴', 512, 264, 435, 820);
      break;
    case '東京靴流通センター':
      fill(red);
      label(style, 512, 266, 344, 967);
      break;
    case 'SHOES':
      fill(white);
      label('TOKYO', 512, 148, 164, 780, '#ae2332');
      label('SHOES', 512, 352, 184, 855, '#ae2332');
      break;
    case '青山':
      fill(blue);
      label('洋服の', 512, 107, 145, 850);
      label('青山', 512, 306, 262, 900);
      fill(white, 0, 445);
      fill(0xc4344a, 0, 467);
      break;
    case '洋服の青山':
      fill(blue);
      label(style, 512, 265, 318, 930);
      break;
    case 'DAISO':
      fill(pink);
      label(style, 350, 150, 171, 638);
      label('ダイソー', 214, 285, 66, 320);
      c.lineWidth = 35;
      c.strokeStyle = '#fff';
      for (let y = 48; y <= 340; y += 146) {
        c.beginPath();
        c.moveTo(725, y + 117);
        c.lineTo(851, y);
        c.lineTo(977, y + 117);
        c.stroke();
      }
      break;
    case 'McDonald’s':
      fill(black);
      label(style, 512, 262, 308, 981);
      break;
    case 'drive':
      fill(black);
      fill(0xc52127, 0, 0, 1024, 203);
      label('ドライブスルー', 512, 358, 151, 940);
      break;
    case 'au':
      fill(0xf36321);
      c.fillStyle = '#fff';
      c.font = 'italic bold 363px sans-serif';
      c.textAlign = 'center';
      c.fillText('au', 512, 365, 865);
      break;
    case 'セルフ':
      // Drawn narrow: the panel is over four times as wide as it is high.
      fill(0x1573c4);
      label('セルフ',512,272,400,640);
      break;
    case 'モダ屋上':
      fill(0xb24c45);
      // Black outline first, then heavy yellow strokes on top.
      label('モダ',512,268,385,820,'#e6cf86');
      c.lineJoin='miter';
      c.miterLimit=3;
      for(const [color,width] of [['#241f1e',74],['#e6cf86',34]]){
        c.strokeStyle=color;
        c.lineWidth=width;
        c.strokeText('モダ',512,268,820);
      }
      label('モダ',512,268,385,820,'#e6cf86');
      break;
    case '車検・クルマ買取':
      // Drawn for a 10.3 m by 1.85 m strip, so squeeze the lettering sideways.
      fill(0xb24c45);
      fill(0xf1efe9,16,44,992,424);
      c.save();
      c.translate(512,268);
      c.scale(.359,1);
      label('車検・クルマ買取',0,0,282,2620,'#22201f');
      c.restore();
      break;
    case '駐車場P':
      // A narrow upright panel, so stretch the lettering sideways.
      fill(0xe0323c);
      c.save();
      c.translate(512,0);
      c.scale(3.6,1);
      label('駐車場',0,104,80,264);
      label('P',0,320,310,264);
      c.restore();
      break;
    case 'ベストホーム':
      fill(0xc8402f);
      c.strokeStyle='#f6f3ec';c.lineWidth=13;
      c.strokeRect(38,20,948,472);
      label('ベスト',512,160,196,800,'#f6f3ec');
      label('ホーム',512,358,196,800,'#f6f3ec');
      break;
    case 'ラーメン山岡家': {
      // 横に細長い帯(20m x 1.4m)なので、キャンバスも細長くする
      canvas.width=2048;canvas.height=144;
      fill(0xe0323c,0,0,2048,144);
      glow=document.createElement('canvas');
      glow.width=2048;glow.height=144;
      const g=glow.getContext('2d');
      g.fillRect(0,0,2048,144);
      let x=150;
      for(const [i,ch] of [...'ラーメン山岡家'].entries()){
        const size=(i<4?122:138)/RAMEN_EM;
        const path=new Path2D(ramenGlyphs[ch]);
        for(const k of [c,g]){
          k.save();k.translate(x,73);k.scale(size*1.45,-size);k.translate(-RAMEN_EM/2,-RAMEN_EM*.38);
          k.fillStyle=k.strokeStyle='#ffffff';k.lineJoin='round';k.lineWidth=(i<4?5:7)/size;
          k.stroke(path);k.fill(path);k.restore();
        }
        x+=i===3?325:i<3?255:285;
      }
      break;
    }
    case 'SUBARU':
      fill(0x1f479c);
      label('SUBARU',512,266,214,900);
      break;
    case '三菱自動車':
      fill(0xf4f5f4);
      label('三菱自動車',512,250,184,930,'#23262b');
      fill(0xc8262c,0,452,1024,30);
      break;
    case 'Victoria sign':
      fill(0xc23a34);
      label('Victoria',512,268,250,900);
      break;
    case '花いちもんめ': {
      fill(0x383838);
      c.font='900 340px serif';
      // 丸い筆文字(Potta One)。「花」は赤に白い縁
      const glyph=(ch,x,y,scale,ox,oy,col,edge)=>{
        c.save();c.translate(x,y);c.scale(scale,-scale);c.translate(-ox,-oy);
        const path=new Path2D(glyphs[ch][1]);
        if(edge){c.lineJoin='round';c.lineWidth=edge/scale;c.strokeStyle='#ffffff';c.stroke(path);}
        c.fillStyle=col;c.fill(path);c.restore();
      };
      const line=(str,x,y,size,col)=>[...str].forEach((ch,i)=>
        glyph(ch,x+(i-(str.length-1)/2)*size*.93,y,size/EM,EM/2,EM*.38,col));
      const [x0,y0,x1,y1]=glyphs['花'][0];
      glyph('花',300,256,Math.min(370/(x1-x0),390/(y1-y0)),(x0+x1)/2,(y0+y1)/2,'#ff343e',44);
      line('いち',690,165,215,'#ffffff');
      line('もんめ',765,365,192,'#ffffff');
      fill(white,8,74,65,351);
      for(let i=0;i<4;i++)line('回転寿司'[i],40,121+i*85,68,'#393939');
      break;
    }
    case 'HANAICHIMONME':
      fill(0x383838);
      label('K A I T E N   S U S H I',512,148,132,865);
      label('HANAICHIMONME',512,340,215,976);
      break;
    case 'D emblem':
      fill(0xd71932);
      c.fillStyle='white';
      c.beginPath();
      for(const [x,y] of [[104,94],[831,170],[938,223],[880,306],[227,426],[324,337],[710,268],[381,205],[494,305],[348,328]])c.lineTo(x,y);
      c.closePath();c.fill();
      break;
    case 'DAIHATSU':
      fill(0xe7e7e7);
      label(style,512,260,303,970,'#ce1831');
      break;
    case '稚内店':
      fill(0xebebeb);
      label('DAIHATSU',512,157,129,941,'#ce1831');
      fill(0xe4383e,0,315,1024,100);
      label('北北海道ダイハツ 稚内店',512,363,72,964);
      label('土・日 営業中',512,463,69,845,'#4b4b4b');
      break;
    case 'LAWSON':
      fill(0x087bc2);
      label(style,512,262,340,954);
      break;
    case 'FIGHTERS':
      fill(white);
      label(style,512,265,353,955,'#0078bc');
      break;
    case 'Lawson pole':
      fill(white);
      c.beginPath();
      c.moveTo(72,31);c.quadraticCurveTo(512,-6,952,31);
      c.lineTo(823,178);c.lineTo(949,324);c.quadraticCurveTo(512,359,75,324);
      c.lineTo(201,178);c.closePath();
      c.fillStyle='#087bc2';c.fill();
      label('LAWSON',512,70,75,726);
      label('STATION',512,287,75,752);
      fill(white,426,114,172,14);
      fill(white,448,125,128,22);
      c.fillStyle='#ffffff';c.beginPath();
      c.moveTo(383,235);c.lineTo(383,178);c.quadraticCurveTo(383,140,512,140);
      c.quadraticCurveTo(641,140,641,178);c.lineTo(641,235);c.fill();
      fill(0x087bc2,41,358,942,68);
      label('たばこ 酒 ATM',512,391,58,898);
      fill(0xcb293d,41,434,942,66);
      label('MACHI café',512,469,56,876);
      break;
    case 'Seicomart':
      fill(0xe55125);
      label(style, 512, 260, 327, 984);
      break;
    case 'Seico pole':
      fill(0xdd4123);
      c.fillStyle = '#fff';
      c.beginPath();
      c.moveTo(130, 61);
      c.quadraticCurveTo(270, 159, 493, 140);
      c.bezierCurveTo(423, 33, 820, 26, 915, 37);
      c.quadraticCurveTo(770, 53, 773, 117);
      c.bezierCurveTo(734, 258, 141, 221, 130, 61);
      c.fill();
      label('Seicomart', 512, 250, 69, 941);
      fill(white, 0, 297, 1024, 6);
      label('HOT CHEF',512,356,82,921);
      label('酒・たばこ',512,455,84,923);
      break;
    case 'COROLLA':
      fill(0xe97129);
      label(style, 377, 268, 241, 699);
      fill(white, 752, 0, 272, 512);
      c.strokeStyle = '#4a5360';
      c.lineWidth = 10;
      for (const [cy, rx, ry] of [
        [256, 112, 134],
        [256, 35, 125],
        [202, 91, 60],
      ]) {
        c.beginPath();
        c.ellipse(888, cy, rx, ry, 0, 0, Math.PI * 2);
        c.stroke();
      }
      break;
    case 'apollo':
      fill(white);
      fill(0xee6428,36,173,952,309);
      c.beginPath();
      for (const [x,y] of [[260,270],[374,148],[854,62],[792,113],[593,157],[765,134],[717,179],[561,206],[697,196],[608,333],[447,359],[415,316],[344,299],[318,260]]) c.lineTo(x,y);
      c.closePath();
      c.fillStyle = '#cc2820';
      c.fill();
      break;
    case '食事の看板':
      fill(0x1d1f20);
      label('ラーメン 餃子 カレー カツ丼 定食 からあげ',512,270,270,985);
      break;
    case '深夜の看板':
      fill(0x1d1f20);
      label('深夜1時まで営業中!!',512,270,350,900);
      break;
    case 'やきとり':
      fill(0xc23a4e);
      label('やきとり',512,268,330,900,'#17090c');
      break;
    case '焼鳥':
      fill(0xc23a4e);
      label('焼',512,140,225,430,'#17090c');
      label('鳥',512,375,225,430,'#17090c');
      break;
    case 'コインランドリー':
      fill(0x8fc4e4);
      fill(0xe9f3f8,0,0,1024,26); fill(0xe9f3f8,0,486,1024,26);
      fill(0xd8485f,0,400,1024,34);
      label('コインランドリー',470,225,235,860,'#ffffff');
      label('コインランドリー',470,218,225,840,'#d62f5e');
      c.fillStyle='#d8323f';
      c.beginPath(); c.moveTo(950,70); c.lineTo(1005,220); c.lineTo(968,220); c.lineTo(968,380); c.lineTo(932,380); c.lineTo(932,220); c.lineTo(895,220); c.fill();
      break;
    case '黄赤の線':
    case '赤黄の線': {   // 給油所の帯の線: 横に黄色 → 赤。側面は逆向きにして、角で色がつながる
      const g=c.createLinearGradient(0,0,1024,0);
      ['#ffd400','#ff8a00','#e60012'].forEach((col,i)=>g.addColorStop(style==='黄赤の線'?i/2:1-i/2,col));
      c.fillStyle=g; c.fillRect(0,0,1024,512);
      break;
    }
    case 'モダ':
    case 'ホクレン':
    case 'KYGNUS':
    case 'apollostation':
      fill(ROOF);
      label(style,512,256,310,959,'#404040');
      break;
    case 'ドライブスルー洗車':
    case 'オイル＆タイヤショップ':
    case 'サン・グリーンSS':
      fill(0x606060);
      label(style,512,256,255,975);
      break;
    case 'diamonds':
      fill(0x413a3c);
      for(let j=0;j<2;j++)for(let i=-1;i<12;i++){
        const x=(i+.5*j)*102.4,y=j*256;
        for(const f of [-1,1]){
          c.fillStyle=f===1?'#eee':'#b71f33';
          c.beginPath();
          c.moveTo(x,y);c.lineTo(x+f*20,y);c.lineTo(x+f*61,y+128);
          c.lineTo(x+f*20,y+256);c.lineTo(x,y+256);c.lineTo(x+f*41,y+128);c.fill();
        }
        c.fillStyle='#272727';
        c.beginPath();c.moveTo(x+37,y+128);c.lineTo(x+51,y+111);
        c.lineTo(x+65,y+128);c.lineTo(x+51,y+145);c.fill();
      }
      break;
    case 'MARUHAN':
      fill(white);
      label('M',512,180,445,810,'#df1530');
      c.fillStyle='#202128';
      c.beginPath();c.ellipse(512,219,185,97,0,0,2*Math.PI);c.fill();
      label(style,512,422,135,945,'#343434');
      break;
    case 'すき家':
      fill(sukiya);
      fill(0xffcf12,0,0,1024,62);
      fill(black,224,367,576,120);
      label(style,512,218,316,880);
      label('SUKIYA',512,426,110,850);
      break;
    case 'はるやま':
      // 塔の看板: 赤・黒・白の3段。面は約 1.6:1 なので、字がつぶれないよう横に広げて書く
      fill(0xd0202e,0,0,1024,262);
      fill(0x17181b,0,262,1024,92);
      fill(0xf1f2f1,0,354,1024,158);
      c.save();c.translate(512,0);c.scale(1.25,1);
      {   // 字の形(Monomaniac One)を、赤い帯の真ん中に並べる
        const name=[...'はるやま'].map(ch=>haruGlyphs[ch]),gap=46;
        const low=Math.min(...name.map(([b])=>b[1])),high=Math.max(...name.map(([b])=>b[3]));
        const wide=name.reduce((sum,[b])=>sum+b[2]-b[0],gap*3),k=Math.min(206/(high-low),760/wide);
        let x=-wide/2;
        c.fillStyle='#fff';
        for(const [b,path] of name){
          c.save();c.translate((x-b[0])*k,131+(high+low)/2*k);c.scale(k,-k);c.fill(new Path2D(path));c.restore();
          x+=b[2]-b[0]+gap;
        }
        c.textAlign='center';c.textBaseline='middle';
      }
      c.font='bold 74px sans-serif';c.fillText('haruyama chain',0,310,720);
      label('紳 士 服',0,436,124,640,'#17181b');
      c.lineWidth=7;c.lineJoin='round';c.strokeStyle='#17181b';c.strokeText('紳 士 服',0,436,640);
      c.restore();
      break;
    case 'MAZDA':
      fill(0xdfe2e3);
      label('MAZDA',512,200,270,920,'#0f4687');
      c.lineWidth=12;c.lineJoin='round';c.strokeStyle='#0f4687';c.strokeText('MAZDA',512,200,920);
      label('マツダ',512,415,136,720,'#14181b');
      c.lineWidth=8;c.strokeStyle='#14181b';c.strokeText('マツダ',512,415,720);
      break;
    case '警察塔':
      fill(0xf0f2f2);
      label('稚内警察署',512,158,176,900,'#26292d');
      label('POLICE',512,372,176,780,'#26292d');
      break;
    case '警察標語': {
      canvas.width=144;canvas.height=968;
      fill(0xe4902c,0,0,144,968);
      fill(0x3b6f9a,0,0,5,968);fill(0x3b6f9a,139,0,5,968);
      [...'許すな密入国　なくそう'].forEach((t,i)=>label(t,104,52+i*78,68,66,'#23252b'));
      [...'不法滞在・不法就労'].forEach((t,i)=>label(t==='・'?'・':t,40,282+i*78,68,66,'#23252b'));
      break;
    }
    case '警察標語 左':
      canvas.width=144;canvas.height=968;
      fill(0xe4902c,0,0,144,968);
      fill(0x3b6f9a,0,0,5,968);fill(0x3b6f9a,139,0,5,968);
      [...'街ぐるみ'].forEach((t,i)=>label(t,106,90+i*122,96,70,'#23252b'));
      [...'暴力追放'].forEach((t,i)=>label(t,40,330+i*122,96,70,'#23252b'));
      break;
    case '警察塔の下':
      fill(0xeceeee);
      label('稚内ロータリークラブ',512,262,190,950,'#b2323c');
      break;
    case '日の丸':
      fill(0xf6f6f4);
      c.fillStyle='#c4202f';c.beginPath();c.ellipse(512,256,205,154,0,0,2*Math.PI);c.fill();
      break;
    case '掲示板':
      fill(0xd9e4e8);
      for(let i=0;i<7;i++)fill([0x3f86b5,0xf1f3f3,0x9cc4d8,0xe9d98a,0x2f6c9c,0xf4f0e6,0x7fb0cc][i],40+i*138,60+(i*83)%90,118,190+(i*57)%170);
      break;
    case 'MAZDA wall':
      fill(0x9b5844);
      label('MAZDA',512,262,330,960,'#d5dce3');
      break;
    case '伊藤商会':
      // 横に長い古いトタンの看板(約 8:1)
      canvas.width=2048;canvas.height=256;
      fill(0xdde1e1,0,0,2048,256);
      for(let i=1;i<14;i++)fill(0xc3c9ca,i*146,0,3,256);
      for(let i=0;i<46;i++)fill(0xc9c3b8,(i*577)%2040,(i*37)%30?0:226,3+i%4,14+(i*13)%34);
      for(const [str,x,wide,col] of [['スズキ',390,560,'#c8456a'],['トーハツ',990,590,'#3a5cad'],['船外機',1610,560,'#c8456a']]){
        label(str,x,96,172,wide,col);
        c.lineWidth=9;c.lineJoin='round';c.strokeStyle=col;c.strokeText(str,x,96,wide);
      }
      label('(有)  伊  藤  商  会',890,218,62,860,'#26282b');
      break;
    case 'haruyama':
      fill(0xe3e5e4);
      c.save();c.translate(512,250);c.scale(.62,1);
      label(style,0,0,330,1560,'#d0202e');
      c.lineWidth=22;c.lineJoin='round';c.strokeStyle='#d0202e';c.strokeText(style,0,0,1560);
      c.restore();
      break;
    case 'ツルハドラッグ':
      fill(tsuruha);
      label(style,405,260,295,784);
      c.save();
      c.translate(885,260);
      c.rotate(-.85);
      fill(0xf7b527,-157,-66,325,67);
      fill(white,-183,1,334,55);
      c.restore();
      break;
    case 'ドライブスルー':
      fill(sukiya);
      label(style,512,256,270,940,'#ffdc32');
      break;
    case '処方せん受付':
      fill(tsuruha);
      label(style,512,256,280,940);
      break;
    case '稚内警察署':
      fill(0x38282a);
      label(style,512,263,310,963,'#e1bb70');
      break;
    case 'arch':
      fill(0xeaeaea);
      c.beginPath();
      c.moveTo(24,477);
      c.bezierCurveTo(235,-68,789,-68,1000,477);
      c.closePath();
      c.fillStyle='#363636';
      c.fill();
      fill(0x747474,168,300,688,177);
      for(let i=0;i<9;i++) fill(zinc,168+i*85,300,6,177);
      fill(white,158,297,708,12);
      break;
    case 'SAIJO side':
      fill(white);
      label('SAIJO',512,144,240,956,'#18794b');
      fill(0x284f85,70,266,884,220);
      label('西條',512,378,195,790);
      break;
    case 'SAIJO tower':
      fill(white);
      for(let i=0;i<5;i++) label('SAIJO',512,59+i*99,127,960,['#bd3725','#eb7920','#e7b81e','#20804b','#285990'][i]);
      break;
    case 'SAIJO parking':
      fill(white);
      label('西條',512,79,133,925,'#165b42');
      fill(0x285990,30,155,964,330);
      label('P →',512,264,193,923);
      label('駐車場',512,419,106,895);
      break;
    case 'SAIJO':
      fill(white);
      label(style,512,256,304,922,'#177449');
      break;
    case 'ENEOS':
      fill(orange);
      label(style, 512, 264, 304, 922);
      break;
    case 'P':
      fill(blue);
      label('P', 512, 280, 470, 860);
      break;
  }
  const tex = new T.CanvasTexture(canvas);
  tex.colorSpace = T.SRGBColorSpace;
  const mat = new T.MeshLambertMaterial({ map: tex });
  if (glow) {
    mat.emissiveMap = new T.CanvasTexture(glow);
    mat.emissive.setScalar(.55);
  }
  cache.set(style, mat);
  // Both faces share this material. Keep the painted fallback until the PNG loads.
  const file = signImages.get(style);
  if (file) {
    new T.ImageLoader().load(new URL('../picture/' + file + '?v=51c2cf2', import.meta.url).href, image => {
      canvas.width = image.width;
      canvas.height = image.height;
      c.fillStyle = '#fff';
      c.fillRect(0, 0, image.width, image.height);
      c.drawImage(image, 0, 0);
      mat.map = new T.CanvasTexture(canvas);
      mat.map.colorSpace = T.SRGBColorSpace;
      tex.dispose();
    });
  }
  return mat;
}

// Local u runs along the frontage, v points from the building towards the road.
// Dimensions are approximate. Keep the drive aisles between pump islands clear.
const forecourts = [
  { name:'大黒4丁目', x:-2877.1,z:370.1,yaw:2.854,left:-14,right:10,curb:16, span:16,depth:13, replace:[[-28771,3701]] },
  { name:'潮見', brand:'KYGNUS', x:-2446.7,z:581.9,yaw:2.356,left:-12,right:12,curb:16,span:20,depth:10,posts:[-6,5],replace:[[-24467,5819],[-24582,5940]] },
  { name:'朝日', brand:'モダ', x:-1850.6,z:1624.1,yaw:1.31,left:-23,right:23,curb:16,span:39,depth:11,posts:[-16,-8,0,8,16],replace:[[-18506,16241],[-18695,16344]] },
  { name:'チセキ', brand:'ENEOS', x:-1906,z:527.6,yaw:1.57,left:-23,right:15,curb:19,span:13,depth:12,posts:[-4,4],replace:[[-19060,5276],[-19166,5314]] },
  { name:'ホクレン', brand:'ホクレン', x:-1735.5,z:1910.7,yaw:1.17,left:-15,right:15,curb:16,span:21,depth:12,posts:[-6,5],replace:[[-17341,19102],[-17424,19102]] },
  { name:'給油所', x:-1868.6,z:1422.8,yaw:1.558,left:-18,right:21,curb:19.4,replace:[[-18686,14228]] },
  { name:'北海道エネルギー', brand:'ENEOS', x:-1817.2,z:947.2,yaw:-1.57,left:-19,right:19,curb:19,span:28,depth:9,posts:[-10,0,10],replace:[[-18172,9472]] },
  { name:'出光', brand:'apollostation', x:-4367.9,z:-1223.2,yaw:-1.51,left:-12,right:12,curb:11,span:17,depth:10,posts:[-5,5],replace:[[-43679,-12232]] },
  { name:'大黒', x:-3364.1, z:178.8, yaw:2.737, left:-12.5, right:12.7, curb:23.0 },
  { name:'稚内中央SS', x:-4243.4, z:-1576.7, yaw:1.509, left:-22, right:14.5, curb:13.7 },
  { name:'サン・グリーンSS', x:-3706.8, z:258.8, yaw:2.574, left:-18, right:18, curb:14.3 },
];
function world(site,u,v) {
  const c=Math.cos(site.yaw), s=Math.sin(site.yaw);
  return [site.x+u*c+v*s, site.z-u*s+v*c];
}

function buildForecourt(site,height,box,face) {
  const base=height(site.x,site.z);
  function part(u,y,v,w,h,d,color,solid=false) {
    const [x,z]=world(site,u,v);
    box(x,base+y,z,w,h,d,color,solid,site.yaw);
  }
  function column(u,v,top,width) {
    const foot=height(...world(site,u,v))-base-.15;
    part(u,(top+foot)/2,v,width,top-foot,width,white,true);
    part(u,foot+.47,v,width+.04,.86,width+.04,zinc);
  }
  function sign(u,y,v,w,h,title,angle=0) {
    const [x,z]=world(site,u,v);
    face(x,base+y,z,site.yaw+angle,w,h,title);
  }
  function ribbon(u,y,v,w,h,count) {
    part(u,y,v,w,h,.12,black);
    for (let i=0;i<count;i++)
      part(u+w*((i+.5)/count-.5),y,v+.07,w/count-.105,h-.16,.055,i%3===0 ? 0x686868 : 0x505050);
  }
  function blade(u,y,v,w,h,title='ENEOS') {
    part(u,y,v,.32,h,w,0x565656);
    for (const f of [-1,1]) sign(u+f*.16,y,v,w,h,title,f*Math.PI/2);
  }
  if (site.name==='大黒4丁目') {
    // White two-storey service station under a deep yellow canopy, after the
    // supplied photo. No lettering and no pole sign.
    // The road side faces north, so its yellow is lighter to stay bright in shade.
    const yellow=0xf4b01a, shaded=0xffc02c, navy=0x2a3f78, dark=0x23272c, stair=0x4b2a28;
    const {span,depth}=site, top=6.7, front=depth/2, back=-3.2, width=15;
    // Canopy: grey deck, white soffit, yellow fascia with a navy top line.
    part(0,top+.5,0,span-.1,1.12,depth-.1,ROOF);
    part(0,top-.08,0,span-.3,.1,depth-.3,white);
    for (const f of [-1,1]) {
      part(0,top+.44,f*front,span+.1,1,.12,f>0?shaded:yellow);
      part(0,top+1.03,f*front,span+.16,.18,.16,navy);
      part(f*span/2,top+.44,0,.12,1,depth+.1,yellow);
      part(f*span/2,top+1.03,0,.16,.18,depth+.16,navy);
    }
    for (const u of [-5,0,5]) for (const v of [-.6,3.4]) part(u,top-.15,v,1.1,.09,.46,0xdfe3e4);
    // Twin columns in front of the fascia, tied by a short beam.
    for (const u of [5.05,6.15]) {
      const foot=height(...world(site,u,front+.55))-base-.15;
      part(u,(8.35+foot)/2,front+.55,.6,8.35-foot,.6,white,true);
    }
    part(4.75,top+.62,front+.5,4.1,.42,.42,white);
    // Building with a yellow belt between the floors.
    const wall=0xe9eaea, y0=back+.02;
    part(0,2.98,back-3.6,width,6.93,7.2,wall,true);
    part(0,6.5,back-3.6,width+.2,.18,7.4,ROOF);
    for (const [u,w] of [[-4.7,5.6],[4,7]]) {
      part(u,3.42,y0+.06,w,.6,.16,shaded);
      part(u,3.78,y0+.07,w,.13,.18,navy);
    }
    for (const f of [-1,1]) {
      part(f*(width/2+.05),3.42,back-3.6,.14,.6,7.24,yellow);
      part(f*(width/2+.06),3.78,back-3.6,.16,.13,7.26,navy);
      part(f*(width/2+.04),5,back-3.2,.1,1.4,2.4,dark);
    }
    ribbon(-4.7,1.55,y0+.05,4.8,2.75,5);
    ribbon(-4.5,5.05,y0+.05,2.9,1.55,2);
    ribbon(4.3,5.05,y0+.05,4.9,1.55,3);
    part(4.6,1.5,y0+.03,4.1,3,.1,dark);
    part(-1.15,4.75,y0+.03,1.2,2.3,.1,dark);
    // Outside stair down to the right, over a white side wall.
    for (let i=0;i<16;i++) {
      const u=-.95+i*.19, y=3.42-i*.2;
      part(u,y/2-.1,y0+.72,.2,Math.max(.1,y),1.2,wall,true);
      part(u,y+.5,y0+1.3,.21,.95,.07,stair);
      part(u,y+.02,y0+.72,.21,.08,1.22,stair);
    }
    return;
  }
  if (site.name==='給油所') {
    // 赤い線の敷地いっぱいの給油所(利用者の指示)。店名なし・看板なし。白い帯の真ん中に、黄色から赤へ変わる線
    const top=5.3, u=1.5, span=26, near=14, far=-2.2, mid=(near+far)/2, deep=near-far, wall=0xe9eaea;
    const line=(at,y,v,w,h,turn=0)=>sign(at,y,v,w,h,turn%2?'赤黄の線':'黄赤の線',turn*Math.PI/2);
    part(u,top+.5,mid,span,1,deep,ROOF);
    part(u,top-.06,mid,span-.16,.13,deep-.16,white);
    line(u,top+.5,near,span,.34);
    line(u,top+.5,far,span,.34,2);
    for (const f of [-1,1]) line(u+f*span/2,top+.5,mid,deep,.34,f);
    for (const pu of [-7.5,0,7.5]) {
      const foot=height(...world(site,u+pu,6))-base;
      for (const v of [2.4,9.6]) column(u+pu,v,top,.5);
      part(u+pu,foot+.04,6,1.5,.34,8.6,zinc,true);
      for (const v of [4.4,7.6]) {
        part(u+pu,foot+1.18,v,.9,2,1.42,white);
        part(u+pu,foot+1.58,v,.94,.72,1.46,black);
        for (const f of [-1,1]) {
          part(u+pu+f*.49,foot+1.6,v,.06,.38,.76,zinc);
          part(u+pu+f*.5,foot+.94,v+.53,.09,1.38,.13,black);
        }
      }
      for (const f of [-1,1]) for (const v of [2.5,9.5]) part(u+pu+f*2,top-.16,v,1.1,.09,.46,white);
    }
    // 店舗: 白い平屋。ガラスの事務所と、右に整備用のシャッター 2 つ
    const w=26, back=-9.2, front=-2.8, h=4.4, y0=front+.03;
    part(u,h/2-.3,(back+front)/2,w,h+.6,front-back,wall,true);
    part(u,h+.09,(back+front)/2,w+.2,.18,front-back+.2,ROOF);
    line(u,3.78,front+.03,w,.3);
    for (const f of [-1,1]) line(u+f*(w/2+.02),3.78,(back+front)/2,front-back,.3,f);
    ribbon(u-7.6,1.6,y0+.03,8.6,2.7,6);
    ribbon(u-1.7,1.45,y0+.03,2.1,2.9,2);
    for (const c of [3.6,9]) {
      part(u+c,1.6,y0+.02,4.5,3.2,.1,0xb9bdbd);
      for (let i=1;i<8;i++) part(u+c,i*.4,y0+.08,4.4,.04,.04,0x8f9494);
    }
    return;
  }
  if (site.brand) {
    const {span,depth,posts,brand}=site;
    const wide=brand==='モダ';
    // Self-service station: plain yellow canopy, no pole sign.
    const self=brand==='ホクレン';
    const top=5.3, front=depth/2;
    part(0,top+.42,0,span,.84,depth,self?0xffd31c:brand==='ENEOS'?eneos:ROOF);
    part(0,top-.06,0,span-.16,.13,depth-.16,white);
    if (self) {
      // Blue corner panels, seen from the road and from both approaches.
      const w=3.6;
      sign(span/2-w/2,top+.42,front+.03,w,.84,'セルフ');
      for (const f of [-1,1]) sign(f*(span/2+.03),top+.42,front-w/2,w,.84,'セルフ',f*Math.PI/2);
    } else {
      part(0,top+.26,front,span,.17,.05,brand==='ENEOS'?orange:0x777777);
      sign(-span*.23,top+.43,front+.04,Math.min(5,span*.45),.8,brand);
      for (const f of [-1,1]) {
        part(f*span/2,top+.26,0,.05,.17,depth,brand==='ENEOS'?orange:0x777777);
        sign(f*(span/2+.04),top+.43,0,4,.78,brand,f*Math.PI/2);
      }
    }
    for (const u of posts) {
      const foot=height(...world(site,u,0))-base;
      column(u,2,top,.56);
      if (depth>14) column(u,-6,top,.56);
      part(u,foot+.04,0,1.52,.34,5.45,zinc,true);
      part(u,foot+1.18,-.5,1,2,1.42,white);
      part(u,foot+1.58,-.5,1.04,.72,1.46,black);
      for (const f of [-1,1]) {
        part(u+f*.54,foot+1.6,-.5,.06,.38,.76,zinc);
        part(u+f*.55,foot+.94,.03,.09,1.38,.13,black);
        part(u+f*2,top-.16,1,1.1,.09,.46,white);
      }
    }
    if (wide) {
      // モダ carries its sign on the canopy roof, along the drawn rectangle.
      const x=-1848.1,z=1616.9,yaw=.49,roofTop=base+top+.84;
      for (const f of [-3.4,3.4])
        box(x+f*Math.cos(yaw),roofTop+1.6,z-f*Math.sin(yaw),.5,3.6,.5,0xeceeee,false,yaw);
      for (const [name,y,high] of [['モダ屋上',5.3,4.4],['車検・クルマ買取',1.95,1.9]]) {
        box(x,roofTop+y,z,10.4,high,.8,0x9a4540,false,yaw);
        for (const f of [-1,1])
          face(x+f*.42*Math.sin(yaw),roofTop+y,z+f*.42*Math.cos(yaw),yaw+(f<0?Math.PI:0),10.3,high-.05,name);
      }
    } else if (!self) {
      const pole=site.left+1.6, v=site.curb-3.5;
      // The post is thicker than the board, so it stops at the lower edge.
      column(pole,v,7.1,.42);
      blade(pole,8.2,v,3.6,2.3,brand);
    }
    // Existing back buildings border these three canopy footprints.
    const frontage = {
      '北海道エネルギー':[-7.8,-15.35,15],
      '出光':[1,-5,13],
    }[site.name];
    if (frontage) {
      const [u,v,w]=frontage;
      part(u,1.8,v,w,4.4,.95,0xdadada,true);
      ribbon(u-w*.21,1.62,v+.52,w*.5,2.55,5);
      ribbon(u+w*.18,1.4,v+.52,2.25,2.86,2);
      sign(u,3.43,v+.49,4.2,.8,brand);
      return;
    }
    const width=wide?32:span+1, h=4.2;
    const back=-front-.7;
    part(0,h/2-.24,back-3.6,width,h+.48,7.2,0xdadada,true);
    part(0,h+.09,back-3.6,width+.2,.18,7.4,ROOF);
    part(0,3.3,back,width,.38,.25,brand==='ENEOS'?eneos:0x858585);
    ribbon(-width*.28,1.55,back+.09,width*.38,2.68,5);
    ribbon(.15,1.38,back+.09,2,2.84,2);
    ribbon(width*.29,1.56,back+.09,width*.29,3,2);
    sign(-width*.27,3.34,back+.16,4,.72,brand);
    return;
  }
  if (site.name==='大黒') {
    // The plot opens onto Route 40 and a side street on the right.
    part(-3,5.29,2.4,15.1,.38,23,white);
    part(-3,5.94,2.4,15.2,.93,23.1,ROOF);
    part(-3,6.01,13.98,15.2,.2,.07,0x787878);
    part(4.64,6,2.4,.07,.2,23,0x787878);
    sign(-3,5.97,14.03,7,.9,'apollostation');
    sign(4.69,5.97,2.4,7,.9,'apollostation',Math.PI/2);
    column(4,12.7,7.55,.36);
    blade(4,9.1,12.7,3.6,3.2,'apollo');
    for (const u of [-8.7,2.65]) {
      for (const v of [-5.8,10]) column(u,v,5.13,.66);
      for (const v of [-3,6.8]) {
        const y=height(...world(site,u,v))-base;
        part(u,y+.05,v,1.54,.29,4.8,zinc,true);
        part(u,y+1.23,v,1.1,2.11,1.35,white);
        part(u,y+1.6,v,1.12,.76,1.38,black);
        for(const f of [-1,1]) {
          part(u+f*.58,y+1.63,v,.064,.43,.75,zinc);
          part(u+f*.59,y+.97,v+.49,.085,1.29,.1,black);
        }
      }
    }
    for (const v of [-5,2,9]) for (const u of [-6,0]) part(u,5.05,v,1.1,.12,.5,white);
    // Office and a recessed wash entrance at the back.
    part(-4,1.92,-13,14.5,5.05,6.9,0xdedede,true);
    part(-4,4.54,-13,14.7,.22,7.1,ROOF);
    ribbon(-6.8,1.76,-9.51,7.8,1.42,3);
    ribbon(.6,1.33,-9.51,3.2,2.83,2);
    sign(-6.8,3.56,-9.52,8.2,1.32,'ドライブスルー洗車');
    sign(.6,3.41,-9.51,3.8,.65,'apollostation');
    for (const u of [4.25,10.5]) part(u,1.98,-13,.65,5.21,6.9,white,true);
    part(7.38,4.15,-13,6.2,.88,6.9,0x939393);
    part(7.38,4.68,-13,7.1,.19,7.1,ROOF);
    part(7.38,1.7,-15.9,5.7,4.2,.47,black,true);
    for(const u of [5.35,9.45]) part(u,1.65,-12.3,.94,3.6,1.1,0x666666,true);
    return;
  }
  if (site.name==='稚内中央SS') {
    // Central SS: the occupied second floor itself shelters the forecourt.
    part(0,7.28,0,28.8,4.85,17.6,0xbcbcbc);
    part(0,9.78,0,29,.18,17.8,ROOF);
    part(0,4.79,0,28.8,.14,17.6,0x888888);
    part(21,4.88,0,13.2,11.2,17.6,0xe9e9e9,true);
    part(21,10.57,0,13.3,.2,17.7,ROOF);
    ribbon(21,7.7,8.83,11.8,3.85,6);
    ribbon(-9.5,7.94,8.83,9.3,1.8,5);
    ribbon(5.1,7.94,8.83,16.8,1.8,10);
    part(-3.75,7.3,8.93,.41,4.8,.22,0x444444);
    sign(-10,6.14,8.82,8.6,1.46,'オイル＆タイヤショップ');
    // Stand the blade clear of the pilaster on two short brackets.
    for(const y of [8.52,9.48])part(-3.75,y,9.25,.13,.11,.56,0x555555);
    blade(-3.75,9,10.28,1.55,1.52);
    for (const y of [10.06,10.35]) part(0,y,8.48,28.3,.05,.06,zinc);
    for (let u=-14;u<=14;u+=2) part(u,10.1,8.48,.048,.6,.05,zinc);
    for (const u of [-13.7,-3.45,5.95,14]) column(u,8.32,4.8,.72);
    part(0,2,-6.25,28.8,5.6,5.1,0xdadada,true);
    ribbon(-8,1.65,-3.65,10,3.05,6);
    for (const u of [1.25,9.2]) {
      part(u,1.6,-3.6,5.7,4.08,.16,0x353535);
      for(let j=0;j<4;j++) part(u,3.5-j*.22,-3.47,5.7,.2,.14,zinc);
      part(u,3.96,-3.57,5.95,.44,.2,0x616161);
    }
    part(13.92,1.76,2,.48,4.25,11.5,0xdcdcdc,true);
    sign(13.67,1.45,2,5.5,1.2,'ENEOS',-Math.PI/2);
    // Overhead dispensers keep the drive-through area clear.
    for (const u of [-11.2,-6.1,-.1,4.1]) {
      part(u,4.32,4.1,1.8,.77,1.06,white);
      part(u,4.4,4.64,1.8,.3,.04,0x616161);
      for(const offset of [-.49,.49]) part(u+offset,3.66,4.1,.055,.63,.055,black);
    }
  } else {
    // Sun Green SS: freestanding canopy and a service room at the rear.
    part(0,5.23,0,31.9,.38,18.7,white);
    part(0,5.78,0,32,.76,18.8,eneos);
    part(0,6.19,0,32.1,.1,18.9,ROOF);
    sign(-8,5.78,9.41,4.1,.74,'ENEOS');
    sign(5,5.78,9.41,4.1,.74,'ENEOS');
    sign(-16,5.78,0,4.1,.74,'ENEOS',-Math.PI/2);
    part(7.9,2.08,-6.4,15.9,5.92,6.1,0xdedede,true);
    ribbon(7.85,1.63,-3.3,14.7,2.86,8);
    sign(8,3.65,-3.3,6,.79,'サン・グリーンSS');
    part(-8,2,-8.65,16,5.8,.56,0xdadada,true);
    part(-8,3.2,-8.32,16,.38,.18,eneos);
    for (const u of [-11,-3,5,13]) {
      column(u,1.1,5.2,.55);
      const y=height(...world(site,u,2.6))-base;
      part(u,y+.04,2.6,1.3,.32,6,0x969696,true);
      part(u,y+1.18,4.28,.91,2,1.17,white);
      part(u,y+1.5,4.28,.93,.72,1.2,black);
      part(u,y+1.5,4.9,.61,.33,.06,zinc);
      for(const f of [-1,1]) part(u+f*.51,y+1,4.28,.07,1.34,.12,black);
    }
    column(-15.6,11.9,7.64,.36);
    blade(-15.6,9.1,11.9,3.1,3.02);
    part(-15.7,.85,4.2,.27,2.5,9.8,0x949494,true);
    sign(-15.86,1.18,5.75,4.5,1.3,'ENEOS',-Math.PI/2);
  }
  for (const u of [-10,-4,2,8]) for (const v of [-1,6])
    part(u,site.name==='稚内中央SS'?4.69:5,v,1.15,.085,.36,white);
}

// 西條稚内店. Local +Z faces Route 40, +X faces the parking entrance.
const saijo = {x:-2959.9,z:263.9,yaw:-.294};
function buildSaijo(height,box,face,group) {
  const base=height(saijo.x,saijo.z);
  const part=(u,y,v,w,h,d,color,solid=false,a=0)=>{
    const [x,z]=world(saijo,u,v);
    box(x,base+y,z,w,h,d,color,solid,saijo.yaw+a);
  };
  const panel=(u,y,v,w,h,title,a=0)=>{
    const [x,z]=world(saijo,u,v);
    face(x,base+y,z,saijo.yaw+a,w,h,title);
  };
  // The back wall steps out at the western end.
  const wall=0xe1cdac, upper=0xf1e8d7, glass=0x536670;
  for (const [u,v,w,d] of [[0,1.5,99,67], [0,37.4,89,4.8],[-35.3,-35.8,28.4,7.6]]) {
    part(u,4.9,v,w,12.2,d,wall,true);
    part(u,13.8,v,w,5.6,d,upper);
    part(u,16.72,v,w,.24,d,ROOF);
  }
  for (const f of [-1,1]) {
    const a=f*Math.PI/2;
    const [cx,cz]=world(saijo,f*44.5,35);
    const cap=new T.Mesh(new T.CylinderGeometry(4.91,4.91,.23,28),new T.MeshLambertMaterial({color:ROOF}));
    cap.position.set(cx+2300,base+16.715,cz-450);
    group.add(cap);
    for (let i=0;i<6;i++) panel(f*49.51,13.43,-25+i*10.6,9.5,4.35,'arch',a);
    for (let i=0;i<11;i++) part(f*49.53,7.6,-27+i*3.36,.15,2.3,1.65,glass);
    for (let i=0;i<7;i++) {
      const t=f*(i+.5)*Math.PI/14;
      const u=f*44.5+4.85*Math.sin(t),v=35+4.85*Math.cos(t);
      part(u,4.8,v,1.15,11.9,.38,glass,true,t);
      part(u,13.69,v,1.16,5.88,.38,upper,false,t);
      part(u,16.73,v,1.16,.25,.38,ROOF,false,t);
      part(u,4.8,v,.09,11.9,.44,zinc,false,t);
      for (const y of [5.3,10.9]) part(u,y,v,1.17,.28,.5,upper,false,t);
    }
    part(f*49.52,5,29,.15,11.7,12,glass);
    for(let i=0;i<7;i++) part(f*49.65,5,23+i*1.95,.16,11.7,.12,zinc);
    part(f*49.61,5.3,29,.28,.28,12,upper);
    part(f*49.56,16.98,1,.15,.38,66,ROOF);
  }
  for(let i=0;i<8;i++) panel(-38.5+i*11,13.43,39.81,9.7,4.35,'arch');
  for(let i=0;i<36;i++) {
    const u=(i-17.5)*2.46;
    part(u,2.34,39.85,2.34,5.48,.14,glass);
    if(Math.abs(u)>33) part(u,8.04,39.85,2.34,5.43,.14,glass);
    else if(i%3===0) part(u,7.9,39.85,1.68,2.15,.14,glass);
  }
  part(0,5.24,39.94,89,.3,.38,upper);
  for(const u of [-36,36]){
    part(u,4.45,40.47,11,.44,1.62,ROOF);
    panel(u,3.68,40,6,1,'SAIJO');
    part(u,1.98,40,4,3.28,.15,black);
    for(const f of [-1,1]) part(u+f,2,40.1,1.89,3.12,.1,0x818181);
  }
  part(0,17,39.67,89,.4,.24,ROOF);
  part(-32,18.37,2,21,3.05,30,upper);
  part(-32,20,2,21.2,.24,30.2,ROOF);
  part(38,22.15,32,12,10.62,12,upper);
  part(38,27.58,32,12.2,.24,12.2,ROOF);
  for(let i=0;i<4;i++){
    const a=i*Math.PI/2;
    panel(38+6*Math.sin(a),22.95,32+6*Math.cos(a),11,8.6,i%2?'SAIJO side':'SAIJO tower',a);
  }
  for(const f of [-1,1]) part(53.5+f*1.28,5,37-f*.78,.23,11.8,.23,zinc,true);
  part(53.5,7.5,37,3.7,7,.42,upper,false,.55);
  panel(53.62,7.5,37.19,3.6,6.8,'SAIJO parking',.55);
}

// Local +Z faces Route 40. The town extract still labels the hall Plus Eagle.
// Local +Z points towards the shop entrance. Dimensions and pole locations are estimates.
// Station branch uses an existing wall. Shiomi is already part of the Route 40 strip.
const convenience = [
  ['稚内駅前',-4181,-1873.12,.007,15,0,0],
  ['稚内中央',-4132.5,-1617.9,3.092,10.3,18.7,18],
  ['稚内1条通',-4271.2,-1100.7,-.08,22.8,10.8,22],
  ['なかがわ稚内',-4443.7,-570.1,.461,10.8,18.7,24],
  ['宝来',-4793,-3147.5,1.962,18,10.5,23],
  ['みなと',-3885,-113,1.65,17,10,13],
  ['南稚内',-3449.8,-66.1,-.68,16,13,21],
  ['大黒',-3242.7,158.4,-.442,11.1,33.2,32],
  ['ふるにし',-3671.1,723.8,.75,22.9,10.3,36],
  ['みどり',-4221.3,1402.8,-2.322,14.2,13.1,19],
  ['えびす',-5885.2,-4512.7,2.28,23.4,31.6,30],
  ['こまどり',-3429.5,1534,-2.442,17.5,9.2,17],
  ['きごし',-1876.2,1480.2,1.572,22.2,12.4,29],
  ['かたやま',-942.6,567.8,-2.991,19.4,23.1,19],
  ['若葉台',-1299.1,1539.5,-3.141,16.8,10.6,27],
  ['稚内副港通',-4169,-756,1.59,17,10,20,'LAWSON'],
  ['稚内栄五丁目',-2195,1472,-.023,20,11,38,'LAWSON'],
  ['稚内宝来五丁目',-4919,-3531,-1.031,20,11,35,'LAWSON'],
  ['稚内声問',2069.8,-437.3,-.458,18,10,35,'LAWSON'],
  ['稚内はまなす',-1442.4,517.3,.008,22,11,23,'LAWSON'],
  ['稚内こまどり五丁目',-3790.8,1859.6,-2.424,20,11,27,'LAWSON'],
  ['稚内萩見五丁目',-1794.8,1466.4,-1.56,20,11,35,'LAWSON'],
].map(([branch,x,z,yaw,w,d,edge,name='Seicomart'])=>({branch,x,z,yaw,w,d,edge,name,h:4.65}));
// Keep restaurant names on the entrance fascia. The low eaves, long glazing
// and vestibule carry the silhouette when seen from the road.
const dining=[
  ['Victoria',-2815.3,385.2,2.88,20.7,18,14],
  ['花いちもんめ',-1755.7,581.2,-Math.PI/2,27.1,15,35],
  ['白蓮',-1871.3,579.8,1.571,20.9,11.2,16],
  ['キッチンマルシェ',-3012.8,405.8,-.279,23.1,24.3,21],
  ['三千里',-1874.2,917.2,1.572,10.5,15.5,21],
  ['モスバーガー',-2408.1,1544.8,3.151,15.2,20.1,30],
  ['ハビイ',1733.4,-593.6,.119,6.2,16.4,19],
].map(([name,x,z,yaw,w,d,edge],i)=>({name,x,z,yaw,w,d,edge,h:i%2?4.35:4.85,dining:true}));
export const roadsideLandmarks = [
  ...dining,
  {name:'DAIHATSU',x:-1810.5,z:514.2,yaw:0,w:17.1,d:39.9,edge:29.7},
  ...convenience,
  {name:'MARUHAN',x:-110.4,z:431.2,yaw:-2.845,w:33.5,d:43.5,h:10,edge:46},
  {name:'MARUHAN',x:-3495,z:42.6,yaw:-.429,w:43.5,d:54.5,h:10,edge:39},
  {name:'稚内警察署',x:-3667.5,z:-68.2,yaw:-.56,w:42.8,d:24.5,h:9.6,edge:49},
  {name:'はるやま',x:-3619.2,z:-5.5,yaw:-.58,w:20.7,d:40.3,h:6.2,edge:22},
  {name:'伊藤商会',x:-3366.6,z:127.5,yaw:-.36,w:13.1,d:20.6,h:3.5,edge:11.7},
  {name:'白い3階建て',x:-3375.9,z:112.2,yaw:-.40,w:14.3,d:37.2,h:10.3,edge:22},
  {name:'マツダ',x:-2784.6,z:336,yaw:-.281,w:23.3,d:47.4,h:8,edge:24},
  {name:'すき家',x:-3321.1,z:192.7,yaw:2.70,w:14.8,d:9.8,h:4.5,edge:13},
  {name:'ツルハドラッグ',x:-3569.1,z:128.7,yaw:2.74,w:40.5,d:31.2,h:6.5,edge:50},
];
// Town buildings drawn by hand on their surveyed footprint. buildTown keeps
// their yard and collision and leaves out the generic walls.
export const drawnHouses=new Set(['-17920,14342','-18123,10960','-27425,3539','-21175,4385','-18433,16843']);

// 三菱自動車: beige two-storey showroom towards Route 40, white workshop wing
// behind it, and the large roof sign on the drawn rectangle.
function buildDealer(height,box,face){
  const site={x:-2742.5,z:353.9,yaw:-.2793},w=8.7,side=w/2,front=14,split=-3;
  const base=Math.min(height(...world(site,-side,front)),height(...world(site,side,front)),height(site.x,site.z));
  const beige=0xe3d3c5,wall=0xeeeeea,seam=0xcdbcae,navy=0x2b3038,red=0xb8343a,glass=0x4c5f68,pale=0x6f848c;
  function part(u,y,v,width,high,depth,color){
    const [px,pz]=world(site,u,v);
    box(px,base+y,pz,width,high,depth,color,false,site.yaw);
  }
  // Windows on the front (f=0) or on an end wall (f=-1 west, 1 east).
  function panes(f,c,y,wide,high,n,frame=0xe9ebea){
    for(let i=-1;i<n;i++){
      const k=c+wide*((i+.5)/n-.5),l=i<0?wide:wide/n-.12,t=i<0?.08:.13,q=i<0?high:high-.14;
      const tint=i<0?frame:i%3===1?pale:glass;
      if(f)part(f*(side+t/2),y,i<0?c:k,t,q,l,tint);
      else part(i<0?c:k,y,front+t/2,l,q,t,tint);
    }
  }
  const top=7.7,low=6.3,mid=(front+split)/2,long=front-split;
  part(0,top/2-.7,mid,w,top+1.4,long,beige);
  part(0,top+.08,mid,w+.16,.2,long+.16,ROOF);
  part(0,top+.02,mid,w+.2,.12,long+.2,red);
  const rear=(split-front)/2,deep=split+front;
  part(0,low/2-.7,rear,w-.1,low+1.4,deep,wall);
  part(0,low+.08,rear,w+.1,.2,deep+.1,ROOF);
  part(0,low+.02,rear,w+.14,.1,deep+.14,red);
  // Tile seams and the narrow dark belt on the showroom's upper storey.
  for(const y of [4.9,7]){
    part(0,y,front+.02,w,.05,.05,seam);
    for(const f of [-1,1])part(f*(side+.02),y,mid,.05,.05,long,seam);
  }
  part(0,5.95,front+.03,w+.06,.24,.07,0x5d6468);
  for(const f of [-1,1])part(f*(side+.03),5.95,mid,.07,.24,long+.06,0x5d6468);
  for(let i=1;i<5;i++)part(-side+i*w/5,5.7,front+.02,.04,3.8,.05,seam);
  for(const f of [-1,1])for(let i=1;i<9;i++)part(f*(side+.02),5.7,split+i*long/9,.05,3.8,.04,seam);
  // Ground floor: glass all round the showroom under a dark fascia.
  part(0,3.42,front+.05,w+.2,.62,.12,navy);
  panes(0,0,1.75,w-.5,2.7,4);
  part(-side-.05,3.42,front-5.4,.12,.62,10.9,navy);
  panes(-1,front-5.4,1.75,10.3,2.7,5);
  panes(-1,split+2.9,1.6,4,2.9,3);
  part(-side-.55,3.25,split+2.9,1.2,.16,4.4,wall);
  panes(1,front-5.4,1.75,10.3,2.7,5);
  // Workshop wing: a band of windows upstairs, windows and one bay below.
  for(const f of [-1,1])for(const v of [-5,-8.2,-11.4])panes(f,v,4.75,2.7,1.35,2);
  panes(-1,-5,1.7,2.8,2.1,2);
  panes(1,-8.2,1.7,8.6,1.6,5);
  part(-side-.03,1.5,-10,.08,3,5,0x3a3f44);
  part(-side-1.1,3.32,-9.8,2.3,.28,6,wall);
  part(-side-2.22,3.32,-9.8,.08,.1,6.04,red);
  // Roof sign: the drawn rectangle is 9.4 m by 3.3 m, long side facing the
  // two directions of the highway.
  const [su,sv]=[-1.4,2.4],sy=11.9;
  part(su,(top+sy)/2-.8,sv,.85,sy-top,.85,0xe6e8e8);
  part(su,sy,sv,3.2,4.9,9.4,0xf0f1f0);
  part(su,sy-2.5,sv,3.24,.12,9.44,red);
  for(const f of [-1,1]){
    const [px,pz]=world(site,su+f*1.61,sv);
    face(px,base+sy,pz,site.yaw+f*Math.PI/2,9.4,4.9,'三菱自動車');
  }
}

// SUBARU: glazed showroom with a white and blue fascia under a blue gable.
// The ridge is the drawn line, crossing the building parallel to Route 40.
function buildSubaru(height,box,face,group){
  const site={x:-2117.5,z:438.5,yaw:-.0316},w=23.6,side=w/2,front=24.35,ridge=-2.9;
  const eave=4.35,rise=9;
  const base=Math.min(...[-side,0,side].map(u=>height(...world(site,u,front))),height(site.x,site.z));
  const roofBlue=0x3f7db4,seam=0x33689a,band=0x24479a,silver=0xd9dddd,wall=0xe4e6e4,glass=0x4c5f68,pale=0x71868e;
  function part(u,y,v,width,high,depth,color,solid=false,at=base){
    const [px,pz]=world(site,u,v);
    box(px,at+y,pz,width,high,depth,color,solid,site.yaw);
  }
  part(0,eave/2-.8,0,w,eave+1.5,front*2,wall);
  // Fascia: silver between two blue lines, standing out over the glass.
  const deep=front*2+.8;
  part(0,3.75,.4,w+1.6,1.1,deep,silver);
  for(const [y,high] of [[3.28,.2],[4.22,.2]])part(0,y,.4,w+1.7,high,deep+.1,band);
  part(0,4.34,.4,w+1.62,.06,deep+.02,ROOF);
  // Showroom glass across the road side, returning along both ends.
  part(0,.12,front+.16,w+.3,.5,.4,0xb2b4b1);
  for(let i=0;i<12;i++){
    const u=-side+(i+.5)*w/12;
    part(u,1.78,front+.06,w/12-.1,2.75,.14,i%3===1?pale:glass);
  }
  for(const f of [-1,1])for(let i=0;i<6;i++)
    part(f*(side+.06),1.78,front-1-i*2,.14,2.75,1.9,i%3===1?pale:glass);
  for(const f of [-1,1])for(const v of [4,-3,-10,-17])part(f*(side+.05),2,v,.12,1.4,3.2,glass);
  // Roof body with blue gable ends, plus the seams of the sheet metal.
  const shape=new T.Shape([[-front,0],[front,0],[-ridge,rise]].map(p=>new T.Vector2(...p)));
  const roof=new T.Mesh(new T.ExtrudeGeometry(shape,{depth:w,bevelEnabled:false}),new T.MeshLambertMaterial({color:roofBlue}));
  const [rx,rz]=world(site,-side,0);
  roof.position.set(rx+2300,base+eave,rz-450);
  roof.rotation.y=site.yaw+Math.PI/2;
  group.add(roof);
  for(const f of [-1,1]){
    const run=f>0?front-ridge:front+ridge,a=Math.atan2(rise,run),n=Math.round(run/2);
    for(let i=0;i<=n;i++){
      const [px,pz]=world(site,0,ridge+f*run*i/n);
      box(px,base+eave+rise*(1-i/n)+.03,pz,w+.12,.07,.1,i?seam:roofBlue,false,site.yaw,f*a);
    }
  }
  // Pointed dormers above the road, and matching windows in the gable ends.
  const pointed=(half,low,high,top)=>new T.Shape([[-half,low],[half,low],[half,high],[0,top],[-half,high]].map(p=>new T.Vector2(...p)));
  const solid=(outline,depth)=>new T.ExtrudeGeometry(outline,{depth,bevelEnabled:false});
  const spots=[-8.4,-2.8,2.8,8.4].map(u=>[u,5.05,21.4,0]);
  for(const f of [-1,1])for(const v of [-9.4,3.6])spots.push([f*side,5.3,v,f*Math.PI/2]);
  const dummy=new T.Object3D();
  for(const [geo,color,back,list] of [
    [solid(pointed(1.2,-.5,1.75,2.95),8.6),roofBlue,8.6,spots.slice(0,4)],
    [solid(pointed(1.42,-.1,1.86,3.3),.2),0xeceeec,0,spots],
    [solid(pointed(.86,.35,1.7,2.55),.06),0x343c42,-.2,spots],
  ]){
    const batch=new T.InstancedMesh(geo,new T.MeshLambertMaterial({color}),list.length);
    list.forEach(([u,y,v,turn],i)=>{
      const [px,pz]=world(site,u,v),angle=site.yaw+turn;
      dummy.position.set(px+2300-back*Math.sin(angle),base+y,pz-450-back*Math.cos(angle));
      dummy.rotation.set(0,angle,0);
      dummy.updateMatrix();
      batch.setMatrixAt(i,dummy.matrix);
    });
    batch.computeBoundingSphere();
    group.add(batch);
  }
  // Pole sign on the drawn spot, facing both ways along the highway.
  const sx=-2085,sz=462,foot=height(sx,sz),yaw=site.yaw;
  box(sx,foot+5.4,sz,.75,11.3,.75,0xe9ebeb,true,yaw);
  box(sx,foot+9.6,sz,1.1,3.9,6,0x1f479c,false,yaw);
  box(sx,foot+6.85,sz,.95,1.15,5.2,0xf0f1f0,false,yaw);
  box(sx,foot+6.42,sz,.99,.12,5.24,0xb8343a,false,yaw);
  box(sx,foot+5.5,sz,.95,1,5.2,0x3d8ccb,false,yaw);
  for(const f of [-1,1])
    face(sx+f*.56*Math.cos(yaw),foot+9.6,sz-f*.56*Math.sin(yaw),yaw+f*Math.PI/2,6,3.9,'SUBARU');
}

// Shared 15 m sign: two square white posts carrying two thick
// boxes, blue over orange. Its width
// and heading follow the drawn quadrilateral.
function buildTwinSign(height,box,face){
  const site={x:-1808.2,z:1621.4,yaw:.2765},k=.8,w=8.16*k,thick=1.2*k/2,pole=1.1*k/3,geo=[13.05*k,3.9*k],auto=[8.2*k,3.6*k],post=2.6*k;   // 元の看板を高さも含めて全体 0.8 倍にしてから、板の厚さ 1/2、柱の太さ 1/3(利用者の指示)。geo・auto は板の中心の高さと縦
  const foot=Math.min(...[-post,post].map(u=>height(...world(site,u,0))));
  function part(u,y,wide,high,deep,color,solid=false){
    const [px,pz]=world(site,u,0);
    box(px,foot+y,pz,wide,high,deep,color,solid,site.yaw);
  }
  for(const u of [-post,post])part(u,7*k,pole,15*k,pole,0xeceeee,true);
  part(0,geo[0],w,geo[1],thick,0x00a2e8);
  part(0,auto[0],w,auto[1],thick,0xff7f27);
  for(const f of [-1,1]){
    const [x,z]=world(site,0,f*thick/2);
    const angle=site.yaw+(f<0?Math.PI:0);
    face(x,foot+geo[0],z,angle,w,geo[1],'GEO');
    face(x,foot+auto[0],z,angle,w,auto[1],'AUTOBACS');
  }
}

// 国道の東側の赤茶色の3階建て(利用者の写真)。四隅が90度の長方形で、両端に白い筋の塔。店名は入れない。
// u は道から見て右、v は道のほうへ。
function buildTwinTowerBlock(height,box,face,group){
  const plot=[[-1801.9,1412],[-1801.9,1456.4],[-1782,1456.4],[-1782,1412]];   // 赤い線。南はローソンの壁まで
  const site={x:-1801.9,z:1434.2,yaw:-Math.PI/2},half=22.2,inset=1.1;
  const base=Math.min(...plot.map(([x,z])=>height(x,z)),height(-1801.9,1434.2));
  const red=0x673a35,dark=0x2f3436,tile=0x8f857c,ivory=0xf1f0ec,frame=0xf4f5f4,beige=0xc9bca9,brown=0x5b302b;
  const glass=[0x8fa3ad,0x7d929d,0xa3b4bb],shade=0x3d484e;
  function part(u,y,v,w,h,d,color,solid=false,pitch=0){
    const [x,z]=world(site,u,v);
    box(x,base+y,z,w,h,d,color,solid,site.yaw,pitch);
  }
  // 本体: 長方形を立ち上げる。正面だけ塔より少し奥
  const top=11.2,outline=plot.map(([x,z])=>[Math.max(x,-1801.9+inset),z]);
  const body=new T.Mesh(new T.ExtrudeGeometry(new T.Shape(outline.map(([x,z])=>new T.Vector2(x+2300,450-z))),{depth:top+1,bevelEnabled:false}),
    [new T.MeshLambertMaterial({color:0x6a6d6e}),new T.MeshLambertMaterial({color:red})]);
  body.rotation.x=-Math.PI/2;
  body.position.y=base-1;
  group.add(body);
  const f=-inset;   // 正面の壁
  part(0,2,-10.4,44.2,6,18.6,red,true);   // 当たり判定(本体の内側)
  const window=(u,y,w,h,cols,rows)=>{
    part(u,y,f+.05,w,h,.12,frame);
    for(let i=0;i<cols;i++)for(let j=0;j<rows;j++){
      const hh=rows>1?(j?h*.3:h*.7):h, yy=rows>1?(j?y+h*.35:y-h*.15):y;
      part(u+w*((i+.5)/cols-.5),yy,f+.1,w/cols-.14,hh-.14,.08,glass[(i+j)%3]);
    }
  };
  for(const y of [6,9.2]){
    for(const u of [-7.3,-3,1.3,5.7])window(u,y,3.85,2.25,4,2);
    for(const u of [-15.3,-11.6,10.4,14.4])window(u,y+.05,2,1.3,2,1);
  }
  for(const u of [-13.5,-9.4,-5.15,-.85,3.5,7.9,12.4])part(u,7.75,f+.1,.13,6.5,.16,dark);
  // 軒の黒い帯と、その上の少し寝かせた瓦の帯
  part(0,10.95,f+.12,35,.95,.4,dark);
  part(0,12,f-.35,34.6,1.35,.16,tile,false,-.42);
  part(0,12.62,f-.75,34.8,.16,.4,dark);
  part(0,11.85,f-.85,34.4,1.4,.5,dark);
  // 1階: 左から茶色の帯・黒い看板・ベージュの帯(文字なし)
  part(-9.9,3.95,.1,14.4,1,1.9,brown);
  part(-9.9,4.52,.12,14.5,.16,1.96,ivory);
  part(2.5,4,.22,10.7,1.25,2.1,0x1d1f20);
  part(2.5,4.72,.22,10.8,.18,2.14,ivory);
  part(2.5,2.95,f+.25,10.4,.7,.3,0x1d1f20);
  for(const [y,v,h,title] of [[4,1.27,1.2,'食事の看板'],[2.95,f+.4,.66,'深夜の看板']]){
    const [x,z]=world(site,2.5,v);
    face(x,base+y,z,site.yaw,10.3,h,title);
  }
  part(12.4,3.95,.1,9.4,1,1.9,beige);
  part(12.4,4.52,.12,9.5,.16,1.96,ivory);
  const shop=(u,w,cols,y=1.35,h=2.5)=>{
    part(u,y,f+.05,w,h,.12,dark);
    for(let i=0;i<cols;i++)part(u+w*((i+.5)/cols-.5),y,f+.11,w/cols-.12,h-.16,.08,i%3===1?0x71868e:shade);
  };
  part(-13.1,1.7,f+.06,7,3.4,.14,ivory);   // 白いシャッター
  for(let i=1;i<9;i++)part(-13.1,i*.37,f+.14,6.9,.035,.04,0xc9cccb);
  part(-11.6,1.1,f+.16,1.05,2.1,.06,shade);
  part(-6.2,1.6,f+.04,6.2,3.3,.1,0x8b7b6c);
  shop(-6.2,5.7,5);
  part(2.5,1.4,f+.04,10.5,2.8,.1,0x8a6f58);
  shop(2.5,9.8,8);
  part(12.4,1.7,f+.04,9.2,3.4,.1,beige);
  shop(10,3,3,1.4,2.7);
  shop(14.4,4.6,3,1.5,2.7);
  // 両端の塔: 赤茶の壁の真ん中に白い筋。上は幅いっぱいに開く
  const high=14.2,wide=4.7,stripe=new T.MeshLambertMaterial({color:ivory});
  for(const side of [-1,1]){
    const u=side*(half-wide/2);
    part(u,high/2-.5,-3,wide,high+1,6,red,true);
    part(u,high+.05,-3,wide+.16,.14,6.16,dark);
    const shape=new T.Shape([[-.42,3.2],[.42,3.2],[.42,12.5],[wide/2,13.35],[wide/2,high],[-wide/2,high],[-wide/2,13.35],[-.42,12.5]].map(p=>new T.Vector2(...p)));
    const mesh=new T.Mesh(new T.ExtrudeGeometry(shape,{depth:.1,bevelEnabled:false}),stripe);
    const [x,z]=world(site,u,0);
    mesh.position.set(x+2300,base,z-450);
    mesh.rotation.y=site.yaw;
    group.add(mesh);
    for(const y of [5.8,9.1])part(u,y,.1,.62,1.9,.08,shade);
    // 階段室の入口: 前へ出た赤茶の箱と、黒い戸
    part(u,1.45,.35,wide+.5,3.9,.9,red,true);
    part(u,3.42,.35,wide+.6,.12,1,dark);
    part(u,1.2,.81,2.1,2.4,.06,0x23282b);
    for(const k of [-1,1])part(u+k*.5,1.25,.85,.86,2.1,.05,shade);
    // 外側の壁
    for(const y of [5.8,9.1])part(side*(half+.02),y,-3.6,.1,1.2,1.5,shade);
  }
  // 裏(東)の窓
  for(const y of [2,5.9,9.1])for(let i=0;i<9;i++){
    const u=-18.4+i*4.6,back=-19.94;
    part(u,y,back,1.7,1.2,.14,frame);
    part(u,y,back-.05,1.5,1,.1,glass[i%3]);
  }
}

// 国道と斜めの道の角の古い2階建て(利用者の写真)。焼き鳥屋とコインランドリー。店名は入れず、種類の言葉だけ。
// 正面は国道(西)側。u は道から見て右(南)、v は道のほうへ。北の面は斜めの道に向く。
function buildYakitori(height,box,face,group){
  const site={x:-1820.7,z:1096,yaw:-Math.PI/2};
  const base=Math.min(...[[-8,0],[9,0],[9,-16],[-8,-16]].map(p=>height(...world(site,...p))));
  const old=0xd3d6d2,clean=0xf0f1ee,green=0x7d9f8a,timber=0x4a3429,wood=0x5d4030,grey=0x7f888c,teal=0x4c6b74,roofRed=0x86282e,
    glass=0x5b6d78,frame=0xeef0ef,dark=0x26292b;
  function part(u,y,v,w,h,d,color,solid=false){
    const [x,z]=world(site,u,v);
    box(x,base+y,z,w,h,d,color,solid,site.yaw);
  }
  function sign(u,y,v,w,h,title,turn=0){
    const [x,z]=world(site,u,v);
    face(x,base+y,z,site.yaw+turn*Math.PI/2,w,h,title);
  }
  // 正面から見た形を奥へ押し出す
  function profile(points,front,back,color){
    const mesh=new T.Mesh(new T.ExtrudeGeometry(new T.Shape(points.map(p=>new T.Vector2(...p))),{depth:front-back,bevelEnabled:false}),
      new T.MeshLambertMaterial({color}));
    const [x,z]=world(site,0,back);
    mesh.position.set(x+2300,base,z-450);
    mesh.rotation.y=site.yaw;
    group.add(mesh);
  }
  // 右へ下がる屋根の本体と、赤い屋根
  profile([[-4.4,-1],[9.1,-1],[9.1,2.35],[6.3,4.95],[-4.4,7.6]],0,-16.6,old);
  profile([[-4.4,7.6],[6.3,4.95],[9.6,1.9],[9.72,2.05],[6.42,5.16],[-4.4,7.84]],.4,-16.9,roofRed);
  profile([[6.1,3],[9,2.35],[6.3,4.85],[6.1,4.9]],.05,-.1,0x737c82);   // 右上のトタン
  part(7.6,1.45,.03,2.9,2.9,.06,clean);
  // 左の、上が平らな高い部分: 緑の縁取り
  part(-6.2,3.85,-6.1,4,9.7,12.2,old,true);
  part(-6.2,8.74,-6.1,4.16,.12,12.36,0x8e3b3a);
  part(-6.2,8.1,.03,4.02,1.2,.1,green);
  part(-7.95,5.9,.03,.5,5.6,.1,green);
  // 2階の窓と青い看板
  for(const u of [-6.1,-2.2,.65]){
    part(u,4.75,.06,1.85,1.3,.12,frame);
    for(const k of [-1,1])part(u+k*.44,4.75,.11,.78,1.14,.08,glass);
  }
  part(-5.55,6.35,.2,4.15,1.95,.22,0xe9eef0);
  sign(-5.55,6.35,.32,4.05,1.85,'コインランドリー');
  // 1階: 白い壁に焦げ茶の木組みと腰板
  part(-2.9,1.95,.05,12,3.9,.12,clean);
  part(-2.9,.45,.12,11.8,.95,.1,wood);
  for(let i=0;i<30;i++)part(-8.6+i*.4,.45,.18,.03,.93,.03,timber);
  for(const u of [-.9,1,2.9])part(u,1.75,.13,.13,1.7,.08,timber);
  part(.9,2.6,.13,4,.13,.08,timber);
  part(-2.9,3.92,.12,12.1,.1,.2,timber);
  // 前へ出たひさし(白い板と木組み)と柱
  const out=1.35,left=-9,right=-1.7,mid=(left+right)/2,long=right-left;
  part(mid,3.28,out/2,long,1.12,out,clean);
  part(mid,3.93,out/2+.05,long+.4,.14,out+.4,timber);
  for(const y of [2.75,3.8])part(mid,y,out+.02,long+.06,.12,.08,timber);
  for(const u of [left,-3.3,right])part(u,3.28,out+.02,.13,1.12,.09,timber);
  for(const u of [-8.8,-6.4,-4.1,-1.85])part(u,1.35,out-.15,.24,2.75,.24,wood,true);
  part(-6.1,3.28,out+.06,4.7,.98,.1,0xc23a4e);
  sign(-6.1,3.28,out+.12,4.6,.92,'やきとり');
  part(mid,.06,out/2,long+.2,.16,out+.3,0x9a4f48);
  part(-5.15,1.12,.14,1.7,2.2,.12,0x3b2a22);
  for(const k of [-1,1])part(-5.15+k*.42,1.35,.21,.6,1.1,.05,0x8b7a64);
  part(-3,1.75,.14,.95,1,.1,timber);
  part(-3,1.75,.18,.72,.78,.08,dark);
  // 赤ちょうちん
  const lamp=new T.InstancedMesh(new T.SphereGeometry(.2,10,8),new T.MeshLambertMaterial({color:0xd3221f,emissive:0x5a0806}),5),dummy=new T.Object3D();
  for(let i=0;i<5;i++){
    const [x,z]=world(site,-8.1+i*.85,out-.05);
    dummy.position.set(x+2300,base+2.4,z-450);
    dummy.scale.set(1,1.15,1);
    dummy.updateMatrix();
    lamp.setMatrixAt(i,dummy.matrix);
    part(-8.1+i*.85,2.4+.24,out-.05,.16,.05,.16,dark);
  }
  lamp.computeBoundingSphere();
  group.add(lamp);
  // 煙突のダクト・シャッター・室外機とタンク
  part(2.4,4.2,.22,.46,3.4,.42,0x4d413b);
  part(3.7,1.3,.05,1.95,2.65,.14,0x8d8574);
  part(3.7,2.72,.12,2.05,.34,.3,0x6d6557);
  for(let i=1;i<10;i++)part(3.7,i*.26,.13,1.85,.03,.03,0x756e60);
  part(5.7,1.55,.35,1.25,.85,.6,0xe4e5e2);
  part(1.55,.7,.45,.42,1.4,.42,0xb9bfbe);
  part(.35,.75,.5,1,1.35,.45,0xdcdedb);
  // 北の面(斜めの道に向く): 緑の縁、上は灰色の板、窓2つ、青い羽目板、ガラスの玄関
  const n=-8.2;
  const north=(v,y,d,h,color,o=.04)=>part(n-o,y,v,.1,h,d,color);
  north(-6.1,8.35,12.2,.75,green); for(const v of [-11.9,-.3])north(v,4.4,.6,8.4,green);
  north(-6.1,7.25,11,1.45,0x8f9896); north(-9.2,6.1,3.2,.9,0xa7aeab); north(-2.4,6.35,3.2,.4,0xa3aaa7);
  for(const v of [-9.9,-5.75]){
    north(v,4.95,2,1.2,frame,.07);
    for(const k of [-1,1])north(v+k*.48,4.95,.86,1.02,glass,.11);
  }
  north(-10.1,3.7,4.6,1.4,clean,.09);
  north(-4.85,3.3,5.7,1.2,teal,.08);
  for(let i=1;i<6;i++)north(-4.85,2.7+i*.2,5.7,.025,0x3c565e,.12);
  part(n-.8,1.42,-10.2,1.5,2.9,4.7,0xe6e9e8,true);
  part(n-.85,2.95,-10.2,1.9,.12,4.9,0xcfd6d8);
  for(const v of [-12,-10.9,-9.6,-8.4])part(n-1.57,1.65,v,.06,1.7,v===-10.9||v===-9.6?1.15:.95,0x566870);
  north(-7.15,1.1,.85,2.1,0xe6e8e6,.09); north(-7.15,1.6,.6,.8,glass,.13);
  north(-1.35,1.3,1.6,2.6,clean,.06); north(-1.35,.45,1.7,.9,wood,.1);
  part(n-.45,.98,-3.4,.72,1.9,1.2,0xf2f4f4,true);   // 自動販売機
  part(n-.83,1.35,-3.4,.04,.75,1,0x37464f); part(n-.83,.6,-3.62,.04,.5,.5,0x2c62c4);
  part(n-.25,2.1,-1.2,.35,.62,.85,0xdedfdb);
  // 奥の低い棟
  part(-3.9,1.2,-14.4,8,3.4,4.3,0xa39c90,true);
  part(-4,3.02,-14.5,8.5,.22,4.9,0x6f6a63);
  part(n-.06,1.15,-14.2,.1,2.2,2.2,0x8d8574);
  // 南の面の窓
  for(const v of [-5,-11])part(9.13,1.45,v,.08,1.2,1.1,frame);
  for(const v of [-5,-11])part(9.17,1.45,v,.06,1,.9,glass);
  // 角の小屋(クリーム色の壁に灰色の腰板)と、柱の上の看板
  const hu=-11.2,hv=1.2;
  part(hu,1.95,hv,3.1,1.7,2.5,0xddd6c4,true);
  part(hu,.55,hv,3.14,1.15,2.54,0x6a6c6e);
  part(hu,2.84,hv,3.3,.12,2.7,0x34383b);
  part(hu+.9,1.25,hv+1.28,.95,2.1,.08,0x5a4636); part(hu+.9,1.75,hv+1.33,.7,.85,.05,0x9aa7ac);
  part(hu-.65,1.75,hv+1.27,.95,.95,.08,0x54402f); part(hu-.65,1.75,hv+1.32,.75,.75,.05,glass);
  part(-13.1,2.1,2.9,.16,4.4,.16,dark,true);
  part(-13.1,3.55,3.75,.26,1.5,1.5,dark);
  for(const k of [-1,1])sign(-13.1+k*.14,3.55,3.75,1.4,1.4,'焼鳥',k);
}

// Ramen shop on Route 40: one white storey whose top third is red. The front
// faces its car park to the north. The pole sign stands on the drawn corner,
// just clear of the side street.
export const ramenLot=[[-1870.5,1665],[-1830.3,1649.2],[-1828.6,1654.4],[-1825.3,1663.2],[-1823.4,1667.9],
  [-1827.7,1672.6],[-1830.4,1673.7],[-1826.9,1682.1],[-1857.1,1695.1],[-1861.9,1685.2]];
function buildRamen(height,box,face){
  const site={x:-1843,z:1682.9,yaw:.41-Math.PI},w=29.9,d=10.5,side=w/2,front=d/2,top=4.35;
  const cream=0xffebc0,red=0xe0323c,black=0x26292d,glass=0x4c5f68,pale=0x6f848c;
  const base=Math.min(...[-side,0,side].flatMap(u=>[-front,front].map(v=>height(...world(site,u,v)))));
  function part(u,y,v,wide,high,deep,color,solid=false){
    const [px,pz]=world(site,u,v);
    box(px,base+y,pz,wide,high,deep,color,solid,site.yaw);
  }
  part(0,top/2-.5,0,w,top+1,d,cream,true);
  part(0,top*5/6,0,w+.16,top/3,d+.16,red);
  part(0,top+.03,0,w-.5,.08,d-.5,ROOF);
  part(0,.1,0,w+.08,.5,d+.08,0x85898a);
  // Framed windows below the red band, on every side.
  const pane=(f,c,wide,n)=>{
    for(let i=-1;i<n;i++){
      const at=c+wide*((i+.5)/n-.5),l=i<0?wide+.16:wide/n-.12,t=i<0?.07:.12,h=(f===1?1.9:1.42)+(i<0?.18:0);
      const tint=i<0?black:i%3===1?pale:glass;
      if(Math.abs(f)===1)part(i<0?c:at,1.85,f*(front+t/2),l,h,t,tint);
      else part(f/2*(side+t/2),1.85,i<0?c:at,t,h,l,tint);
    }
  };
  pane(1,8,9.2,6);
  pane(1,-9,7.4,5);
  for(const f of [-2,2])pane(f,1.2,4.6,3);
  for(const c of [-9.5,-3,3.5,10])pane(-1,c,2.4,2);
  // Black entrance bay with a glazed door.
  part(-1.6,1.45,front+.5,4.6,2.9,1,black);
  part(-1.6,1.2,front+1.03,1.9,2.2,.08,pale);
  // White lettering on the red band, above the car park.
  const [bx,bz]=world(site,0,front+.08);
  face(bx,base+top*5/6,bz,site.yaw,20,1.406,'ラーメン山岡家');
  // Pole sign.
  const sign={x:-1831.8,z:1650.9,yaw:.41-Math.PI},foot=height(sign.x,sign.z);
  const post=(u,y,v,wide,high,deep,color,solid=false)=>{
    const [px,pz]=world(sign,u,v);
    box(px,foot+y,pz,wide,high,deep,color,solid,sign.yaw);
  };
  post(0,5,0,.5,10.4,.5,0x2f343a,true);
  // Plain red boxes in dark frames.
  for(const [u,y,wide,high,deep] of [[0,10.6,4.8,3,.8],[1.15,6,1.75,3.1,.6]]){
    post(u,y,0,wide,high,deep,0x3a2226);
    post(u,y,0,wide-.12,high-.12,deep+.04,red);
  }
  // The lower box points to the car park.
  for(const f of [-1,1]){
    const [sx,sz]=world(sign,0,f*.42);
    face(sx,foot+10.6,sz,sign.yaw+(f<0?Math.PI:0),4.68,2.88,'山岡家');
    const [px,pz]=world(sign,1.15,f*.33);
    face(px,foot+6,pz,sign.yaw+(f<0?Math.PI:0),1.63,2.98,'駐車場P');
  }
}

// ベストホーム: tall red box sign on two white posts with a lattice deck. The
// sign stands on the drawn quadrilateral; the shop beside it is unchanged.
function buildBestHome(height,box,face){
  const site={x:-1999.1,z:501,yaw:-.046},foot=height(site.x,site.z),white=0xe9ebeb;
  const part=(u,y,v,w,h,d,color,solid=false)=>{
    const [x,z]=world(site,u,v);
    box(x,foot+y,z,w,h,d,color,solid,site.yaw);
  };
  for(const v of [-1.35,1.35])part(0,4.1,v,.55,9,.55,white,true);
  part(0,1.6,0,.16,.16,2.3,white);
  // Lattice deck: two rails on every side with diagonals between them.
  const a=1.75,b=3.1,y=8.2;
  for(const h of [y,y+.42]){
    for(const f of [-1,1]){part(f*a,h,0,.09,.09,2*b,white);part(0,h,f*b,2*a,.09,.09,white)}
    for(let i=-2;i<=2;i++)part(0,h,i*b/3,2*a,.06,.06,white);
  }
  for(const f of [-1,1]){
    for(let i=0;i<=10;i++)part(f*a,y+.21,-b+i*b/5,.06,.42,.06,white);
    for(let i=1;i<6;i++)part(-a+i*a/3,y+.21,f*b,.06,.42,.06,white);
  }
  const mid=y+.5+2.95;
  part(0,mid,0,2.3,5.9,5.2,0xb23a2b);
  for(const f of [-1,1]){
    const [x,z]=world(site,f*1.16,0);
    face(x,foot+mid,z,site.yaw+f*Math.PI/2,5.2,5.9,'ベストホーム');
  }
}

// 稚内警察署の敷地。ブロック塀は指定された黄緑線(世界座標 m)の上に立てる。
export const policeWalls=[
  [[-3663.5,-115.25],[-3711,-40.5],[-3694.25,-29.5]],
  [[-3687.75,-25.25],[-3668.5,-12.5],[-3644,-54],[-3650,-57.75]],
  [[-3663.5,-115.25],[-3631,-91],[-3645.75,-68.25]],
];
// 金色の日章: 先が二つに割れた 5 本の光と、その間の細い光、真ん中の丸。r = 半径 m
function goldStar(r){
  const pos=[],rgb=[],tint=new T.Color();
  const at=(d,a,z)=>[r*d*Math.sin(a),r*d*Math.cos(a),r*z];
  const tri=(a,b,c,color)=>{pos.push(...a,...b,...c);tint.setHex(color);for(let i=0;i<3;i++)rgb.push(tint.r,tint.g,tint.b)};
  const face=(p,q,o,color)=>{   // いつも表が手前を向くように
    const up=(q[0]-p[0])*(o[1]-p[1])-(q[1]-p[1])*(o[0]-p[0]);
    up>0?tri(p,q,o,color):tri(p,o,q,color);
  };
  const O=at(0,0,.2),bright=0xf6d873,gold=0xd9a52f,deep=0x8a5f12;
  for(let k=0;k<5;k++){
    const a=k*Math.PI*.4,b=a+Math.PI*.2;
    for(let i=-2;i<=2;i++){   // 間の細い光
      const m=b+i*.115,len=.66-.05*Math.abs(i);
      face(O,at(len-.05,m-.057,.02),at(len,m,.07),i%2?gold:bright);
      face(O,at(len,m,.07),at(len-.05,m+.057,.02),deep);
    }
    for(const f of [-1,1]){   // 大きい光
      const side=at(.36,a+f*.34,.05),tip=at(1,a+f*.125,.05),notch=at(.84,a,.13);
      face(at(0,0,.24),side,tip,f<0?gold:deep);
      face(at(0,0,.24),tip,notch,f<0?bright:gold);
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
  geo.computeVertexNormals();
  const star=new T.Group();
  star.add(new T.Mesh(geo,new T.MeshLambertMaterial({vertexColors:true,emissive:0x2a1c04})));
  const ball=new T.Mesh(new T.SphereGeometry(r*.2,14,10),new T.MeshLambertMaterial({color:0xf1cd62,emissive:0x2a1c04}));
  ball.position.z=r*.2;ball.scale.z=.7;star.add(ball);
  return star;
}

// 出入口の両わきの緑地(指定された黄緑の枠)。木は wakkanai-groves.js
export const policeLawns=[
  [[-3692,-43.25],[-3698.75,-32.75],[-3694.5,-30.25],[-3689,-39.25],[-3689.5,-41.75],[-3690.75,-42.5]],
  [[-3686.75,-25.25],[-3687,-25.5],[-3681.5,-34.5],[-3680.5,-35.25],[-3678.5,-35.1],[-3677,-34],[-3683.25,-23.75]],
];
function policeYard(site,base,height,part,box,face,group){
  const stone=0x959089,cap=0xa7a29b,joint=0x736e67,yaw=site.yaw,grey=0xb9bdbd,rib=0xc4cacc,pale=0xe3e8ea;
  const wall=(ax,az,bx,bz,high,thick,seams)=>{
    const long=Math.hypot(bx-ax,bz-az),a=Math.atan2(bx-ax,bz-az),n=Math.max(1,Math.round(long/6));
    for(let i=0;i<n;i++){
      const at=t=>[ax+(bx-ax)*t,az+(bz-az)*t],[x,z]=at((i+.5)/n),run=long/n;
      const low=Math.min(height(...at(i/n)),height(...at((i+1)/n)),height(x,z)),top=height(x,z)+high;
      box(x,(low-.4+top)/2,z,thick,top-low+.4,run+(n>1?.02:0),stone,true,a);
      box(x,top+.05,z,thick+.08,.1,run+.04,cap,false,a);
      for(let y=.4;y<high-.1;y+=.42)box(x,top-high+y,z,thick+.02,.03,run,joint,false,a);
      if(seams)for(let d=.45;d<run;d+=.9){
        const [u,v]=at((i+d/run)/n);
        for(let y=0,k=0;y<high-.1;y+=.42,k++)if(k%2===Math.floor(d/.9)%2)box(u,top-high+y+.2,v,thick+.02,.4,.03,joint,false,a);
      }
    }
  };
  // 塀の高さは 100 cm(ブロック 90 cm + 上のふち 10 cm)
  for(const line of policeWalls)for(let i=1;i<line.length;i++){
    const [a,b]=[line[i-1],line[i]];
    wall(...a,...b,.9,.4,(line===policeWalls[0]&&i===2)||(line===policeWalls[1]&&i===1));
  }
  // 緑地: 芝と、まわりの低い縁石
  const lawn=new T.MeshLambertMaterial({color:0x6f9c4e,side:T.DoubleSide});
  for(const ring of policeLawns){
    const flat=new T.ShapeGeometry(new T.Shape(ring.map(([x,z])=>new T.Vector2(x-site.x,z-site.z)))),at=flat.attributes.position;
    for(let i=0;i<at.count;i++){
      const u=at.getX(i),v=at.getY(i);
      at.setXYZ(i,u,height(site.x+u,site.z+v)+.09,v);
    }
    const order=flat.index.array;   // 表が上を向く順に
    for(let i=0;i<order.length;i+=3)[order[i],order[i+1]]=[order[i+1],order[i]];
    flat.computeVertexNormals();
    const m=new T.Mesh(flat,lawn);
    m.position.set(site.x+2300,0,site.z-450);group.add(m);
    ring.forEach((a,i)=>{
      const b=ring[(i+1)%ring.length],x=(a[0]+b[0])/2,z=(a[1]+b[1])/2;
      box(x,height(x,z)+.02,z,.15,.26,Math.hypot(b[0]-a[0],b[1]-a[1])+.12,0xb3b1aa,false,Math.atan2(b[0]-a[0],b[1]-a[1]));
    });
  }
  // 掲示板
  part(-6.6,.5,46.9,1,1.6,.5,stone);
  part(-6.6,1.95,46.95,2.7,1.5,.34,0xa7a08f);
  {const [x,z]=world(site,-6.6,47.13);face(x,base+1.97,z,yaw,2.4,1.24,'掲示板')}
  // 看板の塔: 角の内側。4 本足、白い波板の胴、ひと回り大きい看板の箱
  const tu=-18.85,tv=42.4,ground=height(...world(site,tu,tv))-base,foot=ground+.55,w=1.5,q=w/2;   // 指定の赤枠の真ん中
  part(tu,ground+.05,tv,3.1,1.1,3.1,stone,true);
  part(tu,ground+.62,tv,3.2,.08,3.2,cap);
  const tower=(u,y,v,wide,high,deep,color,solid=false)=>part(tu+u,foot+y,tv+v,wide,high,deep,color,solid);
  for(const f of [-1,1])for(const g of [-1,1])tower(f*(q-.1),.55,g*(q-.1),.13,1.3,.13,pale);
  tower(0,4.4,0,w,6.4,w,pale);
  for(let i=0;i<8;i++){
    const k=-q+.1+i*(w-.2)/7;
    for(const f of [-1,1]){tower(k,4.4,f*(q+.015),.05,6.4,.03,rib);tower(f*(q+.015),4.4,k,.03,6.4,.05,rib)}
  }
  tower(0,7.64,0,w+.06,.08,w+.06,grey);
  tower(0,6.15,0,2.3,1.12,2.3,0xf0f2f2);
  for(let i=0;i<4;i++){
    const a=i*Math.PI/2,out=(d,y,wide,high,text)=>{
      const [x,z]=world(site,tu+d*Math.sin(a),tv+d*Math.cos(a));
      face(x,base+foot+y,z,yaw+a,wide,high,text);
    };
    out(1.17,6.15,2.2,1.06,'警察塔');
    out(q+.05,3.56,.6,4.02,i===3?'警察標語 左':'警察標語');
    out(q+.05,1.36,w-.04,.36,'警察塔の下');
  }
  // 丸い照明
  const globe=new T.SphereGeometry(.3,12,8),glass=new T.MeshLambertMaterial({color:0xe9eef0});
  for(const [u,v] of [[14,44.5],[-20.4,24]]){
    const low=height(...world(site,u,v))-base,[x,z]=world(site,u,v);
    part(u,low+2.2,v,.13,4.8,.13,0xc9cfd1,true);
    const ball=new T.Mesh(globe,glass);
    ball.position.set(x+2300,base+low+4.85,z-450);group.add(ball);
  }
  // 屋上の旗
  const [fx,fz]=world(site,2.62,2);
  for(const f of [0,Math.PI])face(fx,base+16.8,fz,yaw+f,1.1,.74,'日の丸');
}

function buildRoadsideLandmark(site,height,box,face,group) {
  const {x,z,yaw,w,d,h,name,edge}=site, base=height(x,z), front=d/2, side=w/2;
  function part(u,y,v,width,high,depth,color,solid=false){
    const [px,pz]=world(site,u,v);
    box(px,base+y,pz,width,high,depth,color,solid,yaw);
  }
  function panel(u,y,v,width,high,text,a=0){
    const [px,pz]=world(site,u,v);
    face(px,base+y,pz,yaw+a,width,high,text);
  }
  function glazing(u,y,v,width,high,n){
    part(u,y,v,width,high,.15,black);
    for(let i=0;i<n;i++)part(u+width*((i+.5)/n-.5),y,v+.09,width/n-.1,high-.15,.06,i%3===0?0x576769:0x414e54);
  }
  function pole(u,v,top,width,high){
    const foot=height(...world(site,u,v))-base-.25;
    part(u,(foot+top)/2,v,.48,top-foot,.48,0x686868,true);
    part(u,top,v,.62,high,width,white);
    for(const f of [-1,1])panel(u+f*.31,top,v,width,high,name,f*Math.PI/2);
  }
  if(name==='花いちもんめ'){
    // The entrance wraps around the north-west corner, facing the parking lot.
    part(0,1.03,0,w,4.74,d,0xcacaca,true);
    part(0,5.38,0,w+.62,4.02,d+.62,0x383838);
    part(0,7.49,0,w+.72,.2,d+.72,ROOF);
    // 看板の赤い縁取り(上下と四隅)
    const RED=0xff3a42;
    for(const y of [3.43,7.45])part(0,y,0,w+.8,.24,d+.8,RED);
    for(const f of [-1,1])for(const g of [front+.29,-front-.29])part(f*(side+.29),5.44,g,.24,4.2,.24,RED);
    panel(-8.56,5.35,front+.315,7.6,3.26,name);
    panel(9.89,4.21,front+.315,4.3,.85,'HANAICHIMONME');
    panel(-side-.315,5.35,2.45,7.1,3.18,name,-Math.PI/2);
    glazing(-11.23,1.58,front+.05,4.55,3.45,5);
    glazing(-1.72,2.37,front+.05,9.9,1.59,8);
    part(-1.72,2.37,front+.19,9.9,.09,.06,zinc);
    for(let i=0;i<6;i++)part(-side,1.65,front-.52-i*.97,.18,3.26,.87,0x535353);
    for(let i=0;i<4;i++)part(-side-.09,.37+i*.8,-.7,.13,.72,4.1,0xd8d8d8);
    for(let i=0;i<5;i++)part(-side-.15,i*.8,-.7,.17,.07,4.1,0x595959);
    // Vending machine beside the door.
    part(-8.04,.98,front+.44,1.03,1.99,.83,0x777777,true);
    for(let i=0;i<3;i++)part(-8.04,1.72-i*.2,front+.87,.89,.14,.04,white);
    part(-8.04,.45,front+.87,.71,.19,.04,black);
    for(const u of [-11,-5,2,9]){
      part(u,7.52,front+.53,.07,.1,.75,black);
      part(u,7.42,front+.87,.28,.15,.2,zinc);
    }
    return;
  }
  if(name==='DAIHATSU'){
    part(0,1.76,0,w,6.44,d,0xdddddd,true);
    part(0,5.1,0,w+.25,.29,d+.25,ROOF);
    part(0,5.19,11,w+.34,1.16,18.35,0xe8e8e8);
    part(0,5.86,11,w+.45,.21,18.48,ROOF);
    glazing(-.35,2.08,front+.09,15.7,3.61,10);
    glazing(-4,1.58,front+.23,2.37,3.47,2);
    panel(-4.65,5.13,front+.2,6.35,.91,name);
    for(let i=0;i<9;i++)part(side,2.94,1-i*1.94,.14,1.07,1.26,0x686868);
    part(side,1.88,12,.15,3.42,14,0x747474);
    for(let i=0;i<=8;i++)part(side+.11,1.88,5+i*1.75,.12,3.44,.09,zinc);
    part(side+.1,.42,0,.19,.88,d,0x999999);
    const px=11.8,pz=27.1,foot=height(...world(site,px,pz))-base;
    part(px,foot+5.47,pz,.53,11.4,.53,zinc,true);
    for(const [y,W,H,title] of [[10.94,4.9,2.84,'D emblem'],[7.37,3.44,3.44,'稚内店']]){
      part(px,foot+y,pz,.54,H,W,white);
      for(const f of [-1,1])panel(px+f*.28,foot+y,pz,W,H,title,f*Math.PI/2);
    }
    return;
  }
  if(name==='マツダ'){
    // 赤茶色の2階建て。指定のピンク枠(道側 23.4 m、奥 21.1 m の台形、奥行 47.4 m)。
    const L=-14,F=22,B=-25.4,H=8,brick=0x9b5844,joint=0x844737,navy=0x23539b,glass=0x7f97a0,pale=0x9fb3b9,steel=0xd4d9da;
    const right=v=>7.05+(v-B)*2.25/(F-B),R=right(F),tilt=2.25/(F-B);
    const slab=(u0,u1,y0,y1,v0,v1,color,solid=false)=>part((u0+u1)/2,(y0+y1)/2,(v0+v1)/2,u1-u0,y1-y0,v1-v0,color,solid);
    const plan=(grow,y0,y1,color)=>{
      const ring=[[L-grow,B-grow],[right(B)+grow,B-grow],[R+grow,F+grow],[L-grow,F+grow]].map(([u,v])=>{
        const [px,pz]=world(site,u,v);return new T.Vector2(px-x,pz-z);
      });
      const m=new T.Mesh(new T.ExtrudeGeometry(new T.Shape(ring),{depth:y1-y0,bevelEnabled:false}),new T.MeshLambertMaterial({color}));
      m.rotation.x=Math.PI/2;m.position.set(x+2300,base+y1,z-450);group.add(m);
    };
    plan(0,-1.2,H,brick);
    plan(.08,H,H+.16,ROOF);
    for(let i=0;i<4;i++){   // 当たり判定(見えない内側)
      const v=B+(F-B)*i/4,e=B+(F-B)*(i+1)/4;
      slab(L+.06,right(v)-.06,-1,H-.1,v+(i?0:.06),e-(i<3?0:.06),brick,true);
    }
    const onRight=(v,y,wide,high,out,color)=>{
      const [px,pz]=world(site,right(v)+out/2,v);
      box(px,base+y,pz,out,high,wide,color,false,yaw+tilt);
    };
    for(let y=.8;y<H;y+=.8){   // れんがの目地
      slab(L-.02,L,y-.02,y+.02,B,F,joint);
      onRight((B+F)/2,y,F-B,.04,.02,joint);
      if(y>5.7)slab(L,R,y-.02,y+.02,F,F+.02,joint);
    }
    // 道側: いっぱいのガラスと、角を少し回り込む青い帯
    const back=F-1.1,n=11,bay=(R-L)/n;
    slab(L-.1,R+.1,-.6,.28,F-1.1,F+.16,0xb9bbb8);
    slab(L,R,.28,4.15,F,F+.05,steel);
    for(let i=0;i<n;i++)slab(L+i*bay+.06,L+(i+1)*bay-.06,.34,4.1,F,F+.1,i%4===1?pale:glass);
    slab(L-.06,L,.28,4.15,back,F,0x3d4a50);
    slab(L-.28,R+.28,4.15,5.6,back,F+.38,navy);
    slab(L-.3,R+.3,5.6,5.68,back,F+.4,0x1c417a);
    for(let i=0;i<5;i++){
      const u=L+(R-L)*(i+.5)/5;
      slab(u-.95,u+.95,4.55,5.2,F+.38,F+.42,0xeef0f0);
    }
    panel(L+7.2,6.85,F+.03,6.2,1.5,'MAZDA wall');
    slab(R-4.4,R-1,6.45,7.05,F,F+.06,0xe7e9e8);
    // 左の壁: 2階の窓とはしご
    const pane=(v0,v1,y0=4.75,y1=6.05)=>{
      slab(L-.06,L,y0,y1,v0,v1,0xe6e8e7);
      slab(L-.09,L,y0+.08,y1-.08,v0+.08,v1-.08,0x5c6f79);
    };
    for(const [a,b] of [[15.3,18],[12.2,15],[9.2,11.9],[4.2,6.6],[-6.2,-4],[-14.6,-12.4]])pane(a,b);
    pane(-22.6,-21.3,5,5.9);
    for(const v of [-.35,.35])slab(L-.3,L-.24,.9,9,v-1.2,v-1.14,joint);
    for(let y=1.2;y<8.9;y+=.4)slab(L-.3,L-.25,y,y+.05,-1.55,-.8,joint);
    slab(L-.05,L,.05,2.2,-19,-17.8,0xc9cdcc);
    for(const v of [15,8,1,-6,-13]){onRight(v,5.4,2.4,1.3,.06,0xe6e8e7);onRight(v,5.4,2.24,1.14,.09,0x5c6f79)}
    // 看板: 指定の水色枠の真ん中から、建物と反対側へ 50 cm。幅は枠の 3/4(5.2 m)、下端は建物の屋根(8.16 m)より上。両面。
    const pole={x:-2778.82,z:357.54,yaw:-.2},foot=height(pole.x,pole.z)-base,mid=H+.9+2.48-foot;
    const stand=(u,y,v,wide,high,deep,color,solid=false)=>{
      const [px,pz]=world(pole,u,v);
      box(px,base+foot+y,pz,wide,high,deep,color,solid,pole.yaw);
    };
    for(const v of [-.55,.55])stand(0,(mid-2.3-.4)/2,v,.2,mid-2.3+.4,.2,0xe4e7e7,true);
    stand(0,mid,0,.75,4.95,5.18,0xdfe2e3);
    for(const f of [-1,1]){
      const [px,pz]=world(pole,f*.5,0);
      face(px,base+foot+mid,pz,pole.yaw+f*Math.PI/2,5.1,4.88,'MAZDA');
    }
    return;
  }
  if(name==='白い3階建て'){
    // 伊藤商会の西どなり。指定の赤枠(14.6 x 37.2 m)のうち、道側 6.5 m は写真のとおり車を置く空き地。
    const L=-7.9,R=6,F=15.5,B=-15.2,H=10.3;
    const wall=0xe3e4e0,line=0xc2c4c0,frame=0xb9bfbe,glass=0x55676c,pale=0x73868a,wood=0x6b5847,shut=0xc3c7c6;
    const slab=(u0,u1,y0,y1,v0,v1,color,solid=false)=>part((u0+u1)/2,(y0+y1)/2,(v0+v1)/2,u1-u0,y1-y0,v1-v0,color,solid);
    slab(L,R,-1.2,H,B,F,wall,true);
    slab(L-.05,R+.05,H,H+.14,B-.05,F+.05,ROOF);
    // 2・3階: 左右いっぱいの連窓と、その下の張り出した白い腰壁
    const a=L+1.05,b=R-1.2,bay=(b-a)/5;
    for(const y of [5.5,8.65]){
      slab(a-.12,b+.12,y-.86,y+.86,F,F+.05,0x7f8785);
      for(let i=0;i<5;i++){
        const u=a+i*bay;
        for(const [p,q] of [[0,.5],[.5,1]]){
          slab(u+bay*p+.09,u+bay*q-.05,y-.08,y+.76,F,F+.09,(i+p*2)%3?glass:pale);
          slab(u+bay*p+.09,u+bay*q-.05,y-.76,y-.16,F,F+.09,(i+p*2)%3===1?pale:glass);
        }
        slab(u-.07,u+.07,y-.86,y+.86,F,F+.14,frame);
      }
      slab(b-.07,b+.07,y-.86,y+.86,F,F+.14,frame);
      slab(a-.2,b+.2,y+.86,y+.98,F,F+.2,wall);
      slab(a-.2,b+.2,y-1.75,y-.86,F,F+.2,wall);
    }
    for(const y of [3.35,6.75,9.85])slab(L,R,y-.03,y+.03,F,F+.03,line);
    // 1階: 縦格子と、右のシャッター
    const c=L+1.05,e=L+9.6;
    slab(c,e,.05,2.85,F,F+.05,0x2d2f30);
    for(let u=c+.1;u<e;u+=.36)slab(u-.045,u+.045,.05,2.85,F+.05,F+.14,0x8a7f72);
    slab(e+.75,R-1.05,.02,2.9,F,F+.06,shut);
    for(let i=1;i<9;i++)slab(e+.75,R-1.05,i*.32,i*.32+.025,F,F+.09,0xa6abaa);
    // 右の壁: 小さい窓と換気フード、1階の板張りの窓
    for(const v of [12.2,7.2,2.2,-3.6,-9.4]){
      for(const y of [5.45,8.6]){
        slab(R,R+.05,y-.75,y+.75,v-.55,v+.55,frame);
        slab(R,R+.08,y-.67,y+.67,v-.47,v+.47,v===7.2?pale:glass);
      }
      if(v<8)slab(R,R+.1,1.1,2.4,v-.7,v+.7,wood);
    }
    for(const [y,v] of [[9.75,12.6],[7.7,9.9],[6.65,12.6],[9.3,4.6]])slab(R,R+.42,y-.18,y+.18,v-.28,v+.28,0xb7a891);
    slab(R,R+.5,3.3,4.1,5.2,6.2,0x9da2a2);
    // 左の壁の窓
    for(const v of [9,1,-7])for(const y of [5.45,8.6]){
      slab(L-.05,L,y-.75,y+.75,v-.8,v+.8,frame);
      slab(L-.08,L,y-.67,y+.67,v-.72,v+.72,glass);
    }
    return;
  }
  if(name==='伊藤商会'){
    // 船外機の店: 指定の水色枠(道側の幅 13.1 m、奥行 20.6 m)。左半分は赤いトタンの事務所、右半分は柱1本の車庫。
    const L=-7.75,R=5.35,F=9.95,B=-10.65,cut=L+5.7,back=F-4.4;
    const red=0xc25a5c,rib=0xa54648,grey=0x8d8f8d,dark=0x2c3136,frame=0xe3e6e6,glass=0x46525a,blue=0x3e6b8f;
    const slab=(u0,u1,y0,y1,v0,v1,color,solid=false)=>part((u0+u1)/2,(y0+y1)/2,(v0+v1)/2,u1-u0,y1-y0,v1-v0,color,solid);
    slab(L,R,-1,3.4,B,back,grey,true);
    slab(L,cut,-1,3.4,back,F,red,true);
    slab(cut,R,3.05,3.4,back,F,red);
    slab(R-.62,R,-.8,3.1,F-.62,F,red,true);
    slab(R-.5,R+.03,-.8,3.1,back,back+.5,red);
    slab(cut,R,-.8,.05,back,F,0x8f908d);
    // トタンの筋
    for(let u=L+.4;u<cut;u+=.42)slab(u-.03,u+.03,0,3.1,F,F+.035,rib);
    for(let v=back+.3;v<F;v+=.42)for(const u of [L-.035,cut])slab(u,u+.035,0,3.1,v-.03,v+.03,rib);
    // 車庫の奥のシャッター
    for(const [a,b] of [[cut+.12,cut+3.4],[cut+3.55,R-.55]]){
      slab(a,b,.05,2.9,back,back+.08,dark);
      for(let i=1;i<9;i++)slab(a,b,i*.32,i*.32+.03,back,back+.1,0x454b50);
    }
    // 事務所の引き戸と、車庫側の窓
    slab(L+1,L+3.05,.02,2.12,F,F+.07,frame);
    for(const u of [L+1.1,L+2.07])slab(u,u+.88,.88,2.02,F,F+.1,glass);
    slab(cut,cut+.06,1.2,2.2,F-2.9,F-1.5,frame);
    slab(cut,cut+.09,1.28,2.12,F-2.82,F-1.58,glass);
    // 横の壁の窓
    for(const v of [1.8,-2.2,-6.2]){
      slab(L-.06,L,1.05,2.2,v-.95,v+.95,frame);
      slab(L-.09,L,1.13,2.12,v-.87,v+.87,glass);
    }
    // さびたトタンのゆるい屋根と青い縁
    const mid=(L+R)/2,half=(R-L)/2+.25;
    const roof=new T.Mesh(new T.ExtrudeGeometry(new T.Shape([[-half,0],[half,0],[0,1.05]].map(p=>new T.Vector2(...p))),
      {depth:F-.15-B,bevelEnabled:false}),new T.MeshLambertMaterial({color:0x75625b}));
    const [ox,oz]=world(site,mid,B);
    roof.position.set(ox+2300,base+3.4,oz-450);
    roof.rotation.y=yaw;
    group.add(roof);
    for(const u of [L-.27,R+.2])slab(u,u+.07,3.3,3.52,B,F-.1,blue);
    // 道側いっぱいの看板
    // 提供された画像(縦横 約 1:5)をそのまま貼る。下端は引き戸のすぐ上
    const wide=R-L+.2,high=wide*128/632,low=2.4;
    slab(L-.12,R+.12,low-.03,low+high+.03,F-.02,F+.16,0xcfd4d4);
    panel(mid,low+high/2,F+.19,wide,high,name);
    for(let i=0;i<5;i++)slab(L+.8+i*2.85,L+.88+i*2.85,3.4,4.6,F-.5,F-.02,zinc);
    // 車庫の右奥の室外機
    slab(R-1.7,R-.75,.35,1.2,back+.15,back+.55,0xd3d5d1);
    return;
  }
  if(name==='はるやま'){
    // 紳士服はるやま: 建物は指定の赤枠(道側の幅 20.7 m、奥行 40.3 m)、大きな看板の塔は水色枠(9.3 x 11.4 m)。
    const L=-9.75,R=10.95,F=20.6,B=-19.7,wall=0xe3e5e4,seam=0xb4b8b7,red=0xd0202e,glass=0x39434a,pale=0x5d6b72;
    const cut=-2,back=15.6,H=6.2,low=4.5;   // cut・back: 角の入口のくぼみ
    const slab=(u0,u1,y0,y1,v0,v1,color,solid=false)=>part((u0+u1)/2,(y0+y1)/2,(v0+v1)/2,u1-u0,y1-y0,v1-v0,color,solid);
    slab(L,.6,-1.2,H,B,back,wall,true);
    slab(cut,R,-1.2,H,back,F,wall,true);
    slab(.6,R-.03,-1.2,low,B,back,wall,true);
    // 右側は、奥へ向かって屋根が下がる
    const drop=new T.Mesh(new T.ExtrudeGeometry(new T.Shape([[-back,low-.2],[-back,H],[-7,H],[2,low],[2,low-.2]].map(p=>new T.Vector2(...p))),
      {depth:R-.6,bevelEnabled:false}),new T.MeshLambertMaterial({color:wall}));
    const [ox,oz]=world(site,.6,0);
    drop.position.set(ox+2300,base,oz-450);
    drop.rotation.y=yaw+Math.PI/2;
    group.add(drop);
    slab(L-.06,.66,H,H+.16,B-.06,back,ROOF);
    slab(L-.06,R+.06,H,H+.16,back,F+.06,ROOF);
    slab(L,cut,3.35,H,back,F,wall);
    // 外壁パネルの目地
    for(const y of [3.35,4.3,5.25]){
      slab(L-.03,R+.03,y-.025,y+.025,F,F+.03,seam);
      slab(L-.03,L,y-.025,y+.025,B,F,seam);
      slab(R,R+.03,y-.025,y+.025,7,F,seam);
    }
    for(let u=L+1.48;u<R;u+=1.48)slab(u-.02,u+.02,3.35,H,F,F+.03,seam);
    for(let v=F-1.6;v>B;v-=1.6)slab(L-.03,L,v>back?3.35:0,H,v-.02,v+.02,seam);
    for(let v=F-1.6;v>7;v-=1.6)slab(R,R+.03,0,H,v-.02,v+.02,seam);
    // 角の入口: 赤い柱と、奥まったガラス
    slab(L+.15,L+.85,-.6,3.4,F-.85,F-.15,red,true);
    for(let i=0;i<5;i++)slab(L+.35+i*1.46,L+1.73+i*1.46,.1,3.1,back,back+.08,i%2?pale:glass);
    slab(L+.2,cut,3.1,3.35,back,back+.1,0x2a2d30);
    slab(L,cut,-.6,.06,back,F,0x9fa2a1);
    // 黄色いポスターと、道側のショーウインドー
    slab(cut+.15,cut+2.95,.35,3.15,F,F+.08,0xe6c92e);
    for(const u of [cut+.3,cut+1.62])slab(u,u+1.18,.55,2.95,F,F+.12,0x3c4640);
    slab(1.35,R-.35,.3,3.2,F,F+.06,0x26292c);
    for(let i=0;i<6;i++)slab(1.45+i*1.52,2.87+i*1.52,.42,3.08,F,F+.1,i%3===1?pale:glass);
    panel(4.6,4.78,F+.04,4.4,1.2,'haruyama');
    // 左の壁: 縦長の幕、奥の入口
    slab(L-.12,L,.7,5.6,9.4,10.9,red);
    slab(L-.12,L,.7,5.6,8.5,9.4,0x1d1f22);
    slab(L-.08,L,.05,2.7,-6.2,-2.2,0x2a2f33);
    for(let i=0;i<3;i++)slab(L-.12,L,.1,2.6,-6.05+i*1.28,-4.92+i*1.28,i===1?pale:glass);
    slab(L-1.1,L,2.75,2.95,-6.8,-1.6,wall);
    panel(L-.02,4.2,-4,4.4,1.2,'haruyama',-Math.PI/2);
    // 塔: 白い波板の胴と、ひと回り大きい看板
    const [a,b,c,e]=[-11.05,-1.75,7.9,19.3],top=9.9,sign=6.3;
    slab(L+.05,b-.35,H,top,c+.4,e-.4,0xd6dad9);
    for(let i=1;i<9;i++)slab(L+.05+i*.86,L+.09+i*.86,H,top,e-.4,e-.37,seam);
    for(let i=1;i<12;i++)for(const u of [L+.02,b-.35])slab(u,u+.03,H,top,c+.4+i*.88,c+.44+i*.88,seam);
    slab(a+.3,b-.3,top-.3,top,c+.3,e-.3,0x2a2d30);
    slab(a,b,top,top+sign,c,e,0xe9ebea);
    const mu=(a+b)/2,mv=(c+e)/2,y=top+sign/2;
    panel(mu,y,e,b-a,sign,name);panel(mu,y,c,b-a,sign,name,Math.PI);
    panel(a,y,mv,e-c,sign,name,-Math.PI/2);panel(b,y,mv,e-c,sign,name,Math.PI/2);
    for(let i=0;i<4;i++){   // 看板を照らす灯り
      const k=(i+.5)/4;
      slab(a+(b-a)*k-.04,a+(b-a)*k+.04,top+sign+.1,top+sign+.17,e-.2,e+1,black);
      slab(a+(b-a)*k-.16,a+(b-a)*k+.16,top+sign,top+sign+.16,e+.8,e+1.1,zinc);
      for(const f of [-1,1]){
        const u=f<0?a:b;
        slab(Math.min(u,u+f),Math.max(u,u+f),top+sign+.1,top+sign+.17,c+(e-c)*k-.04,c+(e-c)*k+.04,black);
      }
    }
    // のぼり旗(店の前)
    for(const [u,color] of [[-10.6,0x2f9a4c],[-7.2,0x2c3f7d],[-3,0x2c3f7d],[.6,0x2f9a4c]]){
      slab(u-.03,u+.03,-.3,2.7,F+.75,F+.81,zinc);
      slab(u+.03,u+.65,.75,2.6,F+.76,F+.8,color);
    }
    return;
  }
  if(name==='Victoria'){
    // Brick and cream family restaurant under one terracotta gable, after the
    // supplied photo. The ridge runs along the highway.
    const floor=height(...world(site,0,front))-base;
    const cream=0xe2cba6,brick=0x8b4433,tile=0xb84c2c,rib=0x9c3d24,trim=0x4a2c24;
    const eave=3.35,rise=3,over=.9,slope=Math.atan2(rise,front),run=front+over,len=run/Math.cos(slope);
    part(0,eave/2-.85,0,w,eave+1.7,d,cream,true);
    const gable=new T.ExtrudeGeometry(new T.Shape([[-front,0],[front,0],[0,rise]].map(p=>new T.Vector2(...p))),{depth:w,bevelEnabled:false});
    const loft=new T.Mesh(gable,new T.MeshLambertMaterial({color:cream}));
    const [gx,gz]=world(site,-side,0);
    loft.position.set(gx+2300,base+eave,gz-450);
    loft.rotation.y=yaw+Math.PI/2;
    group.add(loft);
    // A slab lying on one roof slope, `along` metres down from the ridge.
    function slab(f,u,along,lift,width,high,depth,color){
      const v=along*Math.cos(slope)+lift*Math.sin(slope);
      const y=eave+rise-along*Math.sin(slope)+lift*Math.cos(slope);
      const [px,pz]=world(site,u,f*v);
      box(px,base+y,pz,width,high,depth,color,false,yaw,f*slope);
    }
    for(const f of [-1,1]){
      slab(f,0,len/2,.13,w+1.7,.24,len,tile);
      for(let i=1;i<9;i++)slab(f,0,len*i/9,.27,w+1.7,.06,.1,rib);
      slab(f,0,len+.02,.08,w+1.76,.34,.12,trim);
      for(const e of [-1,1])slab(f,e*(side+.87),len/2,.08,.12,.36,len+.1,trim);
    }
    part(0,eave+rise+.24,0,w+1.72,.16,.5,rib);
    // Glazed strip in the front slope over the entrance.
    slab(1,1.6,len*.72,.3,7.6,.1,2.5,0x2f3336);
    for(let i=0;i<=5;i++)slab(1,-2.2+i*1.52,len*.72,.36,.12,.1,2.56,trim);
    // Brick piers and low walls, windows between them.
    const piers=[-side+.45,-5.1,0,5.1,side-.45];
    for(const u of piers)part(u,1.6+floor/2,front+.16,.9,3.7,.5,brick);
    for(let i=1;i<piers.length;i++){
      const l=piers[i-1]+.45,rr=piers[i]-.45,mid=(l+rr)/2,wide=rr-l;
      if(i===2){
        glazing(mid,1.4+floor,front+.1,wide,2.7,4);
        part(mid,2.95+floor,front+.75,wide+1.1,.2,1.5,trim);
        continue;
      }
      part(mid,.3+floor,front+.12,wide,.85,.24,brick);
      glazing(mid,1.75+floor,front+.08,wide,1.95,3);
    }
    // End walls. The west one faces the junction.
    for(const f of [-1,1]){
      for(const v of [-front+.45,0,front-.45])part(f*side,1.45,v,.5,3.75,.9,brick);
      part(f*side,.1,0,.2,1,d,brick);
      for(const v of [-4.5,4.5]){
        part(f*(side+.02),1.75,v,.14,1.9,4.2,black);
        for(const k of [-1,0,1])part(f*(side+.09),1.75,v+k*1.38,.06,1.72,1.26,k?0x4a5a5e:0x576769);
      }
      part(f*(side+.02),eave+1.25,0,.14,1.15,2.5,black);
      for(const k of [-.62,.62])part(f*(side+.09),eave+1.25,k,.06,1,1.14,0x576769);
    }
    // Pole sign on the drawn spot, facing both ways along the highway.
    const [su,sv]=[-14.21,10.19],foot=height(...world(site,su,sv))-base-.25;
    part(su,(foot+8.2)/2,sv,.46,8.2-foot,.46,0x74392f,true);
    part(su,5.6,sv,.6,.5,.6,0x74392f);
    part(su,9,sv,.62,1.7,5.2,0xc23a34);
    for(const f of [-1,1])panel(su+f*.31,9,sv,5.2,1.7,'Victoria sign',f*Math.PI/2);
    return;
  }
  if(site.dining){
    const floor=height(...world(site,0,front))-base;
    const family=name==='キッチンマルシェ';
    const lattice=name==='三千里';
    const entrance=family?-w*.19:lattice?0:w*.18;
    const eave=h-.95;
    part(0,h/2-.85,0,w,h+1.7,d,0xe3e3e3,true);
    part(0,h+.11,0,w+.28,.24,d+.28,ROOF);
    part(0,eave,0,w+.96,.38,d+.95,0x898989);
    part(0,eave+.26,0,w+.98,.15,d+.96,ROOF);
    part(0,.04+floor,front,w,1.48,.21,0xb3b3b3);
    for(const [l,r] of [[-side+.65,entrance-1.88],[entrance+1.88,side-.65]]){
      if(r-l<1)continue;
      const mid=(l+r)/2,n=Math.ceil((r-l)/(lattice?1.1:1.65));
      if(family||name==='モスバーガー'){
        const [px,pz]=world(site,mid,front+.58);
        box(px,base+3.05+floor,pz,r-l+.15,.13,1.32,0x858585,false,yaw,.33);
        part(mid,2.78+floor,front+1.19,r-l+.15,.17,.09,0x747474);
      }
      if(lattice){
        part(mid,1.25+floor,front+.29,r-l,.98,.12,0xc7c7c7);
        for(let i=0;i<=n*2;i++)part(l+i*(r-l)/(2*n),1.89+floor,front+.39,.07,2.19,.09,0x787878);
      }
      glazing(mid,1.88+floor,front+.12,r-l,2.06,n);
      part(mid,2.54+floor,front+.24,r-l,.1,.13,zinc);
      part(mid,.82+floor,front+.21,r-l+.1,.12,.36,0xbdbdbd);
      for(let i=1;i<n;i+=2)part(l+i*(r-l)/n,1.24+floor,front+.24,.085,.78,.065,0xc7c7c7);
    }
    for(const f of [-1,1]){
      for(let i=0;i<Math.floor(d*.48/1.7);i++){
        const v=front-1.48-i*1.7;
        part(f*side,1.86+floor,v,.14,2.06,1.54,0x525252);
        part(f*(side+.09),2.52+floor,v,.07,.1,1.55,zinc);
      }
      part(entrance+f*1.42,1.48+floor,front+.65,.19,3.36,1.38,0x929292);
    }
    part(entrance,1.42+floor,front+.65,2.88,3.34,1.22,0x717171,true);
    glazing(entrance,1.43+floor,front+1.31,2.5,2.97,4);
    part(entrance,3.14+floor,front+.86,3.64,.35,2.01,ROOF);
    part(entrance,3.23+floor,front+1.92,2.54,.55,.1,0x5c5c5c);
    panel(entrance,3.23+floor,front+1.98,2.46,.5,name);
    part(-w*.22,h+.57,-d*.21,2.2,.86,1.7,zinc);
    part(-w*.22,h+1.05,-d*.21,2.34,.14,1.84,ROOF);
    for(const f of [-1,1])part(entrance+f*.12,1.26+floor,front+1.48,.04,.6,.07,white);
    if(family){
      for(let i=0;i<4;i++)part(0,h+.22+i*.24,0,w-.9-i*1.65,.26,d-.9-i*1.65,ROOF);
      part(side-1.9,h+.82,-1,1.36,2.26,1.42,0xb2b2b2);
    }
    return;
  }
  if(site.branch){
    const lawson=name==='LAWSON', wall=lawson?0xe5e6e4:black;
    const floor=height(...world(site,0,front))-base;
    if(d){
      part(0,1.4,0,w,6.5,d,wall,true);
      part(0,h+.1,0,w+.22,.2,d+.22,ROOF);
    }
    const wide=w*.77, door=-wide*.18;
    glazing(0,1.89+floor,front+.09,wide,2.36,Math.round(wide/1.28));
    part(0,.19+floor,front+.1,wide,1.08,.22,wall);
    glazing(door,1.48+floor,front+.24,2.58,3.13,2);
    for(const f of [-1,1])part(door+.12*f,1.31+floor,front+.39,.056,.72,.07,white);
    const y=3.57+floor;
    part(0,y,front+.42,w+.12,1,.95,white);
    part(0,y,front+.91,w+.1,.57,.07,lawson?0x087bc2:orange);
    panel(0,y,front+.96,Math.min(5.6,w*.45),.91,name);
    if(site.branch==='稚内はまなす') panel(6,y,front+.96,4.8,.91,'FIGHTERS');
    if(d){
      for(const f of [-1,1]){
        part(f*side,y,front-2.1,.18,1,4.84,white);
        part(f*(side+.1),y,front-2.1,.06,.57,4.84,lawson?0x087bc2:orange);
      }
      const u=side-.8,v=edge-2.3;
      const foot=height(...world(site,u,v))-base;
      part(u,foot+4.38,v,.27,9.34,.27,white,true);
      part(u,foot+.23,v,.57,.72,.57,zinc);
      part(u,foot+8.32,v,.35,3.61,1.92,white);
      for(const f of [-1,1])panel(u+f*.18,foot+8.32,v,1.81,3.48,lawson?'Lawson pole':'Seico pole',f*Math.PI/2);
    }else{
      panel(-side+.95,y+2.04,front+.14,1.58,2.96,'Seico pole');
    }
    return;
  }
  part(0,h/2-.65,0,w,h+1.3,d,name==='稚内警察署'?0x76383a:name==='すき家'?0xa47360:name==='ツルハドラッグ'?0xeae4db:0xdadada,true);
  part(0,h+.1,0,w+.18,.2,d+.18,name==='すき家'?black:ROOF);
  if(name==='MARUHAN'){
    for(const f of [-1,1]){
      panel(0,4.67,f*front,w,10.65,'diamonds',f===1?0:Math.PI);
      panel(f*side,4.67,0,d,10.65,'diamonds',f*Math.PI/2);
      part(f*side,2.1,14,.28,4.7,7,black);
      part(f*(side+.85),4.55,14,2,.32,8,zinc);
    }
    const sill=height(...world(site,7,front))-base;
    glazing(2,2.55+sill,front+.14,Math.min(w-8,29),3.9,15);
    part(7,3.95,front+1,8,.22,2.3,ROOF);
    glazing(7,1.64+sill/2,front+.31,5,3.48-sill,4);
    const tower=4.75-side;
    part(tower,14.5,front-4.6,9,8.6,9,white);
    part(tower,18.9,front-4.6,9.1,.2,9.1,ROOF);
    for(let i=0;i<4;i++){
      const a=i*Math.PI/2;
      panel(tower+4.5*Math.sin(a),14.5,front-4.6+4.5*Math.cos(a),8.98,8.56,name,a);
    }
    return;
  }
  if(name==='稚内警察署'){
    part(0,4.6,front+.67,25.6,10.1,1.4,0x76383a,true);
    for(const y of [4.8,9]){
      part(0,y,front,w+.2,1.6,.8,0xd0c7b3);
      part(0,y+.22,front+1.4,26,1.85,.72,0xd8cfbb);
    }
    for(const f of [-1,1]){
      for(const y of [2.2,6.96]){
        glazing(f*17.05,y,front+.1,7.5,1.5,5);
        glazing(f*8.35,y,front+1.46,6.45,1.75,4);
      }
      part(f*9,10.95,0,.09,3, .09,black);
    }
    glazing(0,7,front+1.46,4,1.72,3);
    glazing(0,1.74,front+1.46,5.2,3.65,4);
    part(0,4.25,front+3,8.2,1.33,4,0x38282a);
    // 玄関の上は字を入れず、金色の日章だけ
    {const star=goldStar(.44),[px,pz]=world(site,0,front+5.02);
      star.position.set(px+2300,base+4.27,pz-450);star.rotation.y=yaw;group.add(star)}
    part(-2,16,0,.16,12.6,.16,0x656565);
    part(2,13.5,2,.12,8,.12,zinc);
    policeYard(site,base,height,part,box,face,group);
    return;
  }
  const small=name==='すき家',band=small?1.3:2;
  part(0,h-band/2,front+.14,w+.24,band,.46,small?black:name==='ツルハドラッグ'?tsuruha:white);
  panel(0,h-band/2,front+.38,small?8:13,band-.05,name);
  glazing(0,1.66,front+.08,w*.8,small?2.4:3.43,small?6:12);
  glazing(-w*.21,1.42,front+.26,2.6,3.16,2);
  if(small){
    part(0,3.86,0,w+.32,1.27,d+.1,black);
    for(const f of [-1,1]){
      panel(f*(side+.17),3.86,0,8,1.22,name,f*Math.PI/2);
      part(f*side,1.84,1,.18,2.17,5,0x394549);
    }
    pole(-5.8,edge-1.8,9.45,4,2.7);
    part(-5.8,7.6,edge-1.8,.62,.92,4,white);
    for(const f of [-1,1])panel(-5.8+f*.32,7.6,edge-1.8,4,.83,'ドライブスルー',f*Math.PI/2);
  }else if(name==='ツルハドラッグ'){
    pole(-16,edge-3,10.5,6,4);
    panel(14,5.5,front+.38,7,1.4,'処方せん受付');
  }
}

// Civic buildings along the west side of the street. Coordinates are world
// metres. East-facing windows run along Z, south-facing ones along X.
const civicSites=[[-44240,-15744],[-44314,-16433],[-44541,-17402],[-44206,-19386]];
function civicBuildings(height,box,face){
  const east=Math.PI/2,wall=0xe5e5e5,stone=0xb3b3b3,steel=0x636363;
  function block(x1,z1,x2,z2,top,color){
    const x=(x1+x2)/2,z=(z1+z2)/2,w=x2-x1,d=z2-z1;
    box(x,(top-2)/2,z,w,top+2,d,color,true);
    box(x,top+.12,z,w+.18,.24,d+.18,ROOF);
  }
  function pane(x,y,z,w,h,n,angle=east,glass=[0x6d6d6d,0x595959]){
    const c=Math.cos(angle),s=Math.sin(angle);
    const bar=(u,v,Y,W,H,D,color)=>box(x+u*c+v*s,Y,z-u*s+v*c,W,H,D,color,false,angle);
    bar(0,.035,y,w,h,.105,0x393939);
    for(let i=0;i<n;i++)bar(w*((i+.5)/n-.5),.105,y,w/n-.092,h-.15,.052,i%3===0?glass[0]:glass[1]);
    if(h>1.5)bar(0,.15,y+h*.22,w,.074,.07,0x373737);
    bar(0,.1,y-h/2,w+.14,.09,.29,0xd1d1d1);
  }
  function stairs(x,z,top,width,count){
    for(let i=0;i<count;i++){
      const y=top-i*.165;
      box(x+i*.34,y-.6,z,.35,1.2,width,i%2?stone:0xbcbcbc,true);
    }
  }
  function post(x,z,top,size=.17){
    const foot=height(x,z)-.15;
    box(x,(foot+top)/2,z,size,top-foot,size,zinc,true);
  }
  function beam([x,y,z],[u,v,w],r,color=steel){
    const dx=u-x,dy=v-y,dz=w-z;
    box((x+u)/2,(y+v)/2,(z+w)/2,r,r,Math.hypot(dx,dy,dz),color,false,
      Math.atan2(dx,dz),-Math.atan2(dy,Math.hypot(dx,dz)));
  }
  // NTT: three-storey street wing, exchange and a tapered steel lattice.
  block(-4430.8,-1593.7,-4387.7,-1576.4,18.55,wall);
  block(-4460.3,-1594.1,-4430.8,-1554.8,23.3,0xdadada);
  block(-4426,-1591,-4419,-1582,20.15,wall);
  for(const y of [12.65,16.33])for(const z of [-1590.8,-1585.1,-1579.4])
    pane(-4387.7,y,z,3.73,1.92,4);
  for(const y of [8.82,12.65,16.33])for(const x of [-4391,-4397,-4405,-4412,-4419,-4426])
    pane(x,y,-1576.4,3.3,1.83,4,0);
  for(const y of [12.5,16.6,20.6])for(const z of [-1573,-1567,-1560])
    pane(-4430.8,y,z,2.8,1.34,3);
  for(const y of [11.66,15.76,19.76])box(-4430.2,y,-1567,1.36,.18,3.9,zinc);
  pane(-4430.8,8.93,-1566,5.25,3.67,4);
  pane(-4387.7,8.44,-1588,10,2.96,6);
  pane(-4387.7,8.51,-1579.5,3.65,3.73,3);
  box(-4386.91,10.61,-1585,1.79,.69,17.44,0x8a8a8a);
  face(-4386,10.61,-1579.6,east,1.77,.52,'NTT');
  stairs(-4387.5,-1585,6.88,17.2,6);
  // Glazed telephone booth at the edge of the forecourt.
  const booth=height(-4386,-1574.8);
  box(-4386,booth+1.2,-1574.8,1.02,2.41,1.02,0x858585,true);
  for(const i of [-.5,.5])for(const j of [-.5,.5])box(-4386+i,booth+1.2,-1574.8,.065,2.42,.065,black);
  box(-4386,booth+2.48,-1574.8,1.16,.17,1.16,ROOF);
  const point=(x,y,z)=>[-4444+x,23.45+y,-1573+z];
  const stages=[[0,6],[5,3.8],[10,3],[15,2.6],[20,2.5],[25,2.3],[30,2.1],[34,1.85]];
  const leg=(i,[y,r])=>point(i%4<2?r:-r,y,(i+1)%4<2?r:-r);
  for(let j=1;j<stages.length;j++)for(let i=0;i<4;i++){
    const a=leg(i,stages[j-1]),b=leg(i+1,stages[j-1]),c=leg(i,stages[j]),d=leg(i+1,stages[j]);
    beam(a,c,.26);beam(c,d,.19);beam(a,d,.125);beam(b,c,.125);
  }
  for(const [y,r] of [[14,7.1],[21,6.9],[27,6.5],[33,5.9]]){
    const rim=(i,h)=>point(Math.cos(i*Math.PI/4)*r,h,Math.sin(i*Math.PI/4)*r);
    for(let i=0;i<8;i++){
      const p=rim(i,y),q=rim(i+1,y);
      beam(point(0,y,0),p,.22);
      if(y>14){beam(p,rim(i,y-2.4),.13);beam(rim(i,y-2.4),rim(i+1,y-2.4),.18);}
      beam(point((p[0]+4444)*.44,y-2,(p[2]+1573)*.44),p,.15);
      beam(p,q,.41);beam(rim(i,y+1.45),rim(i+1,y+1.45),.095);
      for(let j=0;j<4;j++){
        const x=p[0]+(q[0]-p[0])*j/4,z=p[2]+(q[2]-p[2])*j/4;
        beam([x,p[1],z],[x,p[1]+1.45,z],.074);
      }
    }
  }
  beam(point(0,30,0),point(0,37.8,0),.24);
  // Cultural centre: staggered auditorium roofs, recessed lobby and plaza.
  block(-4467,-1669.9,-4431.8,-1607,20,0x805537);
  block(-4467,-1623,-4432,-1607,25,0x805537);
  block(-4463,-1659,-4435,-1629,22.7,0x805537);
  block(-4431.8,-1679.8,-4413.7,-1610.6,16.27,0x805537);
  block(-4413.7,-1645.5,-4395.8,-1613.4,15.75,0x805537);
  pane(-4395.8,10.4,-1637,6.1,4.2,5,east,[0x8899ad,0x72839a]);
  pane(-4395.8,8.12,-1626,3.3,1.28,3,east,[0x788695,0x617080]);
  pane(-4413.7,12.67,-1662.4,33,1.96,24,east,[0x8da5c0,0x7d96b5]);
  for(let j=0;j<5;j++)pane(-4413.7,7.83,-1649.4-j*6.6,6.08,4.15,5,east,[0x536069,0x414a51]);
  box(-4412.6,10.18,-1659,2.43,.72,9.71,0x352e36);
  face(-4411.36,10.18,-1659,east,6.12,.52,'稚内総合文化センター');
  for(const z of [-1654.4,-1663.6])box(-4411.8,7.68,z,.55,4.87,.55,0x372e32,true);
  box(-4408.6,5.33,-1659,10.1,.98,22,0xbb9583,true);
  stairs(-4403.4,-1659,5.79,22,6);
  for(const z of [-1650,-1668]){
    beam([-4403.6,6.68,z],[-4401.4,5.78,z],.08);
    beam([-4403.6,5.72,z],[-4403.6,6.68,z],.08);
    beam([-4401.4,4.79,z],[-4401.4,5.78,z],.08);
  }
  for(const [z,len] of [[-1629,34],[-1674,8]]){
    box(-4391,5.18,z,5.6,1.55,len,0x945e50,true);
    box(-4391,5.99,z,5.12,.25,len-.5,0x546b49);
    // 生け垣は、レンガの枠の両端から 50cm 内側までに等分して並べる
    const n=Math.round((len-1)/2.2),step=(len-1)/n;
    for(let i=0;i<n;i++)box(-4391,6.23+.11*Math.cos(1+i*2.2),z-len/2+.5+(i+.5)*step,3.43,.64,step-.08,0x465d3f);
  }
  for(const z of [-1644,-1673]){
    post(-4388, z,10.21);
    box(-4388,10.4,z,.52,.55,.52,white);
  }
  // The newer city hall faces the road with a covered drive on the south.
  block(-4423,-1770,-4387,-1728,20.9,0x909090);
  block(-4418,-1761,-4397,-1738,23.14,stone);
  for(let i=0;i<4;i++){
    const y=7.26+3.86*i;
    for(let k=0;k<6;k++)pane(-4387,y,-1734-k*5.85,4.15,2.26,4);
    for(let k=0;k<5;k++)pane(-4419+k*6.84,y,-1728,5.74,2.23,6,0);
    box(-4405,y+1.88,-1749,36.46,1.42,42.48,wall);
  }
  box(-4405,9.39,-1724.7,35.6,1.25,7.17,wall);
  for(const x of [-4421,-4412,-4398,-4389]){
    const floor=height(x,-1722);
    box(x,(floor+9)/2,-1722,.77,9.5-floor,.77,0x999999,true);
  }
  pane(-4405,7.05,-1727.84,9,3.42,7,0);
  face(-4405,9.4,-1721.1,0,4.6,.72,'稚内市役所');
  for(const z of [-1727,-1724.5,-1722])post(-4386,z,17,.12);
  box(-4385,5.11,-1724,1.02,1.77,10,0x878787,true);
  face(-4384.46,5.38,-1724,east,4.38,.68,'稚内市役所');
  // Post office, paired sashes, ground-floor canopy and projecting postal sign.
  block(-4436.4,-1951,-4397,-1920,16.92,0xb0b0b0);
  block(-4436.4,-1958.4,-4408.6,-1951,15.98,stone);
  block(-4420,-1946,-4408,-1930,19.19,zinc);
  for(let j=0;j<3;j++){
    const y=6.61+j*3.94;
    for(let k=0;k<10;k++)pane(-4433.64+k*3.76,y,-1920,2.03,2.13,2,0);
    for(let k=0;k<7;k++)pane(-4397,y,-1924.6-k*3.82,2.16,j?2.14:3.22,2);
  }
  box(-4395.42,8.63,-1935,3.42,.83,28.67,steel);
  face(-4393.66,8.63,-1937,east,5.69,.71,'稚内郵便局');
  pane(-4396.8,6.49,-1938,4.35,3.74,4);
  stairs(-4396.72,-1938,4.89,6.65,4);
  box(-4401.45,12.55,-1919.71,1.56,5.44,.54,white);
  face(-4401.45,12.55,-1919.43,0,1.49,5.25,'〒');
  box(-4392,5.12,-1923,.83,1.63,.76,steel,true);
  face(-4391.56,5.66,-1923,east,.44,.41,'〒');
  box(-4391.57,5.38,-1923,.05,.12,.51,black);
}

// Curved facades and roofs along the harbour.
// share a single mesh, with separate collision ellipses at ground level.
const roundHalls=[[-4015,-2117,16,26],[-4003,-2032,22,16.5],[-3958,-2032,21,16.5]];
function waterfront(group,box,face){
  const xyz=[],colors=[],tint=new T.Color(),tau=Math.PI*2;
  const wall=0xe7e7e7,glass=0x777777,rim=0x999999;
  function tri(a,b,c,color){
    tint.set(color);
    for(const [x,y,z] of [a,b,c]){
      xyz.push(x+4000,y,z+2100);
      colors.push(tint.r,tint.g,tint.b);
    }
  }
  function quad(a,b,c,d,color){
    tri(a,b,c,color);tri(c,d,a,color);
  }
  function wing(x,z,w,d,h,color){
    box(x,h/2,z,w,h,d,color,true);
    box(x,h+.11,z,w+.14,.24,d+.14,ROOF);
  }
  function doors(x,z,w,h,n){
    box(x,1.9+h/2,z,.16,h,w,black);
    for(let i=0;i<n;i++)box(x-.1,1.9+h/2,z+w*((i+.5)/n-.5),.09,h-.22,w/n-.11,0x606060);
    box(x-.17,1.9+h*.74,z,.08,.09,w,zinc);
  }
  // Low ballroom wing, with the tower rising above a wider elliptical lobby.
  wing(-4011,-2154,40,31,15.8,wall);
  wing(-4028,-2150,18,19,13.5,0xdbdbdb);
  wing(-3993,-2153,15,17,12.4,wall);
  box(-4037.1,8.4,-2150,.26,3.2,19,0xc6c6c6);
  for(let j=0;j<5;j++)box(-4031.08,12.38,-2168+j*1.5,.18,1.8,1.4,glass);
  const ring=(u,y,rx,rz)=>[-4015-rx*Math.cos(u),y,-2117+rz*Math.sin(u)];
  function band(a,b,low,high,rx,rz,col){
    quad(ring(a,low,rx,rz),ring(b,low,rx,rz),ring(b,high,rx,rz),ring(a,high,rx,rz),col);
  }
  for(let i=0;i<64;i++){
    const a=i*tau/64,b=(i+1)*tau/64;
    band(a,b,0,12.6,16,26,wall);
    if(i%2===0)band(a,a+.024,7.1,10.4,16.06,26.06,glass);
    band(a,b,6.15,6.7,16.44,26.44,ROOF);
    quad(ring(a,6.7,16.44,26.44),ring(b,6.7,16.44,26.44),ring(b,6.7,16,26),ring(a,6.7,16,26),wall);
    tri([-4015,12.6,-2117],ring(a,12.6,16,26),ring(b,12.6,16,26),ROOF);
    band(a,b,12.5,45,13.8,20,wall);
    for(let j=0;j<9;j++){
      const y=13.8+j*3.3;
      band(a,b,y,y+1.34,13.86,20.06,i%2===0?(i%6===0?0x848484:0x747474):0xcfcfcf);
    }
    band(a,b,43.5,45.3,13.93,20.13,i%7===0?zinc:0x696969);
    const crest=u=>ring(u,50.8+2.55*Math.cos(u+.4),14,20.2);
    quad(ring(a,45.3,14,20.2),ring(b,45.3,14,20.2),crest(b),crest(a),wall);
    tri([-4015,50.8,-2117],crest(a),crest(b),ROOF);
  }
  for(const angle of [-.92,-.59,-.27]){
    const [x,,z]=ring(angle,0,14,20.2);
    const top=51.25+2.55*Math.cos(angle+.4);
    box(x,(top+12.56)/2,z,.91,top-12.56,.63,0xd2d2d2,false,angle);
  }
  box(-4030.7,4.14,-2117,1.35,4.75,12,0xcccccc,true);
  doors(-4031.42,-2117,10.5,4,8);
  for(const [y,w,d,col] of [[6.04,10,19,wall],[6.49,10.22,19.24,ROOF],[6.88,9.65,18.92,wall]])
    box(-4035.1,y,-2117,w,.45,d,col);
  for(const z of [-2124.4,-2109.6])box(-4038.5,3.74,z,.94,4.62,.94,glass,true);
  const [sx,sy,sz]=ring(.63,11.48,16.32,26.32);
  face(sx,sy,sz,-Math.PI/2+.42,7.1,.95,'SURFEEL HOTEL WAKKANAI');
  // Two offset arched halls at Suimukan, with standing seams and skylights.
  wing(-3991.5,-2059.3,64,13.3,6.55,0xd3d3d3);
  wing(-3981,-2034,20.8,39,5.29,0xcdcdcd);
  for(const [index,[x,z,rx,rz]] of roundHalls.slice(1).entries()){
    const rise=index?9:12.3,base=5.86;
    const point=(i,j,lift=0)=>{
      const u=tau*i/48,t=Math.PI*j/32;
      return [x+rx*Math.cos(u)*Math.cos(t),base+(rise+lift)*Math.sin(t),z+rz*Math.sin(u)*Math.cos(t)];
    };
    for(let i=0;i<48;i++){
      const a=point(i,0),b=point(i+1,0);
      quad([a[0],0,a[2]],[b[0],0,b[2]],b,a,i%3===1?0x858585:0xcfcfcf);
      for(let j=0;j<16;j++){
        const color=j>8&&j<13&&(i%12===2||i%12===3)?0xe2e2e2:0x888888;
        quad(point(i,j),point(i+1,j),point(i+1,j+1),point(i,j+1),color);
        if(i%2===0)quad(point(i,j,.13),point(i+.08,j,.13),point(i+.08,j+1,.13),point(i,j+1,.13),ROOF);
      }
      if(i%2===0)box(a[0],3.67,a[2],.27,4.6,.27,zinc);
    }
  }
  wing(-4027.1,-2059.3,7.6,7.1,5.43,0xcecece);
  doors(-4030.97,-2059.3,6.5,3.46,5);
  const arch=(i,x,r)=>[x,5.46+r*Math.sin(i*Math.PI/20),-2059.3+r*Math.cos(i*Math.PI/20)];
  for(let i=0;i<20;i++){
    quad(arch(i,-4033,3.85),arch(i+1,-4033,3.85),arch(i+1,-4015,3.85),arch(i,-4015,3.85),0x909090);
    quad(arch(i,-4033,3.85),arch(i+1,-4033,3.85),arch(i+1,-4033,3.57),arch(i,-4033,3.57),wall);
    tri([-4031,5.46,-2059.3],arch(i,-4031,3.85),arch(i+1,-4031,3.85),zinc);
  }
  for(const z of [-2063,-2055.6])box(-4032.6,3.58,z,.27,4.16,.27,zinc,true);
  face(-4031.21,5,-2059.3,-Math.PI/2,2.1,.49,'水夢館');
  box(-3978,7.56,-2015.6,1.76,15.1,1.76,0xa8a8a8,true);
  box(-3978,15.23,-2015.6,1.92,.31,1.92,glass);
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  g.computeVertexNormals();
  const mesh=new T.Mesh(g,new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}));
  mesh.position.set(-1700,0,-2550);
  group.add(mesh);
}

export function retailStrip(root, height) {
  const places=[];
  // Use solid building walls only. Poles, signs and petrol pumps do not count.
  function record(name,start){
    for(let i=start;i<blocks.length;i++){
      const [x,z,a,b,c,s]=blocks[i];
      if(a>=2 && b>=2)places.push([name,x,z,a,b,c,s]);
    }
  }
  const group = new T.Group();
  group.name = 'Route 40 shops';
  group.position.set(-2300, 0, 450);
  root.add(group);
  const boxes = [],
    blocks = [],
    dummy = new T.Object3D();
  const glass = 0x527084;
  function box(x, y, z, w, h, d, color, solid = false, yaw = 0, pitch = 0) {
    dummy.rotation.set(pitch,yaw,0,'YXZ');
    dummy.position.set(x + 2300, y, z - 450);
    dummy.scale.set(w, h, d);
    dummy.updateMatrix();
    boxes.push([dummy.matrix.clone(), color]);
    if (solid) blocks.push([x, z, w / 2, d / 2, Math.cos(yaw), Math.sin(yaw)]);
  }
  const signs=new Map();
  function face(x,y,z,angle,w,h,title){
    const mat=signFace(title);
    if(!signs.has(mat))signs.set(mat,[]);
    dummy.position.set(x+2300+.035*Math.sin(angle),y,z-450+.035*Math.cos(angle));
    dummy.rotation.set(0,angle,0);
    dummy.scale.set(w,h,1);
    dummy.updateMatrix();
    signs.get(mat).push(dummy.matrix.clone());
  }
  function boards(x, y, z, w, h, d, title, color) {
    box(x, y, z, w, h, d, color);
    for (const f of [-1, 1]) {
      face(x, y, z + (f * d) / 2, f === 1 ? 0 : Math.PI, w, h, title);
      if (d > 1) face(x + (f * w) / 2, y, z, (f * Math.PI) / 2, d, h, title);
    }
  }
  function post(x, z, top, width = 0.27, tint = zinc) {
    const low = height(x, z) - 0.2;
    box(x, (low + top) / 2, z, width, top - low, width, tint, true);
  }
  function pylon(x, z, w, h, top, title, tint) {
    const y = height(x, z) + top;
    for (const side of [-1, 1]) post(x, z + side * w * 0.31, y - h / 2);
    box(x, y, z, 0.48, h, w, tint);
    for (const f of [-1, 1]) face(x + 0.24 * f, y, z, (f * Math.PI) / 2, w, h, title);
  }
  function arches(x, y, z, size, angle) {
    const path = new T.CurvePath();
    for (const u of [-0.5, 0]) {
      const p = (dx, dy) => new T.Vector3((u + dx) * size, dy * size, 0);
      path.add(new T.CubicBezierCurve3(p(0, 0), p(0.035, 1.06), p(0.465, 1.06), p(0.5, 0)));
    }
    const m = new T.Mesh(
      new T.TubeGeometry(path, 40, size * 0.046, 6, false),
      new T.MeshBasicMaterial({ color: 0xffc525 }),
    );
    m.rotation.y = angle;
    m.position.set(x + 2300, y, z - 450);
    group.add(m);
  }
  for (const [key, [type, w, d, f, yaw = 0]] of stores) {
    const [x, z] = key.split(',').map((v) => Number(v) / 10),
      y = height(x, z);
    const front = z + (f * d) / 2,
      ang = f === 1 ? 0 : Math.PI;
    const h = { shoes: 6.9, aoyama: 8.1, daiso: 9, burger: 5.4, au: 6.5, Seicomart: 4.25, COROLLA: 6.2 }[
      type
    ];
    const tint = {
      shoes: 0xd6d7d7,
      aoyama: 0xe8e7e2,
      daiso: 0xd6cabb,
      burger: 0xb89e89,
      au: white,
      Seicomart: black,
      COROLLA: 0xd8d9d8,
    }[type];
    box(x, y + h / 2 - 0.5, z, w, h + 1, d, tint, true, yaw);
    const title={shoes:'東京靴流通センター',aoyama:'洋服の青山',daiso:'ダイソー',burger:'マクドナルド',au:'au',COROLLA:'トヨタカローラ'}[type];
    if(title)record(title,blocks.length-1);
    box(x, y + h, z, w + 0.3, 0.27, d + 0.3, zinc, false, yaw);
    const cs = f * Math.cos(yaw),
      sn = f * Math.sin(yaw);
    const point = (u, v) => [x + u * cs + (v + d / 2) * sn, z - u * sn + (v + d / 2) * cs];
    function local(dx, dy, dz, bw, bh, bd, c) {
      const [u, v] = point(dx, dz);
      box(u, y + dy, v, bw, bh, bd, c, false, yaw);
    }
    function frontSign(dx, dy, dz, bw, bh, text) {
      const [u, v] = point(dx, dz);
      face(u, y + dy, v, ang + yaw, bw, bh, text);
    }
    function glazing(cx, len, bottom, gh, side = 0) {
      const n = Math.max(2, Math.round(len / 1.8));
      function bar(u, a, width, b, c, depth) {
        if (!side) local(cx + u, a, 0.09, width, b, depth, c);
        else local(side * (w / 2 + 0.09), a, cx + u, depth, b, width, c);
      }
      bar(0, bottom + gh / 2, len, gh, glass, 0.16);
      bar(0, bottom + gh * 0.78, len, gh * 0.4, 0x91acb8, 0.19);
      for (let i = 0; i <= n; i++) bar((i / n - 0.5) * len, bottom + gh / 2, 0.085, gh, white, 0.26);
      bar(0, bottom + gh * 0.72, len, 0.095, white, 0.27);
    }
    if (type === 'au') {
      glazing(0, 7.7, 0.15, 2.55);
      local(0, 3.14, 0.13, w, 0.87, 0.35, 0xf36321);
      frontSign(0, 3.14, 0.32, 1.85, 0.87, 'au');
      local(-w / 2, 4.65, -4.5, 0.12, 1, 2.2, glass);
      pylon(-2604, 429, 2.9, 2.85, 8.5, 'au', orange);
    } else if (type === 'Seicomart') {
      glazing(0, 10.8, 0.24, 2.6);
      local(0, 3.19, 0.48, 12.2, 0.78, 1.25, white);
      local(0, 3.19, 1.12, 12.2, 0.48, 0.08, orange);
      frontSign(0, 3.19, 1.19, 3.65, 0.76, 'Seicomart');
      for (const u of [-4, 0, 4]) local(u, 1.53, 0.27, 0.19, 2.98, 0.35, black);
      const sy = height(-2577, 410) + 9;
      post(-2577, 410, sy, 0.23, black);
      box(-2577, sy, 410, 0.31, 3.45, 1.72, orange);
      for (const side of [-1, 1])
        face(-2577 + side * 0.16, sy, 410, (side * Math.PI) / 2, 1.72, 3.45, 'Seico pole');
    } else if (type === 'COROLLA') {
      glazing(0, 22.9, 0.22, 4.32);
      glazing(-7, 12.6, 0.22, 4.32, -1);
      for (const [dy, tone] of [
        [5.12, 0xf57a29],
        [5.53, 0xe05223],
      ]) {
        local(0, dy, 0.18, w, 0.27, 0.46, tone);
        local(-12, dy, -6, 0.35, 0.27, 12, tone);
      }
      frontSign(0, 5.36, 0.44, 5.5, 1.05, 'COROLLA');
      for (const v of [-18, -24, -30]) {
        local(-12, 2.1, v, 0.22, 4.4, 5.2, zinc);
        local(-12.15, 2.6, v, 0.15, 1.2, 5, glass);
      }
      pylon(-2685, 411.5, 7, 2.35, 13.1, 'COROLLA', orange);
    } else if (type === 'shoes') {
      glazing(0, 14, 0.22, 3);
      glazing(-11, 20, 0.22, 3, 1);
      local(0, 5.23, 0.1, w, 3.37, 0.4, red);
      frontSign(0, 5.23, 0.32, w, 3.36, '東京靴流通センター');
      local(w / 2 + 0.1, 5.23, -d / 2, 0.4, 3.37, d, red);
      face(x + w / 2 + 0.32, y + 5.23, z, Math.PI / 2, d, 3.36, '東京靴流通センター');
      local(0, 3.47, 0.44, w + 0.85, 0.52, 1.55, 0x555967);
      local(w / 2 + 0.4, 3.47, -d / 2, 1.5, 0.52, d + 0.9, 0x555967);
      frontSign(w / 2 - 1.6, 5.24, 0.36, 3.1, 3.3, 'SHOES');
      boards(x + w / 2 - 3.33, y + 10.68, front - 3.34, 6.9, 7.48, 6.9, '靴', red);
    } else if (type === 'aoyama') {
      glazing(0, 22, 0.18, 3.75);
      glazing(-8, 13, 0.22, 3.6, -1);
      local(0, 7.8, 0, w, 0.22, 0.35, blue);
      local(5, 4.54, 0.87, 13, 1.13, 2.14, blue);
      frontSign(5, 4.54, 1.96, 11, 1.1, '洋服の青山');
      for (const a of [-0.9, 10.9]) post(x + a * f, front + 1.54 * f, y + 4.1, 0.15, white);
      local(5, 9.42, -6, 11.45, 2.9, 11.45, white);
      boards(x - 5, y + 15.1, front + 6, 11.5, 9.1, 11.5, '青山', blue);
    } else if (type === 'daiso') {
      glazing(0, 10, 0.15, 3.43);
      glazing(0, 10, 4.56, 3.2);
      for (const dy of [0.2, 4.56]) glazing(-11, 19, dy, 3.2, -1);
      local(0, 8.27, 0.24, 9.4, 1.72, 0.7, pink);
      frontSign(0, 8.27, 0.61, 9.4, 1.72, 'DAISO');
      frontSign(0, 2.35, 0.27, 4.8, 1.05, 'DAISO');
      face(x + w / 2 + 0.24, y + 8.16, front + 5, Math.PI / 2, 9.8, 1.65, 'DAISO');
      pylon(-2340, 469.5, 6.5, 4.05, 11.8, 'DAISO', pink);
      pylon(-2335.5, 470, 1.7, 1.65, 6.6, 'P', blue);
    } else {
      local(1, 2.71, 0.1, w - 2, 5.62, 0.5, black);
      local(0, 3.14, 0.72, w - 2, 0.41, 1.65, white);
      local(7.6, 2.8, 0.45, 1.7, 5.94, 0.6, red);
      local(0, 5.52, -d / 2, 3.3, 1.3, 4, zinc);
      local(-5, 5.56, -1.4, 1.47, 1.48, 3.4, black);
      local(0.3, 1.7, 0.44, 9.5, 2.13, 0.17, glass);
      for (let i = -4; i <= 4; i += 2) local(i + 0.3, 1.69, 0.56, 0.09, 2.14, 0.14, black);
      glazing(-10, 13, 0.39, 2.53, -1);
      frontSign(-1.4, 4.67, 0.39, 9.5, 1.55, 'McDonald’s');
      arches(x + 7.6 * f, y + 4.1, front + 0.83 * f, 1.22, ang);
      const px = -2141.7,
        pz = 486.8,
        py = height(px, pz) + 12.4;
      post(px, pz, py, 0.49, black);
      box(px, py, pz, 0.58, 1.88, 4.5, black);
      for (const side of [-1, 1]) face(px + side * 0.29, py, pz, (side * Math.PI) / 2, 4.5, 1.88, 'drive');
      arches(px, py + 0.92, pz, 4.1, Math.PI / 2);
    }
  }
  {
    // ENEOS west of the shoe shop. The OSM roof polygon must not block the pumps.
    const x = -2448.4,
      z = 411.3,
      y = height(x, z);
    box(x, y + 5.51, z, 17.9, 0.48, 14.3, white);
    box(x, y + 6.08, z, 18.08, 0.9, 14.5, eneos);
    for (const side of [-1, 1]) face(x + side * 9.05, y + 6.08, z, (side * Math.PI) / 2, 4, 0.88, 'ENEOS');
    face(x, y + 6.08, z + 7.29, 0, 4.5, 0.88, 'ENEOS');
    for (const a of [-4.8, 4.8]) {
      const px = x + a;
      for (const b of [-4.5, 4.5]) post(px, z + b, y + 5.45, 0.46, white);
      box(px, y + 0.05, z, 1.38, 0.39, 6.65, zinc, true);
      for (const b of [-1.73, 1.73]) {
        box(px, y + 1.2, z + b, 0.8, 2.02, 1.35, white);
        box(px, y + 1.51, z + b, 0.87, 0.66, 1.36, black);
        box(px, y + 2.11, z + b, 0.95, 0.35, 1.47, orange);
      }
    }
    pylon(-2434.7, 428.2, 4.9, 1.56, 9.24, 'ENEOS', orange);
  }
  // ENEOS at the junction. Separate service bays and open forecourt.
  const x = -2254,
    z = 439,
    y = height(x, z),
    base = height(-2257, 418);
  box(-2257, base + 2.24, 418, 24, 5.48, 12, white, true);
  box(-2257, base + 5.04, 418, 24.2, 0.15, 12.2, ROOF);
  box(-2257, base + 4.58, 424, 24, 0.84, 0.28, blue);
  box(-2257, base + 4.08, 424, 24, 0.16, 0.28, orange);
  for (const bay of [-2266, -2260, -2254]) {
    box(bay, base + 1.92, 424.05, 5.1, 3.9, 0.18, black);
    box(bay, base + 3.25, 424.16, 5, 1.16, 0.14, zinc);
  }
  box(-2248, base + 1.86, 424.08, 5, 3.24, 0.2, glass);
  box(x, y + 5.51, z, 25.8, 0.48, 16.8, white);
  box(x, y + 6.08, z, 26, 0.9, 17, eneos);
  for (const side of [-1, 1]) face(x + side * 13, y + 6.08, z, (side * Math.PI) / 2, 4, 0.88, 'ENEOS');
  face(x, y + 6.08, z + 8.5, 0, 4.5, 0.88, 'ENEOS');
  for (const a of [-8, 0, 8]) {
    const px = x + a;
    const ground = height(px, z);
    for (const b of [-4.5, 4.5]) post(px, z + b, y + 5.45, 0.46, white);
    box(px, ground - 0.08, z, 1.38, 0.54, 6.65, zinc, true);
    for (const b of [-1.73, 1.73]) {
      box(px, ground + 1.2, z + b, 0.8, 2.02, 1.35, white);
      box(px, ground + 1.51, z + b, 0.87, 0.66, 1.36, black);
      box(px, ground + 2.11, z + b, 0.95, 0.35, 1.47, orange);
    }
  }
  pylon(-2240, 455, 4.9, 2.1, 11.5, 'ENEOS', orange);
  boards(-2268, height(-2268, 451) + 5.4, 451, 6, 1.25, 0.4, 'ENEOS', orange);
  for (const u of [-2270.6, -2265.4]) post(u, 451, height(-2268, 451) + 5, 0.29);
  buildDealer(height,box,face);
  buildSubaru(height,box,face,group);
  buildBestHome(height,box,face);
  buildRamen(height,box,face);
  buildTwinSign(height,box,face);
  buildTwinTowerBlock(height,box,face,group);
  buildYakitori(height,box,face,group);
  for(const site of roadsideLandmarks){
    const start=blocks.length;
    buildRoadsideLandmark(site,height,box,face,group);
    if(site.name==='Seicomart')continue;
    const label={DAIHATSU:'ダイハツ',MARUHAN:'マルハン',LAWSON:'ローソン '+site.branch+'店',Victoria:'ヴィクトリア'}[site.name]||site.name;
    record(label,start);
  }
  waterfront(group,box,face);
  civicBuildings(height,box,face);
  const firstSaijo=blocks.length;
  buildSaijo(height,box,face,group);
  record('スーパー西條',firstSaijo);
  for(const site of forecourts){
    const start=blocks.length;
    buildForecourt(site,height,box,face);
    record(site.brand===site.name||site.name==='給油所'?site.name:(site.brand||'ENEOS')+' '+site.name,start);
  }
  // One draw per visible sign design. Matrices are relative to the shop group.
  const panels=[],plane=new T.PlaneGeometry(),local=new T.Vector3();
  for(const [mat,list] of signs){
    const panel=new T.InstancedMesh(plane,mat,list.length);
    panel.frustumCulled=false;
    group.add(panel);
    panels.push([panel,list]);
  }
  // Separate the small fittings from the silhouettes of distant buildings.
  const bins=new Map(),cube=new T.BoxGeometry(),mat=new T.MeshLambertMaterial();
  for(const pair of boxes){
    const m=pair[0],e=m.elements;
    const id=Math.floor(e[12]/320)*1024+Math.floor(e[14]/320);
    if(!bins.has(id))bins.set(id,[]);
    const {x,y,z}=local.setFromMatrixScale(m);
    pair.push(Math.max(x*y,y*z,x*z)>18 || y>5);
    bins.get(id).push(pair);
  }
  const shops=[];
  for(const items of bins.values()){
    items.sort((a,b)=>Number(b[2])-Number(a[2]));
    const batch=new T.InstancedMesh(cube,mat,items.length);
    items.forEach(([m,c],i)=>{batch.setMatrixAt(i,m);batch.setColorAt(i,new T.Color(c))});
    batch.computeBoundingBox();batch.computeBoundingSphere();
    group.add(batch);
    shops.push([batch,items.length,items.filter(a=>a[2]).length]);
  }
  function update(camera,aerial){
    local.copy(camera.position).sub(group.position);
    for(const [batch,full,shell] of shops){
      const d=batch.boundingBox.distanceToPoint(local);
      batch.count=d<340?full:shell;
      batch.visible=batch.count>0&&(aerial||d<1450);
    }
    for(const [panel,list] of panels){
      let n=0;
      for(const m of list){
        const e=m.elements,dx=local.x-e[12],dz=local.z-e[14];
        if(dx*dx+dz*dz+(local.y-e[13])**2>300**2||dx*e[8]+dz*e[10]<=0)continue;
        panel.setMatrixAt(n++,m);
      }
      panel.visible=n>0;panel.count=n;
      if(n)panel.instanceMatrix.needsUpdate=true;
    }
  }
  const nearby=new Map();
  for(const rect of blocks){
    const [x,z,a,b]=rect,r=Math.hypot(a,b);
    for(let i=Math.floor((x-r)/64);i<=Math.floor((x+r)/64);i++)
      for(let j=Math.floor((z-r)/64);j<=Math.floor((z+r)/64);j++){
        const key=i*1024+j;
        if(!nearby.has(key))nearby.set(key,[]);
        nearby.get(key).push(rect);
      }
  }
  function hits(x,z,r){
    for(let i=Math.floor((x-r*1.42)/64);i<=Math.floor((x+r*1.42)/64);i++)
      for(let j=Math.floor((z-r*1.42)/64);j<=Math.floor((z+r*1.42)/64);j++)
        for(const [u,v,a,b,c,s] of nearby.get(i*1024+j)||[])
          if(Math.abs((x-u)*c-(z-v)*s)<a+r&&Math.abs((x-u)*s+(z-v)*c)<b+r)return true;
    return false;
  }
  const atHarbour=(x,z,r)=>x>-4050-r&&x<-3930+r&&z>-2180-r&&z<-2000+r;
  const blocked=(x, z, r=0) =>
    (atHarbour(x,z,r)&&roundHalls.some(([u,v,a,b])=>((x-u)/(a+r))**2+((z-v)/(b+r))**2<1)) ||
    (atHarbour(x,z,r) || (x > -2760 && x < -2119 && z > 380 && z < 525) ||
      (Math.abs(x-saijo.x)<75+r && Math.abs(z-saijo.z)<66+r) ||
      (x>-4475-r && x<-4379+r && z>-1965-r && z<-1548+r) ||
      roadsideLandmarks.some(site => Math.abs(x-site.x)<65+r && Math.abs(z-site.z)<65+r) ||
      forecourts.some(site => Math.abs(x-site.x)<36+r && Math.abs(z-site.z)<36+r)) &&
    hits(x,z,r);
  return {blocked,update,places};
}

const stationBuildings = new Set(forecourts.flatMap(site => (site.replace || []).map(pair => pair.join(','))));
const landmarkBuildings = new Set(roadsideLandmarks.map(({x,z})=>Math.round(x*10)+','+Math.round(z*10)));
export function isShop(x, z) {
  if ((x===-40173 && z===-21354)||(x===-39836 && z===-20418)) return true;
  if (civicSites.some(([u,v])=>u===x && v===z)) return true;
  if (landmarkBuildings.has(x+','+z)) return true;
  if (x===-29599 && z===2639) return true;
  if (stationBuildings.has(x + ',' + z)) return true;
  if ((x === -42484 && z === -15838) || (x === -37068 && z === 2588) ||
      (x === -37169 && z === 2599)) return true;
  // White mark is an empty lot. The fuel canopy replaces a solid building.
  if ((x === -25928 && z === 4472) || (x === -24484 && z === 4113)) return true;
  return stores.has(x + ',' + z) || (x === -22553 && z === 4173) || (x === -22482 && z === 4387);
}

// 歩道と駐車場の間の草地をなくし、歩道まで駐車場の舗装をのばす(利用者の赤い線)
export const lotStrips=[[[-4069.25,-2186.25],[-4071,-2186.25],[-4071.75,-2122.75],[-4068.25,-2123]]];

export function shopPaving(drape, asphalt, paint) {
  for(const [x,z,u,v] of [[-4069,-2168,-4030,-2124],[-4043,-2124,-4030,-2086],
    [-4074,-2149,-4069,-2137],[-4074,-2097,-4043,-2086],[-4064,-2074,-4023,-2049],
    [-4073,-2066,-4064,-2055],[-4431,-1577,-4380,-1553],[-4390,-1595,-4381,-1577],
    [-4414,-1684,-4382,-1610],[-4465,-1728,-4384,-1686],[-4397,-1951,-4391,-1918]])
    drape([[x,z],[u,z],[u,v],[x,v]],asphalt);
  for(const site of roadsideLandmarks){
    if(!site.d) continue;
    if(site.name==='花いちもんめ'||site.name==='DAIHATSU'){
      const lot=site.name==='DAIHATSU'?[[-14,1],[27,1],[27,29.7],[-14,29.7]]:[[-19,-10],[18,-10],[18,35],[-19,35]];
      drape(lot.map(([u,v])=>world(site,u,v)),asphalt);
      continue;
    }
    const {w,edge}=site, half=w/2+(site.name==='MARUHAN'?10:1);
    drape([[-half,0],[half,0],[half,edge],[-half,edge]].map(([u,v])=>world(site,u,v)),asphalt);
  }
  drape([[49,-30],[75,-30],[75,46],[49,46]].map(([u,v])=>world(saijo,u,v)),asphalt);
  for (const site of forecourts) {
    const {left,right,curb}=site;
    const rear = site.name==='大黒' ? -16.7 : site.name==='北海道エネルギー' ? -16 : -10;
    drape([world(site,left,rear),world(site,right,rear),
      world(site,right,curb),world(site,left,curb)],asphalt);
  }
  for (const quad of [
    [
      [-2457, 401],
      [-2430, 401],
      [-2430, 436],
      [-2457, 432],
    ],
    [
      [-2616, 424],
      [-2600, 427],
      [-2600, 449],
      [-2616, 449],
    ],
    [
      [-2597, 390],
      [-2573, 394],
      [-2573, 423],
      [-2599, 419],
    ],
    [
      [-2739, 391],
      [-2676, 409],
      [-2682, 446],
      [-2747, 429],
    ],
    [
      [-2271, 411],
      [-2238, 411],
      [-2238, 463],
      [-2271, 458],
    ],
    [
      [-2405, 408],
      [-2374, 408],
      [-2374, 443],
      [-2405, 439],
    ],
    [
      [-2364, 461],
      [-2332, 466.5],
      [-2332, 505],
      [-2364, 505],
    ],
    [
      [-2326, 466],
      [-2290, 471.5],
      [-2290, 505],
      [-2326, 505],
    ],
    [
      [-2144, 482],
      [-2116, 483],
      [-2116, 535],
      [-2142, 535],
    ],
  ])
    drape(quad, asphalt);
  for (const [x, z, n] of [
    [-2597, 406, 7],
    [-2614, 427, 4],
    [-2379.8, 412, 7],
    [-2340, 478, 9],
    [-2321, 467.8, 4],
    [-2140, 490, 6],
    [-2140, 526, 6],
  ]) {
    for (let i = 0; i <= n; i++) {
      const v = x === -2379.8 || x === -2340,
        a = x + (v ? 0 : i * 2.6),
        b = z + (v ? i * 2.6 : 0);
      const w = v ? 5 : 0.105,
        d = v ? 0.105 : 5;
      drape(
        [
          [a, b],
          [a + w, b],
          [a + w, b + d],
          [a, b + d],
        ],
        paint,
      );
    }
  }
}
