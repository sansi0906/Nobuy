// utils/card.js
// 「又忍住一件」成果卡：canvas 2d 画 1080×1440 竖图，
// 交给 wx.showShareImageMenu 直接转发（不需要相册授权、不上传服务器）。
//
// 版面是「杂志左对齐」：120 的安全边、960 的版心右界，信息按列对齐。
// 金额是唯一的大字，其余全是灰阶小字，字号比例 168 : 44 : 30 : 24。

const W = 1080;
const H = 1440;
const PAD = 120;
const RIGHT = W - PAD; // 960

const COLORS = {
  ink: '#1B2329',
  ink2: '#5D6B74',
  ink3: '#93A1AA',
  line: '#DDE4E9',
  bg: '#F4F7F9',
  brand: '#CC5E3A'
};

const FONT = '-apple-system, "PingFang SC", "Helvetica Neue", sans-serif';

function loadImage(canvas, src) {
  return new Promise(resolve => {
    if (!canvas || typeof canvas.createImage !== 'function') {
      resolve(null);
      return;
    }
    const img = canvas.createImage();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

// 按「字」截断：emoji 算一个字，直接 slice 会把它切成半个字符（画出来是 �）
function clipChars(raw, max) {
  const chars = Array.from(String(raw == null ? '' : raw));
  return chars.length <= max ? chars.join('') : chars.slice(0, max - 1).join('') + '…';
}

// 一行字按版心自适应：先按目标字号量，超宽就往下收，最小 44px 为止。
// 金额从三位到六七位都要放得下，写死字号迟早溢出。
function fitFont(ctx, text, size, maxWidth, weight) {
  let s = size;
  ctx.font = (weight || 500) + ' ' + s + 'px ' + FONT;
  while (s > 44 && ctx.measureText(text).width > maxWidth) {
    s -= 4;
    ctx.font = (weight || 500) + ' ' + s + 'px ' + FONT;
  }
  return s;
}

// 同一基线里接几段不同颜色的字：数字染朱砂，后半句仍是墨色
function drawSegs(ctx, segs, x, y) {
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  let cur = x;
  segs.forEach(s => {
    ctx.fillStyle = s.color;
    ctx.font = (s.weight || 500) + ' ' + s.size + 'px ' + FONT;
    ctx.fillText(s.text, cur, y);
    cur += ctx.measureText(s.text).width;
  });
}

// 卡片上那两行字。抽成纯函数：canvas 画不出可断言的东西，
// 但「说什么话」这件事能测，以后再调文案不至于靠肉眼
function buildLines(opt) {
  const lead = '没有一时冲动下单';
  const qty = Number(opt.qty) > 1 ? Number(opt.qty) : 0;
  if (opt.hasMoney) {
    // 「1.23万」自带单位，再补「块」就重复成「1.23万 块」；后面留个空格免得万和还粘一起
    const raw = (opt.moneyWhole || '0') + (opt.moneyDec || '');
    const amount = /万|亿/.test(raw) ? raw + ' ' : raw + ' 块';
    return {
      lead,
      tail: qty
        ? [
          { text: qty + ' 件共 ', color: COLORS.ink, weight: 500 },
          { text: amount, color: COLORS.brand, weight: 600 },
          { text: '，都还在兜里~', color: COLORS.ink, weight: 500 }
        ]
        : [
          { text: amount, color: COLORS.brand, weight: 600 },
          { text: '还稳稳在兜里~', color: COLORS.ink, weight: 500 }
        ]
    };
  }
  // 金额空或 0：不说「没买挺好」（像评语），只说钱确实没动
  return { lead, tail: [{ text: '钱还稳稳在兜里~', color: COLORS.ink, weight: 500 }] };
}

async function paint(canvas, ctx, opt) {
  ctx.fillStyle = COLORS.bg;
  ctx.fillRect(0, 0, W, H);

  // 顶部：左 logo，右日期（120px 是涟漪还能读出线形的最小尺寸，再小就糊成灰影）
  const logo = await loadImage(canvas, opt.logoPath || '/images/logo.png');
  if (logo) ctx.drawImage(logo, PAD, 84, 120, 120);
  ctx.textAlign = 'right';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = COLORS.ink3;
  ctx.font = '400 28px ' + FONT;
  ctx.fillText(opt.dateText || '', RIGHT, 150);

  // 先说人话，数字落在第二行。
  // 原来是一句「忍住了」加一个 168px 的金额，像成绩单：数字很实，情绪很轻。
  // 改成一句话打头，钱跟在后面当注脚——金额再大也是「钱还在」，不是「我赢了」。
  const { lead, tail } = buildLines(opt);

  const size1 = fitFont(ctx, lead, 84, RIGHT - PAD, 500);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = COLORS.ink;
  ctx.font = '500 ' + size1 + 'px ' + FONT;
  ctx.fillText(lead, PAD, 412);

  const tailPlain = tail.map(s => s.text).join('');
  const size2 = fitFont(ctx, tailPlain, 84, RIGHT - PAD, 500);
  drawSegs(ctx, tail.map(s => Object.assign({}, s, { size: size2 })), PAD, 510);

  // 原来这里是三列「件数 / 冷静了 / 分类」的表格，像报价单；
  // 合成一行小结，信息一条不少，表格感没了
  const bits = [];
  if (opt.daysText) bits.push('冷静了 ' + opt.daysText);
  if (opt.qtyText) bits.push(opt.qtyText);
  if (opt.category) bits.push(opt.category);
  ctx.textAlign = 'left';
  ctx.fillStyle = COLORS.ink3;
  ctx.font = '400 32px ' + FONT;
  ctx.fillText(bits.join(' · '), PAD, 588);

  // 细线
  ctx.strokeStyle = COLORS.line;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(PAD, 668);
  ctx.lineTo(RIGHT, 668);
  ctx.stroke();

  // 记录名（有才画）
  if (opt.itemName) {
    ctx.fillStyle = COLORS.ink2;
    ctx.font = '400 32px ' + FONT;
    const name = clipChars(opt.itemName, 16);
    ctx.fillText('— ' + name, PAD, 744);
  }

  // 底部：左边一句 + 品牌，右下角小程序码（带静区，扫得出来）
  ctx.fillStyle = COLORS.ink2;
  ctx.font = '400 30px ' + FONT;
  ctx.fillText('想买的东西，先放一放再说', PAD, 1190);

  ctx.fillStyle = COLORS.ink3;
  ctx.font = '400 26px ' + FONT;
  ctx.fillText('念起且缓', PAD, 1262);

  const qr = await loadImage(canvas, opt.qrPath || '/images/miniprogram_qr_pad.png');
  if (qr) {
    ctx.textAlign = 'right';
    ctx.fillStyle = COLORS.ink3;
    ctx.font = '400 22px ' + FONT;
    ctx.fillText('微信扫码打开', RIGHT, 1054);
    ctx.drawImage(qr, RIGHT - 288, 1078, 288, 288);
  }
}

// 在页面里生成图片，resolve 出临时文件路径
function renderCard(page, canvasId, opt) {
  return new Promise((resolve, reject) => {
    const query = wx.createSelectorQuery().in(page);
    query.select('#' + canvasId).fields({ node: true, size: true }).exec(res => {
      const node = res && res[0] && res[0].node;
      if (!node) {
        reject(new Error('canvas-not-found'));
        return;
      }
      const ctx = node.getContext('2d');
      node.width = W;
      node.height = H;
      paint(node, ctx, opt)
        .then(() => {
          wx.canvasToTempFilePath({
            canvas: node,
            x: 0, y: 0, width: W, height: H,
            destWidth: W, destHeight: H,
            fileType: 'png',
            success: r => resolve(r.tempFilePath),
            fail: e => reject(e)
          });
        })
        .catch(reject);
    });
  });
}

module.exports = { renderCard, buildLines, CARD_W: W, CARD_H: H };
