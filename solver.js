/* ============================================================
   初中电学虚拟实验室 · 实时电路物理求解引擎 (MNA + 非线性迭代)
   支持: 干电池、可调学生电源、开关(彻底开路)、小灯泡(支持PTC灯丝升温特性)、
         定值电阻(支持焦耳热效应显示)、4接线柱滑动变阻器、
         双量程电流表、双量程电压表、发光二极管(LED)、
         直流电动机、保险丝、接线柱、自由导线
   ============================================================ */
(function (global) {
  'use strict';

  const CL = (global.CircuitLab = global.CircuitLab || {});

  // 元件元信息与端口定义 (nx, ny 为接线柱自然出线法向，防止导线藏在元件背后误导视线)
  CL.COMPONENT_DEFS = {
    battery: {
      type: 'battery',
      name: '干电池',
      category: 'source',
      symbol: 'E',
      desc: '标准 1.5V / 3V 干电池组，提供直流电压',
      width: 112,
      height: 54,
      ports: [
        { id: 'neg', label: '-', polarity: '-', x: -52, y: 0, nx: -1, ny: 0 },
        { id: 'pos', label: '+', polarity: '+', x: 52, y: 0, nx: 1, ny: 0 },
      ],
      defaultProps: { voltage: 1.5 },
    },
    power: {
      type: 'power',
      name: '学生电源',
      category: 'source',
      symbol: 'DC',
      desc: '可调直流学生电源 (1.5V–12V)，过流保护提示',
      width: 124,
      height: 82,
      ports: [
        { id: 'neg', label: '-', polarity: '-', x: -34, y: 40, nx: 0, ny: 1 },
        { id: 'pos', label: '+', polarity: '+', x: 34, y: 40, nx: 0, ny: 1 },
      ],
      defaultProps: { voltage: 4.5 },
    },
    switch: {
      type: 'switch',
      name: '单刀开关',
      category: 'control',
      symbol: 'S',
      desc: '轻点闸刀直接闭合或断开电路',
      width: 104,
      height: 56,
      ports: [
        { id: 'a', label: 'A', polarity: 'n', x: -46, y: 8, nx: -1, ny: 0 },
        { id: 'b', label: 'B', polarity: 'n', x: 46, y: 8, nx: 1, ny: 0 },
      ],
      defaultProps: { closed: false },
    },
    bulb: {
      type: 'bulb',
      name: '小灯泡',
      category: 'load',
      symbol: 'L',
      desc: '发光亮度随实际功率 P=UI 变化，可选钨丝升温非线性特性',
      width: 84,
      height: 92,
      ports: [
        { id: 'a', label: 'A', polarity: 'n', x: -38, y: 34, nx: -1, ny: 0 },
        { id: 'b', label: 'B', polarity: 'n', x: 38, y: 34, nx: 1, ny: 0 },
      ],
      defaultProps: { resistance: 10, ratedVoltage: 2.5, burned: false, ptc: false },
    },
    resistor: {
      type: 'resistor',
      name: '定值电阻',
      category: 'load',
      symbol: 'R',
      desc: '阻值恒定的精密电阻 (1Ω–100Ω)，支持焦耳热效应显示',
      width: 112,
      height: 52,
      ports: [
        { id: 'a', label: 'A', polarity: 'n', x: -52, y: 0, nx: -1, ny: 0 },
        { id: 'b', label: 'B', polarity: 'n', x: 52, y: 0, nx: 1, ny: 0 },
      ],
      defaultProps: { resistance: 10, showHeat: false, wireTag: '' },
    },
    rheostat: {
      type: 'rheostat',
      name: '滑动变阻器',
      category: 'control',
      symbol: 'Rp',
      desc: '真实4接线柱(一上一下接法)，直接拖动滑片P调阻',
      width: 168,
      height: 92,
      ports: [
        { id: 'C', label: 'C', polarity: 'u', x: -66, y: -30, nx: -0.7, ny: -0.7 },
        { id: 'D', label: 'D', polarity: 'u', x: 66, y: -30, nx: 0.7, ny: -0.7 },
        { id: 'A', label: 'A', polarity: 'l', x: -72, y: 30, nx: -1, ny: 0.2 },
        { id: 'B', label: 'B', polarity: 'l', x: 72, y: 30, nx: 1, ny: 0.2 },
      ],
      defaultProps: { maxResistance: 20, slider: 0.5 },
    },
    ammeter: {
      type: 'ammeter',
      name: '电流表',
      category: 'meter',
      symbol: 'A',
      desc: '串联测电流，支持 0–0.6A / 0–3A 双量程与反偏检测',
      width: 108,
      height: 108,
      ports: [
        { id: 'pos', label: '+', polarity: '+', x: -34, y: 46, nx: 0, ny: 1 },
        { id: 'neg', label: '-', polarity: '-', x: 34, y: 46, nx: 0, ny: 1 },
      ],
      defaultProps: { range: 0.6 },
    },
    voltmeter: {
      type: 'voltmeter',
      name: '电压表',
      category: 'meter',
      symbol: 'V',
      desc: '并联测电压，支持 0–3V / 0–15V 双量程与反偏检测',
      width: 108,
      height: 108,
      ports: [
        { id: 'pos', label: '+', polarity: '+', x: -34, y: 46, nx: 0, ny: 1 },
        { id: 'neg', label: '-', polarity: '-', x: 34, y: 46, nx: 0, ny: 1 },
      ],
      defaultProps: { range: 3 },
    },
    led: {
      type: 'led',
      name: '发光二极管',
      category: 'load',
      symbol: 'LED',
      desc: '单向导电：正极(+)进电流发光，反向截止',
      width: 96,
      height: 76,
      ports: [
        { id: 'pos', label: '+', polarity: '+', x: -42, y: 18, nx: -1, ny: 0 },
        { id: 'neg', label: '-', polarity: '-', x: 42, y: 18, nx: 1, ny: 0 },
      ],
      defaultProps: { color: '#22D3EE', forwardVoltage: 1.8, seriesResistance: 20 },
    },
    motor: {
      type: 'motor',
      name: '直流电动机',
      category: 'load',
      symbol: 'M',
      desc: '电能转化为机械能，电流反向时扇叶反转',
      width: 98,
      height: 98,
      ports: [
        { id: 'a', label: '+', polarity: '+', x: -38, y: 40, nx: -0.7, ny: 0.7 },
        { id: 'b', label: '-', polarity: '-', x: 38, y: 40, nx: 0.7, ny: 0.7 },
      ],
      defaultProps: { resistance: 8 },
    },
    fuse: {
      type: 'fuse',
      name: '保险丝',
      category: 'control',
      symbol: 'FU',
      desc: '电流超过额定熔断电流时自动熔断，保护电路',
      width: 104,
      height: 48,
      ports: [
        { id: 'a', label: 'A', polarity: 'n', x: -46, y: 0, nx: -1, ny: 0 },
        { id: 'b', label: 'B', polarity: 'n', x: 46, y: 0, nx: 1, ny: 0 },
      ],
      defaultProps: { maxCurrent: 1.5, blown: false },
    },
    junction: {
      type: 'junction',
      name: '接线柱',
      category: 'wire',
      symbol: 'J',
      desc: '多路导线汇合分流节点，方便搭建整洁并联电路',
      width: 34,
      height: 34,
      ports: [{ id: 'p', label: '', polarity: 'n', x: 0, y: 0, nx: 0, ny: 0 }],
      defaultProps: {},
    },
  };

  // 计算旋转/翻转后的端口世界坐标与自然出线法向
  CL.getPortWorldPos = function (comp, portId) {
    const def = CL.COMPONENT_DEFS[comp.type];
    if (!def) return { x: comp.x, y: comp.y, nx: 0, ny: 0 };
    const port = def.ports.find((p) => p.id === portId) || def.ports[0];
    const rad = ((comp.rotation || 0) * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const fx = comp.flipped ? -port.x : port.x;
    const fy = port.y;
    const fnx = comp.flipped ? -(port.nx || 0) : port.nx || 0;
    const fny = port.ny || 0;
    return {
      x: comp.x + fx * cos - fy * sin,
      y: comp.y + fx * sin + fy * cos,
      nx: fnx * cos - fny * sin,
      ny: fnx * sin + fny * cos,
    };
  };

  // 高斯消元法 (列主元) 解线性方程组 A x = b
  function solveLinearSystem(A, b) {
    const n = b.length;
    if (n === 0) return [];
    const M = new Array(n);
    for (let i = 0; i < n; i++) {
      const row = new Float64Array(n + 1);
      for (let j = 0; j < n; j++) row[j] = A[i][j];
      row[n] = b[i];
      M[i] = row;
    }

    for (let col = 0; col < n; col++) {
      let pivotRow = col;
      let maxVal = Math.abs(M[col][col]);
      for (let r = col + 1; r < n; r++) {
        const v = Math.abs(M[r][col]);
        if (v > maxVal) {
          maxVal = v;
          pivotRow = r;
        }
      }
      if (maxVal < 1e-15) {
        M[col][col] = 1e-12;
      } else if (pivotRow !== col) {
        const tmp = M[col];
        M[col] = M[pivotRow];
        M[pivotRow] = tmp;
      }

      const piv = M[col][col];
      for (let r = col + 1; r < n; r++) {
        const factor = M[r][col] / piv;
        if (factor === 0) continue;
        M[r][col] = 0;
        for (let c = col + 1; c <= n; c++) {
          M[r][c] -= factor * M[col][c];
        }
      }
    }

    const x = new Float64Array(n);
    for (let i = n - 1; i >= 0; i--) {
      let sum = M[i][n];
      for (let j = i + 1; j < n; j++) {
        sum -= M[i][j] * x[j];
      }
      const diag = M[i][i];
      x[i] = Math.abs(diag) > 1e-15 ? sum / diag : 0;
    }
    return x;
  }

  // 主求解函数
  CL.solveCircuit = function (components, wires) {
    const result = {
      compResults: {},
      wireResults: {},
      portWireCounts: {}, // "compId:portId" -> 连接的导线数，用于视觉区分空/已接接线柱
      status: 'open',
      statusText: '电路未闭合 · 点击开关或连接导线开始实验',
      alerts: [],
      totalPower: 0,
      hasActiveSource: false,
      anyFlow: false,
    };

    if (!components || components.length === 0) {
      result.status = 'idle';
      result.statusText = '从器材栏拖入元件，拖动或点选接线柱连线';
      return result;
    }

    const nodeIndex = new Map();
    let nodeCount = 0;
    function getNode(key) {
      if (!nodeIndex.has(key)) {
        nodeIndex.set(key, nodeCount++);
      }
      return nodeIndex.get(key);
    }

    const compById = new Map();
    for (const c of components) {
      compById.set(c.id, c);
      const def = CL.COMPONENT_DEFS[c.type];
      if (!def) continue;
      for (const p of def.ports) {
        getNode(`${c.id}:${p.id}`);
      }
      if (c.type === 'rheostat') {
        getNode(`${c.id}:__W`);
      }
    }

    const validWires = [];
    for (const w of wires) {
      if (w.from && compById.has(w.from.compId)) {
        const k = `${w.from.compId}:${w.from.portId}`;
        result.portWireCounts[k] = (result.portWireCounts[k] || 0) + 1;
      }
      if (w.to && compById.has(w.to.compId)) {
        const k = `${w.to.compId}:${w.to.portId}`;
        result.portWireCounts[k] = (result.portWireCounts[k] || 0) + 1;
      }
      if (
        w.from &&
        w.to &&
        compById.has(w.from.compId) &&
        compById.has(w.to.compId) &&
        !(w.from.compId === w.to.compId && w.from.portId === w.to.portId)
      ) {
        const na = getNode(`${w.from.compId}:${w.from.portId}`);
        const nb = getNode(`${w.to.compId}:${w.to.portId}`);
        validWires.push({ wire: w, na, nb });
      }
    }

    if (nodeCount === 0) return result;

    let gndNode = 0;
    const firstSource = components.find((c) => c.type === 'battery' || c.type === 'power');
    if (firstSource) {
      gndNode = getNode(`${firstSource.id}:neg`);
    }

    // 非线性元件状态：LED 导通状态 + PTC 钨丝灯泡动态阻值
    const ledConducting = new Map();
    const bulbDynR = new Map();
    let hasNonlinear = false;
    for (const c of components) {
      if (c.type === 'led') {
        ledConducting.set(c.id, false);
        hasNonlinear = true;
      }
      if (c.type === 'bulb' && c.props && c.props.ptc && !c.props.burned) {
        bulbDynR.set(c.id, Number(c.props.resistance ?? 10) * 0.65);
        hasNonlinear = true;
      }
    }

    const R_WIRE = 2e-4;
    const R_SOURCE_INT = 2e-3;
    const R_SWITCH_ON = 2e-4;
    const R_AMMETER = 2e-3;
    const R_VOLTMETER = 1e6;
    const R_FUSE_ON = 1e-3;
    const G_LEAK = 1e-9;

    let V = new Float64Array(nodeCount);

    function stampResistor(G, a, b, R) {
      const g = 1 / Math.max(R, 1e-6);
      G[a][a] += g;
      G[b][b] += g;
      G[a][b] -= g;
      G[b][a] -= g;
    }

    function stampVoltageSourceNorton(G, Ivec, pos, neg, E, rInt) {
      const g = 1 / rInt;
      G[pos][pos] += g;
      G[neg][neg] += g;
      G[pos][neg] -= g;
      G[neg][pos] -= g;
      const iEq = E * g;
      Ivec[pos] += iEq;
      Ivec[neg] -= iEq;
    }

    const maxIter = hasNonlinear ? 10 : 1;

    for (let iter = 0; iter < maxIter; iter++) {
      const G = Array.from({ length: nodeCount }, () => new Float64Array(nodeCount));
      const Ivec = new Float64Array(nodeCount);

      for (let i = 0; i < nodeCount; i++) {
        G[i][i] += G_LEAK;
      }

      for (const vw of validWires) {
        stampResistor(G, vw.na, vw.nb, R_WIRE);
      }

      for (const c of components) {
        const p = c.props || {};
        if (c.type === 'battery' || c.type === 'power') {
          const nPos = getNode(`${c.id}:pos`);
          const nNeg = getNode(`${c.id}:neg`);
          const E = Number(p.voltage ?? 1.5);
          stampVoltageSourceNorton(G, Ivec, nPos, nNeg, E, R_SOURCE_INT);
        } else if (c.type === 'switch') {
          // 断开时彻底开路（不添加任何连接电导！保证物理绝对断开）
          if (p.closed) {
            const na = getNode(`${c.id}:a`);
            const nb = getNode(`${c.id}:b`);
            stampResistor(G, na, nb, R_SWITCH_ON);
          }
        } else if (c.type === 'resistor') {
          const na = getNode(`${c.id}:a`);
          const nb = getNode(`${c.id}:b`);
          stampResistor(G, na, nb, Math.max(0.1, Number(p.resistance ?? 10)));
        } else if (c.type === 'bulb') {
          if (!p.burned) {
            const na = getNode(`${c.id}:a`);
            const nb = getNode(`${c.id}:b`);
            const R = bulbDynR.has(c.id) ? bulbDynR.get(c.id) : Math.max(0.5, Number(p.resistance ?? 10));
            stampResistor(G, na, nb, R);
          }
        } else if (c.type === 'rheostat') {
          const nA = getNode(`${c.id}:A`);
          const nB = getNode(`${c.id}:B`);
          const nC = getNode(`${c.id}:C`);
          const nD = getNode(`${c.id}:D`);
          const nW = getNode(`${c.id}:__W`);
          const maxR = Math.max(1, Number(p.maxResistance ?? 20));
          const alpha = Math.min(1, Math.max(0, Number(p.slider ?? 0.5)));
          const rAW = Math.max(0.01, alpha * maxR);
          const rWB = Math.max(0.01, (1 - alpha) * maxR);
          stampResistor(G, nC, nW, 2e-4);
          stampResistor(G, nD, nW, 2e-4);
          stampResistor(G, nA, nW, rAW);
          stampResistor(G, nW, nB, rWB);
        } else if (c.type === 'ammeter') {
          const nPos = getNode(`${c.id}:pos`);
          const nNeg = getNode(`${c.id}:neg`);
          stampResistor(G, nPos, nNeg, R_AMMETER);
        } else if (c.type === 'voltmeter') {
          const nPos = getNode(`${c.id}:pos`);
          const nNeg = getNode(`${c.id}:neg`);
          stampResistor(G, nPos, nNeg, R_VOLTMETER);
        } else if (c.type === 'motor') {
          const na = getNode(`${c.id}:a`);
          const nb = getNode(`${c.id}:b`);
          stampResistor(G, na, nb, Math.max(1, Number(p.resistance ?? 8)));
        } else if (c.type === 'fuse') {
          if (!p.blown) {
            const na = getNode(`${c.id}:a`);
            const nb = getNode(`${c.id}:b`);
            stampResistor(G, na, nb, R_FUSE_ON);
          }
        } else if (c.type === 'led') {
          const nPos = getNode(`${c.id}:pos`);
          const nNeg = getNode(`${c.id}:neg`);
          const vf = Number(p.forwardVoltage ?? 1.8);
          const rOn = Math.max(5, Number(p.seriesResistance ?? 20));
          if (ledConducting.get(c.id)) {
            stampVoltageSourceNorton(G, Ivec, nPos, nNeg, vf, rOn);
          }
        }
      }

      for (let j = 0; j < nodeCount; j++) {
        G[gndNode][j] = 0;
      }
      G[gndNode][gndNode] = 1;
      Ivec[gndNode] = 0;

      V = solveLinearSystem(G, Ivec);

      if (hasNonlinear) {
        let changed = false;
        for (const c of components) {
          if (c.type === 'led') {
            const nPos = getNode(`${c.id}:pos`);
            const nNeg = getNode(`${c.id}:neg`);
            const vDiff = V[nPos] - V[nNeg];
            const vf = Number(c.props?.forwardVoltage ?? 1.8);
            const rOn = Math.max(5, Number(c.props?.seriesResistance ?? 20));
            const wasOn = ledConducting.get(c.id);
            let nowOn = wasOn;
            if (!wasOn && vDiff > vf + 0.02) nowOn = true;
            else if (wasOn && (vDiff - vf) / rOn < -1e-4) nowOn = false;
            if (nowOn !== wasOn) {
              ledConducting.set(c.id, nowOn);
              changed = true;
            }
          } else if (c.type === 'bulb' && bulbDynR.has(c.id)) {
            // PTC 钨丝升温阻值模型：冷态 0.52*R_rated，额定电压时恰好等于 R_rated，电压越高温度与阻值越大
            const na = getNode(`${c.id}:a`);
            const nb = getNode(`${c.id}:b`);
            const dv = Math.abs(V[na] - V[nb]);
            const uRated = Math.max(0.5, Number(c.props?.ratedVoltage ?? 2.5));
            const rRated = Math.max(1, Number(c.props?.resistance ?? 10));
            const nextR = rRated * (0.52 + 0.48 * Math.pow(Math.min(1.8, dv / uRated), 0.72));
            const prevR = bulbDynR.get(c.id);
            if (Math.abs(nextR - prevR) > 0.02) {
              bulbDynR.set(c.id, prevR * 0.4 + nextR * 0.6);
              changed = true;
            }
          }
        }
        if (!changed) break;
      }
    }

    // 2. 提取元件测量值与教学级诊断提示
    const alerts = [];
    let hasShort = false;
    let hasWarning = false;
    let anyFlow = false;
    let totalPower = 0;

    for (const c of components) {
      const p = c.props || {};
      const cr = {
        voltage: 0,
        current: 0,
        power: 0,
        brightness: 0,
        heatLevel: 0,
        effectiveResistance: null,
        activeCoil: 'none',
        overload: false,
        reversed: false,
        shortCircuit: false,
        shouldBurn: false,
        shouldBlow: false,
        miswiredSamePort: false,
      };

      // 智能教学检测：检查开关/灯泡/电阻是否把两根线挤在同一个接线柱上、另一端悬空！
      if (c.type === 'switch' || c.type === 'bulb' || c.type === 'resistor') {
        const cA = result.portWireCounts[`${c.id}:a`] || 0;
        const cB = result.portWireCounts[`${c.id}:b`] || 0;
        if ((cA >= 2 && cB === 0) || (cB >= 2 && cA === 0)) {
          cr.miswiredSamePort = true;
          hasWarning = true;
          const cname = CL.COMPONENT_DEFS[c.type].name;
          const usedPort = cA >= 2 ? 'A' : 'B';
          const freePort = cA >= 2 ? 'B' : 'A';
          alerts.push({
            level: 'warning',
            compId: c.id,
            text: `接线提醒：${cname}的多根导线都接在了 ${usedPort} 接线柱，${freePort} 端悬空导致被短接！请将一根线改接到 ${freePort} 端。`,
          });
        }
      }

      if (c.type === 'battery' || c.type === 'power') {
        result.hasActiveSource = true;
        const nPos = getNode(`${c.id}:pos`);
        const nNeg = getNode(`${c.id}:neg`);
        const E = Number(p.voltage ?? 1.5);
        const vTerm = V[nPos] - V[nNeg];
        const iOut = (E - vTerm) / R_SOURCE_INT;
        cr.voltage = vTerm;
        cr.current = iOut;
        cr.power = Math.max(0, vTerm * iOut);
        if (Math.abs(iOut) > 0.004) anyFlow = true;
        if (Math.abs(iOut) > 6.0) {
          cr.shortCircuit = true;
          hasShort = true;
          alerts.push({
            level: 'danger',
            compId: c.id,
            text: `电源短路警告！输出电流过大 (${Math.abs(iOut).toFixed(1)}A)，请立即断开开关检查导线！`,
          });
        } else {
          totalPower += cr.power;
        }
      } else if (c.type === 'switch') {
        const na = getNode(`${c.id}:a`);
        const nb = getNode(`${c.id}:b`);
        const dv = V[na] - V[nb];
        cr.voltage = dv;
        cr.current = p.closed ? dv / R_SWITCH_ON : 0;
        if (Math.abs(cr.current) > 0.004) anyFlow = true;
      } else if (c.type === 'resistor') {
        const na = getNode(`${c.id}:a`);
        const nb = getNode(`${c.id}:b`);
        const R = Math.max(0.1, Number(p.resistance ?? 10));
        const dv = V[na] - V[nb];
        const i = dv / R;
        cr.voltage = dv;
        cr.current = i;
        cr.power = Math.abs(dv * i);
        cr.effectiveResistance = R;
        cr.heatLevel = Math.min(1, cr.power / 2.2);
        if (Math.abs(i) > 0.004) anyFlow = true;
      } else if (c.type === 'bulb') {
        const na = getNode(`${c.id}:a`);
        const nb = getNode(`${c.id}:b`);
        const dv = V[na] - V[nb];
        const R = p.burned ? null : bulbDynR.has(c.id) ? bulbDynR.get(c.id) : Math.max(0.5, Number(p.resistance ?? 10));
        const i = R ? dv / R : 0;
        const power = Math.abs(dv * i);
        const uRated = Number(p.ratedVoltage ?? 2.5);
        const pRated = (uRated * uRated) / Math.max(0.5, Number(p.resistance ?? 10));
        cr.voltage = dv;
        cr.current = i;
        cr.power = power;
        cr.effectiveResistance = R;
        if (!p.burned) {
          if (Math.abs(dv) > uRated * 1.85 && Math.abs(i) > 0.15) {
            cr.shouldBurn = true;
            cr.brightness = 1.6;
            hasWarning = true;
            alerts.push({
              level: 'danger',
              compId: c.id,
              text: `小灯泡两端电压 (${Math.abs(dv).toFixed(2)}V) 远超额定电压 (${uRated}V)，灯丝已烧断！`,
            });
          } else if (power > 0.015) {
            cr.brightness = Math.min(1.45, Math.pow(power / Math.max(0.05, pRated), 0.55));
            anyFlow = true;
          }
        }
      } else if (c.type === 'rheostat') {
        const nA = getNode(`${c.id}:A`);
        const nB = getNode(`${c.id}:B`);
        const nC = getNode(`${c.id}:C`);
        const nD = getNode(`${c.id}:D`);
        const nW = getNode(`${c.id}:__W`);
        const maxR = Math.max(1, Number(p.maxResistance ?? 20));
        const alpha = Math.min(1, Math.max(0, Number(p.slider ?? 0.5)));
        const rAW = Math.max(0.01, alpha * maxR);
        const rWB = Math.max(0.01, (1 - alpha) * maxR);
        const iAW = (V[nA] - V[nW]) / rAW;
        const iWB = (V[nW] - V[nB]) / rWB;
        const iC = (V[nC] - V[nW]) / 2e-4;
        const iD = (V[nD] - V[nW]) / 2e-4;

        const leftActive = Math.abs(iAW) > 0.004;
        const rightActive = Math.abs(iWB) > 0.004;
        if (leftActive && rightActive) cr.activeCoil = 'full';
        else if (leftActive) cr.activeCoil = 'left';
        else if (rightActive) cr.activeCoil = 'right';
        else cr.activeCoil = 'none';

        const pAW = iAW * iAW * rAW;
        const pWB = iWB * iWB * rWB;
        cr.power = pAW + pWB;
        const iMain = Math.max(Math.abs(iAW), Math.abs(iWB), Math.abs(iC), Math.abs(iD));
        cr.current = Math.abs(iAW) >= Math.abs(iWB) ? iAW : iWB;
        if (leftActive && !rightActive) {
          cr.effectiveResistance = alpha * maxR;
          cr.voltage = V[nA] - V[nW];
        } else if (rightActive && !leftActive) {
          cr.effectiveResistance = (1 - alpha) * maxR;
          cr.voltage = V[nW] - V[nB];
        } else if (leftActive && rightActive) {
          cr.effectiveResistance = maxR;
          cr.voltage = V[nA] - V[nB];
          hasWarning = true;
          alerts.push({
            level: 'warning',
            compId: c.id,
            text: `滑动变阻器接了「两下」接线柱 (A和B)，等效为 ${maxR}Ω 定值电阻，移动滑片阻值不变！`,
          });
        } else if (Math.abs(iC) > 0.004 || Math.abs(iD) > 0.004) {
          cr.effectiveResistance = 0;
          cr.voltage = V[nC] - V[nD];
          cr.current = iC;
          hasWarning = true;
          alerts.push({
            level: 'warning',
            compId: c.id,
            text: '滑动变阻器接了「两上」接线柱 (C和D)，接入阻值为 0Ω（相当于导线），移动滑片无效！',
          });
        } else {
          cr.effectiveResistance = alpha * maxR;
        }
        if (iMain > 0.004) anyFlow = true;
      } else if (c.type === 'ammeter') {
        const nPos = getNode(`${c.id}:pos`);
        const nNeg = getNode(`${c.id}:neg`);
        const dv = V[nPos] - V[nNeg];
        const i = dv / R_AMMETER;
        const range = Number(p.range ?? 0.6);
        cr.voltage = dv;
        cr.current = i;
        if (Math.abs(i) > 0.002) anyFlow = true;
        if (i < -0.005) {
          cr.reversed = true;
          hasWarning = true;
          alerts.push({
            level: 'warning',
            compId: c.id,
            text: '电流表指针反偏！请检查「+」进「-」出接线柱方向。',
          });
        } else if (i > range * 1.02) {
          cr.overload = true;
          hasWarning = true;
          alerts.push({
            level: 'danger',
            compId: c.id,
            text: `电流表超量程 (${i.toFixed(2)}A > ${range}A)！请换用 0–3A 大量程或增大电阻。`,
          });
        }
      } else if (c.type === 'voltmeter') {
        const nPos = getNode(`${c.id}:pos`);
        const nNeg = getNode(`${c.id}:neg`);
        const dv = V[nPos] - V[nNeg];
        const i = dv / R_VOLTMETER;
        const range = Number(p.range ?? 3);
        cr.voltage = dv;
        cr.current = i;
        if (dv < -0.02) {
          cr.reversed = true;
          hasWarning = true;
          alerts.push({
            level: 'warning',
            compId: c.id,
            text: '电压表指针反偏！请将「+」接电源正极一侧，「-」接负极一侧。',
          });
        } else if (dv > range * 1.02) {
          cr.overload = true;
          hasWarning = true;
          alerts.push({
            level: 'danger',
            compId: c.id,
            text: `电压表超量程 (${dv.toFixed(2)}V > ${range}V)！请切换至 0–15V 大量程。`,
          });
        }
      } else if (c.type === 'led') {
        const nPos = getNode(`${c.id}:pos`);
        const nNeg = getNode(`${c.id}:neg`);
        const dv = V[nPos] - V[nNeg];
        const vf = Number(p.forwardVoltage ?? 1.8);
        const rOn = Math.max(5, Number(p.seriesResistance ?? 20));
        if (ledConducting.get(c.id)) {
          const i = Math.max(0, (dv - vf) / rOn);
          cr.voltage = dv;
          cr.current = i;
          cr.power = dv * i;
          cr.brightness = Math.min(1.3, i / 0.03);
          if (i > 0.002) anyFlow = true;
        } else {
          cr.voltage = dv;
          cr.current = 0;
          cr.brightness = 0;
        }
      } else if (c.type === 'motor') {
        const na = getNode(`${c.id}:a`);
        const nb = getNode(`${c.id}:b`);
        const R = Math.max(1, Number(p.resistance ?? 8));
        const dv = V[na] - V[nb];
        const i = dv / R;
        cr.voltage = dv;
        cr.current = i;
        cr.power = Math.abs(dv * i);
        cr.effectiveResistance = R;
        cr.rpm = Math.abs(i) > 0.03 ? Math.max(-12, Math.min(12, i * 10)) : 0;
        if (Math.abs(i) > 0.004) anyFlow = true;
      } else if (c.type === 'fuse') {
        const na = getNode(`${c.id}:a`);
        const nb = getNode(`${c.id}:b`);
        const dv = V[na] - V[nb];
        const i = p.blown ? 0 : dv / R_FUSE_ON;
        const maxI = Number(p.maxCurrent ?? 1.5);
        cr.voltage = dv;
        cr.current = i;
        if (!p.blown && Math.abs(i) > maxI * 1.05) {
          cr.shouldBlow = true;
          hasWarning = true;
          alerts.push({
            level: 'danger',
            compId: c.id,
            text: `电流 (${Math.abs(i).toFixed(2)}A) 超过保险丝额定值 (${maxI}A)，保险丝已熔断保护电路！`,
          });
        } else if (Math.abs(i) > 0.004) {
          anyFlow = true;
        }
      }

      result.compResults[c.id] = cr;
    }

    for (const vw of validWires) {
      const dv = V[vw.na] - V[vw.nb];
      const i = dv / R_WIRE;
      result.wireResults[vw.wire.id] = {
        current: Math.abs(i) > 0.003 ? i : 0,
        shorted: Math.abs(i) > 6.0,
      };
    }

    result.totalPower = totalPower;
    result.anyFlow = anyFlow;
    result.alerts = alerts;

    if (hasShort) {
      result.status = 'short';
      result.statusText = alerts[0]?.text || '⚠️ 电源短路警告！请断开开关检查导线';
    } else if (hasWarning) {
      result.status = 'warning';
      result.statusText = alerts[0]?.text || '⚠️ 电路存在异常，请查看元件提示';
    } else if (anyFlow) {
      result.status = 'normal';
      result.statusText = `电路通路 · 正常工作 (总功率 ${totalPower.toFixed(2)} W)`;
    } else if (!result.hasActiveSource) {
      result.status = 'open';
      result.statusText = '尚未接入电源 · 请拖入干电池或学生电源';
    } else {
      result.status = 'open';
      result.statusText = '电路断路 · 点击开关闸刀闭合，或检查导线是否接通';
    }

    return result;
  };
})(window);
