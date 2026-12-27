/* ============================================================
   初中电学虚拟实验室 · 主交互引擎与动画控制器
   功能：拖放器材、磁吸连线/自由导线、画布平移缩放、直拖变阻器滑片、
         点击开关、属性调节、WebAudio音效、实验数据采集与 I-U 绘图
   ============================================================ */
(function (global) {
  'use strict';

  const CL = (global.CircuitLab = global.CircuitLab || {});

  // ------------------------------------------------------------
  // 1. 轻量程序化音效引擎 (Web Audio API，无外部资源依赖)
  // ------------------------------------------------------------
  const SoundFX = {
    enabled: true,
    ctx: null,
    ensure() {
      if (!this.enabled) return null;
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        this.ctx = new AC();
      }
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return this.ctx;
    },
    click(high = false) {
      const ctx = this.ensure();
      if (!ctx) return;
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'triangle';
      o.frequency.setValueAtTime(high ? 720 : 420, ctx.currentTime);
      o.frequency.exponentialRampToValueAtTime(high ? 280 : 140, ctx.currentTime + 0.055);
      g.gain.setValueAtTime(0.11, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.06);
      o.connect(g).connect(ctx.destination);
      o.start();
      o.stop(ctx.currentTime + 0.065);
    },
    snap() {
      const ctx = this.ensure();
      if (!ctx) return;
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(540, ctx.currentTime);
      o.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.07);
      g.gain.setValueAtTime(0.08, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.08);
      o.connect(g).connect(ctx.destination);
      o.start();
      o.stop(ctx.currentTime + 0.085);
    },
    pop() {
      const ctx = this.ensure();
      if (!ctx) return;
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(190, ctx.currentTime);
      o.frequency.exponentialRampToValueAtTime(55, ctx.currentTime + 0.18);
      g.gain.setValueAtTime(0.14, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.2);
      o.connect(g).connect(ctx.destination);
      o.start();
      o.stop(ctx.currentTime + 0.21);
    },
  };

  // ------------------------------------------------------------
  // 2. 应用全局状态
  // ------------------------------------------------------------
  const state = {
    activeTab: 'workbench', // 'workbench' | 'templates'
    viewMode: 'realistic', // 'realistic' | 'schematic'
    flowMode: 'conventional', // 'conventional' | 'electron' | 'off'
    theme: 'dark',
    wireColor: '#EF4444',

    components: [],
    wires: [],
    simRes: null,
    activeTemplateId: null,
    records: [], // [{ u, i, r, p }]

    selectedCompId: null,
    selectedWireId: null,
    inspectorExpanded: false, // 手机端默认收起完整参数页，防止挡住画布拖拽；点“参数”才展开
    wiringStart: null, // { compId, portId }
    hoveredPort: null, // { compId, portId }
    tempWireEnd: null, // { x, y }

    // 视图平移缩放
    panX: 0,
    panY: 0,
    zoom: 1,

    // 历史撤销栈
    history: [],

    // 动画状态
    animState: {
      motorAngles: {},
    },
    timeSec: 0,
  };

  let idCounter = 1;
  function nextId(prefix) {
    return `${prefix}_${Date.now().toString(36).slice(-4)}_${idCounter++}`;
  }

  function snapGrid(v) {
    return Math.round(v / 10) * 10;
  }

  // DOM 缓存
  const dom = {
    svg: document.getElementById('circuitSvg'),
    globalSvgDefs: document.getElementById('globalSvgDefs'),
    viewportGroup: document.getElementById('viewportGroup'),
    wiresLayer: document.getElementById('wiresLayer'),
    tempWireLayer: document.getElementById('tempWireLayer'),
    componentsLayer: document.getElementById('componentsLayer'),
    selectionLayer: document.getElementById('selectionLayer'),
    canvasWrapper: document.getElementById('canvasWrapper'),
    toolboxList: document.getElementById('toolboxList'),
    wireSwatches: document.getElementById('wireSwatches'),
    emptyGuide: document.getElementById('emptyGuide'),
    statusPill: document.getElementById('statusPill'),
    statusText: document.getElementById('statusText'),
    mobileStatusPill: document.getElementById('mobileStatusPill'),
    mobileStatusText: document.getElementById('mobileStatusText'),
    modeBadge: document.getElementById('modeBadge'),
    zoomReadout: document.getElementById('zoomReadout'),
    inspectorCard: document.getElementById('inspectorCard'),
    quickBar: document.getElementById('quickBar'),
    inspTitle: document.getElementById('inspTitle'),
    inspSub: document.getElementById('inspSub'),
    inspectorBody: document.getElementById('inspectorBody'),
    labDrawer: document.getElementById('labDrawer'),
    guideContent: document.getElementById('guideContent'),
    liveReadU: document.getElementById('liveReadU'),
    liveReadI: document.getElementById('liveReadI'),
    liveReadP: document.getElementById('liveReadP'),
    dataTableBody: document.getElementById('dataTableBody'),
    iuChartSvg: document.getElementById('iuChartSvg'),
    templatesGrid: document.getElementById('templatesGrid'),
    chapterFilters: document.getElementById('chapterFilters'),
    dragGhost: document.getElementById('dragGhost'),
    toastStack: document.getElementById('toastStack'),
    btnResetTemplate: document.getElementById('btnResetTemplate'),
    btnDataDrawer: document.getElementById('btnDataDrawer'),
    flowDot: document.getElementById('flowDot'),
    flowLabel: document.getElementById('flowLabel'),
  };

  function showToast(msg, type = 'info') {
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.textContent = msg;
    dom.toastStack.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transform = 'translateY(-6px)';
      el.style.transition = 'all 0.2s ease';
      setTimeout(() => el.remove(), 220);
    }, 2200);
  }

  // ------------------------------------------------------------
  // 3. 历史撤销与坐标转换
  // ------------------------------------------------------------
  function pushHistory() {
    const snap = JSON.stringify({
      components: state.components,
      wires: state.wires,
    });
    if (state.history.length > 0 && state.history[state.history.length - 1] === snap) return;
    state.history.push(snap);
    if (state.history.length > 40) state.history.shift();
  }

  function undo() {
    if (state.history.length === 0) {
      showToast('没有可撤销的操作');
      return;
    }
    const prev = JSON.parse(state.history.pop());
    state.components = prev.components;
    state.wires = prev.wires;
    state.selectedCompId = null;
    state.selectedWireId = null;
    state.wiringStart = null;
    recomputeAndRender();
    SoundFX.click(false);
  }

  function clientToWorld(clientX, clientY) {
    const rect = dom.svg.getBoundingClientRect();
    return {
      x: (clientX - rect.left - state.panX) / state.zoom,
      y: (clientY - rect.top - state.panY) / state.zoom,
    };
  }

  function getWireEndpointPos(wire, end) {
    const ref = wire[end];
    if (ref) {
      const comp = state.components.find((c) => c.id === ref.compId);
      if (comp) return CL.getPortWorldPos(comp, ref.portId);
    }
    return end === 'from' ? wire.fromPos || { x: 0, y: 0 } : wire.toPos || { x: 80, y: 0 };
  }

  // 查找鼠标附近可磁吸的接线柱
  function findNearestPort(worldPos, excludeRef, snapRadius = 26) {
    let best = null;
    let bestDist = snapRadius / Math.max(0.5, state.zoom);
    for (const c of state.components) {
      const def = CL.COMPONENT_DEFS[c.type];
      if (!def) continue;
      for (const p of def.ports) {
        if (excludeRef && excludeRef.compId === c.id && excludeRef.portId === p.id) continue;
        const pos = CL.getPortWorldPos(c, p.id);
        const d = Math.hypot(pos.x - worldPos.x, pos.y - worldPos.y);
        if (d < bestDist) {
          bestDist = d;
          best = { compId: c.id, portId: p.id, x: pos.x, y: pos.y };
        }
      }
    }
    return best;
  }

  // 自动居中缩放适配屏幕
  function fitToView() {
    const rect = dom.canvasWrapper.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    if (state.components.length === 0) {
      state.zoom = 1;
      state.panX = 0;
      state.panY = 0;
      updateViewportTransform();
      return;
    }

    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const c of state.components) {
      const def = CL.COMPONENT_DEFS[c.type] || { width: 100, height: 80 };
      const hw = def.width / 2 + 24;
      const hh = def.height / 2 + 28;
      minX = Math.min(minX, c.x - hw);
      maxX = Math.max(maxX, c.x + hw);
      minY = Math.min(minY, c.y - hh);
      maxY = Math.max(maxY, c.y + hh);
    }

    const bw = Math.max(200, maxX - minX);
    const bh = Math.max(160, maxY - minY);
    const drawerOpenDesktop = !dom.labDrawer.classList.contains('hidden') && rect.width > 960 && rect.height > 540;
    const isCompact = rect.width < 700 || rect.height < 520;
    const leftReserve = drawerOpenDesktop ? 336 : isCompact ? 16 : 48;
    const rightReserve = isCompact ? 16 : 48;
    const availW = Math.max(200, rect.width - leftReserve - rightReserve);
    const topReserve = isCompact ? 42 : 56;
    const bottomReserve = isCompact ? 46 : 58;
    const availH = Math.max(140, rect.height - topReserve - bottomReserve);
    const scale = Math.min(1.18, Math.max(0.36, Math.min(availW / bw, availH / bh)));

    state.zoom = Number(scale.toFixed(2));
    state.panX = leftReserve + availW / 2 - ((minX + maxX) / 2) * state.zoom;
    state.panY = topReserve + availH / 2 - ((minY + maxY) / 2) * state.zoom;
    updateViewportTransform();
  }

  function updateViewportTransform() {
    dom.viewportGroup.setAttribute(
      'transform',
      `translate(${state.panX.toFixed(1)}, ${state.panY.toFixed(1)}) scale(${state.zoom.toFixed(3)})`
    );
    const minor = Math.max(8, 20 * state.zoom);
    const major = minor * 5;
    dom.canvasWrapper.style.backgroundSize = `${minor.toFixed(1)}px ${minor.toFixed(1)}px, ${major.toFixed(1)}px ${major.toFixed(1)}px, ${major.toFixed(1)}px ${major.toFixed(1)}px`;
    dom.canvasWrapper.style.backgroundPosition = `${state.panX.toFixed(1)}px ${state.panY.toFixed(1)}px`;
    dom.zoomReadout.textContent = `${Math.round(state.zoom * 100)}%`;
  }

  // ------------------------------------------------------------
  // 4. 物理求解 + 熔断/烧毁保护触发 + 渲染同步
  // ------------------------------------------------------------
  function solveAndHandleProtection() {
    let sim = CL.solveCircuit(state.components, state.wires);

    // 检测保险丝熔断或灯泡过压烧断，立即改变物理状态并重算一次！
    let stateMutated = false;
    for (const c of state.components) {
      const cr = sim.compResults[c.id];
      if (!cr) continue;
      if (c.type === 'fuse' && cr.shouldBlow && !c.props.blown) {
        c.props.blown = true;
        stateMutated = true;
        SoundFX.pop();
        showToast(`⚡ 电流过大！保险丝已自动熔断保护电路`, 'danger');
      } else if (c.type === 'bulb' && cr.shouldBurn && !c.props.burned) {
        c.props.burned = true;
        stateMutated = true;
        SoundFX.pop();
        showToast(`💥 电压远超额定值，小灯泡灯丝已烧断！`, 'danger');
      }
    }

    if (stateMutated) {
      sim = CL.solveCircuit(state.components, state.wires);
    }

    state.simRes = sim;
  }

  function recomputeAndRender(opts = {}) {
    solveAndHandleProtection();
    renderScene();
    updateStatusUI();
    if (opts.keepInspectorDom) {
      updateInspectorLiveValues();
    } else {
      renderInspector();
    }
    updateLiveMeters();
    if (dom.emptyGuide) dom.emptyGuide.classList.add('hidden');
  }

  function updateInspectorLiveValues() {
    if (!state.selectedCompId) return;
    const comp = state.components.find((c) => c.id === state.selectedCompId);
    if (!comp) return;
    const res = (state.simRes && state.simRes.compResults[comp.id]) || {
      voltage: 0,
      current: 0,
      power: 0,
      effectiveResistance: null,
    };
    const p = comp.props || {};
    const setTxt = (id, txt) => {
      const el = document.getElementById(id);
      if (el) el.textContent = txt;
    };
    setTxt('telU', `${Math.abs(res.voltage) < 0.004 ? '0.00' : res.voltage.toFixed(2)} V`);
    setTxt('telI', `${Math.abs(res.current) < 0.004 ? '0.00' : res.current.toFixed(2)} A`);
    setTxt('telP', `${res.power.toFixed(2)} W`);
    setTxt('telR', res.effectiveResistance !== null ? `${res.effectiveResistance.toFixed(1)} Ω` : '--');
    if (comp.type === 'battery' || comp.type === 'power') {
      setTxt('inspValV', `${Number(p.voltage).toFixed(1)} V`);
    } else if (comp.type === 'resistor' || comp.type === 'bulb') {
      setTxt('inspValR', `${p.resistance} Ω`);
    } else if (comp.type === 'rheostat') {
      const eff = res.effectiveResistance !== null ? res.effectiveResistance : p.slider * p.maxResistance;
      setTxt('inspValSlider', `${eff.toFixed(1)} Ω`);
    }
  }

  function renderScene() {
    const opts = {
      selectedCompId: state.selectedCompId,
      selectedWireId: state.selectedWireId,
      wiringStart: state.wiringStart,
      hoveredPort: state.hoveredPort,
      viewMode: state.viewMode,
      flowMode: state.flowMode,
      timeSec: state.timeSec,
      animState: state.animState,
    };

    // 渲染导线层
    let wiresHtml = '';
    for (const w of state.wires) {
      const p1 = getWireEndpointPos(w, 'from');
      const p2 = getWireEndpointPos(w, 'to');
      const wRes = state.simRes && state.simRes.wireResults ? state.simRes.wireResults[w.id] : null;
      wiresHtml += CL.renderWire(w, p1, p2, wRes, opts);
    }
    dom.wiresLayer.innerHTML = wiresHtml;

    // 渲染正在拖拽连线的预览线
    if (state.wiringStart && state.tempWireEnd) {
      const startComp = state.components.find((c) => c.id === state.wiringStart.compId);
      if (startComp) {
        const p1 = CL.getPortWorldPos(startComp, state.wiringStart.portId);
        const p2 = state.hoveredPort ? { x: state.hoveredPort.x, y: state.hoveredPort.y } : state.tempWireEnd;
        const d = CL.computeWirePath(p1, p2);
        dom.tempWireLayer.innerHTML = `
          <path d="${d}" fill="none" stroke="${state.wireColor}" stroke-width="4.5" stroke-linecap="round" stroke-dasharray="9 6" opacity="0.9"/>
          <circle cx="${p2.x.toFixed(1)}" cy="${p2.y.toFixed(1)}" r="6" fill="#38BDF8" opacity="0.85"/>
        `;
      }
    } else {
      dom.tempWireLayer.innerHTML = '';
    }

    // 渲染元件层
    let compsHtml = '';
    for (const c of state.components) {
      compsHtml += CL.renderComponent(c, state.simRes, opts);
    }
    dom.componentsLayer.innerHTML = compsHtml;
    renderSelectionOverlay();
  }

  // 独立选中框渲染：点击/选中元件时无需重建 #componentsLayer，避免触摸节点脱离 DOM 导致双指失灵
  function renderSelectionOverlay() {
    if (!dom.selectionLayer) return;
    if (!state.selectedCompId) {
      dom.selectionLayer.innerHTML = '';
      return;
    }
    const comp = state.components.find((c) => c.id === state.selectedCompId);
    dom.selectionLayer.innerHTML = CL.renderSelectionBox(comp);
  }

  function updateStatusUI() {
    const sim = state.simRes;
    if (!sim) return;
    dom.statusPill.className = `status-pill status-${sim.status}`;
    dom.statusText.textContent = sim.statusText;
    if (dom.mobileStatusPill) {
      dom.mobileStatusPill.className = `mobile-status-pill status-${sim.status}`;
      dom.mobileStatusText.textContent = sim.statusText;
    }
  }

  // ------------------------------------------------------------
  // 5. 实时电流粒子 & 电机扇叶旋转动画循环 (60fps)
  // ------------------------------------------------------------
  let lastFrameTs = 0;
  function animLoop(ts) {
    if (!lastFrameTs) lastFrameTs = ts;
    const dt = Math.min(0.05, (ts - lastFrameTs) / 1000);
    lastFrameTs = ts;
    state.timeSec += dt;

    if (state.activeTab === 'workbench' && state.simRes && state.simRes.anyFlow) {
      // 零 DOM 重建动画：直接更新现有电流粒子的 stroke-dashoffset，绝不销毁导线 DOM 节点！
      if (state.flowMode !== 'off') {
        const flowPaths = dom.wiresLayer.querySelectorAll('.wire-flow-path');
        for (let i = 0; i < flowPaths.length; i++) {
          const el = flowPaths[i];
          const speed = parseFloat(el.dataset.speed) || 40;
          const dir = parseFloat(el.dataset.dir) || 1;
          const phase = (state.timeSec * speed * dir) % 28;
          el.setAttribute('stroke-dashoffset', (-phase).toFixed(1));
        }
      }

      // 更新直流电动机扇叶角度
      for (const c of state.components) {
        if (c.type === 'motor') {
          const cr = state.simRes.compResults[c.id];
          if (cr && Math.abs(cr.rpm) > 0.05) {
            const prev = state.animState.motorAngles[c.id] || 0;
            const next = (prev + cr.rpm * 140 * dt) % 360;
            state.animState.motorAngles[c.id] = next;
            const rotor = dom.componentsLayer.querySelector(`.motor-rotor[data-comp-id="${c.id}"]`);
            if (rotor) rotor.setAttribute('transform', `translate(0,-4) rotate(${next.toFixed(1)})`);
          }
        }
      }
    }

    requestAnimationFrame(animLoop);
  }

  // ------------------------------------------------------------
  // 6. 器材栏渲染 & 拖放/点击添加
  // ------------------------------------------------------------
  const TOOLBOX_SECTIONS = [
    {
      label: '连接导线',
      items: [
        { type: 'wire', name: '自由导线', sub: '拖到画布或直接点接线柱连线', isWire: true },
        { type: 'junction', name: '接线柱' },
      ],
    },
    {
      label: '电源与控制',
      items: [
        { type: 'battery', name: '干电池' },
        { type: 'power', name: '学生电源' },
        { type: 'switch', name: '单刀开关' },
        { type: 'rheostat', name: '滑动变阻器' },
        { type: 'fuse', name: '保险丝' },
      ],
    },
    {
      label: '用电器与负载',
      items: [
        { type: 'bulb', name: '小灯泡' },
        { type: 'resistor', name: '定值电阻' },
        { type: 'led', name: '发光二极管' },
        { type: 'motor', name: '直流电动机' },
      ],
    },
    {
      label: '测量仪表',
      items: [
        { type: 'ammeter', name: '电流表 A' },
        { type: 'voltmeter', name: '电压表 V' },
      ],
    },
  ];

  function buildToolbox() {
    let html = '';
    for (const sec of TOOLBOX_SECTIONS) {
      html += `<div class="tool-cat-label">${sec.label}</div>`;
      for (const item of sec.items) {
        html += `
          <div class="tool-item ${item.isWire ? 'is-wire' : ''}" data-tool-type="${item.type}" title="拖动到画布或点击直接添加">
            <div class="tool-item-icon">${CL.getToolboxIcon(item.type)}</div>
            ${
              item.isWire
                ? `<div><div class="tool-item-name" style="text-align:left">${item.name}</div><div class="tool-item-sub">${item.sub}</div></div>`
                : `<div class="tool-item-name">${item.name}</div>`
            }
          </div>
        `;
      }
    }
    dom.toolboxList.innerHTML = html;

    // 跟踪工具栏滚动时间：滚动及惯性滑行刚停的 240ms 内彻底屏蔽点击，防止“滑着停住”误添器材！
    let lastToolboxScrollTs = 0;
    let suppressToolboxClickUntil = 0;
    dom.toolboxList.addEventListener(
      'scroll',
      () => {
        lastToolboxScrollTs = performance.now();
      },
      { passive: true }
    );

    // 绑定零误触器材栏交互：
    // - 手机触屏：直接滑动 = 100% 原生顺畅滚动；轻点(原生 click) = 添加到画布中央；按住 220ms = 拖放到任意位置
    // - 电脑鼠标：拖拽即放 + 单击添加
    dom.toolboxList.querySelectorAll('.tool-item').forEach((el) => {
      const type = el.dataset.toolType;
      const name = el.querySelector('.tool-item-name').textContent;

      // 原生 click：手机端只要手指滑动过，浏览器会自动取消 click，几乎零误触！
      el.addEventListener('click', () => {
        const now = performance.now();
        if (now < suppressToolboxClickUntil || now - lastToolboxScrollTs < 260) return;
        const rect = dom.canvasWrapper.getBoundingClientRect();
        const center = clientToWorld(
          rect.left + rect.width / 2 + (Math.random() - 0.5) * 60,
          rect.top + rect.height / 2 + (Math.random() - 0.5) * 50
        );
        addItemToCanvas(type, center.x, center.y);
      });

      // 电脑端鼠标：自由拖放到画布任意位置
      el.addEventListener('pointerdown', (e) => {
        if (e.pointerType !== 'mouse' || e.button !== 0) return;
        const startX = e.clientX;
        const startY = e.clientY;
        let dragging = false;

        const onMove = (me) => {
          if (!dragging && Math.hypot(me.clientX - startX, me.clientY - startY) > 7) {
            dragging = true;
            dom.dragGhost.innerHTML = `${CL.getToolboxIcon(type)}<span>${name}</span>`;
            dom.dragGhost.classList.remove('hidden');
          }
          if (dragging) {
            dom.dragGhost.style.left = `${me.clientX}px`;
            dom.dragGhost.style.top = `${me.clientY}px`;
          }
        };

        const onUp = (ue) => {
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
          dom.dragGhost.classList.add('hidden');
          if (dragging) {
            suppressToolboxClickUntil = performance.now() + 300;
            const rect = dom.canvasWrapper.getBoundingClientRect();
            const insideCanvas =
              ue.clientX >= rect.left &&
              ue.clientX <= rect.right &&
              ue.clientY >= rect.top &&
              ue.clientY <= rect.bottom;
            if (insideCanvas) {
              const pos = clientToWorld(ue.clientX, ue.clientY);
              addItemToCanvas(type, pos.x, pos.y);
            }
          }
        };

        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
      });

      // 手机触屏：仅当“原地按住 220ms 不滑动”才进入拖放模式，其余所有滑动 100% 交给原生流畅滚动！
      el.addEventListener(
        'touchstart',
        (e) => {
          if (e.touches.length !== 1) return;
          const t0 = e.touches[0];
          const startX = t0.clientX;
          const startY = t0.clientY;
          const origSL = dom.toolboxList.scrollLeft;
          const origST = dom.toolboxList.scrollTop;
          let dragging = false;
          let moved = false;

          const holdTimer = setTimeout(() => {
            if (moved) return;
            if (
              Math.abs(dom.toolboxList.scrollLeft - origSL) > 2 ||
              Math.abs(dom.toolboxList.scrollTop - origST) > 2
            ) {
              return;
            }
            dragging = true;
            dom.dragGhost.innerHTML = `${CL.getToolboxIcon(type)}<span>${name}</span>`;
            dom.dragGhost.style.left = `${startX}px`;
            dom.dragGhost.style.top = `${startY - 26}px`;
            dom.dragGhost.classList.remove('hidden');
            SoundFX.click(true);
          }, 220);

          const onTouchMove = (me) => {
            const t = me.touches[0];
            if (!t) return;
            if (!dragging) {
              if (Math.hypot(t.clientX - startX, t.clientY - startY) > 7) {
                moved = true;
                suppressToolboxClickUntil = performance.now() + 300;
                clearTimeout(holdTimer);
              }
              return;
            }
            me.preventDefault();
            dom.dragGhost.style.left = `${t.clientX}px`;
            dom.dragGhost.style.top = `${t.clientY - 26}px`;
          };

          const cleanup = () => {
            clearTimeout(holdTimer);
            window.removeEventListener('touchmove', onTouchMove, { passive: false });
            window.removeEventListener('touchend', onTouchEnd);
            window.removeEventListener('touchcancel', onTouchCancel);
            dom.dragGhost.classList.add('hidden');
          };

          const onTouchEnd = (ue) => {
            const wasDragging = dragging;
            cleanup();
            if (wasDragging) {
              suppressToolboxClickUntil = performance.now() + 350;
              const t = ue.changedTouches[0];
              if (t) {
                const rect = dom.canvasWrapper.getBoundingClientRect();
                if (
                  t.clientX >= rect.left &&
                  t.clientX <= rect.right &&
                  t.clientY >= rect.top &&
                  t.clientY <= rect.bottom
                ) {
                  const pos = clientToWorld(t.clientX, t.clientY);
                  addItemToCanvas(type, pos.x, pos.y);
                }
              }
            }
          };

          const onTouchCancel = () => {
            cleanup();
          };

          window.addEventListener('touchmove', onTouchMove, { passive: false });
          window.addEventListener('touchend', onTouchEnd, { passive: true });
          window.addEventListener('touchcancel', onTouchCancel, { passive: true });
        },
        { passive: true }
      );
    });
  }

  function addItemToCanvas(type, x, y) {
    pushHistory();
    if (type === 'wire') {
      const w = {
        id: nextId('w'),
        from: null,
        to: null,
        fromPos: { x: snapGrid(x - 60), y: snapGrid(y) },
        toPos: { x: snapGrid(x + 60), y: snapGrid(y) },
        color: state.wireColor,
      };
      state.wires.push(w);
      state.selectedWireId = w.id;
      state.selectedCompId = null;
      state.inspectorExpanded = false;
      SoundFX.snap();
      showToast('已添加自由导线：拖动两端蓝色插头吸到接线柱上即可！');
      recomputeAndRender();
      return;
    }

    const def = CL.COMPONENT_DEFS[type];
    if (!def) return;
    const comp = {
      id: nextId(type.slice(0, 2)),
      type,
      x: snapGrid(x),
      y: snapGrid(y),
      rotation: 0,
      flipped: false,
      props: JSON.parse(JSON.stringify(def.defaultProps || {})),
    };
    state.components.push(comp);
    state.selectedCompId = comp.id;
    state.selectedWireId = null;
    state.inspectorExpanded = false;
    SoundFX.snap();
    recomputeAndRender();
  }

  // ------------------------------------------------------------
  // 7. 画布核心交互：拖拽元件、磁吸连线、点击开关、直拖滑片、
  //    全局捕获阶段原生级双指捏合缩放 (绝不因点开关/关面板/退全屏而失效)
  // ------------------------------------------------------------
  let pointerOp = null;
  let capturedPointerId = null;
  let touchPinch = null; // { id0, id1, startDist, startZoom, worldMidX, worldMidY }
  let suppressSingleUntil = 0; // 双指松开后的短暂防误触窗口

  function safeReleaseCapture() {
    if (capturedPointerId !== null) {
      try {
        if (dom.svg.hasPointerCapture && dom.svg.hasPointerCapture(capturedPointerId)) {
          dom.svg.releasePointerCapture(capturedPointerId);
        }
      } catch (_) {}
      capturedPointerId = null;
    }
  }

  function safeSetCapture(pointerId) {
    safeReleaseCapture();
    try {
      dom.svg.setPointerCapture(pointerId);
      capturedPointerId = pointerId;
    } catch (_) {}
  }

  function resetAllGestureState() {
    safeReleaseCapture();
    pointerOp = null;
    touchPinch = null;
    suppressSingleUntil = 0;
    dom.svg.classList.remove('panning');
    dom.canvasWrapper.classList.remove('is-dragging-comp');
  }

  function zoomAroundPoint(screenRelX, screenRelY, targetZoom) {
    const newZoom = Math.min(3.0, Math.max(0.3, targetZoom));
    const worldX = (screenRelX - state.panX) / state.zoom;
    const worldY = (screenRelY - state.panY) / state.zoom;
    state.zoom = newZoom;
    state.panX = screenRelX - worldX * newZoom;
    state.panY = screenRelY - worldY * newZoom;
    updateViewportTransform();
  }

  function zoomAroundCenter(factor) {
    const rect = dom.svg.getBoundingClientRect();
    zoomAroundPoint(rect.width / 2, rect.height / 2, state.zoom * factor);
  }

  function cancelActiveSingleOp() {
    safeReleaseCapture();
    if (pointerOp && pointerOp.type === 'comp' && pointerOp.moved && pointerOp.historySaved) {
      pointerOp.comp.x = pointerOp.origX;
      pointerOp.comp.y = pointerOp.origY;
      renderScene();
    }
    pointerOp = null;
    if (state.wiringStart) {
      state.wiringStart = null;
      state.tempWireEnd = null;
      state.hoveredPort = null;
      dom.svg.classList.remove('wiring');
      dom.tempWireLayer.innerHTML = '';
    }
    dom.svg.classList.remove('panning');
    dom.canvasWrapper.classList.remove('is-dragging-comp');
  }

  function isTouchOnCanvasArea(target) {
    if (!target || state.activeTab !== 'workbench') return false;
    const el = target.nodeType === 1 ? target : target.parentElement;
    if (!el || !el.closest) return false;
    // 排除正在打开的内部可滚动面板，其余画布区全部允许双指捏合
    if (el.closest('.inspector-card:not(.hidden)') || el.closest('.lab-drawer:not(.hidden)')) {
      return false;
    }
    return Boolean(el.closest('.canvas-wrapper'));
  }

  function startTouchPinch(t0, t1) {
    cancelActiveSingleOp();
    const rect = dom.svg.getBoundingClientRect();
    const midRelX = (t0.clientX + t1.clientX) / 2 - rect.left;
    const midRelY = (t0.clientY + t1.clientY) / 2 - rect.top;
    const dist = Math.max(12, Math.hypot(t0.clientX - t1.clientX, t0.clientY - t1.clientY));
    touchPinch = {
      id0: t0.identifier,
      id1: t1.identifier,
      startDist: dist,
      startZoom: state.zoom,
      worldMidX: (midRelX - state.panX) / state.zoom,
      worldMidY: (midRelY - state.panY) / state.zoom,
    };
  }

  // 在 document 捕获阶段监听全局双指捏合：手指无论落在开关、元件、导线还是划到边缘都绝不丢事件！
  document.addEventListener(
    'touchstart',
    (e) => {
      if (state.activeTab !== 'workbench') return;
      if (e.touches.length >= 2) {
        const t0 = e.touches[0];
        const t1 = e.touches[1];
        if (touchPinch || isTouchOnCanvasArea(t0.target) || isTouchOnCanvasArea(t1.target)) {
          e.preventDefault();
          startTouchPinch(t0, t1);
        }
      }
    },
    { passive: false, capture: true }
  );

  document.addEventListener(
    'touchmove',
    (e) => {
      if (state.activeTab !== 'workbench') return;
      if (e.touches.length >= 2) {
        const t0 = e.touches[0];
        const t1 = e.touches[1];
        if (!touchPinch) {
          if (isTouchOnCanvasArea(t0.target) || isTouchOnCanvasArea(t1.target)) {
            e.preventDefault();
            startTouchPinch(t0, t1);
          }
          return;
        }
        e.preventDefault();
        // 如果触点 ID 发生变化（例如第三指介入/换指），平滑重设锚点防止跳变
        if (touchPinch.id0 !== t0.identifier || touchPinch.id1 !== t1.identifier) {
          startTouchPinch(t0, t1);
          return;
        }
        const rect = dom.svg.getBoundingClientRect();
        const curMidRelX = (t0.clientX + t1.clientX) / 2 - rect.left;
        const curMidRelY = (t0.clientY + t1.clientY) / 2 - rect.top;
        const curDist = Math.max(12, Math.hypot(t0.clientX - t1.clientX, t0.clientY - t1.clientY));
        const scale = curDist / touchPinch.startDist;
        const newZoom = Math.min(3.0, Math.max(0.3, touchPinch.startZoom * scale));
        state.zoom = newZoom;
        state.panX = curMidRelX - touchPinch.worldMidX * newZoom;
        state.panY = curMidRelY - touchPinch.worldMidY * newZoom;
        updateViewportTransform();
      } else if (touchPinch) {
        touchPinch = null;
      }
    },
    { passive: false, capture: true }
  );

  function endTouchPinch(e) {
    if (e.touches.length >= 2 && touchPinch) {
      startTouchPinch(e.touches[0], e.touches[1]);
    } else if (touchPinch) {
      touchPinch = null;
      suppressSingleUntil = performance.now() + 180;
    }
  }
  document.addEventListener('touchend', endTouchPinch, { passive: true, capture: true });
  document.addEventListener('touchcancel', endTouchPinch, { passive: true, capture: true });

  // 禁止 iOS Safari 原生手势接管画布导致整页乱缩
  ['gesturestart', 'gesturechange', 'gestureend'].forEach((evt) => {
    document.addEventListener(
      evt,
      (e) => {
        if (state.activeTab === 'workbench') e.preventDefault();
      },
      { passive: false, capture: true }
    );
  });

  dom.svg.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 && e.button !== 1) return;
    if (touchPinch || performance.now() < suppressSingleUntil) return;

    const world = clientToWorld(e.clientX, e.clientY);
    const snapR = e.pointerType === 'touch' ? 36 : 26;

    // (A) 拖动滑动变阻器滑片 P
    const rheoHandle = e.target.closest('[data-action="drag-rheostat"]');
    if (rheoHandle) {
      e.stopPropagation();
      const compId = rheoHandle.dataset.compId;
      const comp = state.components.find((c) => c.id === compId);
      if (!comp) return;
      pushHistory();
      state.selectedCompId = compId;
      state.selectedWireId = null;
      pointerOp = { type: 'rheostat', comp };
      safeSetCapture(e.pointerId);
      renderSelectionOverlay();
      renderInspector();
      return;
    }

    // (B) 拖动自由导线未连接端点插头
    const wireHandle = e.target.closest('.wire-end-handle');
    if (wireHandle) {
      e.stopPropagation();
      const wireId = wireHandle.dataset.wireId;
      const end = wireHandle.dataset.end;
      const wire = state.wires.find((w) => w.id === wireId);
      if (!wire) return;
      pushHistory();
      state.selectedWireId = wireId;
      state.selectedCompId = null;
      pointerOp = { type: 'wire-end', wire, end };
      safeSetCapture(e.pointerId);
      renderSelectionOverlay();
      return;
    }

    // (C) 点击或拖拽接线柱（端口）连线
    const portEl = e.target.closest('.port-group');
    if (portEl) {
      e.stopPropagation();
      const compId = portEl.dataset.compId;
      const portId = portEl.dataset.portId;

      // 如果正在“点选连线”模式，点第二个端口立刻完成连线
      if (state.wiringStart) {
        if (state.wiringStart.compId === compId && state.wiringStart.portId === portId) {
          state.wiringStart = null;
          state.tempWireEnd = null;
          dom.svg.classList.remove('wiring');
          dom.tempWireLayer.innerHTML = '';
          return;
        }
        createWireBetween(state.wiringStart, { compId, portId });
        state.wiringStart = null;
        state.tempWireEnd = null;
        state.hoveredPort = null;
        dom.svg.classList.remove('wiring');
        return;
      }

      // 开始新连线（不重建元件 DOM，保持当前触点存活！）
      state.wiringStart = { compId, portId };
      state.tempWireEnd = world;
      state.selectedCompId = null;
      state.selectedWireId = null;
      dom.svg.classList.add('wiring');
      pointerOp = {
        type: 'wiring',
        startX: e.clientX,
        startY: e.clientY,
        dragged: false,
      };
      safeSetCapture(e.pointerId);
      SoundFX.click(true);
      renderSelectionOverlay();
      renderInspector();
      return;
    }

    // 取消正在等待的连线
    if (state.wiringStart) {
      state.wiringStart = null;
      state.tempWireEnd = null;
      state.hoveredPort = null;
      dom.svg.classList.remove('wiring');
      dom.tempWireLayer.innerHTML = '';
    }

    // (D) 点击或拖拽元件本体（不自动弹出大参数页挡住拖拽，手机端只显示底部轻巧胶囊）
    const compEl = e.target.closest('.circuit-comp');
    if (compEl) {
      e.stopPropagation();
      const compId = compEl.dataset.compId;
      const comp = state.components.find((c) => c.id === compId);
      if (!comp) return;

      const isSwitchClick = comp.type === 'switch' || Boolean(e.target.closest('[data-action="toggle-switch"]'));
      const changedSelection = state.selectedCompId !== compId;
      state.selectedCompId = compId;
      state.selectedWireId = null;
      if (changedSelection) state.inspectorExpanded = false;
      pointerOp = {
        type: 'comp',
        comp,
        startClientX: e.clientX,
        startClientY: e.clientY,
        origX: comp.x,
        origY: comp.y,
        moved: false,
        isSwitchClick,
        tapThreshold: e.pointerType === 'touch' ? 12 : 6,
        snapR,
        historySaved: false,
      };
      safeSetCapture(e.pointerId);
      renderSelectionOverlay();
      renderInspector();
      return;
    }

    // (E) 点击选中导线
    const wireEl = e.target.closest('.circuit-wire');
    if (wireEl) {
      e.stopPropagation();
      state.selectedWireId = wireEl.dataset.wireId;
      state.selectedCompId = null;
      state.inspectorExpanded = false;
      SoundFX.click(false);
      renderSelectionOverlay();
      renderInspector();
      return;
    }

    // (F) 拖拽空白画布平移（不重建元件 DOM！）
    state.selectedCompId = null;
    state.selectedWireId = null;
    state.inspectorExpanded = false;
    pointerOp = {
      type: 'pan',
      startClientX: e.clientX,
      startClientY: e.clientY,
      origPanX: state.panX,
      origPanY: state.panY,
    };
    dom.svg.classList.add('panning');
    safeSetCapture(e.pointerId);
    renderSelectionOverlay();
    renderInspector();
  });

  dom.svg.addEventListener('pointermove', (e) => {
    if (touchPinch || performance.now() < suppressSingleUntil) return;

    const world = clientToWorld(e.clientX, e.clientY);
    const snapR = e.pointerType === 'touch' ? 36 : 28;

    // 点选连线等待状态，实时跟随光标预览
    if (state.wiringStart && !pointerOp) {
      state.tempWireEnd = world;
      state.hoveredPort = findNearestPort(world, state.wiringStart, snapR);
      renderScene();
      return;
    }

    if (!pointerOp) return;

    if (pointerOp.type === 'pan') {
      state.panX = pointerOp.origPanX + (e.clientX - pointerOp.startClientX);
      state.panY = pointerOp.origPanY + (e.clientY - pointerOp.startClientY);
      updateViewportTransform();
      return;
    }

    if (pointerOp.type === 'comp') {
      const dxScreen = e.clientX - pointerOp.startClientX;
      const dyScreen = e.clientY - pointerOp.startClientY;
      const thresh = pointerOp.tapThreshold || 6;
      if (!pointerOp.moved && Math.hypot(dxScreen, dyScreen) > thresh) {
        pointerOp.moved = true;
        dom.canvasWrapper.classList.add('is-dragging-comp');
        // 开始拖拽元件时自动收起参数面板，让出 100% 屏幕自由拖放！
        if (state.inspectorExpanded) {
          state.inspectorExpanded = false;
          dom.inspectorCard.classList.add('hidden');
        }
        if (!pointerOp.historySaved) {
          pushHistory();
          pointerOp.historySaved = true;
        }
      }
      if (pointerOp.moved) {
        pointerOp.comp.x = snapGrid(pointerOp.origX + dxScreen / state.zoom);
        pointerOp.comp.y = snapGrid(pointerOp.origY + dyScreen / state.zoom);
        renderScene();
      }
      return;
    }

    if (pointerOp.type === 'rheostat') {
      const comp = pointerOp.comp;
      const dx = world.x - comp.x;
      const dy = world.y - comp.y;
      const rad = (-(comp.rotation || 0) * Math.PI) / 180;
      let localX = dx * Math.cos(rad) - dy * Math.sin(rad);
      if (comp.flipped) localX = -localX;
      const ratio = Math.min(1, Math.max(0, (localX + 56) / 112));
      comp.props.slider = Math.round(ratio * 40) / 40;
      recomputeAndRender({ keepInspectorDom: true });
      return;
    }

    if (pointerOp.type === 'wiring') {
      if (Math.hypot(e.clientX - pointerOp.startClientX, e.clientY - pointerOp.startClientY) > 10) {
        pointerOp.dragged = true;
      }
      state.tempWireEnd = world;
      state.hoveredPort = findNearestPort(world, state.wiringStart, snapR);
      renderScene();
      return;
    }

    if (pointerOp.type === 'wire-end') {
      const w = pointerOp.wire;
      const otherEnd = pointerOp.end === 'from' ? 'to' : 'from';
      const near = findNearestPort(world, w[otherEnd], snapR);
      state.hoveredPort = near;
      if (pointerOp.end === 'from') {
        w.fromPos = near ? { x: near.x, y: near.y } : world;
      } else {
        w.toPos = near ? { x: near.x, y: near.y } : world;
      }
      renderScene();
    }
  });

  function onPointerFinish(e) {
    safeReleaseCapture();
    if (touchPinch) {
      pointerOp = null;
      return;
    }
    if (!pointerOp) return;
    const op = pointerOp;
    pointerOp = null;
    dom.svg.classList.remove('panning');
    dom.canvasWrapper.classList.remove('is-dragging-comp');
    const snapR = e.pointerType === 'touch' ? 38 : 28;

    if (op.type === 'comp') {
      if (!op.moved && op.isSwitchClick && op.comp.type === 'switch') {
        pushHistory();
        op.comp.props.closed = !op.comp.props.closed;
        SoundFX.click(op.comp.props.closed);
        recomputeAndRender();
      }
      return;
    }

    if (op.type === 'wiring') {
      const world = clientToWorld(e.clientX, e.clientY);
      const target = findNearestPort(world, state.wiringStart, snapR);
      if (target) {
        createWireBetween(state.wiringStart, { compId: target.compId, portId: target.portId });
        state.wiringStart = null;
        state.tempWireEnd = null;
        state.hoveredPort = null;
        dom.svg.classList.remove('wiring');
      } else if (op.dragged) {
        state.wiringStart = null;
        state.tempWireEnd = null;
        state.hoveredPort = null;
        dom.svg.classList.remove('wiring');
        renderScene();
      }
      return;
    }

    if (op.type === 'wire-end') {
      const world = clientToWorld(e.clientX, e.clientY);
      const otherEnd = op.end === 'from' ? 'to' : 'from';
      const near = findNearestPort(world, op.wire[otherEnd], snapR);
      if (near) {
        op.wire[op.end] = { compId: near.compId, portId: near.portId };
        SoundFX.snap();
      }
      state.hoveredPort = null;
      recomputeAndRender();
    }
  }
  dom.svg.addEventListener('pointerup', onPointerFinish);
  dom.svg.addEventListener('pointercancel', onPointerFinish);

  // 滚轮与笔记本触控板双指捏合缩放（平滑连续比例，严格锁定光标为中心）
  dom.svg.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      const rect = dom.svg.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      // 笔记本触控板双指捏合会带 ctrlKey，或平滑滚轮均使用连续指数缩放
      const sensitivity = e.ctrlKey ? 0.01 : 0.0018;
      const clampedDelta = Math.max(-180, Math.min(180, e.deltaY));
      const factor = Math.exp(-clampedDelta * sensitivity);
      zoomAroundPoint(mx, my, state.zoom * factor);
    },
    { passive: false }
  );

  function createWireBetween(fromRef, toRef) {
    // 避免完全重复的两根线
    const dup = state.wires.some(
      (w) =>
        w.from &&
        w.to &&
        ((w.from.compId === fromRef.compId &&
          w.from.portId === fromRef.portId &&
          w.to.compId === toRef.compId &&
          w.to.portId === toRef.portId) ||
          (w.from.compId === toRef.compId &&
            w.from.portId === toRef.portId &&
            w.to.compId === fromRef.compId &&
            w.to.portId === fromRef.portId))
    );
    if (dup) {
      showToast('这两个接线柱之间已经连好导线啦');
      return;
    }
    pushHistory();
    state.wires.push({
      id: nextId('w'),
      from: { compId: fromRef.compId, portId: fromRef.portId },
      to: { compId: toRef.compId, portId: toRef.portId },
      color: state.wireColor,
    });
    SoundFX.snap();
    recomputeAndRender();
  }

  // 智能原地翻转极性（同时交换对应端口上的导线绑定，避免导线乱交叉！）
  function flipComponentPolarity(comp) {
    pushHistory();
    comp.flipped = !comp.flipped;
    const def = CL.COMPONENT_DEFS[comp.type];
    if (def && def.ports.length === 2) {
      const p0 = def.ports[0].id;
      const p1 = def.ports[1].id;
      for (const w of state.wires) {
        if (w.from && w.from.compId === comp.id) {
          w.from.portId = w.from.portId === p0 ? p1 : p0;
        }
        if (w.to && w.to.compId === comp.id) {
          w.to.portId = w.to.portId === p0 ? p1 : p0;
        }
      }
    }
    SoundFX.click(true);
    recomputeAndRender();
  }

  function deleteSelected() {
    if (state.selectedCompId) {
      pushHistory();
      const cid = state.selectedCompId;
      state.components = state.components.filter((c) => c.id !== cid);
      state.wires = state.wires.filter(
        (w) => (!w.from || w.from.compId !== cid) && (!w.to || w.to.compId !== cid)
      );
      state.selectedCompId = null;
      SoundFX.click(false);
      recomputeAndRender();
    } else if (state.selectedWireId) {
      pushHistory();
      const wid = state.selectedWireId;
      state.wires = state.wires.filter((w) => w.id !== wid);
      state.selectedWireId = null;
      SoundFX.click(false);
      recomputeAndRender();
    }
  }

  // ------------------------------------------------------------
  // 8. 右侧浮动属性检视器 + 手机端零遮挡快捷胶囊条
  // ------------------------------------------------------------
  function isCompactViewport() {
    return window.innerWidth <= 760 || window.innerHeight <= 540;
  }

  function renderQuickBar() {
    if (!dom.quickBar) return;
    if (!isCompactViewport() || (!state.selectedCompId && !state.selectedWireId) || state.inspectorExpanded) {
      dom.quickBar.classList.add('hidden');
      return;
    }

    dom.quickBar.classList.remove('hidden');

    if (state.selectedWireId) {
      dom.quickBar.innerHTML = `
        <span class="qb-name">导线</span>
        <button class="qb-btn primary" id="qbOpenParam">⚙ 改色</button>
        <button class="qb-btn danger" id="qbDelete">删除</button>
      `;
      document.getElementById('qbOpenParam').addEventListener('click', () => {
        state.inspectorExpanded = true;
        renderInspector();
      });
      document.getElementById('qbDelete').addEventListener('click', deleteSelected);
      return;
    }

    const comp = state.components.find((c) => c.id === state.selectedCompId);
    if (!comp) {
      dom.quickBar.classList.add('hidden');
      return;
    }
    const def = CL.COMPONENT_DEFS[comp.type];
    const quickAction =
      comp.type === 'switch'
        ? `<button class="qb-btn primary" id="qbSwitch">${comp.props.closed ? '断开' : '闭合'}</button>`
        : `<button class="qb-btn primary" id="qbOpenParam">⚙ 参数</button>`;

    dom.quickBar.innerHTML = `
      <span class="qb-name">${def.name}</span>
      ${quickAction}
      <button class="qb-btn" id="qbRotate" title="旋转 90°">↻</button>
      <button class="qb-btn" id="qbFlip" title="翻转极性">⇄</button>
      <button class="qb-btn danger" id="qbDelete">删</button>
    `;

    const qbSw = document.getElementById('qbSwitch');
    if (qbSw) {
      qbSw.addEventListener('click', () => {
        pushHistory();
        comp.props.closed = !comp.props.closed;
        SoundFX.click(comp.props.closed);
        recomputeAndRender();
      });
    }
    const qbParam = document.getElementById('qbOpenParam');
    if (qbParam) {
      qbParam.addEventListener('click', () => {
        state.inspectorExpanded = true;
        renderInspector();
      });
    }
    document.getElementById('qbRotate').addEventListener('click', () => {
      pushHistory();
      comp.rotation = ((comp.rotation || 0) + 90) % 360;
      SoundFX.click(true);
      renderScene();
    });
    document.getElementById('qbFlip').addEventListener('click', () => flipComponentPolarity(comp));
    document.getElementById('qbDelete').addEventListener('click', deleteSelected);
  }

  function renderInspector() {
    renderQuickBar();
    if (!state.selectedCompId && !state.selectedWireId) {
      dom.inspectorCard.classList.add('hidden');
      return;
    }

    // 手机竖屏与横屏默认不自动弹大参数页，避免挡住拖拽；点底部“⚙ 参数”后再展开
    if (isCompactViewport() && !state.inspectorExpanded) {
      dom.inspectorCard.classList.add('hidden');
      return;
    }

    dom.inspectorCard.classList.remove('hidden');

    // 选中导线
    if (state.selectedWireId) {
      const wire = state.wires.find((w) => w.id === state.selectedWireId);
      if (!wire) {
        dom.inspectorCard.classList.add('hidden');
        return;
      }
      const wRes = (state.simRes && state.simRes.wireResults[wire.id]) || { current: 0 };
      dom.inspTitle.textContent = '绝缘导线';
      dom.inspSub.textContent = wire.from && wire.to ? '已连接至电路' : '拖动两端蓝色插头吸到接线柱';
      const colors = ['#EF4444', '#3B82F6', '#F59E0B', '#22C55E', '#A78BFA', '#64748B'];
      dom.inspectorBody.innerHTML = `
        <div class="telemetry-grid">
          <div class="tel-cell" style="grid-column:1/-1">
            <span class="tel-k">通过电流 I</span>
            <span class="tel-v c-cyan">${Math.abs(wRes.current).toFixed(3)} A</span>
          </div>
        </div>
        <div class="insp-group">
          <div class="insp-label-row"><span>导线绝缘皮颜色</span></div>
          <div class="wire-swatches">
            ${colors
              .map(
                (col) =>
                  `<button class="swatch ${wire.color === col ? 'active' : ''}" data-set-wire-color="${col}" style="--c:${col}"></button>`
              )
              .join('')}
          </div>
        </div>
        <div class="insp-actions">
          <button class="btn-danger-sm" id="inspDeleteBtn">删除该导线</button>
        </div>
      `;
      dom.inspectorBody.querySelectorAll('[data-set-wire-color]').forEach((btn) => {
        btn.addEventListener('click', () => {
          wire.color = btn.dataset.setWireColor;
          renderScene();
          renderInspector();
        });
      });
      document.getElementById('inspDeleteBtn').addEventListener('click', deleteSelected);
      return;
    }

    // 选中元件
    const comp = state.components.find((c) => c.id === state.selectedCompId);
    if (!comp) {
      dom.inspectorCard.classList.add('hidden');
      return;
    }
    const def = CL.COMPONENT_DEFS[comp.type];
    const res = (state.simRes && state.simRes.compResults[comp.id]) || {
      voltage: 0,
      current: 0,
      power: 0,
      effectiveResistance: null,
    };
    const p = comp.props || {};

    dom.inspTitle.textContent = def.name;
    dom.inspSub.textContent = def.desc;

    let controlsHtml = '';

    if (comp.type === 'battery' || comp.type === 'power') {
      const presets = comp.type === 'battery' ? [1.5, 3, 4.5, 6] : [1.5, 3, 4.5, 6, 9, 12];
      controlsHtml = `
        <div class="insp-group">
          <div class="insp-label-row"><span>输出电压 U</span><span class="insp-val" id="inspValV">${Number(p.voltage).toFixed(1)} V</span></div>
          <input type="range" class="range-slider" id="inspVoltage" min="0.5" max="12" step="0.5" value="${p.voltage}"/>
          <div class="preset-row">
            ${presets
              .map(
                (v) =>
                  `<button class="preset-chip ${Math.abs(p.voltage - v) < 0.01 ? 'active' : ''}" data-preset-v="${v}">${v}V</button>`
              )
              .join('')}
          </div>
        </div>
      `;
    } else if (comp.type === 'resistor') {
      const presets = [5, 10, 15, 20, 30, 50];
      controlsHtml = `
        <div class="insp-group">
          <div class="insp-label-row"><span>定值电阻 R</span><span class="insp-val" id="inspValR">${p.resistance} Ω</span></div>
          <input type="range" class="range-slider" id="inspResistance" min="1" max="100" step="1" value="${p.resistance}"/>
          <div class="preset-row">
            ${presets
              .map(
                (r) =>
                  `<button class="preset-chip ${p.resistance === r ? 'active' : ''}" data-preset-r="${r}">${r}Ω</button>`
              )
              .join('')}
          </div>
        </div>
      `;
    } else if (comp.type === 'bulb') {
      controlsHtml = `
        ${
          p.burned
            ? `<button class="btn-primary-sm full" id="inspRepairBulb">🔧 更换一只新灯泡</button>`
            : ''
        }
        <div class="insp-group">
          <div class="insp-label-row"><span>灯丝电阻 R</span><span class="insp-val" id="inspValR">${p.resistance} Ω</span></div>
          <input type="range" class="range-slider" id="inspResistance" min="5" max="30" step="1" value="${p.resistance}"/>
        </div>
        <div class="insp-group">
          <div class="insp-label-row"><span>额定电压 U额</span><span class="insp-val">${p.ratedVoltage} V</span></div>
          <div class="preset-row">
            ${[2.5, 3.8, 6.0]
              .map(
                (u) =>
                  `<button class="preset-chip ${Math.abs(p.ratedVoltage - u) < 0.05 ? 'active' : ''}" data-preset-rated="${u}">${u}V</button>`
              )
              .join('')}
          </div>
        </div>
      `;
    } else if (comp.type === 'rheostat') {
      const eff = res.effectiveResistance !== null ? res.effectiveResistance : p.slider * p.maxResistance;
      controlsHtml = `
        <div class="insp-group">
          <div class="insp-label-row"><span>滑片 P 位置 (当前接入)</span><span class="insp-val" id="inspValSlider">${eff.toFixed(1)} Ω</span></div>
          <input type="range" class="range-slider" id="inspSlider" min="0" max="1" step="0.025" value="${p.slider}"/>
        </div>
        <div class="insp-group">
          <div class="insp-label-row"><span>最大阻值 Rmax</span><span class="insp-val">${p.maxResistance} Ω</span></div>
          <div class="preset-row">
            ${[10, 20, 25, 50]
              .map(
                (r) =>
                  `<button class="preset-chip ${p.maxResistance === r ? 'active' : ''}" data-preset-maxr="${r}">${r}Ω</button>`
              )
              .join('')}
          </div>
        </div>
      `;
    } else if (comp.type === 'switch') {
      controlsHtml = `
        <button class="btn-primary-sm full" id="inspToggleSwitch">${p.closed ? '断开开关 (当前已闭合)' : '闭合开关 (当前已断开)'}</button>
      `;
    } else if (comp.type === 'ammeter') {
      controlsHtml = `
        <div class="insp-group">
          <div class="insp-label-row"><span>选择电流量程</span><span class="insp-val">0–${p.range} A</span></div>
          <div class="preset-row">
            <button class="preset-chip ${p.range === 0.6 ? 'active' : ''}" data-preset-range="0.6">0–0.6 A (小量程)</button>
            <button class="preset-chip ${p.range === 3 ? 'active' : ''}" data-preset-range="3">0–3 A (大量程)</button>
          </div>
        </div>
      `;
    } else if (comp.type === 'voltmeter') {
      controlsHtml = `
        <div class="insp-group">
          <div class="insp-label-row"><span>选择电压量程</span><span class="insp-val">0–${p.range} V</span></div>
          <div class="preset-row">
            <button class="preset-chip ${p.range === 3 ? 'active' : ''}" data-preset-range="3">0–3 V (小量程)</button>
            <button class="preset-chip ${p.range === 15 ? 'active' : ''}" data-preset-range="15">0–15 V (大量程)</button>
          </div>
        </div>
      `;
    } else if (comp.type === 'fuse') {
      controlsHtml = `
        ${
          p.blown
            ? `<button class="btn-primary-sm full" id="inspRepairFuse">🔧 更换新保险丝</button>`
            : ''
        }
        <div class="insp-group">
          <div class="insp-label-row"><span>额定熔断电流</span><span class="insp-val">${p.maxCurrent} A</span></div>
          <div class="preset-row">
            ${[1.0, 1.5, 2.5, 5.0]
              .map(
                (i) =>
                  `<button class="preset-chip ${Math.abs(p.maxCurrent - i) < 0.05 ? 'active' : ''}" data-preset-fuse="${i}">${i}A</button>`
              )
              .join('')}
          </div>
        </div>
      `;
    }

    const telemetryHtml =
      comp.type !== 'junction'
        ? `
      <div class="telemetry-grid">
        <div class="tel-cell">
          <span class="tel-k">两端电压 U</span>
          <span class="tel-v c-purple" id="telU">${Math.abs(res.voltage) < 0.004 ? '0.00' : res.voltage.toFixed(2)} V</span>
        </div>
        <div class="tel-cell">
          <span class="tel-k">通过电流 I</span>
          <span class="tel-v c-cyan" id="telI">${Math.abs(res.current) < 0.004 ? '0.00' : res.current.toFixed(2)} A</span>
        </div>
        <div class="tel-cell">
          <span class="tel-k">实际功率 P</span>
          <span class="tel-v c-amber" id="telP">${res.power.toFixed(2)} W</span>
        </div>
        <div class="tel-cell">
          <span class="tel-k">有效阻值 R</span>
          <span class="tel-v c-green" id="telR">${
            res.effectiveResistance !== null ? `${res.effectiveResistance.toFixed(1)} Ω` : '--'
          }</span>
        </div>
      </div>`
        : '';

    dom.inspectorBody.innerHTML = `
      ${telemetryHtml}
      ${controlsHtml}
      <div class="insp-actions">
        <button class="btn-ghost-sm" id="inspRotateBtn">↻ 旋转 90°</button>
        <button class="btn-ghost-sm" id="inspFlipBtn">⇄ 翻转极性</button>
        <button class="btn-danger-sm" id="inspDeleteBtn">删除该元件</button>
      </div>
    `;

    // 绑定控件事件
    const vSlider = document.getElementById('inspVoltage');
    if (vSlider) {
      vSlider.addEventListener('input', () => {
        comp.props.voltage = parseFloat(vSlider.value);
        recomputeAndRender({ keepInspectorDom: true });
      });
      vSlider.addEventListener('change', () => renderInspector());
    }
    const rSlider = document.getElementById('inspResistance');
    if (rSlider) {
      rSlider.addEventListener('input', () => {
        comp.props.resistance = parseFloat(rSlider.value);
        recomputeAndRender({ keepInspectorDom: true });
      });
      rSlider.addEventListener('change', () => renderInspector());
    }
    const sSlider = document.getElementById('inspSlider');
    if (sSlider) {
      sSlider.addEventListener('input', () => {
        comp.props.slider = parseFloat(sSlider.value);
        recomputeAndRender({ keepInspectorDom: true });
      });
      sSlider.addEventListener('change', () => renderInspector());
    }
    dom.inspectorBody.querySelectorAll('[data-preset-v]').forEach((b) =>
      b.addEventListener('click', () => {
        pushHistory();
        comp.props.voltage = parseFloat(b.dataset.presetV);
        recomputeAndRender();
      })
    );
    dom.inspectorBody.querySelectorAll('[data-preset-r]').forEach((b) =>
      b.addEventListener('click', () => {
        pushHistory();
        comp.props.resistance = parseFloat(b.dataset.presetR);
        recomputeAndRender();
      })
    );
    dom.inspectorBody.querySelectorAll('[data-preset-rated]').forEach((b) =>
      b.addEventListener('click', () => {
        pushHistory();
        comp.props.ratedVoltage = parseFloat(b.dataset.presetRated);
        recomputeAndRender();
      })
    );
    dom.inspectorBody.querySelectorAll('[data-preset-maxr]').forEach((b) =>
      b.addEventListener('click', () => {
        pushHistory();
        comp.props.maxResistance = parseFloat(b.dataset.presetMaxr);
        recomputeAndRender();
      })
    );
    dom.inspectorBody.querySelectorAll('[data-preset-range]').forEach((b) =>
      b.addEventListener('click', () => {
        pushHistory();
        comp.props.range = parseFloat(b.dataset.presetRange);
        recomputeAndRender();
      })
    );
    dom.inspectorBody.querySelectorAll('[data-preset-fuse]').forEach((b) =>
      b.addEventListener('click', () => {
        pushHistory();
        comp.props.maxCurrent = parseFloat(b.dataset.presetFuse);
        recomputeAndRender();
      })
    );
    const swBtn = document.getElementById('inspToggleSwitch');
    if (swBtn) {
      swBtn.addEventListener('click', () => {
        pushHistory();
        comp.props.closed = !comp.props.closed;
        SoundFX.click(comp.props.closed);
        recomputeAndRender();
      });
    }
    const repairBulb = document.getElementById('inspRepairBulb');
    if (repairBulb) {
      repairBulb.addEventListener('click', () => {
        pushHistory();
        comp.props.burned = false;
        SoundFX.snap();
        recomputeAndRender();
      });
    }
    const repairFuse = document.getElementById('inspRepairFuse');
    if (repairFuse) {
      repairFuse.addEventListener('click', () => {
        pushHistory();
        comp.props.blown = false;
        SoundFX.snap();
        recomputeAndRender();
      });
    }

    document.getElementById('inspRotateBtn').addEventListener('click', () => {
      pushHistory();
      comp.rotation = ((comp.rotation || 0) + 90) % 360;
      SoundFX.click(true);
      renderScene();
    });
    document.getElementById('inspFlipBtn').addEventListener('click', () => flipComponentPolarity(comp));
    document.getElementById('inspDeleteBtn').addEventListener('click', deleteSelected);
  }

  // ------------------------------------------------------------
  // 9. 实验记录抽屉 + 实时 I-U 坐标图绘制
  // ------------------------------------------------------------
  function getPrimaryMeterReadings() {
    if (!state.simRes) return { u: null, i: null };
    const vm = state.components.find((c) => c.type === 'voltmeter');
    const am = state.components.find((c) => c.type === 'ammeter');
    let u = vm ? Math.abs(state.simRes.compResults[vm.id]?.voltage || 0) : null;
    let i = am ? Math.abs(state.simRes.compResults[am.id]?.current || 0) : null;
    // 若画布没有电压表/电流表，则回退读取第一个负载（电阻/灯泡）的真实两端电压与电流
    if (u === null || i === null) {
      const load = state.components.find((c) => c.type === 'resistor' || c.type === 'bulb');
      if (load) {
        const lr = state.simRes.compResults[load.id];
        if (lr) {
          if (u === null) u = Math.abs(lr.voltage);
          if (i === null) i = Math.abs(lr.current);
        }
      }
    }
    return { u, i };
  }

  function updateLiveMeters() {
    const { u, i } = getPrimaryMeterReadings();
    dom.liveReadU.textContent = u !== null ? `${u.toFixed(2)} V` : '-- V';
    dom.liveReadI.textContent = i !== null ? `${i.toFixed(2)} A` : '-- A';
    dom.liveReadP.textContent = u !== null && i !== null ? `${(u * i).toFixed(2)} W` : '-- W';
  }

  function renderDataRecordsAndChart() {
    if (state.records.length === 0) {
      dom.dataTableBody.innerHTML = `<tr class="empty-row"><td colspan="5">调节滑片或电源后，点击上方按钮采集数据</td></tr>`;
    } else {
      dom.dataTableBody.innerHTML = state.records
        .map(
          (rec, idx) => `
          <tr>
            <td>${idx + 1}</td>
            <td>${rec.u.toFixed(2)}</td>
            <td>${rec.i.toFixed(2)}</td>
            <td>${rec.i > 0.005 ? (rec.u / rec.i).toFixed(1) : '--'}</td>
            <td>${(rec.u * rec.i).toFixed(2)}</td>
          </tr>`
        )
        .join('');
    }

    // 绘制 SVG I-U 坐标图
    const W = 280, H = 165;
    const padL = 38, padR = 16, padT = 14, padB = 28;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;

    const maxU = Math.max(4, ...state.records.map((r) => Math.ceil(r.u + 0.5)));
    const maxI = Math.max(0.5, ...state.records.map((r) => Math.ceil((r.i + 0.08) * 10) / 10));

    let grid = '';
    for (let k = 0; k <= 4; k++) {
      const gx = padL + (k / 4) * plotW;
      const gy = padT + (k / 4) * plotH;
      grid += `<line x1="${gx}" y1="${padT}" x2="${gx}" y2="${padT + plotH}" stroke="rgba(148,163,184,0.16)" stroke-width="1"/>`;
      grid += `<line x1="${padL}" y1="${gy}" x2="${padL + plotW}" y2="${gy}" stroke="rgba(148,163,184,0.16)" stroke-width="1"/>`;
      const uLab = ((k / 4) * maxU).toFixed(1);
      const iLab = (((4 - k) / 4) * maxI).toFixed(2);
      grid += `<text x="${gx}" y="${H - 10}" text-anchor="middle" font-size="9" fill="#94A3B8">${uLab}</text>`;
      grid += `<text x="${padL - 6}" y="${gy + 3}" text-anchor="end" font-size="9" fill="#94A3B8">${iLab}</text>`;
    }

    const sorted = [...state.records].sort((a, b) => a.u - b.u);
    const pts = sorted.map((r) => ({
      x: padL + (r.u / maxU) * plotW,
      y: padT + plotH - (r.i / maxI) * plotH,
    }));

    const linePath =
      pts.length >= 2
        ? `<polyline points="${pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')}" fill="none" stroke="#38BDF8" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>`
        : '';

    const dots = pts
      .map(
        (p) =>
          `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="4" fill="#FDE047" stroke="#0F172A" stroke-width="1.5"/>`
      )
      .join('');

    dom.iuChartSvg.innerHTML = `
      ${grid}
      <line x1="${padL}" y1="${padT}" x2="${padL}" y2="${padT + plotH}" stroke="#94A3B8" stroke-width="1.4"/>
      <line x1="${padL}" y1="${padT + plotH}" x2="${padL + plotW}" y2="${padT + plotH}" stroke="#94A3B8" stroke-width="1.4"/>
      <text x="${padL + plotW}" y="${padT + plotH - 5}" text-anchor="end" font-size="9.5" font-weight="700" fill="#A78BFA">U (V)</text>
      <text x="${padL + 6}" y="${padT + 9}" text-anchor="start" font-size="9.5" font-weight="700" fill="#38BDF8">I (A)</text>
      ${linePath}
      ${dots}
    `;
  }

  function renderGuidePane() {
    const tpl = CL.TEMPLATES.find((t) => t.id === state.activeTemplateId);
    if (!tpl) {
      dom.guideContent.innerHTML = `
        <div class="guide-chapter">自由搭建模式</div>
        <h4 class="guide-title">自主设计你的电路实验</h4>
        <ol class="guide-steps">
          <li>从左侧器材栏拖入电源、开关、灯泡、电阻、滑动变阻器或电表。</li>
          <li>拖动或依次点击两个接线柱，即可自动生成平滑导线并实时通电计算。</li>
          <li>接入电压表和电流表后，切到「数据与图像」页可一键记录多组数据并自动画 I-U 曲线！</li>
        </ol>
        <div class="guide-conclusion">
          <strong>小贴士</strong>
          想体验初中课本经典实验？点击底部「课本模板」，10 套教材实验一键直达！
        </div>
      `;
      return;
    }

    dom.guideContent.innerHTML = `
      <div class="guide-chapter">${tpl.chapter}</div>
      <h4 class="guide-title">${tpl.title}</h4>
      <ol class="guide-steps">
        ${tpl.guide.map((s) => `<li>${s}</li>`).join('')}
      </ol>
      <div class="guide-conclusion">
        <strong>教材核心结论</strong>
        ${tpl.conclusion}
      </div>
    `;
  }

  // ------------------------------------------------------------
  // 10. 课本模板库渲染（每张卡片内置实时微型电路预览 SVG！）
  // ------------------------------------------------------------
  function renderMiniTemplatePreview(tpl) {
    const sim = CL.solveCircuit(tpl.components, tpl.wires);
    // 计算包围盒
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const c of tpl.components) {
      const def = CL.COMPONENT_DEFS[c.type] || { width: 100, height: 80 };
      minX = Math.min(minX, c.x - def.width / 2 - 20);
      maxX = Math.max(maxX, c.x + def.width / 2 + 20);
      minY = Math.min(minY, c.y - def.height / 2 - 20);
      maxY = Math.max(maxY, c.y + def.height / 2 + 20);
    }
    const pad = 26;
    const vx = minX - pad;
    const vy = minY - pad;
    const vw = maxX - minX + pad * 2;
    const vh = maxY - minY + pad * 2;

    const wiresSvg = tpl.wires
      .map((w) => {
        const c1 = tpl.components.find((c) => c.id === w.from.compId);
        const c2 = tpl.components.find((c) => c.id === w.to.compId);
        if (!c1 || !c2) return '';
        const p1 = CL.getPortWorldPos(c1, w.from.portId);
        const p2 = CL.getPortWorldPos(c2, w.to.portId);
        return CL.renderWire(w, p1, p2, sim.wireResults[w.id], { flowMode: 'off' });
      })
      .join('');

    const compsSvg = tpl.components
      .map((c) => CL.renderComponent(c, sim, { viewMode: 'realistic', animState: {} }))
      .join('');

    return `<svg viewBox="${vx.toFixed(0)} ${vy.toFixed(0)} ${vw.toFixed(0)} ${vh.toFixed(0)}" preserveAspectRatio="xMidYMid meet">${wiresSvg}${compsSvg}</svg>`;
  }

  function renderTemplatesGallery(filterKey = 'all') {
    const keys = filterKey === 'all' ? [] : filterKey.split(',');
    const list = CL.TEMPLATES.filter((t) => keys.length === 0 || keys.some((k) => t.chapter.includes(k)));

    dom.templatesGrid.innerHTML = list
      .map((tpl) => {
        const partNames = [...new Set(tpl.components.map((c) => CL.COMPONENT_DEFS[c.type]?.name).filter(Boolean))].slice(0, 4);
        return `
          <article class="tpl-card" data-tpl-id="${tpl.id}" style="--tpl-accent:${tpl.accent}">
            <div class="tpl-preview">
              ${renderMiniTemplatePreview(tpl)}
              <div class="tpl-badge-row">
                <span class="tpl-chapter">${tpl.chapter}</span>
                <span class="tpl-tag">${tpl.tag}</span>
              </div>
            </div>
            <div class="tpl-body">
              <h3 class="tpl-title">${tpl.title}</h3>
              <p class="tpl-sub">${tpl.subtitle}</p>
              <div class="tpl-footer">
                <div class="tpl-parts">
                  ${partNames.map((n) => `<span class="tpl-part-chip">${n}</span>`).join('')}
                </div>
                <span class="tpl-enter">进入实验 →</span>
              </div>
            </div>
          </article>
        `;
      })
      .join('');

    dom.templatesGrid.querySelectorAll('.tpl-card').forEach((card) => {
      card.addEventListener('click', () => loadTemplate(card.dataset.tplId));
    });
  }

  function loadTemplate(tplId) {
    const tpl = CL.TEMPLATES.find((t) => t.id === tplId);
    if (!tpl) return;
    pushHistory();
    state.activeTemplateId = tpl.id;
    state.components = JSON.parse(JSON.stringify(tpl.components));
    state.wires = JSON.parse(JSON.stringify(tpl.wires));
    state.selectedCompId = null;
    state.selectedWireId = null;
    state.wiringStart = null;
    state.records = [];

    dom.modeBadge.textContent = `实验：${tpl.title}`;
    dom.btnResetTemplate.style.display = 'inline-flex';
    switchBottomTab('workbench');
    recomputeAndRender();
    renderGuidePane();
    renderDataRecordsAndChart();

    // 自动打开实验指导面板（仅在大屏桌面展开，手机竖屏与横屏保持画布开阔，点右上角“实验记录”随时展开）
    if (window.innerWidth > 960 && window.innerHeight > 560) {
      dom.labDrawer.classList.remove('hidden');
      dom.btnDataDrawer.classList.add('active');
    } else {
      dom.labDrawer.classList.add('hidden');
      dom.btnDataDrawer.classList.remove('active');
    }

    // 切到指导子页
    setDrawerTab('guide');
    setTimeout(fitToView, 30);
    SoundFX.snap();
    showToast(`已载入课本实验：${tpl.title}`, 'success');
  }

  // ------------------------------------------------------------
  // 11. 底部双选栏 & 顶部按钮事件绑定
  // ------------------------------------------------------------
  function switchBottomTab(tab) {
    resetAllGestureState();
    state.activeTab = tab;
    document.querySelectorAll('.dock-tab').forEach((b) => {
      b.classList.toggle('active', b.dataset.tab === tab);
    });
    document.getElementById('panelWorkbench').classList.toggle('active', tab === 'workbench');
    document.getElementById('panelTemplates').classList.toggle('active', tab === 'templates');
    if (tab === 'workbench') {
      setTimeout(() => {
        if (state.components.length > 0 && state.panX === 0 && state.panY === 0) fitToView();
      }, 20);
    }
  }

  function setDrawerTab(name) {
    document.querySelectorAll('.dtab').forEach((b) => b.classList.toggle('active', b.dataset.dtab === name));
    document.getElementById('paneGuide').classList.toggle('active', name === 'guide');
    document.getElementById('paneData').classList.toggle('active', name === 'data');
  }

  function bindGlobalControls() {
    // 底部 2 个选择：自己操作 / 课本模板
    document.getElementById('tabWorkbench').addEventListener('click', () => {
      SoundFX.click(true);
      switchBottomTab('workbench');
    });
    document.getElementById('tabTemplates').addEventListener('click', () => {
      SoundFX.click(true);
      switchBottomTab('templates');
    });

    // 空画布快捷按钮（如存在）
    const btnQS = document.getElementById('btnQuickStarter');
    if (btnQS) btnQS.addEventListener('click', () => loadTemplate('basic-circuit'));
    const btnJT = document.getElementById('btnJumpTemplates');
    if (btnJT) btnJT.addEventListener('click', () => switchBottomTab('templates'));

    // 实物图 / 电路图切换
    document.querySelectorAll('#viewModeSwitch .seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.viewMode = btn.dataset.view;
        document.querySelectorAll('#viewModeSwitch .seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
        SoundFX.click(true);
        renderScene();
      });
    });

    // 电流方向 / 电子流向 / 隐藏循环切换
    document.getElementById('btnFlowMode').addEventListener('click', () => {
      const order = ['conventional', 'electron', 'off'];
      const next = order[(order.indexOf(state.flowMode) + 1) % order.length];
      state.flowMode = next;
      if (next === 'conventional') {
        dom.flowDot.className = 'btn-dot flow-conv';
        dom.flowLabel.textContent = '电流方向';
        showToast('显示传统电流方向（正极 → 负极）');
      } else if (next === 'electron') {
        dom.flowDot.className = 'btn-dot flow-elec';
        dom.flowLabel.textContent = '电子流向';
        showToast('显示自由电子定向移动方向（负极 → 正极）');
      } else {
        dom.flowDot.className = 'btn-dot flow-off';
        dom.flowLabel.textContent = '隐藏流向';
      }
      renderScene();
    });

    // 实验记录与指导抽屉开关
    dom.btnDataDrawer.addEventListener('click', () => {
      const hidden = dom.labDrawer.classList.toggle('hidden');
      dom.btnDataDrawer.classList.toggle('active', !hidden);
      SoundFX.click(true);
      if (window.innerWidth > 960 && window.innerHeight > 540) setTimeout(fitToView, 60);
    });
    document.getElementById('btnCloseDrawer').addEventListener('click', () => {
      dom.labDrawer.classList.add('hidden');
      dom.btnDataDrawer.classList.remove('active');
      if (window.innerWidth > 960 && window.innerHeight > 540) setTimeout(fitToView, 60);
    });
    document.querySelectorAll('.dtab').forEach((b) => {
      b.addEventListener('click', () => setDrawerTab(b.dataset.dtab));
    });

    // 记录当前 (U, I) 数据点
    document.getElementById('btnRecordPoint').addEventListener('click', () => {
      const { u, i } = getPrimaryMeterReadings();
      if (u === null || i === null) {
        showToast('请先在电路中接入电压表、电流表或电阻/灯泡', 'danger');
        return;
      }
      if (u < 0.01 && i < 0.005) {
        showToast('当前电路未通电，请先闭合开关再采集数据');
        return;
      }
      state.records.push({ u, i });
      renderDataRecordsAndChart();
      SoundFX.snap();
      showToast(`已记录第 ${state.records.length} 组数据：U=${u.toFixed(2)}V, I=${i.toFixed(2)}A`, 'success');
    });
    document.getElementById('btnClearRecords').addEventListener('click', () => {
      state.records = [];
      renderDataRecordsAndChart();
    });

    // 全屏 / 手机横屏沉浸模式切换
    const btnFullscreen = document.getElementById('btnFullscreen');
    if (btnFullscreen) {
      btnFullscreen.addEventListener('click', async () => {
        SoundFX.click(true);
        try {
          if (!document.fullscreenElement && !document.webkitFullscreenElement) {
            const el = document.documentElement;
            if (el.requestFullscreen) await el.requestFullscreen();
            else if (el.webkitRequestFullscreen) el.webkitRequestFullscreen();
            if (screen.orientation && screen.orientation.lock) {
              try {
                await screen.orientation.lock('landscape');
              } catch (_) {}
            }
            btnFullscreen.classList.add('active');
            showToast('已进入全屏实验台！横握手机可自动切换横屏宽画布', 'success');
          } else {
            if (document.exitFullscreen) await document.exitFullscreen();
            else if (document.webkitExitFullscreen) document.webkitExitFullscreen();
            if (screen.orientation && screen.orientation.unlock) {
              try {
                screen.orientation.unlock();
              } catch (_) {}
            }
            btnFullscreen.classList.remove('active');
          }
        } catch (_) {
          showToast('直接将手机横过来即可自动进入横屏实验室！');
        }
        setTimeout(fitToView, 180);
      });
    }

    // 明暗主题切换
    document.getElementById('btnTheme').addEventListener('click', () => {
      state.theme = state.theme === 'dark' ? 'light' : 'dark';
      document.documentElement.setAttribute('data-theme', state.theme);
      SoundFX.click(true);
      renderScene();
    });

    // 音效开关
    const btnSound = document.getElementById('btnSound');
    btnSound.addEventListener('click', () => {
      SoundFX.enabled = !SoundFX.enabled;
      btnSound.classList.toggle('active', SoundFX.enabled);
      document.getElementById('soundWaves').style.opacity = SoundFX.enabled ? '1' : '0.2';
      if (SoundFX.enabled) SoundFX.click(true);
    });

    // 导线颜色选择
    dom.wireSwatches.querySelectorAll('.swatch').forEach((sw) => {
      sw.addEventListener('click', () => {
        state.wireColor = sw.dataset.color;
        dom.wireSwatches.querySelectorAll('.swatch').forEach((s) => s.classList.toggle('active', s === sw));
      });
    });

    // 底部画布控制栏（按钮缩放严格围绕画布正中心）
    document.getElementById('btnUndo').addEventListener('click', undo);
    document.getElementById('btnZoomIn').addEventListener('click', () => zoomAroundCenter(1.2));
    document.getElementById('btnZoomOut').addEventListener('click', () => zoomAroundCenter(1 / 1.2));
    document.getElementById('btnFitView').addEventListener('click', fitToView);
    dom.btnResetTemplate.addEventListener('click', () => {
      if (state.activeTemplateId) loadTemplate(state.activeTemplateId);
    });
    document.getElementById('btnClearCanvas').addEventListener('click', () => {
      if (state.components.length === 0 && state.wires.length === 0) return;
      pushHistory();
      resetAllGestureState();
      state.components = [];
      state.wires = [];
      state.activeTemplateId = null;
      state.selectedCompId = null;
      state.selectedWireId = null;
      state.inspectorExpanded = false;
      state.wiringStart = null;
      state.records = [];
      dom.modeBadge.textContent = '自由搭建模式';
      dom.btnResetTemplate.style.display = 'none';
      dom.labDrawer.classList.add('hidden');
      dom.btnDataDrawer.classList.remove('active');
      SoundFX.click(false);
      recomputeAndRender();
      renderGuidePane();
      renderDataRecordsAndChart();
      showToast('已清空实验台');
    });

    document.getElementById('btnCloseInspector').addEventListener('click', () => {
      resetAllGestureState();
      if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
      state.inspectorExpanded = false;
      if (!isCompactViewport()) {
        state.selectedCompId = null;
        state.selectedWireId = null;
      }
      renderSelectionOverlay();
      renderInspector();
    });

    // 模板章节筛选
    dom.chapterFilters.querySelectorAll('.filter-chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        dom.chapterFilters.querySelectorAll('.filter-chip').forEach((c) => c.classList.toggle('active', c === chip));
        renderTemplatesGallery(chip.dataset.filter);
      });
    });

    // 快捷键支持 (Delete 删除选中 / Ctrl+Z 撤销 / Esc 取消连线)
    window.addEventListener('keydown', (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (state.selectedCompId || state.selectedWireId) {
          e.preventDefault();
          deleteSelected();
        }
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        undo();
      } else if (e.key === 'Escape') {
        state.wiringStart = null;
        state.tempWireEnd = null;
        state.selectedCompId = null;
        state.selectedWireId = null;
        dom.svg.classList.remove('wiring');
        renderScene();
        renderInspector();
      }
    });

    const onViewportChange = () => {
      resetAllGestureState();
      const btnFs = document.getElementById('btnFullscreen');
      if (btnFs) {
        btnFs.classList.toggle('active', Boolean(document.fullscreenElement || document.webkitFullscreenElement));
      }
      if (state.activeTab === 'workbench' && state.components.length > 0) {
        setTimeout(fitToView, 100);
      }
    };
    window.addEventListener('resize', onViewportChange);
    window.addEventListener('orientationchange', onViewportChange);
    document.addEventListener('fullscreenchange', onViewportChange);
    document.addEventListener('webkitfullscreenchange', onViewportChange);
    window.addEventListener('blur', resetAllGestureState);
    document.addEventListener('visibilitychange', resetAllGestureState);
  }

  // ------------------------------------------------------------
  // 12. 初始化启动
  // ------------------------------------------------------------
  function init() {
    dom.globalSvgDefs.innerHTML = CL.getSvgDefs();
    buildToolbox();
    renderTemplatesGallery('all');
    bindGlobalControls();
    renderGuidePane();
    renderDataRecordsAndChart();

    // 默认给学生预摆一套精致的基础发光小电路（可立刻交互，也可点清空自由搭建）
    const starter = CL.TEMPLATES[0];
    state.components = JSON.parse(JSON.stringify(starter.components));
    state.wires = JSON.parse(JSON.stringify(starter.wires));
    recomputeAndRender();
    setTimeout(fitToView, 50);

    requestAnimationFrame(animLoop);
  }

  init();
})(window);
