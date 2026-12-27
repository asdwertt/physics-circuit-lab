/* ============================================================
   初中电学虚拟实验室 · 精致 SVG 元件与导线渲染器
   支持：实物实验室模式 (realistic) & 国标教材电路图模式 (schematic)
   ============================================================ */
(function (global) {
  'use strict';

  const CL = (global.CircuitLab = global.CircuitLab || {});

  // EIA 4色环电阻颜色表
  const COLOR_DIGITS = [
    '#1E293B', // 0 黑
    '#92400E', // 1 棕
    '#DC2626', // 2 红
    '#EA580C', // 3 橙
    '#EAB308', // 4 黄
    '#16A34A', // 5 绿
    '#2563EB', // 6 蓝
    '#9333EA', // 7 紫
    '#64748B', // 8 灰
    '#F8FAFC', // 9 白
  ];

  function getResistorBands(resistance) {
    const r = Math.max(1, Math.round(resistance));
    if (r < 10) {
      return [COLOR_DIGITS[0], COLOR_DIGITS[r], COLOR_DIGITS[0], '#D97706'];
    }
    const str = String(r);
    const d1 = parseInt(str[0], 10);
    const d2 = parseInt(str[1] || '0', 10);
    const mult = Math.max(0, str.length - 2);
    return [
      COLOR_DIGITS[d1] || '#92400E',
      COLOR_DIGITS[d2] || '#1E293B',
      COLOR_DIGITS[mult] || '#1E293B',
      '#F59E0B', // 金色 ±5%
    ];
  }

  // 共享 SVG <defs>（渐变、发光滤镜、阴影）
  CL.getSvgDefs = function () {
    return `
      <defs>
        <linearGradient id="metal-brass" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#FDE68A"/>
          <stop offset="45%" stop-color="#D97706"/>
          <stop offset="100%" stop-color="#92400E"/>
        </linearGradient>
        <linearGradient id="metal-copper" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#FDBA74"/>
          <stop offset="50%" stop-color="#EA580C"/>
          <stop offset="100%" stop-color="#9A3412"/>
        </linearGradient>
        <linearGradient id="metal-steel" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#F1F5F9"/>
          <stop offset="45%" stop-color="#94A3B8"/>
          <stop offset="100%" stop-color="#475569"/>
        </linearGradient>
        <linearGradient id="battery-body" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#334155"/>
          <stop offset="30%" stop-color="#1E293B"/>
          <stop offset="70%" stop-color="#0F172A"/>
          <stop offset="100%" stop-color="#020617"/>
        </linearGradient>
        <linearGradient id="battery-gold" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#FEF08A"/>
          <stop offset="35%" stop-color="#F59E0B"/>
          <stop offset="80%" stop-color="#B45309"/>
          <stop offset="100%" stop-color="#78350F"/>
        </linearGradient>
        <linearGradient id="power-case" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#334155"/>
          <stop offset="100%" stop-color="#0F172A"/>
        </linearGradient>
        <linearGradient id="meter-case" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#273449"/>
          <stop offset="100%" stop-color="#0F172A"/>
        </linearGradient>
        <linearGradient id="meter-face" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#FFFDF7"/>
          <stop offset="100%" stop-color="#E2E8F0"/>
        </linearGradient>
        <linearGradient id="resistor-ceramic" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#FEF3C7"/>
          <stop offset="45%" stop-color="#E7C998"/>
          <stop offset="100%" stop-color="#B8935A"/>
        </linearGradient>
        <linearGradient id="rheostat-coil" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#94A3B8"/>
          <stop offset="50%" stop-color="#64748B"/>
          <stop offset="100%" stop-color="#334155"/>
        </linearGradient>
        <linearGradient id="rheostat-active" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#FDE68A"/>
          <stop offset="50%" stop-color="#F59E0B"/>
          <stop offset="100%" stop-color="#B45309"/>
        </linearGradient>
        <linearGradient id="glass-shine" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="rgba(255,255,255,0.55)"/>
          <stop offset="45%" stop-color="rgba(255,255,255,0.08)"/>
          <stop offset="100%" stop-color="rgba(255,255,255,0.0)"/>
        </linearGradient>
        <radialGradient id="bulb-halo" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="#FEF9C3" stop-opacity="0.95"/>
          <stop offset="35%" stop-color="#FBBF24" stop-opacity="0.65"/>
          <stop offset="70%" stop-color="#F59E0B" stop-opacity="0.22"/>
          <stop offset="100%" stop-color="#F59E0B" stop-opacity="0"/>
        </radialGradient>
        <radialGradient id="led-halo-cyan" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="#A5F3FC" stop-opacity="0.9"/>
          <stop offset="50%" stop-color="#22D3EE" stop-opacity="0.35"/>
          <stop offset="100%" stop-color="#22D3EE" stop-opacity="0"/>
        </radialGradient>
        <filter id="glow-soft" x="-40%" y="-40%" width="180%" height="180%">
          <feGaussianBlur stdDeviation="3.5" result="blur"/>
          <feMerge>
            <feMergeNode in="blur"/>
            <feMergeNode in="SourceGraphic"/>
          </feMerge>
        </filter>
        <filter id="comp-shadow" x="-25%" y="-25%" width="150%" height="150%">
          <feDropShadow dx="0" dy="6" stdDeviation="6" flood-color="#020617" flood-opacity="0.52"/>
        </filter>
        <pattern id="coil-lines" width="5" height="28" patternUnits="userSpaceOnUse">
          <line x1="2.5" y1="0" x2="2.5" y2="28" stroke="rgba(15,23,42,0.45)" stroke-width="1.4"/>
        </pattern>
      </defs>
    `;
  };

  // 工具：文字防翻转封装
  function uprightText(comp, x, y, text, attrs) {
    const rot = -(comp.rotation || 0);
    const sx = comp.flipped ? -1 : 1;
    return `<g transform="translate(${x},${y}) scale(${sx},1) rotate(${rot})"><text ${attrs}>${text}</text></g>`;
  }

  // 渲染接线柱端口（严格区分已接线实心插头 vs 未接线空心插槽，避免误看！）
  function renderPorts(comp, def, wiringStart, hoveredPort, portWireCounts) {
    return def.ports
      .map((p) => {
        const isStart = wiringStart && wiringStart.compId === comp.id && wiringStart.portId === p.id;
        const isHover = hoveredPort && hoveredPort.compId === comp.id && hoveredPort.portId === p.id;
        const wireCount = (portWireCounts && portWireCounts[`${comp.id}:${p.id}`]) || 0;
        const connected = wireCount > 0;
        let fill = '#F59E0B';
        let ring = '#FDE68A';
        if (p.polarity === '+') {
          fill = '#EF4444';
          ring = '#FCA5A5';
        } else if (p.polarity === '-') {
          fill = '#64748B';
          ring = '#CBD5E1';
        } else if (p.polarity === 'u') {
          fill = '#38BDF8';
          ring = '#BAE6FD';
        }

        const r = comp.type === 'junction' ? 9 : 7.2;
        const pulse = isStart || isHover;
        return `
          <g class="port-group ${connected ? 'is-connected' : 'is-empty'}" data-comp-id="${comp.id}" data-port-id="${p.id}" transform="translate(${p.x},${p.y})">
            ${pulse ? `<circle r="${r + 8}" fill="none" stroke="#38BDF8" stroke-width="2.4" opacity="0.95" class="port-pulse"/>` : ''}
            <circle r="18" fill="transparent" class="port-hit"/>
            ${
              connected
                ? `
                  <circle r="${r + 2.5}" fill="#0F172A" stroke="${ring}" stroke-width="2"/>
                  <circle r="${r - 1.2}" fill="${fill}"/>
                  <circle r="2.2" fill="#FFFFFF" opacity="0.85"/>
                `
                : `
                  <circle r="${r + 1.8}" fill="#0B1220" stroke="${ring}" stroke-width="1.5" stroke-dasharray="3 2" opacity="0.72"/>
                  <circle r="2.6" fill="${fill}" opacity="0.55"/>
                `
            }
            ${
              p.label && comp.type !== 'junction'
                ? uprightText(
                    comp,
                    0,
                    p.y < 0 ? -14 : 17,
                    p.label,
                    `text-anchor="middle" dominant-baseline="central" font-size="10" font-weight="700" fill="${
                      p.polarity === '+' ? '#FCA5A5' : p.polarity === '-' ? '#CBD5E1' : '#94A3B8'
                    }" pointer-events="none"`
                  )
                : ''
            }
          </g>
        `;
      })
      .join('');
  }

  // 绘制仪表表盘通用函数 (电流表 / 电压表)
  function renderMeterRealistic(comp, res, isAmmeter) {
    const range = Number(comp.props?.range ?? (isAmmeter ? 0.6 : 3));
    const val = isAmmeter ? res.current : res.voltage;
    const unit = isAmmeter ? 'A' : 'V';
    const symbol = isAmmeter ? 'A' : 'V';
    const accent = isAmmeter ? '#38BDF8' : '#A78BFA';

    // 指针角度：-54° 到 +54° (反偏 -64°，超量程 +62°)
    let ratio = val / range;
    if (ratio < -0.15) ratio = -0.18;
    if (ratio > 1.12) ratio = 1.14;
    const angle = -54 + ratio * 108;

    // 生成刻度线
    let ticks = '';
    const totalTicks = 30;
    for (let i = 0; i <= totalTicks; i++) {
      const a = ((-54 + (i / totalTicks) * 108 - 90) * Math.PI) / 180;
      const isMajor = i % 10 === 0;
      const isMid = i % 5 === 0 && !isMajor;
      const rOut = 37;
      const rIn = isMajor ? 29 : isMid ? 32 : 34;
      const x1 = Math.cos(a) * rIn;
      const y1 = 10 + Math.sin(a) * rIn;
      const x2 = Math.cos(a) * rOut;
      const y2 = 10 + Math.sin(a) * rOut;
      ticks += `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${
        isMajor ? '#0F172A' : '#64748B'
      }" stroke-width="${isMajor ? 1.6 : 0.9}"/>`;
    }

    const scaleLabels = isAmmeter
      ? range <= 0.6
        ? ['0', '0.2', '0.4', '0.6']
        : ['0', '1', '2', '3']
      : range <= 3
        ? ['0', '1', '2', '3']
        : ['0', '5', '10', '15'];

    let labelSvg = '';
    scaleLabels.forEach((txt, idx) => {
      const a = ((-54 + (idx / 3) * 108 - 90) * Math.PI) / 180;
      const rTxt = 22.5;
      const lx = Math.cos(a) * rTxt;
      const ly = 10 + Math.sin(a) * rTxt;
      labelSvg += `<text x="${lx.toFixed(1)}" y="${ly.toFixed(1)}" text-anchor="middle" dominant-baseline="central" font-size="7.5" font-weight="700" fill="#1E293B">${txt}</text>`;
    });

    const absVal = Math.abs(val);
    const displayNum =
      absVal < 0.004 ? '0.00' : val < 0 ? `-${absVal.toFixed(2)}` : absVal >= 10 ? absVal.toFixed(1) : absVal.toFixed(2);
    const warnColor = res.overload ? '#EF4444' : res.reversed ? '#F59E0B' : accent;

    // 文字防左右翻转包裹
    const unflip = comp.flipped ? 'scale(-1,1)' : '';

    return `
      <g filter="url(#comp-shadow)">
        <rect x="-50" y="-48" width="100" height="90" rx="12" fill="url(#meter-case)" stroke="${
          res.overload ? '#EF4444' : res.reversed ? '#F59E0B' : '#475569'
        }" stroke-width="${res.overload || res.reversed ? 2.4 : 1.5}"/>
        <!-- 金属装饰框 -->
        <rect x="-44" y="-42" width="88" height="54" rx="7" fill="url(#meter-face)" stroke="#94A3B8" stroke-width="1"/>
        <g transform="${unflip}">
          <!-- 弧形表盘刻度 -->
          <path d="M -30 -12 A 37 37 0 0 1 30 -12" fill="none" stroke="#CBD5E1" stroke-width="1"/>
          ${ticks}
          ${labelSvg}
          <!-- 表盘标志 A / V -->
          <text x="0" y="3" text-anchor="middle" font-size="13" font-weight="800" fill="#0F172A">${symbol}</text>
          <!-- 红色指针 -->
          <g transform="translate(0,10) rotate(${angle.toFixed(1)})" style="transition: transform 0.16s cubic-bezier(0.22,1,0.36,1);">
            <line x1="0" y1="3" x2="0" y2="-35" stroke="#DC2626" stroke-width="1.9" stroke-linecap="round"/>
            <polygon points="0,-37 -2.2,-31 2.2,-31" fill="#DC2626"/>
          </g>
          <circle cx="0" cy="10" r="4.2" fill="#1E293B" stroke="#94A3B8" stroke-width="1"/>
          <!-- OLED 实时数字显示屏 -->
          <rect x="-38" y="16" width="76" height="21" rx="5" fill="#020617" stroke="#334155" stroke-width="1"/>
          <text x="0" y="29.5" text-anchor="middle" font-family="'JetBrains Mono', ui-monospace, monospace" font-size="12.5" font-weight="700" fill="${warnColor}">${displayNum} ${unit}</text>
          <!-- 量程标识 -->
          <text x="33" y="-33" text-anchor="end" font-size="7" font-weight="700" fill="#475569">0-${range}${unit}</text>
          ${
            res.overload
              ? `<rect x="-36" y="-47" width="72" height="14" rx="4" fill="#DC2626"/><text x="0" y="-37.5" text-anchor="middle" font-size="8.5" font-weight="700" fill="#FFF">超量程!</text>`
              : res.reversed
                ? `<rect x="-32" y="-47" width="64" height="14" rx="4" fill="#D97706"/><text x="0" y="-37.5" text-anchor="middle" font-size="8.5" font-weight="700" fill="#FFF">指针反偏!</text>`
                : ''
          }
        </g>
        <!-- 底部接线底座 -->
        <line x1="-34" y1="42" x2="-34" y2="46" stroke="#EF4444" stroke-width="4"/>
        <line x1="34" y1="42" x2="34" y2="46" stroke="#64748B" stroke-width="4"/>
      </g>
    `;
  }

  // 实物模式单元件主体
  function renderRealisticBody(comp, res, animState) {
    const p = comp.props || {};
    const unflip = comp.flipped ? 'scale(-1,1)' : '';

    switch (comp.type) {
      case 'battery': {
        const v = Number(p.voltage ?? 1.5);
        const shorted = res.shortCircuit;
        return `
          <g filter="url(#comp-shadow)">
            <!-- 左右金属引脚 -->
            <line x1="-52" y1="0" x2="-42" y2="0" stroke="url(#metal-steel)" stroke-width="5" stroke-linecap="round"/>
            <line x1="42" y1="0" x2="52" y2="0" stroke="url(#metal-brass)" stroke-width="5" stroke-linecap="round"/>
            <!-- 电池柱体 -->
            <rect x="-44" y="-22" width="82" height="44" rx="7" fill="url(#battery-body)" stroke="${shorted ? '#EF4444' : '#475569'}" stroke-width="${shorted ? 2.6 : 1.4}"/>
            <!-- 金色正极段 -->
            <path d="M 14 -22 L 32 -22 Q 38 -22 38 -16 L 38 16 Q 38 22 32 22 L 14 22 Z" fill="url(#battery-gold)"/>
            <!-- 正极铜帽凸起 -->
            <rect x="38" y="-10" width="7" height="20" rx="2.5" fill="url(#metal-brass)"/>
            <!-- 顶面高光 -->
            <rect x="-40" y="-18" width="74" height="6" rx="3" fill="rgba(255,255,255,0.14)"/>
            <!-- 极性标志与电压标签 -->
            <g transform="${unflip}">
              <text x="${comp.flipped ? -24 : 25}" y="4" text-anchor="middle" font-size="15" font-weight="900" fill="#451A03">+</text>
              <text x="${comp.flipped ? 28 : -29}" y="4" text-anchor="middle" font-size="16" font-weight="900" fill="#94A3B8">−</text>
              <text x="${comp.flipped ? 4 : -4}" y="4" text-anchor="middle" font-family="'JetBrains Mono', monospace" font-size="12" font-weight="800" fill="#F8FAFC">${v}V</text>
            </g>
            ${
              shorted
                ? `<g class="spark-burst" filter="url(#glow-soft)">
                     <path d="M 0 -28 L 5 -38 L 10 -29 L 18 -35 L 12 -24 Z" fill="#FACC15"/>
                     <circle cx="8" cy="-28" r="6" fill="#EF4444" opacity="0.7"/>
                   </g>`
                : ''
            }
          </g>
        `;
      }

      case 'power': {
        const v = Number(p.voltage ?? 4.5);
        const shorted = res.shortCircuit;
        return `
          <g filter="url(#comp-shadow)">
            <!-- 电源机箱 -->
            <rect x="-58" y="-38" width="116" height="74" rx="12" fill="url(#power-case)" stroke="${shorted ? '#EF4444' : '#475569'}" stroke-width="${shorted ? 2.8 : 1.5}"/>
            <rect x="-52" y="-32" width="104" height="62" rx="8" fill="#0B1220" stroke="#1E293B" stroke-width="1"/>
            <g transform="${unflip}">
              <!-- 数码管显示窗 -->
              <rect x="-44" y="-25" width="60" height="28" rx="5" fill="#020617" stroke="#334155" stroke-width="1"/>
              <text x="-14" y="-6" text-anchor="middle" font-family="'JetBrains Mono', monospace" font-size="15" font-weight="800" fill="${shorted ? '#F87171' : '#34D399'}">${v.toFixed(1)}V</text>
              <!-- 状态指示灯与旋钮 -->
              <circle cx="32" cy="-16" r="5" fill="${shorted ? '#EF4444' : '#10B981'}" filter="url(#glow-soft)"/>
              <circle cx="32" cy="8" r="11" fill="url(#metal-steel)" stroke="#0F172A" stroke-width="1.5"/>
              <line x1="32" y1="8" x2="38" y2="1" stroke="#0F172A" stroke-width="2.2" stroke-linecap="round"/>
              <text x="-14" y="16" text-anchor="middle" font-size="9.5" font-weight="700" fill="#94A3B8">学生直流电源</text>
            </g>
            <!-- 底部红黑接线脚 -->
            <rect x="-37" y="34" width="6" height="8" rx="1" fill="#475569"/>
            <rect x="31" y="34" width="6" height="8" rx="1" fill="#DC2626"/>
            ${
              shorted
                ? `<g class="spark-burst" filter="url(#glow-soft)">
                     <text x="0" y="-44" text-anchor="middle" font-size="11" font-weight="800" fill="#FCA5A5">⚡ 短路过流!</text>
                   </g>`
                : ''
            }
          </g>
        `;
      }

      case 'switch': {
        const closed = Boolean(p.closed);
        const angle = closed ? 0 : -34;
        return `
          <g filter="url(#comp-shadow)" class="switch-interactive" data-action="toggle-switch" data-comp-id="${comp.id}">
            <!-- 绝缘底座 -->
            <rect x="-48" y="-2" width="96" height="24" rx="7" fill="#1E293B" stroke="#475569" stroke-width="1.4"/>
            <rect x="-42" y="2" width="84" height="5" rx="2.5" fill="rgba(255,255,255,0.06)"/>
            <!-- 左右铜柱 -->
            <rect x="-36" y="-8" width="12" height="14" rx="2.5" fill="url(#metal-brass)"/>
            <rect x="24" y="-8" width="12" height="14" rx="2.5" fill="url(#metal-brass)"/>
            <!-- 铜闸刀 (绕左柱旋转) -->
            <g transform="translate(-30,-4) rotate(${angle})" style="transition: transform 0.18s cubic-bezier(0.34,1.56,0.64,1);">
              <rect x="-2" y="-3.5" width="64" height="7" rx="3" fill="url(#metal-copper)" stroke="#7C2D12" stroke-width="0.8"/>
              <!-- 绝缘胶柄 -->
              <rect x="46" y="-8.5" width="22" height="14" rx="5" fill="${closed ? '#10B981' : '#EF4444'}" stroke="#0F172A" stroke-width="1.2"/>
              <circle cx="57" cy="-1.5" r="2.2" fill="rgba(255,255,255,0.55)"/>
            </g>
            <!-- 状态小胶囊 -->
            ${uprightText(
              comp,
              0,
              32,
              closed ? '已闭合 (点击断开)' : '已断开 (点击闭合)',
              `text-anchor="middle" font-size="9" font-weight="600" fill="${closed ? '#34D399' : '#94A3B8'}"`
            )}
          </g>
        `;
      }

      case 'bulb': {
        const b = res.brightness || 0;
        const burned = Boolean(p.burned);
        const glowRadius = 26 + b * 48;
        const glowOpacity = burned ? 0 : Math.min(0.95, b * 0.85);
        const glassFill = burned
          ? 'rgba(71, 85, 105, 0.45)'
          : b > 0.04
            ? `rgba(254, 240, 138, ${Math.min(0.88, 0.18 + b * 0.65)})`
            : 'rgba(203, 213, 225, 0.14)';
        const filamentColor = burned
          ? '#64748B'
          : b > 0.6
            ? '#FFFFFF'
            : b > 0.12
              ? '#FDE047'
              : b > 0.02
                ? '#FB923C'
                : '#94A3B8';

        return `
          <g filter="url(#comp-shadow)">
            <!-- 动态暖光晕 -->
            ${
              glowOpacity > 0.02
                ? `<circle cx="0" cy="-14" r="${glowRadius.toFixed(1)}" fill="url(#bulb-halo)" opacity="${glowOpacity.toFixed(2)}" pointer-events="none"/>`
                : ''
            }
            <!-- 灯座底板 -->
            <rect x="-38" y="22" width="76" height="22" rx="6" fill="#1E293B" stroke="#475569" stroke-width="1.4"/>
            <!-- 螺旋金属灯头 -->
            <rect x="-14" y="8" width="28" height="16" rx="3" fill="url(#metal-brass)" stroke="#92400E" stroke-width="1"/>
            <line x1="-13" y1="13" x2="13" y2="13" stroke="#78350F" stroke-width="1.2"/>
            <line x1="-13" y1="18" x2="13" y2="18" stroke="#78350F" stroke-width="1.2"/>
            <!-- 玻璃泡外壳 -->
            <path d="M -13 8 C -24 2 -28 -10 -25 -22 C -22 -34 -11 -42 0 -42 C 11 -42 22 -34 25 -22 C 28 -10 24 2 13 8 Z" fill="${glassFill}" stroke="${
              b > 0.2 ? '#FDE68A' : '#94A3B8'
            }" stroke-width="1.5"/>
            <!-- 玻璃高光 -->
            <path d="M -17 -20 C -15 -30 -8 -35 -2 -36" fill="none" stroke="rgba(255,255,255,0.55)" stroke-width="2.5" stroke-linecap="round"/>
            <!-- 内部支架与钨丝 -->
            <path d="M -6 8 L -8 -12" stroke="#94A3B8" stroke-width="1.3"/>
            <path d="M 6 8 L 8 -12" stroke="#94A3B8" stroke-width="1.3"/>
            ${
              burned
                ? `<path d="M -8 -12 L -3 -19 M 4 -17 L 8 -12" stroke="#94A3B8" stroke-width="1.8" stroke-linecap="round"/>
                   <text x="0" y="-24" text-anchor="middle" font-size="9" font-weight="800" fill="#FCA5A5">已烧断</text>`
                : `<path d="M -8 -12 Q -5 -22 -2 -14 Q 0 -24 2 -14 Q 5 -22 8 -12" fill="none" stroke="${filamentColor}" stroke-width="${
                    b > 0.15 ? 2.4 : 1.5
                  }" stroke-linecap="round" ${b > 0.2 ? 'filter="url(#glow-soft)"' : ''}/>`
            }
            <!-- 功率与动态阻值标注 -->
            ${
              res.power > 0.01 && !burned
                ? uprightText(
                    comp,
                    0,
                    55,
                    p.ptc && res.effectiveResistance
                      ? `${res.power.toFixed(2)}W · R实 ${res.effectiveResistance.toFixed(1)}Ω`
                      : `${res.power.toFixed(2)}W`,
                    `text-anchor="middle" font-family="'JetBrains Mono', monospace" font-size="9.5" font-weight="700" fill="#FDE68A"`
                  )
                : uprightText(
                    comp,
                    0,
                    55,
                    p.ptc
                      ? `${p.ratedVoltage ?? 2.5}V (热敏灯丝)`
                      : `${p.ratedVoltage ?? 2.5}V · ${p.resistance ?? 10}Ω`,
                    `text-anchor="middle" font-size="9.5" font-weight="600" fill="#94A3B8"`
                  )
            }
          </g>
        `;
      }

      case 'resistor': {
        const r = Number(p.resistance ?? 10);
        const bands = getResistorBands(r);
        const heat = p.showHeat ? Math.min(1, res.heatLevel || 0) : 0;
        const labelTxt = p.wireTag
          ? `${p.wireTag} (${r}Ω)`
          : p.showHeat && res.power > 0.02
            ? `R=${r}Ω · 发热 ${res.power.toFixed(2)}J/s`
            : `R = ${r} Ω`;
        return `
          <g filter="url(#comp-shadow)">
            ${
              heat > 0.04
                ? `<ellipse cx="0" cy="0" rx="${(44 + heat * 16).toFixed(1)}" ry="${(24 + heat * 14).toFixed(1)}" fill="#F97316" opacity="${(heat * 0.42).toFixed(2)}" filter="url(#glow-soft)" pointer-events="none"/>
                   <path d="M -16 -24 Q -19 -31 -14 -37 M 0 -26 Q -3 -34 2 -41 M 16 -24 Q 13 -31 18 -37" fill="none" stroke="#FB923C" stroke-width="${(1.4 + heat * 1.4).toFixed(1)}" stroke-linecap="round" opacity="${Math.min(0.95, 0.35 + heat * 0.65).toFixed(2)}"/>`
                : ''
            }
            <!-- 金属引脚 -->
            <line x1="-52" y1="0" x2="-36" y2="0" stroke="url(#metal-steel)" stroke-width="4.5" stroke-linecap="round"/>
            <line x1="36" y1="0" x2="52" y2="0" stroke="url(#metal-steel)" stroke-width="4.5" stroke-linecap="round"/>
            <!-- 陶瓷电阻花生体 -->
            <path d="M -36 -14 C -36 -19 -28 -21 -22 -18 L 22 -18 C 28 -21 36 -19 36 -14 L 36 14 C 36 19 28 21 22 18 L -22 18 C -28 21 -36 19 -36 14 Z" fill="url(#resistor-ceramic)" stroke="${
              heat > 0.12 ? '#F97316' : '#92400E'
            }" stroke-width="${heat > 0.12 ? 2.2 : 1.3}"/>
            <!-- 4色环 -->
            <rect x="-24" y="-17.5" width="6.5" height="35" fill="${bands[0]}" opacity="0.92"/>
            <rect x="-11" y="-17.5" width="6.5" height="35" fill="${bands[1]}" opacity="0.92"/>
            <rect x="2" y="-17.5" width="6.5" height="35" fill="${bands[2]}" opacity="0.92"/>
            <rect x="18" y="-17.5" width="5.5" height="35" fill="${bands[3]}" opacity="0.92"/>
            <!-- 圆柱高光 -->
            <rect x="-32" y="-14" width="64" height="5" rx="2.5" fill="rgba(255,255,255,0.28)"/>
            ${uprightText(
              comp,
              0,
              30,
              labelTxt,
              `text-anchor="middle" font-family="'JetBrains Mono', monospace" font-size="10.5" font-weight="700" fill="${
                heat > 0.1 ? '#FDBA74' : '#E2E8F0'
              }"`
            )}
          </g>
        `;
      }

      case 'rheostat': {
        const maxR = Number(p.maxResistance ?? 20);
        const slider = Math.min(1, Math.max(0, Number(p.slider ?? 0.5)));
        const knobX = -56 + slider * 112;
        const active = res.activeCoil || 'none';
        const effR = res.effectiveResistance !== null ? res.effectiveResistance : slider * maxR;

        // 计算接入电路的高亮线圈矩形
        let activeRect = '';
        if (active === 'left') {
          activeRect = `<rect x="-60" y="-4" width="${Math.max(2, knobX + 60)}" height="28" rx="3" fill="url(#rheostat-active)" opacity="0.92"/>`;
        } else if (active === 'right') {
          activeRect = `<rect x="${knobX}" y="-4" width="${Math.max(2, 60 - knobX)}" height="28" rx="3" fill="url(#rheostat-active)" opacity="0.92"/>`;
        } else if (active === 'full') {
          activeRect = `<rect x="-60" y="-4" width="120" height="28" rx="3" fill="url(#rheostat-active)" opacity="0.88"/>`;
        }

        return `
          <g filter="url(#comp-shadow)">
            <!-- 左右金属支架腿 -->
            <path d="M -68 -30 L -74 34 L -62 34 L -58 -24 Z" fill="#334155" stroke="#475569" stroke-width="1"/>
            <path d="M 68 -30 L 74 34 L 62 34 L 58 -24 Z" fill="#334155" stroke="#475569" stroke-width="1"/>
            <!-- 底部底座横梁 -->
            <rect x="-78" y="25" width="156" height="12" rx="4" fill="#1E293B" stroke="#475569" stroke-width="1.2"/>
            <!-- 顶部金属导杆 C - D -->
            <rect x="-68" y="-33" width="136" height="7" rx="3" fill="url(#metal-steel)" stroke="#475569" stroke-width="1"/>
            <!-- 瓷筒电阻丝线圈 A - B -->
            <rect x="-60" y="-4" width="120" height="28" rx="4" fill="url(#rheostat-coil)" stroke="#1E293B" stroke-width="1.3"/>
            ${activeRect}
            <!-- 密绕金属丝纹理 -->
            <rect x="-60" y="-4" width="120" height="28" rx="4" fill="url(#coil-lines)"/>
            <rect x="-58" y="-1" width="116" height="5" rx="2" fill="rgba(255,255,255,0.2)"/>
            <!-- 可直接拖动的滑片 P -->
            <g class="rheostat-slider-handle" data-action="drag-rheostat" data-comp-id="${comp.id}" transform="translate(${knobX.toFixed(1)}, 0)" style="cursor: ew-resize;">
              <!-- 金属接触片 -->
              <rect x="-6" y="-28" width="12" height="26" rx="2" fill="url(#metal-brass)" stroke="#78350F" stroke-width="1"/>
              <!-- 绝缘握把 -->
              <rect x="-13" y="-45" width="26" height="20" rx="5" fill="#0F172A" stroke="#38BDF8" stroke-width="1.8"/>
              <line x1="-5" y1="-40" x2="-5" y2="-30" stroke="#38BDF8" stroke-width="1.5" stroke-linecap="round"/>
              <line x1="0" y1="-40" x2="0" y2="-30" stroke="#38BDF8" stroke-width="1.5" stroke-linecap="round"/>
              <line x1="5" y1="-40" x2="5" y2="-30" stroke="#38BDF8" stroke-width="1.5" stroke-linecap="round"/>
              <polygon points="0,-2 -5,-8 5,-8" fill="#FDE68A"/>
            </g>
            ${uprightText(
              comp,
              0,
              52,
              `滑片 P · 接入 ${effR.toFixed(1)}Ω / ${maxR}Ω`,
              `text-anchor="middle" font-family="'JetBrains Mono', monospace" font-size="10" font-weight="700" fill="#7DD3FC"`
            )}
          </g>
        `;
      }

      case 'ammeter':
        return renderMeterRealistic(comp, res, true);

      case 'voltmeter':
        return renderMeterRealistic(comp, res, false);

      case 'led': {
        const b = res.brightness || 0;
        const ledColor = p.color || '#22D3EE';
        return `
          <g filter="url(#comp-shadow)">
            ${
              b > 0.05
                ? `<circle cx="0" cy="-10" r="${(20 + b * 28).toFixed(1)}" fill="url(#led-halo-cyan)" opacity="${Math.min(0.95, b * 0.85).toFixed(2)}" pointer-events="none"/>`
                : ''
            }
            <!-- 引脚 -->
            <path d="M -42 18 L -10 18 L -10 4" fill="none" stroke="url(#metal-steel)" stroke-width="3.5" stroke-linejoin="round"/>
            <path d="M 42 18 L 10 18 L 10 4" fill="none" stroke="url(#metal-steel)" stroke-width="3.5" stroke-linejoin="round"/>
            <!-- LED底座 -->
            <rect x="-20" y="2" width="40" height="8" rx="3" fill="${ledColor}" opacity="${b > 0.05 ? 0.95 : 0.4}"/>
            <!-- 半透明圆顶 -->
            <path d="M -16 2 L -16 -14 A 16 16 0 0 1 16 -14 L 16 2 Z" fill="${ledColor}" fill-opacity="${b > 0.05 ? 0.92 : 0.28}" stroke="${ledColor}" stroke-width="1.6" ${
              b > 0.15 ? 'filter="url(#glow-soft)"' : ''
            }/>
            <path d="M -9 -14 A 9 9 0 0 1 -1 -23" fill="none" stroke="rgba(255,255,255,0.65)" stroke-width="2.5" stroke-linecap="round"/>
            ${uprightText(
              comp,
              0,
              36,
              b > 0.05 ? 'LED 正向导通发光' : 'LED (单向导电)',
              `text-anchor="middle" font-size="9.5" font-weight="600" fill="${b > 0.05 ? '#67E8F9' : '#94A3B8'}"`
            )}
          </g>
        `;
      }

      case 'motor': {
        const angle = (animState.motorAngles && animState.motorAngles[comp.id]) || 0;
        const rpm = res.rpm || 0;
        return `
          <g filter="url(#comp-shadow)">
            <!-- 底座 -->
            <rect x="-40" y="28" width="80" height="16" rx="5" fill="#1E293B" stroke="#475569" stroke-width="1.3"/>
            <!-- 电机金属圆壳 -->
            <circle cx="0" cy="-4" r="34" fill="url(#power-case)" stroke="#64748B" stroke-width="2"/>
            <circle cx="0" cy="-4" r="27" fill="#0B1220" stroke="#334155" stroke-width="1"/>
            <!-- 旋转风扇叶片 -->
            <g class="motor-rotor" data-comp-id="${comp.id}" transform="translate(0,-4) rotate(${angle.toFixed(1)})">
              <path d="M 0 0 C -8 -10 -7 -22 0 -24 C 7 -22 8 -10 0 0 Z" fill="#38BDF8" opacity="0.9"/>
              <path d="M 0 0 C -8 -10 -7 -22 0 -24 C 7 -22 8 -10 0 0 Z" fill="#38BDF8" opacity="0.9" transform="rotate(120)"/>
              <path d="M 0 0 C -8 -10 -7 -22 0 -24 C 7 -22 8 -10 0 0 Z" fill="#38BDF8" opacity="0.9" transform="rotate(240)"/>
              <circle cx="0" cy="0" r="5.5" fill="url(#metal-brass)" stroke="#78350F" stroke-width="1"/>
            </g>
            ${uprightText(
              comp,
              0,
              58,
              Math.abs(rpm) > 0.1 ? (rpm > 0 ? '正转中 ↻' : '反转中 ↺') : '直流电动机',
              `text-anchor="middle" font-size="9.5" font-weight="700" fill="${Math.abs(rpm) > 0.1 ? '#38BDF8' : '#94A3B8'}"`
            )}
          </g>
        `;
      }

      case 'fuse': {
        const blown = Boolean(p.blown);
        const maxI = Number(p.maxCurrent ?? 1.5);
        return `
          <g filter="url(#comp-shadow)">
            <line x1="-46" y1="0" x2="-34" y2="0" stroke="url(#metal-steel)" stroke-width="4" stroke-linecap="round"/>
            <line x1="34" y1="0" x2="46" y2="0" stroke="url(#metal-steel)" stroke-width="4" stroke-linecap="round"/>
            <!-- 玻璃管与金属帽 -->
            <rect x="-24" y="-12" width="48" height="24" rx="4" fill="rgba(226,232,240,0.14)" stroke="#94A3B8" stroke-width="1.3"/>
            <rect x="-34" y="-13" width="12" height="26" rx="3" fill="url(#metal-steel)" stroke="#475569" stroke-width="1"/>
            <rect x="22" y="-13" width="12" height="26" rx="3" fill="url(#metal-steel)" stroke="#475569" stroke-width="1"/>
            <!-- 内部铅锑合金熔丝 -->
            ${
              blown
                ? `<path d="M -22 0 L -7 -3 M 7 3 L 22 0" stroke="#94A3B8" stroke-width="2" stroke-linecap="round"/>
                   <circle cx="0" cy="0" r="8" fill="#1E293B" opacity="0.65"/>`
                : `<path d="M -22 0 Q -11 -4 0 0 Q 11 4 22 0" fill="none" stroke="${
                    Math.abs(res.current) > maxI * 0.75 ? '#FB923C' : '#E2E8F0'
                  }" stroke-width="2.2" stroke-linecap="round"/>`
            }
            ${uprightText(
              comp,
              0,
              26,
              blown ? `保险丝已熔断 (${maxI}A)` : `保险丝 · 额定 ${maxI}A`,
              `text-anchor="middle" font-size="9.5" font-weight="700" fill="${blown ? '#F87171' : '#94A3B8'}"`
            )}
          </g>
        `;
      }

      case 'junction':
        return `
          <g filter="url(#comp-shadow)">
            <circle cx="0" cy="0" r="13" fill="#1E293B" stroke="#F59E0B" stroke-width="1.8"/>
          </g>
        `;

      default:
        return '';
    }
  }

  // 国标教材电路图模式单元件主体 (GB/T 4728 初中物理规范符号)
  function renderSchematicBody(comp, res) {
    const p = comp.props || {};
    const stroke = 'var(--schematic-ink, #E2E8F0)';
    const accent = '#38BDF8';

    switch (comp.type) {
      case 'battery':
      case 'power': {
        const v = Number(p.voltage ?? 1.5);
        const yOff = comp.type === 'power' ? 40 : 0;
        const xSpan = comp.type === 'power' ? 34 : 52;
        return `
          <g>
            ${
              comp.type === 'power'
                ? `<path d="M -${xSpan} ${yOff} L -${xSpan} 0 L -8 0 M 8 0 L ${xSpan} 0 L ${xSpan} ${yOff}" fill="none" stroke="${stroke}" stroke-width="2.4"/>`
                : `<line x1="-52" y1="0" x2="-8" y2="0" stroke="${stroke}" stroke-width="2.4"/>
                   <line x1="8" y1="0" x2="52" y2="0" stroke="${stroke}" stroke-width="2.4"/>`
            }
            <!-- 短粗负极 -->
            <line x1="-8" y1="-13" x2="-8" y2="13" stroke="${stroke}" stroke-width="4.5" stroke-linecap="round"/>
            <!-- 长细正极 -->
            <line x1="8" y1="-24" x2="8" y2="24" stroke="${stroke}" stroke-width="2.4" stroke-linecap="round"/>
            ${uprightText(comp, 0, -32, `${v}V`, `text-anchor="middle" font-family="'JetBrains Mono', monospace" font-size="11" font-weight="700" fill="${accent}"`)}
          </g>
        `;
      }

      case 'switch': {
        const closed = Boolean(p.closed);
        const angle = closed ? 0 : -32;
        return `
          <g class="switch-interactive" data-action="toggle-switch" data-comp-id="${comp.id}">
            <rect x="-44" y="-22" width="88" height="44" fill="transparent"/>
            <line x1="-44" y1="8" x2="-22" y2="8" stroke="${stroke}" stroke-width="2.4"/>
            <line x1="22" y1="8" x2="44" y2="8" stroke="${stroke}" stroke-width="2.4"/>
            <circle cx="-22" cy="8" r="3.5" fill="var(--canvas-bg, #0B1220)" stroke="${stroke}" stroke-width="2"/>
            <circle cx="22" cy="8" r="3.5" fill="var(--canvas-bg, #0B1220)" stroke="${stroke}" stroke-width="2"/>
            <g transform="translate(-22,8) rotate(${angle})" style="transition: transform 0.16s ease;">
              <line x1="0" y1="0" x2="44" y2="0" stroke="${closed ? '#34D399' : '#F87171'}" stroke-width="2.8" stroke-linecap="round"/>
            </g>
            ${uprightText(comp, 0, -18, 'S', `text-anchor="middle" font-size="12" font-weight="700" fill="${stroke}"`)}
          </g>
        `;
      }

      case 'bulb': {
        const b = res.brightness || 0;
        const burned = Boolean(p.burned);
        return `
          <g>
            ${b > 0.05 && !burned ? `<circle cx="0" cy="0" r="${(24 + b * 26).toFixed(1)}" fill="url(#bulb-halo)" opacity="${Math.min(0.85, b * 0.7).toFixed(2)}"/>` : ''}
            <path d="M -36 34 L -36 0 L -20 0 M 20 0 L 36 0 L 36 34" fill="none" stroke="${stroke}" stroke-width="2.4"/>
            <circle cx="0" cy="0" r="20" fill="${b > 0.05 && !burned ? 'rgba(253,224,71,0.25)' : 'var(--canvas-bg, #0B1220)'}" stroke="${burned ? '#EF4444' : stroke}" stroke-width="2.4"/>
            <line x1="-14" y1="-14" x2="14" y2="14" stroke="${burned ? '#EF4444' : stroke}" stroke-width="2.2"/>
            <line x1="14" y1="-14" x2="-14" y2="14" stroke="${burned ? '#EF4444' : stroke}" stroke-width="2.2"/>
            ${uprightText(comp, 0, -28, burned ? 'L (断)' : 'L', `text-anchor="middle" font-size="12" font-weight="700" fill="${burned ? '#F87171' : stroke}"`)}
          </g>
        `;
      }

      case 'resistor': {
        const r = Number(p.resistance ?? 10);
        return `
          <g>
            <line x1="-52" y1="0" x2="-28" y2="0" stroke="${stroke}" stroke-width="2.4"/>
            <line x1="28" y1="0" x2="52" y2="0" stroke="${stroke}" stroke-width="2.4"/>
            <rect x="-28" y="-11" width="56" height="22" fill="var(--canvas-bg, #0B1220)" stroke="${stroke}" stroke-width="2.4"/>
            ${uprightText(comp, 0, -20, `${r}Ω`, `text-anchor="middle" font-family="'JetBrains Mono', monospace" font-size="11" font-weight="700" fill="${accent}"`)}
          </g>
        `;
      }

      case 'rheostat': {
        const maxR = Number(p.maxResistance ?? 20);
        const slider = Math.min(1, Math.max(0, Number(p.slider ?? 0.5)));
        const knobX = -48 + slider * 96;
        const effR = res.effectiveResistance !== null ? res.effectiveResistance : slider * maxR;
        return `
          <g>
            <!-- C-D 滑片横杆 -->
            <line x1="-66" y1="-30" x2="66" y2="-30" stroke="${stroke}" stroke-width="2.2"/>
            <!-- A-B 电阻框 -->
            <path d="M -72 30 L -50 30 L -50 10 L 50 10 L 50 30 L 72 30" fill="none" stroke="${stroke}" stroke-width="2.2"/>
            <rect x="-50" y="0" width="100" height="20" fill="var(--canvas-bg, #0B1220)" stroke="${stroke}" stroke-width="2.4"/>
            <!-- 滑动箭头 P -->
            <g class="rheostat-slider-handle" data-action="drag-rheostat" data-comp-id="${comp.id}" transform="translate(${knobX.toFixed(1)}, 0)" style="cursor: ew-resize;">
              <rect x="-14" y="-34" width="28" height="36" fill="transparent"/>
              <line x1="0" y1="-30" x2="0" y2="-2" stroke="${accent}" stroke-width="2.6"/>
              <polygon points="0,0 -6,-10 6,-10" fill="${accent}"/>
            </g>
            ${uprightText(comp, 0, 42, `Rp: ${effR.toFixed(1)}Ω / ${maxR}Ω`, `text-anchor="middle" font-family="'JetBrains Mono', monospace" font-size="10.5" font-weight="700" fill="${accent}"`)}
          </g>
        `;
      }

      case 'ammeter':
      case 'voltmeter': {
        const isA = comp.type === 'ammeter';
        const val = isA ? res.current : res.voltage;
        const unit = isA ? 'A' : 'V';
        const sym = isA ? 'A' : 'V';
        const color = res.overload ? '#EF4444' : res.reversed ? '#F59E0B' : isA ? '#38BDF8' : '#A78BFA';
        return `
          <g>
            <path d="M -34 46 L -34 0 L -22 0 M 22 0 L 34 0 L 34 46" fill="none" stroke="${stroke}" stroke-width="2.4"/>
            <circle cx="0" cy="0" r="22" fill="var(--canvas-bg, #0B1220)" stroke="${color}" stroke-width="2.6"/>
            ${uprightText(comp, 0, 1, sym, `text-anchor="middle" dominant-baseline="central" font-size="18" font-weight="800" fill="${color}"`)}
            ${uprightText(comp, 0, -33, `${Math.abs(val) < 0.004 ? '0.00' : val.toFixed(2)} ${unit}`, `text-anchor="middle" font-family="'JetBrains Mono', monospace" font-size="11" font-weight="700" fill="${color}"`)}
          </g>
        `;
      }

      case 'led': {
        const b = res.brightness || 0;
        return `
          <g>
            <line x1="-42" y1="18" x2="-12" y2="18" stroke="${stroke}" stroke-width="2.4"/>
            <line x1="12" y1="18" x2="42" y2="18" stroke="${stroke}" stroke-width="2.4"/>
            <polygon points="-12,6 -12,30 12,18" fill="${b > 0.05 ? '#22D3EE' : 'none'}" stroke="${b > 0.05 ? '#22D3EE' : stroke}" stroke-width="2.4"/>
            <line x1="12" y1="6" x2="12" y2="30" stroke="${b > 0.05 ? '#22D3EE' : stroke}" stroke-width="2.6"/>
            <!-- 发光双箭头 -->
            <path d="M -2 0 L 8 -10 M 6 4 L 16 -6" stroke="${b > 0.05 ? '#67E8F9' : '#64748B'}" stroke-width="1.8" stroke-linecap="round"/>
          </g>
        `;
      }

      case 'motor': {
        return `
          <g>
            <path d="M -38 40 L -38 0 L -22 0 M 22 0 L 38 0 L 38 40" fill="none" stroke="${stroke}" stroke-width="2.4"/>
            <circle cx="0" cy="0" r="22" fill="var(--canvas-bg, #0B1220)" stroke="${stroke}" stroke-width="2.4"/>
            ${uprightText(comp, 0, 1, 'M', `text-anchor="middle" dominant-baseline="central" font-size="18" font-weight="800" fill="${stroke}"`)}
          </g>
        `;
      }

      case 'fuse': {
        const blown = Boolean(p.blown);
        return `
          <g>
            <line x1="-46" y1="0" x2="46" y2="0" stroke="${blown ? '#EF4444' : stroke}" stroke-width="2" stroke-dasharray="${blown ? '6 6' : 'none'}"/>
            <rect x="-22" y="-9" width="44" height="18" fill="none" stroke="${blown ? '#EF4444' : stroke}" stroke-width="2.2"/>
            ${uprightText(comp, 0, -18, blown ? 'FU (断)' : 'FU', `text-anchor="middle" font-size="10.5" font-weight="700" fill="${blown ? '#F87171' : stroke}"`)}
          </g>
        `;
      }

      case 'junction':
        return `<circle cx="0" cy="0" r="6" fill="${stroke}"/>`;

      default:
        return '';
    }
  }

  // 渲染完整单个元件
  CL.renderComponent = function (comp, simRes, options) {
    const def = CL.COMPONENT_DEFS[comp.type];
    if (!def) return '';
    const res = (simRes && simRes.compResults && simRes.compResults[comp.id]) || {
      voltage: 0,
      current: 0,
      power: 0,
      brightness: 0,
      effectiveResistance: null,
      activeCoil: 'none',
    };
    const isSelected = options.selectedCompId === comp.id;
    const mode = options.viewMode || 'realistic';
    const scaleX = comp.flipped ? -1 : 1;
    const rot = comp.rotation || 0;

    const body =
      mode === 'schematic'
        ? renderSchematicBody(comp, res)
        : renderRealisticBody(comp, res, options.animState || {});

    const ports = renderPorts(
      comp,
      def,
      options.wiringStart,
      options.hoveredPort,
      simRes && simRes.portWireCounts
    );
    const padX = def.width / 2 + 12;
    const padY = def.height / 2 + 12;

    return `
      <g class="circuit-comp ${isSelected ? 'is-selected' : ''}" data-comp-id="${comp.id}" transform="translate(${comp.x.toFixed(1)},${comp.y.toFixed(1)}) rotate(${rot}) scale(${scaleX},1)">
        ${
          res.miswiredSamePort
            ? `<rect x="${-padX - 4}" y="${-padY - 4}" width="${(padX + 4) * 2}" height="${(padY + 4) * 2}" rx="16" fill="rgba(245,158,11,0.12)" stroke="#F59E0B" stroke-width="2.2" stroke-dasharray="5 3" pointer-events="none"/>`
            : ''
        }
        ${body}
        ${ports}
      </g>
    `;
  };

  // 独立选中虚线框（放入单独 selectionLayer，点选元件无需重建元件 DOM！）
  CL.renderSelectionBox = function (comp) {
    if (!comp) return '';
    const def = CL.COMPONENT_DEFS[comp.type];
    if (!def) return '';
    const padX = def.width / 2 + 12;
    const padY = def.height / 2 + 12;
    const rot = comp.rotation || 0;
    return `
      <g transform="translate(${comp.x.toFixed(1)},${comp.y.toFixed(1)}) rotate(${rot})" pointer-events="none">
        <rect x="${-padX}" y="${-padY}" width="${padX * 2}" height="${padY * 2}" rx="14" fill="rgba(56,189,248,0.08)" stroke="#38BDF8" stroke-width="1.8" stroke-dasharray="6 4"/>
      </g>
    `;
  };

  // 计算法向引导平滑导线路径（始终从接线柱外侧优雅出线，绝不穿透或躲藏在元件本体背后！）
  CL.computeWirePath = function (p1, p2) {
    const dx = p2.x - p1.x;
    const dy = p2.y - p1.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 1) return `M ${p1.x} ${p1.y} L ${p2.x} ${p2.y}`;

    const hasN1 = p1.nx || p1.ny;
    const hasN2 = p2.nx || p2.ny;
    const arm = Math.min(72, Math.max(26, dist * 0.32));

    let cx1, cy1, cx2, cy2;
    if (hasN1) {
      cx1 = p1.x + (p1.nx || 0) * arm;
      cy1 = p1.y + (p1.ny || 0) * arm;
    } else {
      cx1 = p1.x + dx * 0.34;
      cy1 = p1.y + dy * 0.34;
    }

    if (hasN2) {
      cx2 = p2.x + (p2.nx || 0) * arm;
      cy2 = p2.y + (p2.ny || 0) * arm;
    } else {
      cx2 = p2.x - dx * 0.34;
      cy2 = p2.y - dy * 0.34;
    }

    return `M ${p1.x.toFixed(1)} ${p1.y.toFixed(1)} C ${cx1.toFixed(1)} ${cy1.toFixed(1)}, ${cx2.toFixed(1)} ${cy2.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
  };

  // 渲染所有导线（含绝缘外皮、光泽高光、自由端点插头、动态电流/电子流粒子）
  CL.renderWire = function (wire, p1, p2, wireRes, options) {
    const d = CL.computeWirePath(p1, p2);
    const isSelected = options.selectedWireId === wire.id;
    const color = wire.color || '#EF4444';
    const current = (wireRes && wireRes.current) || 0;
    const shorted = Boolean(wireRes && wireRes.shorted);
    const flowMode = options.flowMode || 'conventional'; // 'conventional' | 'electron' | 'off'

    // 电流方向与速度（加上 wire-flow-path 类，60fps 动画只更新 stroke-dashoffset，绝不销毁 DOM！）
    let flowOverlay = '';
    if (flowMode !== 'off' && Math.abs(current) > 0.004) {
      const dir = flowMode === 'conventional' ? (current > 0 ? 1 : -1) : current > 0 ? -1 : 1;
      const speed = Math.min(260, 26 + Math.log1p(Math.abs(current) * 6) * 58);
      const phase = ((options.timeSec || 0) * speed * dir) % 28;
      const dotColor = shorted ? '#FEF08A' : flowMode === 'conventional' ? '#FDE047' : '#38BDF8';
      flowOverlay = `
        <path class="wire-flow-path" data-speed="${speed.toFixed(2)}" data-dir="${dir}" d="${d}" fill="none" stroke="${dotColor}" stroke-width="${shorted ? 4.4 : 3.2}" stroke-linecap="round"
          stroke-dasharray="4 24" stroke-dashoffset="${(-phase).toFixed(1)}" pointer-events="none" ${shorted ? 'filter="url(#glow-soft)"' : ''}/>
      `;
    }

    // 悬空未接端点的可拖动插头手柄
    let handles = '';
    if (!wire.from) {
      handles += `
        <g class="wire-end-handle" data-wire-id="${wire.id}" data-end="from" transform="translate(${p1.x.toFixed(1)},${p1.y.toFixed(1)})" style="cursor: grab;">
          <circle r="14" fill="transparent"/>
          <circle r="8" fill="#0F172A" stroke="#38BDF8" stroke-width="2.2"/>
          <circle r="3.5" fill="#FDE68A"/>
        </g>
      `;
    }
    if (!wire.to) {
      handles += `
        <g class="wire-end-handle" data-wire-id="${wire.id}" data-end="to" transform="translate(${p2.x.toFixed(1)},${p2.y.toFixed(1)})" style="cursor: grab;">
          <circle r="14" fill="transparent"/>
          <circle r="8" fill="#0F172A" stroke="#38BDF8" stroke-width="2.2"/>
          <circle r="3.5" fill="#FDE68A"/>
        </g>
      `;
    }

    return `
      <g class="circuit-wire ${isSelected ? 'is-selected' : ''}" data-wire-id="${wire.id}">
        <!-- 宽热区方便点选 -->
        <path d="${d}" fill="none" stroke="transparent" stroke-width="18" class="wire-hit" style="cursor: pointer;"/>
        ${isSelected ? `<path d="${d}" fill="none" stroke="#38BDF8" stroke-width="10" stroke-linecap="round" opacity="0.45" pointer-events="none"/>` : ''}
        <!-- 阴影 -->
        <path d="${d}" fill="none" stroke="rgba(2,6,23,0.48)" stroke-width="7.5" stroke-linecap="round" transform="translate(0,2.5)" pointer-events="none"/>
        <!-- 绝缘外皮 -->
        <path d="${d}" fill="none" stroke="${shorted ? '#EF4444' : color}" stroke-width="5.2" stroke-linecap="round" pointer-events="none"/>
        <!-- 绝缘光泽 -->
        <path d="${d}" fill="none" stroke="rgba(255,255,255,0.24)" stroke-width="1.6" stroke-linecap="round" pointer-events="none"/>
        ${flowOverlay}
        ${handles}
      </g>
    `;
  };

  // 工具箱微缩图标 (SVG)
  CL.getToolboxIcon = function (type) {
    const icons = {
      wire: `<svg viewBox="0 0 44 32"><path d="M 6 22 C 16 4, 28 28, 38 10" fill="none" stroke="#EF4444" stroke-width="3.6" stroke-linecap="round"/><circle cx="6" cy="22" r="3.5" fill="#FDE68A" stroke="#0F172A" stroke-width="1.2"/><circle cx="38" cy="10" r="3.5" fill="#FDE68A" stroke="#0F172A" stroke-width="1.2"/></svg>`,
      battery: `<svg viewBox="0 0 44 32"><rect x="6" y="8" width="28" height="16" rx="3" fill="#1E293B" stroke="#64748B" stroke-width="1.4"/><rect x="24" y="8" width="10" height="16" rx="2" fill="#F59E0B"/><rect x="34" y="12" width="4" height="8" rx="1" fill="#FDE68A"/><text x="15" y="19" font-size="9" font-weight="800" fill="#F8FAFC" text-anchor="middle">1.5V</text></svg>`,
      power: `<svg viewBox="0 0 44 32"><rect x="5" y="5" width="34" height="22" rx="4" fill="#1E293B" stroke="#64748B" stroke-width="1.4"/><rect x="9" y="9" width="18" height="10" rx="2" fill="#020617"/><text x="18" y="17" font-size="7.5" font-weight="800" fill="#34D399" text-anchor="middle">4.5V</text><circle cx="33" cy="14" r="3.5" fill="#94A3B8"/></svg>`,
      switch: `<svg viewBox="0 0 44 32"><rect x="6" y="20" width="32" height="7" rx="2" fill="#334155"/><circle cx="13" cy="20" r="2.8" fill="#F59E0B"/><circle cx="31" cy="20" r="2.8" fill="#F59E0B"/><line x1="13" y1="20" x2="31" y2="9" stroke="#FB923C" stroke-width="3" stroke-linecap="round"/><circle cx="32" cy="8.5" r="3" fill="#EF4444"/></svg>`,
      bulb: `<svg viewBox="0 0 44 32"><circle cx="22" cy="12" r="9.5" fill="rgba(253,224,71,0.32)" stroke="#FBBF24" stroke-width="1.6"/><path d="M 18 14 Q 20 8 22 13 Q 24 8 26 14" fill="none" stroke="#FEF08A" stroke-width="1.6"/><rect x="17" y="21" width="10" height="6" rx="1.5" fill="#D97706"/></svg>`,
      resistor: `<svg viewBox="0 0 44 32"><line x1="3" y1="16" x2="11" y2="16" stroke="#94A3B8" stroke-width="2.4"/><line x1="33" y1="16" x2="41" y2="16" stroke="#94A3B8" stroke-width="2.4"/><rect x="11" y="9" width="22" height="14" rx="4" fill="#E7C998" stroke="#92400E" stroke-width="1.2"/><rect x="15" y="9.5" width="3" height="13" fill="#92400E"/><rect x="20" y="9.5" width="3" height="13" fill="#1E293B"/><rect x="25" y="9.5" width="3" height="13" fill="#DC2626"/></svg>`,
      rheostat: `<svg viewBox="0 0 44 32"><line x1="6" y1="8" x2="38" y2="8" stroke="#CBD5E1" stroke-width="2.5"/><rect x="7" y="15" width="30" height="11" rx="2" fill="#64748B" stroke="#334155" stroke-width="1"/><rect x="7" y="15" width="15" height="11" rx="2" fill="#F59E0B"/><rect x="18" y="3" width="8" height="12" rx="2" fill="#0F172A" stroke="#38BDF8" stroke-width="1.5"/></svg>`,
      ammeter: `<svg viewBox="0 0 44 32"><rect x="7" y="3" width="30" height="26" rx="5" fill="#1E293B" stroke="#38BDF8" stroke-width="1.4"/><rect x="11" y="6" width="22" height="13" rx="2" fill="#F8FAFC"/><line x1="22" y1="17" x2="27" y2="9" stroke="#DC2626" stroke-width="1.6"/><text x="22" y="26" font-size="8" font-weight="800" fill="#38BDF8" text-anchor="middle">A</text></svg>`,
      voltmeter: `<svg viewBox="0 0 44 32"><rect x="7" y="3" width="30" height="26" rx="5" fill="#1E293B" stroke="#A78BFA" stroke-width="1.4"/><rect x="11" y="6" width="22" height="13" rx="2" fill="#F8FAFC"/><line x1="22" y1="17" x2="28" y2="10" stroke="#DC2626" stroke-width="1.6"/><text x="22" y="26" font-size="8" font-weight="800" fill="#A78BFA" text-anchor="middle">V</text></svg>`,
      led: `<svg viewBox="0 0 44 32"><path d="M 15 20 L 15 11 A 7 7 0 0 1 29 11 L 29 20 Z" fill="#22D3EE" fill-opacity="0.7" stroke="#67E8F9" stroke-width="1.5"/><line x1="18" y1="20" x2="18" y2="28" stroke="#94A3B8" stroke-width="2"/><line x1="26" y1="20" x2="26" y2="28" stroke="#94A3B8" stroke-width="2"/></svg>`,
      motor: `<svg viewBox="0 0 44 32"><circle cx="22" cy="16" r="11" fill="#1E293B" stroke="#64748B" stroke-width="1.6"/><path d="M 22 16 L 22 7 M 22 16 L 29 21 M 22 16 L 15 21" stroke="#38BDF8" stroke-width="2.5" stroke-linecap="round"/><circle cx="22" cy="16" r="2.8" fill="#F59E0B"/></svg>`,
      fuse: `<svg viewBox="0 0 44 32"><rect x="12" y="10" width="20" height="12" rx="2" fill="rgba(226,232,240,0.18)" stroke="#94A3B8" stroke-width="1.2"/><rect x="7" y="9" width="6" height="14" rx="1.5" fill="#94A3B8"/><rect x="31" y="9" width="6" height="14" rx="1.5" fill="#94A3B8"/><path d="M 13 16 Q 18 13 22 16 Q 26 19 31 16" fill="none" stroke="#F8FAFC" stroke-width="1.6"/></svg>`,
      junction: `<svg viewBox="0 0 44 32"><line x1="8" y1="16" x2="36" y2="16" stroke="#64748B" stroke-width="2"/><line x1="22" y1="5" x2="22" y2="27" stroke="#64748B" stroke-width="2"/><circle cx="22" cy="16" r="6" fill="#0F172A" stroke="#F59E0B" stroke-width="2"/><circle cx="22" cy="16" r="2.5" fill="#FDE68A"/></svg>`,
    };
    return icons[type] || '';
  };
})(window);
