/* ══════════════════════════════════════════════════════════════════════
   高中化学 3D 考点工作台 · 活体化学仪器交互脚本（chem-notebook-lab.js）
   1. 首屏滴定曲线手绘上墙 + 鼠标跟踪读数
   2. 索引卡 SOP 即时切换
   3. §2 酸碱滴定 pH 突跃显微镜（真实电荷守恒 pH 计算 + 玻璃锥形瓶实时变色 + 局部突跃放大）
   4. §3 墨绿黑板 SOP 切换
   5. §4 三大活体实验卡（3D 分子投影 / 气体活塞 / 焰色分光仪）
   ══════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ── 精确计算 0.100 mol/L NaOH 滴定 20.00 mL 0.100 mol/L HCl 的 pH ── */
  function calcTitrationPH(vNaOH) {
    const c = 0.1;
    const vAcid = 20.0;
    const vTotal = vAcid + vNaOH;
    const kw = 1e-14;
    const delta = (c * vAcid - c * vNaOH) / vTotal; // >0 酸过量, <0 碱过量
    let hPlus;
    if (delta >= 0) {
      hPlus = 0.5 * (delta + Math.sqrt(delta * delta + 4 * kw));
    } else {
      const ohMinus = 0.5 * (-delta + Math.sqrt(delta * delta + 4 * kw));
      hPlus = kw / ohMinus;
    }
    return -Math.log10(hPlus);
  }

  /* ── 1. 首屏背景手绘滴定曲线 + 鼠标跟踪 ── */
  function initHeroCurve() {
    const canvas = document.getElementById('chemHeroCanvas');
    const readout = document.getElementById('heroCurveReadout');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    let hoverV = 20.0;

    function draw() {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(rect.width * dpr));
      canvas.height = Math.max(1, Math.floor(rect.height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const w = rect.width;
      const h = rect.height;
      ctx.clearRect(0, 0, w, h);

      const padL = 72, padR = 40, padT = 56, padB = 46;
      const pw = Math.max(200, w - padL - padR);
      const ph = Math.max(160, h - padT - padB);
      const toX = v => padL + (v / 40) * pw;
      const toY = p => padT + (1 - p / 14) * ph;

      // 坐标轴
      ctx.strokeStyle = 'rgba(23, 25, 30, 0.16)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(padL, toY(7));
      ctx.lineTo(w - padR, toY(7));
      ctx.moveTo(toX(20), padT);
      ctx.lineTo(toX(20), h - padB);
      ctx.stroke();

      // 酚酞变色区带 (pH 8.2 ~ 10.0)
      ctx.fillStyle = 'rgba(219, 39, 119, 0.065)';
      ctx.fillRect(padL, toY(10.0), pw, toY(8.2) - toY(10.0));

      // 主滴定曲线
      ctx.strokeStyle = 'rgba(15, 118, 110, 0.55)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      for (let i = 0; i <= 400; i++) {
        const v = (i / 400) * 40;
        const p = calcTitrationPH(v);
        const x = toX(v), y = toY(p);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();

      // 等当点标注
      const eqX = toX(20), eqY = toY(7);
      ctx.fillStyle = '#D23A2A';
      ctx.beginPath();
      ctx.arc(eqX, eqY, 4.5, 0, Math.PI * 2);
      ctx.fill();

      // 鼠标跟踪点
      const hx = toX(hoverV);
      const hp = calcTitrationPH(hoverV);
      const hy = toY(hp);
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = 'rgba(210, 58, 42, 0.45)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(hx, h - padB);
      ctx.lineTo(hx, hy);
      ctx.lineTo(padL, hy);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = '#2447C9';
      ctx.beginPath();
      ctx.arc(hx, hy, 5, 0, Math.PI * 2);
      ctx.fill();

      if (readout) {
        readout.textContent = `滴定曲线实时读数 · V(NaOH) = ${hoverV.toFixed(2)} mL · pH = ${hp.toFixed(2)}`;
      }
    }

    const hero = canvas.closest('.clab-hero');
    if (hero) {
      hero.addEventListener('mousemove', e => {
        const r = canvas.getBoundingClientRect();
        const padL = 72, padR = 40;
        const rel = (e.clientX - r.left - padL) / Math.max(1, r.width - padL - padR);
        hoverV = Math.max(0, Math.min(40, rel * 40));
        draw();
      });
    }
    window.addEventListener('resize', draw);
    draw();
  }

  /* ── 2. 首屏索引卡 SOP 即时试跑 ── */
  const HERO_SOPS = [
    {
      name: '酸碱滴定误差分析',
      eq: 'c(待) = c(标) · V(标) / V(待)',
      sub: '0.10 mol/L NaOH 滴定未知浓度 HCl · 酚酞作指示剂',
      steps: [
        { t: '锁定标准公式，确定误差归因变量 V(标)', key: false },
        { t: '判断操作导致读数 V(标) 偏大还是偏小', key: true },
        { t: '核查仰视/俯视液面与尖嘴气泡方向', key: false },
        { t: '代回公式直接得出 c(待) 偏高或偏低', key: false }
      ]
    },
    {
      name: 'VSEPR 分子构型',
      eq: '价层电子对数 = σ 键数 + 孤电子对数',
      sub: '例：判断 SO₂ / NH₃ / H₂O 的空间构型与杂化方式',
      steps: [
        { t: '确定中心原子价电子数与配位原子数', key: false },
        { t: '算出孤电子对数 = (a − xb) / 2', key: true },
        { t: '由总对数定 VSEPR 模型与杂化轨道', key: false },
        { t: '扣去孤电子对，命名真实分子空间构型', key: false }
      ]
    },
    {
      name: '离子共存检验',
      eq: '审条件（强酸 / 强碱 / 无色）→ 排反应',
      sub: '四类禁忌：沉淀 · 气体 · 弱电解质 · 氧化还原/双水解',
      steps: [
        { t: '先圈隐含限制条件（pH、颜色、加 Al 放 H₂）', key: true },
        { t: '逐一排查复分解（生成沉淀、气体、水）', key: false },
        { t: '核查氧化还原（Fe³⁺/I⁻、H⁺+NO₃⁻/Fe²⁺）', key: false },
        { t: '复核双水解与络合反应，锁定唯一答案', key: false }
      ]
    }
  ];

  function initHeroCard() {
    const tabs = document.querySelectorAll('.clab-sop-tab');
    const eqMain = document.getElementById('heroSopEq');
    const eqSub = document.getElementById('heroSopSub');
    const stepList = document.getElementById('heroSopSteps');
    const stepCount = document.getElementById('heroSopCount');
    if (!tabs.length || !stepList) return;

    function render(idx) {
      const s = HERO_SOPS[idx] || HERO_SOPS[0];
      tabs.forEach((b, i) => b.classList.toggle('active', i === idx));
      if (eqMain) eqMain.textContent = s.eq;
      if (eqSub) eqSub.textContent = s.sub;
      if (stepCount) stepCount.textContent = `SOP 思维链 · 共 ${s.steps.length} 步`;
      stepList.innerHTML = s.steps.map((st, i) => `
        <li>
          <span class="clab-step-num">${i + 1}</span>
          <span>${st.t}</span>
          ${st.key ? '<span class="clab-key-pill">★ 关键一步</span>' : ''}
        </li>`).join('');
    }
    tabs.forEach((btn, i) => btn.addEventListener('click', () => render(i)));
    render(0);
  }

  /* ── 3. §2 酸碱滴定 pH 突跃显微镜 ── */
  function initTitrationMicroscope() {
    const flaskCv = document.getElementById('titrFlaskCanvas');
    const plotCv = document.getElementById('titrPlotCanvas');
    const slider = document.getElementById('titrSlider');
    const vOut = document.getElementById('titrVolOut');
    const phOut = document.getElementById('titrPhOut');
    const colOut = document.getElementById('titrColorOut');
    const stamp = document.getElementById('titrStamp');
    const indBtns = document.querySelectorAll('.clab-ind-btn');
    const microBtns = document.querySelectorAll('.clab-micro-btn');
    if (!flaskCv || !plotCv || !slider) return;

    let indicator = 'phenol'; // phenol | methyl
    let volume = 19.80;

    function getSolutionStyle(ph) {
      if (indicator === 'phenol') {
        if (ph < 8.0) return { rgba: 'rgba(226, 239, 248, 0.45)', label: '无色透明' };
        if (ph < 8.6) return { rgba: 'rgba(244, 143, 177, 0.48)', label: '极淡粉红（终点）' };
        if (ph < 9.8) return { rgba: 'rgba(236, 72, 153, 0.65)', label: '浅品红色' };
        return { rgba: 'rgba(219, 39, 119, 0.82)', label: '深品红色（过量）' };
      } else {
        if (ph < 3.1) return { rgba: 'rgba(239, 68, 68, 0.72)', label: '红色（强酸）' };
        if (ph <= 4.4) return { rgba: 'rgba(249, 115, 22, 0.72)', label: '橙色（变色区）' };
        return { rgba: 'rgba(250, 204, 21, 0.72)', label: '黄色（中/碱性）' };
      }
    }

    function drawFlask(v, ph) {
      const ctx = flaskCv.getContext('2d');
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const r = flaskCv.getBoundingClientRect();
      flaskCv.width = Math.max(1, Math.floor(r.width * dpr));
      flaskCv.height = Math.max(1, Math.floor(r.height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const w = r.width, h = r.height;
      ctx.clearRect(0, 0, w, h);

      const cx = w / 2;
      // 滴定管尖嘴
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx - 7, 6);
      ctx.lineTo(cx - 7, 34);
      ctx.lineTo(cx - 2, 54);
      ctx.moveTo(cx + 7, 6);
      ctx.lineTo(cx + 7, 34);
      ctx.lineTo(cx + 2, 54);
      ctx.stroke();

      // 滴落液滴
      ctx.fillStyle = 'rgba(56, 189, 248, 0.75)';
      ctx.beginPath();
      ctx.arc(cx, 66 + ((v * 35) % 24), 3.2, 0, Math.PI * 2);
      ctx.fill();

      // 锥形瓶轮廓
      const topY = 86, neckY = 122, botY = 232, halfTop = 18, halfBot = 78;
      const fillRatio = 0.28 + (v / 40) * 0.44;
      const liqY = botY - (botY - neckY) * fillRatio;
      const liqHalf = halfTop + (halfBot - halfTop) * ((liqY - neckY) / (botY - neckY));

      const sol = getSolutionStyle(ph);
      ctx.fillStyle = sol.rgba;
      ctx.beginPath();
      ctx.moveTo(cx - liqHalf, liqY);
      ctx.lineTo(cx + liqHalf, liqY);
      ctx.lineTo(cx + halfBot, botY);
      ctx.quadraticCurveTo(cx, botY + 10, cx - halfBot, botY);
      ctx.closePath();
      ctx.fill();

      // 液面椭圆高光
      ctx.strokeStyle = 'rgba(255,255,255,0.75)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(cx, liqY, liqHalf, 4.5, 0, 0, Math.PI * 2);
      ctx.stroke();

      // 硼硅玻璃外框
      ctx.strokeStyle = '#1E293B';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(cx - halfTop - 4, topY);
      ctx.lineTo(cx - halfTop, topY + 6);
      ctx.lineTo(cx - halfTop, neckY);
      ctx.lineTo(cx - halfBot, botY);
      ctx.quadraticCurveTo(cx, botY + 10, cx + halfBot, botY);
      ctx.lineTo(cx + halfTop, neckY);
      ctx.lineTo(cx + halfTop, topY + 6);
      ctx.lineTo(cx + halfTop + 4, topY);
      ctx.stroke();

      // 玻璃反光条
      ctx.strokeStyle = 'rgba(255,255,255,0.65)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(cx - halfTop - 10, neckY + 26);
      ctx.lineTo(cx - halfBot + 16, botY - 14);
      ctx.stroke();

      if (colOut) colOut.textContent = sol.label;
    }

    function drawPlot(v, ph) {
      const ctx = plotCv.getContext('2d');
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const r = plotCv.getBoundingClientRect();
      plotCv.width = Math.max(1, Math.floor(r.width * dpr));
      plotCv.height = Math.max(1, Math.floor(r.height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const w = r.width, h = r.height;
      ctx.clearRect(0, 0, w, h);

      const padL = 44, padR = 20, padT = 18, padB = 30;
      const pw = w - padL - padR;
      const phH = h - padT - padB;
      const toX = x => padL + (x / 40) * pw;
      const toY = y => padT + (1 - y / 14) * phH;

      // 网格与刻度
      ctx.strokeStyle = 'rgba(23, 25, 30, 0.08)';
      ctx.lineWidth = 1;
      ctx.font = '11px monospace';
      ctx.fillStyle = '#64748B';
      for (let p = 0; p <= 14; p += 2) {
        const y = toY(p);
        ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(w - padR, y); ctx.stroke();
        ctx.fillText(String(p), 14, y + 4);
      }
      for (let x = 0; x <= 40; x += 10) {
        const px = toX(x);
        ctx.beginPath(); ctx.moveTo(px, padT); ctx.lineTo(px, h - padB); ctx.stroke();
        ctx.fillText(x + 'mL', px - 12, h - 10);
      }

      // 指示剂变色带
      const bandTop = indicator === 'phenol' ? 10.0 : 4.4;
      const bandBot = indicator === 'phenol' ? 8.2 : 3.1;
      ctx.fillStyle = indicator === 'phenol' ? 'rgba(219, 39, 119, 0.14)' : 'rgba(249, 115, 22, 0.16)';
      ctx.fillRect(padL, toY(bandTop), pw, toY(bandBot) - toY(bandTop));

      // 曲线
      ctx.strokeStyle = '#0F766E';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      for (let i = 0; i <= 500; i++) {
        const xv = (i / 500) * 40;
        const yv = calcTitrationPH(xv);
        if (i === 0) ctx.moveTo(toX(xv), toY(yv));
        else ctx.lineTo(toX(xv), toY(yv));
      }
      ctx.stroke();

      // 当前点
      const cx = toX(v), cy = toY(ph);
      ctx.setLineDash([4, 3]);
      ctx.strokeStyle = '#D23A2A';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(cx, h - padB); ctx.lineTo(cx, cy); ctx.lineTo(padL, cy);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = '#D23A2A';
      ctx.beginPath(); ctx.arc(cx, cy, 5.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.arc(cx, cy, 2.2, 0, Math.PI * 2); ctx.fill();
    }

    function update() {
      volume = Math.max(0, Math.min(40, volume));
      slider.value = volume.toFixed(2);
      const ph = calcTitrationPH(volume);
      if (vOut) vOut.textContent = volume.toFixed(2) + ' mL';
      if (phOut) phOut.textContent = ph.toFixed(2);
      if (stamp) stamp.classList.toggle('is-hit', Math.abs(volume - 20.0) <= 0.05);
      drawFlask(volume, ph);
      drawPlot(volume, ph);
    }

    slider.addEventListener('input', () => { volume = parseFloat(slider.value) || 0; update(); });
    indBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        indicator = btn.dataset.ind || 'phenol';
        indBtns.forEach(b => b.classList.toggle('active', b === btn));
        update();
      });
    });
    microBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        const step = parseFloat(btn.dataset.step || '0');
        if (btn.dataset.reset) volume = parseFloat(btn.dataset.reset);
        else volume = Math.round((volume + step) * 100) / 100;
        update();
      });
    });
    window.addEventListener('resize', update);
    update();
  }

  /* ── 4. §3 墨绿黑板 SOP 切换 ── */
  const BOARD_SOPS = [
    {
      title: '板书一：酸碱中和滴定误差分析（4 步通解）',
      steps: [
        { t: '① 写出定量关系式', d: 'c(待) = c(标) · V(标) / V(待)，所有误差最终都归结为 V(标) 的读数偏差。', key: false },
        { t: '② 判断 V(标) 真实消耗量变化  ★ 关键一步', d: '滴定管未润洗 → 标液被稀释 → V(标) 偏大；锥形瓶润洗 → 待测物增多 → V(标) 偏大。', key: true },
        { t: '③ 核查仰视 / 俯视与气泡', d: '滴定前仰视（读大）、滴定后俯视（读小）→ V(后)−V(前) 偏小；滴定前有气泡滴后消失 → V(标) 偏大。', key: false },
        { t: '④ 终点颜色反推', d: '酚酞滴至深红才停 → 碱过量 → V(标) 偏大 → c(待) 偏高。', key: false }
      ]
    },
    {
      title: '板书二：VSEPR 价层电子对互斥（秒判构型）',
      steps: [
        { t: '① 数出中心原子 σ 键数', d: '单键、双键、三键均只算 1 条 σ 键（例：SO₂ 有 2 条 σ 键）。', key: false },
        { t: '② 计算孤电子对数  ★ 关键一步', d: '孤电子对数 = (中心价电子 − 配位原子需电子数 ± 电荷) / 2，SO₂ 为 (6 − 2×2)/2 = 1。', key: true },
        { t: '③ 定杂化与 VSEPR 模型', d: '总对数 2→sp 直线，3→sp² 平面三角，4→sp³ 正四面体。', key: false },
        { t: '④ 隐去孤对定真实构型', d: 'SO₂ 为平面三角形去 1 顶角 → V 形，键角略小于 120°。', key: false }
      ]
    },
    {
      title: '板书三：氧化还原方程式配平（四步铁律）',
      steps: [
        { t: '① 标变价，找升降', d: '只标化合价变化的元素，算出单个分子的升高/降低总价数。', key: false },
        { t: '② 电子守恒定核心系数  ★ 关键一步', d: '求升降价数的最小公倍数，先配平氧化剂、还原剂与对应产物。', key: true },
        { t: '③ 电荷守恒补介质离子', d: '酸性环境补 H⁺，碱性环境补 OH⁻，使左右两边总电荷完全相等。', key: false },
        { t: '④ 原子守恒配水并复核氧', d: '最后补 H₂O，用 O 原子个数双向验算零失误。', key: false }
      ]
    }
  ];

  function initChalkboard() {
    const tabs = document.querySelectorAll('.clab-board-tab');
    const titleEl = document.getElementById('boardSopTitle');
    const listEl = document.getElementById('boardSopList');
    if (!tabs.length || !listEl) return;

    function render(idx) {
      const b = BOARD_SOPS[idx] || BOARD_SOPS[0];
      tabs.forEach((t, i) => t.classList.toggle('active', i === idx));
      if (titleEl) titleEl.textContent = b.title;
      listEl.innerHTML = b.steps.map(st => `
        <li class="${st.key ? 'is-key' : ''}">
          <strong>${st.t}</strong>
          <span>${st.d}</span>
        </li>`).join('');
    }
    tabs.forEach((t, i) => t.addEventListener('click', () => render(i)));
    render(0);
  }

  /* ── 5. §4 三大活体实验卡 ── */
  function initExpCards() {
    // 5.1 分子构型 3D 投影
    const molCv = document.getElementById('expMolCanvas');
    if (molCv) {
      const ctx = molCv.getContext('2d');
      let mode = 'CH4';
      let angle = 0.4;
      const MOLS = {
        CH4: {
          label: 'CH₄ · 正四面体 · 109°28′',
          center: { c: '#1E293B', r: 16, name: 'C' },
          atoms: [
            [0, -1, 0], [0.94, 0.33, 0], [-0.47, 0.33, 0.81], [-0.47, 0.33, -0.81]
          ].map(p => ({ p, c: '#E2E8F0', r: 10, name: 'H' }))
        },
        H2O: {
          label: 'H₂O · V 形 · 104.5°',
          center: { c: '#DC2626', r: 16, name: 'O' },
          atoms: [
            [-0.79, 0.61, 0], [0.79, 0.61, 0]
          ].map(p => ({ p, c: '#E2E8F0', r: 10, name: 'H' }))
        },
        CO2: {
          label: 'CO₂ · 直线形 · 180°',
          center: { c: '#1E293B', r: 15, name: 'C' },
          atoms: [
            [-1.05, 0, 0], [1.05, 0, 0]
          ].map(p => ({ p, c: '#DC2626', r: 13, name: 'O' }))
        }
      };

      function drawMol() {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const r = molCv.getBoundingClientRect();
        molCv.width = Math.max(1, Math.floor(r.width * dpr));
        molCv.height = Math.max(1, Math.floor(r.height * dpr));
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        const w = r.width, h = r.height;
        ctx.clearRect(0, 0, w, h);

        const m = MOLS[mode];
        const cx = w / 2, cy = h / 2 - 4, scale = 56;
        const cosA = Math.cos(angle), sinA = Math.sin(angle);

        const proj = m.atoms.map(a => {
          const x = a.p[0] * cosA - a.p[2] * sinA;
          const z = a.p[0] * sinA + a.p[2] * cosA;
          const y = a.p[1];
          return { x: cx + x * scale, y: cy + y * scale, z, c: a.c, r: a.r * (1 + z * 0.14), name: a.name };
        });

        const items = proj.concat([{ x: cx, y: cy, z: 0, c: m.center.c, r: m.center.r, name: m.center.name, isCenter: true }]);
        // 键
        ctx.strokeStyle = '#64748B';
        ctx.lineWidth = 3.2;
        proj.forEach(p => {
          ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(p.x, p.y); ctx.stroke();
        });
        // 按深度排序画原子
        items.sort((a, b) => a.z - b.z).forEach(a => {
          ctx.fillStyle = a.c;
          ctx.beginPath(); ctx.arc(a.x, a.y, a.r, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = '#1E293B'; ctx.lineWidth = 1.4; ctx.stroke();
          ctx.fillStyle = a.c === '#E2E8F0' ? '#1E293B' : '#fff';
          ctx.font = 'bold 11px sans-serif';
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText(a.name, a.x, a.y);
        });
        ctx.fillStyle = '#475569';
        ctx.font = '12px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(m.label, cx, h - 12);
      }

      document.querySelectorAll('[data-mol]').forEach(btn => {
        btn.addEventListener('click', () => {
          mode = btn.dataset.mol;
          document.querySelectorAll('[data-mol]').forEach(b => b.classList.toggle('active', b === btn));
          drawMol();
        });
      });

      if (!reduceMotion) {
        let raf;
        const loop = () => { angle += 0.012; drawMol(); raf = requestAnimationFrame(loop); };
        const io = new IntersectionObserver(entries => {
          if (entries[0].isIntersecting) raf = requestAnimationFrame(loop);
          else cancelAnimationFrame(raf);
        });
        io.observe(molCv);
      } else {
        drawMol();
      }
    }

    // 5.2 理想气体动态活塞
    const gasCv = document.getElementById('expGasCanvas');
    const tempSlider = document.getElementById('gasTempSlider');
    const tempOut = document.getElementById('gasTempOut');
    if (gasCv && tempSlider) {
      const ctx = gasCv.getContext('2d');
      let tempK = 300;
      const particles = Array.from({ length: 24 }, (_, i) => ({
        x: 0.15 + (i % 6) * 0.13,
        y: 0.45 + Math.floor(i / 6) * 0.12,
        vx: (Math.random() - 0.5) * 0.014,
        vy: (Math.random() - 0.5) * 0.014
      }));

      function drawGas() {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const r = gasCv.getBoundingClientRect();
        gasCv.width = Math.max(1, Math.floor(r.width * dpr));
        gasCv.height = Math.max(1, Math.floor(r.height * dpr));
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        const w = r.width, h = r.height;
        ctx.clearRect(0, 0, w, h);

        const padX = 42, botY = h - 18, topLim = 24;
        const ratio = (tempK - 200) / 400; // 0..1
        const pistonY = botY - (56 + ratio * (botY - topLim - 72));
        const speed = 0.6 + ratio * 1.9;

        // 气缸内腔
        ctx.fillStyle = `rgba(${Math.round(59 + ratio * 180)}, ${Math.round(130 - ratio * 60)}, ${Math.round(246 - ratio * 180)}, 0.12)`;
        ctx.fillRect(padX, pistonY, w - padX * 2, botY - pistonY);

        // 分子
        ctx.fillStyle = ratio > 0.6 ? '#D23A2A' : '#2447C9';
        particles.forEach(p => {
          if (!reduceMotion) {
            p.x += p.vx * speed; p.y += p.vy * speed;
            if (p.x < 0.04 || p.x > 0.96) p.vx *= -1;
            if (p.y < 0.06 || p.y > 0.94) p.vy *= -1;
          }
          const px = padX + 8 + p.x * (w - padX * 2 - 16);
          const py = pistonY + 8 + p.y * (botY - pistonY - 16);
          ctx.beginPath(); ctx.arc(px, py, 3.2, 0, Math.PI * 2); ctx.fill();
        });

        // 活塞
        ctx.fillStyle = '#334155';
        ctx.fillRect(padX, pistonY - 8, w - padX * 2, 8);
        ctx.fillRect(w / 2 - 4, topLim - 12, 8, pistonY - topLim + 4);

        // 气缸壁
        ctx.strokeStyle = '#17191E'; ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(padX, topLim); ctx.lineTo(padX, botY); ctx.lineTo(w - padX, botY); ctx.lineTo(w - padX, topLim);
        ctx.stroke();

        if (tempOut) tempOut.textContent = `${tempK} K · V/V₀ = ${(tempK / 300).toFixed(2)}`;
      }

      tempSlider.addEventListener('input', () => { tempK = parseInt(tempSlider.value, 10) || 300; drawGas(); });
      if (!reduceMotion) {
        let raf;
        const loop = () => { drawGas(); raf = requestAnimationFrame(loop); };
        const io = new IntersectionObserver(entries => {
          if (entries[0].isIntersecting) raf = requestAnimationFrame(loop);
          else cancelAnimationFrame(raf);
        });
        io.observe(gasCv);
      } else {
        drawGas();
      }
    }

    // 5.3 焰色反应分光仪
    const flameCv = document.getElementById('expFlameCanvas');
    if (flameCv) {
      const ctx = flameCv.getContext('2d');
      let ion = 'Na';
      const FLAMES = {
        Na: { color: '#FACC15', glow: 'rgba(250, 204, 21, 0.45)', name: 'Na⁺ · 黄色 (589 nm)', lines: [0.52, 0.53] },
        K:  { color: '#C084FC', glow: 'rgba(192, 132, 252, 0.45)', name: 'K⁺ · 浅紫色 (需透过蓝色钴玻璃)', lines: [0.16, 0.88] },
        Cu: { color: '#10B981', glow: 'rgba(16, 185, 129, 0.45)', name: 'Cu²⁺ · 蓝绿色 (510–550 nm)', lines: [0.36, 0.41, 0.46] },
        Sr: { color: '#F43F5E', glow: 'rgba(244, 63, 94, 0.45)', name: 'Sr²⁺ · 洋红色 (650–680 nm)', lines: [0.74, 0.81] }
      };

      function drawFlame() {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const r = flameCv.getBoundingClientRect();
        flameCv.width = Math.max(1, Math.floor(r.width * dpr));
        flameCv.height = Math.max(1, Math.floor(r.height * dpr));
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        const w = r.width, h = r.height;

        ctx.fillStyle = '#181E24';
        ctx.fillRect(0, 0, w, h);

        const f = FLAMES[ion];
        const cx = w / 2, baseY = h - 54;
        // 火焰外焰
        const grad = ctx.createRadialGradient(cx, baseY - 36, 6, cx, baseY - 36, 56);
        grad.addColorStop(0, '#FFFFFF');
        grad.addColorStop(0.35, f.color);
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(cx, baseY - 96);
        ctx.quadraticCurveTo(cx + 38, baseY - 34, cx, baseY);
        ctx.quadraticCurveTo(cx - 38, baseY - 34, cx, baseY - 96);
        ctx.fill();

        // 喷灯管
        ctx.fillStyle = '#64748B';
        ctx.fillRect(cx - 8, baseY, 16, 16);

        // 底部特征发射光谱带
        const spY = h - 30, spH = 14, spX = 18, spW = w - 36;
        ctx.fillStyle = '#090D12';
        ctx.fillRect(spX, spY, spW, spH);
        f.lines.forEach(pos => {
          ctx.fillStyle = f.color;
          ctx.fillRect(spX + pos * spW, spY, 3, spH);
        });
        ctx.fillStyle = '#E2E8F0';
        ctx.font = '11.5px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(f.name, cx, 18);
      }

      document.querySelectorAll('[data-ion]').forEach(btn => {
        btn.addEventListener('click', () => {
          ion = btn.dataset.ion;
          document.querySelectorAll('[data-ion]').forEach(b => b.classList.toggle('active', b === btn));
          drawFlame();
        });
      });
      window.addEventListener('resize', drawFlame);
      drawFlame();
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    initHeroCurve();
    initHeroCard();
    initTitrationMicroscope();
    initChalkboard();
    initExpCards();
  });
})();
