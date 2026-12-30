(() => {
  const state = {
    dataset: null,
    geoJson: null,
    view: 'map', // map | scatter | table
    tier: 'all', // all | 一线 | 二线 | 三线
    metric: 'change10y', // change10y | drawdown | refPrice | gdp | income | demographics
    subMetric: {
      change10y: 'second', // second | new
      drawdown: 'second', // second | new
      refPrice: 'price', // price | pir
      gdp: 'total', // total | perCapita
      income: 'urban', // urban | all
      demographics: 'pop5y', // pop5y | pop10y | netStock | birthRate
    },
    selectedCity: '上海',
    compareCities: [],
    housingChartMode: 'both', // both | sec | new
    macroChartTab: 'gdp', // gdp | income | pop | birth
    scatterX: 'urbanIncome',
    scatterY: 'refPriceSecond',
    scatterSize: 'residentPop',
    sortKey: 'change10ySecond',
    sortDir: 'desc',
  };

  let mapChart = null;
  let scatterChart = null;
  let housingChart = null;
  let macroChart = null;

  const COMPARE_COLORS = ['#c83e2b', '#1e3a5f', '#d97706', '#0f766e'];
  const TIER_COLORS = {
    '一线': '#c83e2b',
    '二线': '#1e3a5f',
    '三线': '#0f766e',
  };

  const SUB_OPTIONS = {
    change10y: [
      { key: 'second', label: '二手住宅' },
      { key: 'new', label: '新建商品住宅' },
    ],
    drawdown: [
      { key: 'second', label: '二手房回撤' },
      { key: 'new', label: '新房回撤' },
    ],
    refPrice: [
      { key: 'price', label: '二手参考均价' },
      { key: 'pir', label: '房价收入比' },
    ],
    gdp: [
      { key: 'total', label: 'GDP 总量' },
      { key: 'perCapita', label: '人均 GDP' },
    ],
    income: [
      { key: 'urban', label: '城镇居民' },
      { key: 'rural', label: '农村居民' },
    ],
    demographics: [
      { key: 'pop5y', label: '近5年人口变化%' },
      { key: 'pop10y', label: '近10年人口变化%' },
      { key: 'netStock', label: '常住−户籍净流入' },
      { key: 'birthRate', label: '人口出生率 ‰' },
    ],
  };

  const SCATTER_FIELDS = [
    { key: 'change10ySecond', label: '10年二手房涨跌 (%)', unit: '%', get: (c) => c.housing.change10ySecond },
    { key: 'change10yNew', label: '10年新房涨跌 (%)', unit: '%', get: (c) => c.housing.change10yNew },
    { key: 'drawdownSecond', label: '二手房峰值回撤 (%)', unit: '%', get: (c) => c.housing.drawdownSecond },
    { key: 'yoySecond', label: '最新二手房同比 (%)', unit: '%', get: (c) => c.housing.yoySecond },
    { key: 'refPriceSecond', label: '二手房参考均价 (元/㎡)', unit: '元/㎡', get: (c) => c.housing.refPriceSecond },
    { key: 'priceToIncomeRatio', label: '房价收入比 (年)', unit: '年', get: (c) => c.housing.priceToIncomeRatio },
    { key: 'gdp', label: '城市 GDP 总量 (亿元)', unit: '亿元', get: (c) => c.macro.gdp },
    { key: 'gdpPerCapita', label: '人均 GDP (万元)', unit: '万元', get: (c) => c.macro.gdpPerCapita },
    { key: 'urbanIncome', label: '城镇人均可支配收入 (元)', unit: '元', get: (c) => c.macro.urbanIncome },
    { key: 'residentPop', label: '常住人口 (万人)', unit: '万人', get: (c) => c.macro.residentPop },
    { key: 'popChange5yPct', label: '近5年常住人口变化 (%)', unit: '%', get: (c) => c.macro.popChange5yPct },
    { key: 'popChange10yPct', label: '近10年常住人口变化 (%)', unit: '%', get: (c) => c.macro.popChange10yPct },
    { key: 'birthRate', label: '人口出生率 (‰)', unit: '‰', get: (c) => c.macro.birthRate },
  ];

  function fmtNum(v, digits = 1) {
    if (v === null || v === undefined || Number.isNaN(v)) return '--';
    return Number(v).toLocaleString('zh-CN', {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    });
  }

  function fmtInt(v) {
    if (v === null || v === undefined || Number.isNaN(v)) return '--';
    return Math.round(Number(v)).toLocaleString('zh-CN');
  }

  function fmtSigned(v, suffix = '%', digits = 1) {
    if (v === null || v === undefined || Number.isNaN(v)) return '--';
    const n = Number(v);
    return `${n > 0 ? '+' : ''}${n.toFixed(digits)}${suffix}`;
  }

  function tierClass(tier) {
    if (tier === '一线') return 't1';
    if (tier === '二线') return 't2';
    return 't3';
  }

  function getFilteredCities() {
    if (!state.dataset) return [];
    if (state.tier === 'all') return state.dataset.cities;
    return state.dataset.cities.filter((c) => c.tier === state.tier);
  }

  function getCity(name) {
    return state.dataset.cities.find((c) => c.name === name) || state.dataset.cities[0];
  }

  function getActiveMetricConfig() {
    const m = state.metric;
    const sub = state.subMetric[m];
    if (m === 'change10y') {
      const isNew = sub === 'new';
      return {
        title: isNew ? '10年新建商品住宅累计涨跌 (2016.11–2026.11)' : '10年二手住宅累计涨跌 (2016.11–2026.11)',
        unit: '%',
        diverging: true,
        min: isNew ? -10 : -25,
        max: isNew ? 45 : 25,
        colors: ['#0f766e', '#2dd4bf', '#f5f0e4', '#e88b3a', '#c83e2b'],
        get: (c) => (isNew ? c.housing.change10yNew : c.housing.change10ySecond),
        format: (v) => fmtSigned(v, '%', 1),
        provMetric: (p) => (isNew ? p.avgChange10yNew : p.avgChange10ySecond),
      };
    }
    if (m === 'drawdown') {
      const isNew = sub === 'new';
      return {
        title: isNew ? '新建商品住宅自10年高点以来回撤' : '二手住宅自10年高点以来回撤',
        unit: '%',
        diverging: false,
        min: -35,
        max: 0,
        colors: ['#0f5132', '#0f766e', '#38b2ac', '#cbd5e1', '#f6e7d8'],
        get: (c) => (isNew ? c.housing.drawdownNew : c.housing.drawdownSecond),
        format: (v) => fmtSigned(v, '%', 1),
        provMetric: (p) => (isNew ? p.avgDrawdownNew : p.avgDrawdownSecond),
      };
    }
    if (m === 'refPrice') {
      if (sub === 'pir') {
        return {
          title: '房价收入比（人均30㎡ / 城镇可支配收入）',
          unit: '年',
          diverging: false,
          min: 4,
          max: 24,
          colors: ['#2b6cb0', '#68d391', '#ecc94b', '#dd6b20', '#c83e2b'],
          get: (c) => c.housing.priceToIncomeRatio,
          format: (v) => (v == null ? '--' : `${fmtNum(v, 1)} 年`),
          provMetric: (p) => p.avgPir,
        };
      }
      return {
        title: '二手房最新参考挂牌均价',
        unit: '元/㎡',
        diverging: false,
        min: 5000,
        max: 55000,
        colors: ['#6da6d8', '#4589c8', '#e8a838', '#db5d2f', '#a61e1a'],
        get: (c) => c.housing.refPriceSecond,
        format: (v) => (v == null ? '--' : `${fmtInt(v)} 元/㎡`),
        provMetric: (p) => p.avgRefPrice,
      };
    }
    if (m === 'gdp') {
      if (sub === 'perCapita') {
        return {
          title: '城市人均 GDP（万元）',
          unit: '万元',
          diverging: false,
          min: 4,
          max: 22,
          colors: ['#7aa6d2', '#4c82b8', '#2a5d91', '#1a3f6b', '#0e2440'],
          get: (c) => c.macro.gdpPerCapita,
          format: (v) => (v == null ? '--' : `${fmtNum(v, 1)} 万元`),
          provMetric: (p) => p.gdpPerCapita,
        };
      }
      return {
        title: '城市 GDP 总量（亿元）',
        unit: '亿元',
        diverging: false,
        min: 1000,
        max: 35000,
        colors: ['#7aa6d2', '#4c82b8', '#2a5d91', '#1a3f6b', '#0e2440'],
        get: (c) => c.macro.gdp,
        format: (v) => (v == null ? '--' : `${fmtInt(v)} 亿`),
        provMetric: (p) => p.gdp,
      };
    }
    if (m === 'income') {
      const isRural = sub === 'rural';
      return {
        title: isRural ? '农村居民人均可支配收入（元/年）' : '城镇居民人均可支配收入（元/年）',
        unit: '元',
        diverging: false,
        min: isRural ? 15000 : 38000,
        max: isRural ? 52000 : 95000,
        colors: ['#d4b27a', '#d99642', '#c86c29', '#a63f1e', '#6e1d12'],
        get: (c) => (isRural ? c.macro.ruralIncome : c.macro.urbanIncome),
        format: (v) => (v == null ? '--' : `${fmtInt(v)} 元`),
        provMetric: (p) => p.urbanIncome,
      };
    }
    // demographics
    if (sub === 'birthRate') {
      return {
        title: '人口出生率（‰）',
        unit: '‰',
        diverging: false,
        min: 3,
        max: 11,
        colors: ['#1e3a5f', '#4a7c9b', '#a8c6c0', '#e8b05c', '#c83e2b'],
        get: (c) => c.macro.birthRate,
        format: (v) => (v == null ? '--' : `${fmtNum(v, 2)}‰`),
        provMetric: (p) => p.birthRate,
      };
    }
    if (sub === 'netStock') {
      return {
        title: '常住−户籍净流入存量（万人）',
        unit: '万人',
        diverging: true,
        min: -200,
        max: 450,
        colors: ['#0f766e', '#5eead4', '#f3ede0', '#f59e0b', '#c83e2b'],
        get: (c) => c.macro.netInflowStock,
        format: (v) => (v == null ? '--' : `${v > 0 ? '+' : ''}${fmtNum(v, 1)} 万`),
        provMetric: (p) => p.popChange5yPct,
      };
    }
    if (sub === 'pop10y') {
      return {
        title: '近10年常住人口变化率（%）',
        unit: '%',
        diverging: true,
        min: -15,
        max: 35,
        colors: ['#0f766e', '#4fd1c5', '#f3ede0', '#f59e0b', '#c83e2b'],
        get: (c) => c.macro.popChange10yPct,
        format: (v) => fmtSigned(v, '%', 1),
        provMetric: (p) => p.popChange10yPct,
      };
    }
    return {
      title: '近5年常住人口变化率（%）',
      unit: '%',
      diverging: true,
      min: -8,
      max: 12,
      colors: ['#0f766e', '#4fd1c5', '#f3ede0', '#f59e0b', '#c83e2b'],
      get: (c) => c.macro.popChange5yPct,
      format: (v) => fmtSigned(v, '%', 1),
      provMetric: (p) => p.popChange5yPct,
    };
  }

  function renderSubControls() {
    const container = document.getElementById('sub-controls');
    const opts = SUB_OPTIONS[state.metric] || [];
    const activeSub = state.subMetric[state.metric];
    if (!opts.length) {
      container.innerHTML = '';
      return;
    }
    container.innerHTML = `
      <div class="housing-type-toggle">
        ${opts
          .map(
            (o) =>
              `<button class="sub-btn ${o.key === activeSub ? 'active' : ''}" data-sub="${o.key}">${o.label}</button>`
          )
          .join('')}
      </div>
    `;
    container.querySelectorAll('.sub-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.subMetric[state.metric] = btn.dataset.sub;
        renderSubControls();
        renderSummaryStrip();
        renderMap();
      });
    });
  }

  function renderSummaryStrip() {
    const cfg = getActiveMetricConfig();
    const cities = getFilteredCities();
    const valid = cities
      .map((c) => ({ city: c, val: cfg.get(c) }))
      .filter((x) => x.val !== null && x.val !== undefined && !Number.isNaN(x.val))
      .sort((a, b) => b.val - a.val);

    if (!valid.length) return;

    const mid = valid[Math.floor(valid.length / 2)].val;
    const avg = valid.reduce((acc, x) => acc + x.val, 0) / valid.length;
    const top = valid[0];
    const bottom = valid[valid.length - 1];

    document.getElementById('sum-label-1').textContent = `${state.tier === 'all' ? '70 城' : state.tier}中位数`;
    const el1 = document.getElementById('sum-val-1');
    el1.textContent = cfg.format(mid);
    el1.className = `summary-value tabular ${cfg.diverging ? (mid >= 0 ? 'val-rise' : 'val-fall') : ''}`;
    document.getElementById('sum-sub-1').textContent = `算术均值 ${cfg.format(avg)} · 样本 ${valid.length} 城`;

    document.getElementById('sum-label-2').textContent = '最高城市';
    document.getElementById('sum-val-2').textContent = `${top.city.name} ${cfg.format(top.val)}`;
    document.getElementById('sum-val-2').className = 'summary-value tabular val-rise';
    document.getElementById('sum-sub-2').textContent = `${top.city.province} · ${top.city.tier}`;

    document.getElementById('sum-label-3').textContent = '最低城市';
    document.getElementById('sum-val-3').textContent = `${bottom.city.name} ${cfg.format(bottom.val)}`;
    document.getElementById('sum-val-3').className = 'summary-value tabular val-fall';
    document.getElementById('sum-sub-3').textContent = `${bottom.city.province} · ${bottom.city.tier}`;

    const label4 = document.getElementById('sum-label-4');
    const val4 = document.getElementById('sum-val-4');
    const sub4 = document.getElementById('sum-sub-4');
    if (cfg.diverging) {
      const pos = valid.filter((x) => x.val > 0).length;
      label4.textContent = '正增长 / 净流入占比';
      val4.textContent = `${pos} / ${valid.length} 城`;
      val4.className = 'summary-value tabular';
      sub4.textContent = `占比 ${((pos / valid.length) * 100).toFixed(0)}%，其余 ${valid.length - pos} 城为负`;
    } else if (state.metric === 'drawdown') {
      const deep = valid.filter((x) => x.val <= -20).length;
      label4.textContent = '回撤超 20% 城市';
      val4.textContent = `${deep} / ${valid.length} 城`;
      val4.className = 'summary-value tabular val-fall';
      sub4.textContent = `占比 ${((deep / valid.length) * 100).toFixed(0)}%`;
    } else {
      const spread = top.val / (bottom.val || 1);
      label4.textContent = '极值倍数（最高/最低）';
      val4.textContent = `${spread.toFixed(1)}×`;
      val4.className = 'summary-value tabular';
      sub4.textContent = `${top.city.name} vs ${bottom.city.name}`;
    }
  }

  function renderMap() {
    if (!mapChart || !state.dataset) return;
    const cfg = getActiveMetricConfig();
    const cities = getFilteredCities();

    // Provincial subtle shading data
    const provData = Object.entries(state.dataset.provinces).map(([pname, pval]) => ({
      name: pname,
      value: cfg.provMetric ? cfg.provMetric(pval) : null,
      raw: pval,
    }));

    // City bubble series
    const popVals = cities.map((c) => c.macro.residentPop || 300);
    const maxPop = Math.max(...popVals, 1000);

    const scatterData = cities
      .map((c) => {
        const v = cfg.get(c);
        const pop = c.macro.residentPop || 350;
        const size = 9 + Math.sqrt(pop / maxPop) * 19;
        const isSelected = c.name === state.selectedCity;
        return {
          name: c.name,
          value: [c.lon, c.lat, v],
          city: c,
          symbolSize: isSelected ? size + 5 : size,
          itemStyle: isSelected
            ? { borderColor: '#181b20', borderWidth: 2.5, shadowBlur: 12, shadowColor: 'rgba(24,27,32,0.35)' }
            : { borderColor: 'rgba(255,255,255,0.9)', borderWidth: 1.4 },
        };
      })
      .filter((d) => d.value[2] !== null && d.value[2] !== undefined);

    const showLabelsFor = new Set(['北京', '上海', '广州', '深圳', '杭州', '成都', '重庆', '武汉', '西安', '南京', '郑州', '沈阳', '哈尔滨', '乌鲁木齐', '昆明', '三亚', '厦门', '青岛', state.selectedCity]);

    const option = {
      animationDurationUpdate: 350,
      tooltip: {
        trigger: 'item',
        backgroundColor: 'rgba(255,255,255,0.97)',
        borderColor: '#d9d3c7',
        borderWidth: 1,
        textStyle: { color: '#181b20', fontSize: 12.5, fontFamily: 'inherit' },
        extraCssText: 'box-shadow: 0 8px 24px rgba(24,27,32,0.12); border-radius: 8px; padding: 10px 12px;',
        formatter: (params) => {
          if (params.seriesType === 'scatter' && params.data && params.data.city) {
            const c = params.data.city;
            const curVal = cfg.format(params.data.value[2]);
            return `
              <div style="min-width:210px">
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;border-bottom:1px solid #ece7dc;padding-bottom:5px;">
                  <strong style="font-size:14px">${c.name}</strong>
                  <span style="font-size:11px;color:#64748b">${c.province} · ${c.tier}</span>
                </div>
                <div style="margin-bottom:6px;font-size:13px;">
                  <span style="color:#64748b">当前指标：</span>
                  <strong style="color:#1e3a5f">${curVal}</strong>
                </div>
                <div style="display:grid;grid-template-columns:1fr 1fr;gap:4px 12px;font-size:11.5px;color:#475569;">
                  <div>10年二手：<b>${fmtSigned(c.housing.change10ySecond)}</b></div>
                  <div>峰值回撤：<b>${fmtSigned(c.housing.drawdownSecond)}</b></div>
                  <div>参考均价：<b>${c.housing.refPriceSecond ? fmtInt(c.housing.refPriceSecond) + '元' : '--'}</b></div>
                  <div>房价收入比：<b>${c.housing.priceToIncomeRatio ? c.housing.priceToIncomeRatio + '年' : '--'}</b></div>
                  <div>GDP：<b>${c.macro.gdp ? fmtInt(c.macro.gdp) + '亿' : '--'}</b></div>
                  <div>城镇收入：<b>${c.macro.urbanIncome ? fmtInt(c.macro.urbanIncome) + '元' : '--'}</b></div>
                  <div>常住人口：<b>${c.macro.residentPop ? fmtNum(c.macro.residentPop, 1) + '万' : '--'}</b></div>
                  <div>出生率：<b>${c.macro.birthRate != null ? fmtNum(c.macro.birthRate, 2) + '‰' : '--'}</b></div>
                </div>
              </div>
            `;
          }
          if (params.seriesType === 'map' && params.data && params.data.raw) {
            const p = params.data.raw;
            return `
              <div style="min-width:170px">
                <strong style="font-size:13px">${params.name}</strong>
                <div style="font-size:11.5px;color:#475569;margin-top:4px;line-height:1.6;">
                  省级 GDP：${p.gdp ? fmtInt(p.gdp) + ' 亿元' : '--'}<br/>
                  城镇可支配收入：${p.urbanIncome ? fmtInt(p.urbanIncome) + ' 元' : '--'}<br/>
                  省级出生率：${p.birthRate != null ? fmtNum(p.birthRate, 2) + '‰' : '--'}<br/>
                  常住人口：${p.residentPop ? fmtNum(p.residentPop, 0) + ' 万人' : '--'}
                </div>
              </div>
            `;
          }
          return params.name || '';
        },
      },
      visualMap: {
        type: 'continuous',
        seriesIndex: 1,
        dimension: 2,
        min: cfg.min,
        max: cfg.max,
        calculable: true,
        orient: 'horizontal',
        left: 16,
        bottom: 14,
        itemWidth: 12,
        itemHeight: 150,
        text: [`高 (${cfg.unit})`, '低'],
        textStyle: { color: '#525965', fontSize: 11.5 },
        inRange: { color: cfg.colors },
      },
      geo: {
        map: 'china',
        roam: true,
        zoom: 1.22,
        center: [105.5, 35.8],
        scaleLimit: { min: 0.9, max: 6 },
        itemStyle: {
          areaColor: '#ebe6dc',
          borderColor: '#ffffff',
          borderWidth: 1,
        },
        emphasis: {
          label: { show: false },
          itemStyle: { areaColor: '#e2dbd0' },
        },
      },
      series: [
        {
          name: '省级参考底图',
          type: 'map',
          geoIndex: 0,
          data: provData,
          tooltip: { show: true },
        },
        {
          name: cfg.title,
          type: 'scatter',
          coordinateSystem: 'geo',
          data: scatterData,
          encode: { value: 2 },
          label: {
            show: true,
            position: 'right',
            distance: 4,
            fontSize: 11,
            fontWeight: 500,
            color: '#22262e',
            textBorderColor: 'rgba(255,255,255,0.9)',
            textBorderWidth: 2.5,
            formatter: (p) => (showLabelsFor.has(p.name) ? p.name : ''),
          },
          labelLayout: { hideOverlap: true },
          emphasis: {
            scale: 1.25,
            label: {
              show: true,
              formatter: (p) => p.name,
              fontWeight: 700,
            },
          },
          zlevel: 3,
        },
      ],
    };

    mapChart.setOption(option, true);
    document.getElementById('map-caption').textContent = `${cfg.title} · 气泡大小代表常住人口，点击城市查看 10 年档案`;
  }

  function calcPearsonAndRegression(points) {
    const n = points.length;
    if (n < 3) return { r: null, line: [] };
    let sx = 0, sy = 0, sxx = 0, syy = 0, sxy = 0;
    for (const [x, y] of points) {
      sx += x;
      sy += y;
      sxx += x * x;
      syy += y * y;
      sxy += x * y;
    }
    const mx = sx / n;
    const my = sy / n;
    const num = sxy - n * mx * my;
    const den = Math.sqrt((sxx - n * mx * mx) * (syy - n * my * my));
    const r = den === 0 ? 0 : num / den;
    const slope = (sxx - n * mx * mx) === 0 ? 0 : num / (sxx - n * mx * mx);
    const intercept = my - slope * mx;
    const xs = points.map((p) => p[0]);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    return {
      r,
      line: [
        [minX, slope * minX + intercept],
        [maxX, slope * maxX + intercept],
      ],
    };
  }

  function renderScatter() {
    if (!scatterChart || !state.dataset) return;
    const fx = SCATTER_FIELDS.find((f) => f.key === state.scatterX);
    const fy = SCATTER_FIELDS.find((f) => f.key === state.scatterY);
    const cities = getFilteredCities();

    const sizeKey = state.scatterSize;
    const sizeVals = cities.map((c) => c.macro[sizeKey] || 100);
    const maxSizeVal = Math.max(...sizeVals, 100);

    const allPts = [];
    const byTier = { '一线': [], '二线': [], '三线': [] };
    for (const c of cities) {
      const x = fx.get(c);
      const y = fy.get(c);
      if (x == null || y == null || Number.isNaN(x) || Number.isNaN(y)) continue;
      allPts.push([x, y]);
      const sv = c.macro[sizeKey] || 100;
      const sz = 10 + Math.sqrt(sv / maxSizeVal) * 24;
      byTier[c.tier].push({
        name: c.name,
        value: [x, y, sv],
        symbolSize: c.name === state.selectedCity ? sz + 5 : sz,
        city: c,
        itemStyle: c.name === state.selectedCity ? { borderColor: '#181b20', borderWidth: 2.5 } : undefined,
      });
    }

    const { r, line } = calcPearsonAndRegression(allPts);
    const corrEl = document.getElementById('corr-badge');
    if (r === null) {
      corrEl.innerHTML = '样本不足';
    } else {
      const strength = Math.abs(r) >= 0.65 ? '强相关' : Math.abs(r) >= 0.35 ? '中等相关' : '弱相关';
      const dir = r >= 0 ? '正' : '负';
      corrEl.innerHTML = `皮尔逊相关系数 <strong>r = ${r >= 0 ? '+' : ''}${r.toFixed(2)}</strong>（${dir}向${strength}）`;
    }
    document.getElementById('scatter-count-note').textContent = `有效样本：${allPts.length} 城`;

    const showLabels = new Set(['北京', '上海', '广州', '深圳', '杭州', '成都', '南京', '武汉', '厦门', '三亚', '哈尔滨', '无锡', '西安', '重庆', state.selectedCity]);

    scatterChart.setOption(
      {
        animationDurationUpdate: 300,
        grid: { left: 68, right: 34, top: 54, bottom: 54 },
        legend: {
          top: 10,
          right: 28,
          data: ['一线', '二线', '三线'],
          textStyle: { color: '#525965', fontSize: 12 },
        },
        tooltip: {
          trigger: 'item',
          backgroundColor: 'rgba(255,255,255,0.97)',
          borderColor: '#d9d3c7',
          borderWidth: 1,
          textStyle: { color: '#181b20', fontSize: 12.5 },
          formatter: (p) => {
            if (!p.data || !p.data.city) return '';
            const c = p.data.city;
            return `
              <strong>${c.name}</strong> <span style="color:#64748b">(${c.province} · ${c.tier})</span><br/>
              ${fx.label}：<b>${fmtNum(p.data.value[0], 1)}</b><br/>
              ${fy.label}：<b>${fmtNum(p.data.value[1], 1)}</b><br/>
              常住人口：<b>${fmtNum(c.macro.residentPop, 1)} 万</b> · GDP：<b>${fmtInt(c.macro.gdp)} 亿</b>
            `;
          },
        },
        xAxis: {
          type: 'value',
          name: fx.label,
          nameLocation: 'middle',
          nameGap: 32,
          scale: true,
          nameTextStyle: { color: '#525965', fontSize: 12.5, fontWeight: 500 },
          axisLabel: { color: '#64748b', fontSize: 11.5 },
          splitLine: { lineStyle: { color: '#ece8df', type: 'dashed' } },
        },
        yAxis: {
          type: 'value',
          name: fy.label,
          scale: true,
          nameTextStyle: { color: '#525965', fontSize: 12.5, fontWeight: 500 },
          axisLabel: { color: '#64748b', fontSize: 11.5 },
          splitLine: { lineStyle: { color: '#ece8df', type: 'dashed' } },
        },
        series: [
          ...['一线', '二线', '三线'].map((tier) => ({
            name: tier,
            type: 'scatter',
            data: byTier[tier],
            itemStyle: {
              color: TIER_COLORS[tier],
              opacity: 0.84,
              borderColor: '#ffffff',
              borderWidth: 1.2,
            },
            label: {
              show: true,
              position: 'top',
              fontSize: 11,
              color: '#334155',
              formatter: (p) => (showLabels.has(p.name) ? p.name : ''),
            },
            emphasis: {
              focus: 'self',
              label: { show: true, formatter: (p) => p.name, fontWeight: 700 },
            },
          })),
          ...(line.length
            ? [
                {
                  name: '趋势线',
                  type: 'line',
                  data: line,
                  symbol: 'none',
                  silent: true,
                  lineStyle: { color: '#94a3b8', width: 1.6, type: 'dashed' },
                },
              ]
            : []),
        ],
      },
      true
    );
  }

  function getSortValue(c, key) {
    if (key === 'name') return c.name;
    if (key === 'tier') return c.tier === '一线' ? 1 : c.tier === '二线' ? 2 : 3;
    if (key in c.housing) return c.housing[key];
    if (key in c.macro) return c.macro[key];
    return null;
  }

  function renderTable() {
    const cities = [...getFilteredCities()];
    const { sortKey, sortDir } = state;
    cities.sort((a, b) => {
      const va = getSortValue(a, sortKey);
      const vb = getSortValue(b, sortKey);
      if (va == null && vb == null) return 0;
      if (va == null) return 1;
      if (vb == null) return -1;
      if (typeof va === 'string') return sortDir === 'asc' ? va.localeCompare(vb, 'zh') : vb.localeCompare(va, 'zh');
      return sortDir === 'asc' ? va - vb : vb - va;
    });

    document.getElementById('table-count-label').textContent = `显示 ${cities.length} 个城市（点击表头排序，点击行查看详情）`;
    document.querySelectorAll('#cities-table th').forEach((th) => {
      th.classList.toggle('sorted', th.dataset.sort === sortKey);
    });

    const tbody = document.getElementById('cities-tbody');
    tbody.innerHTML = cities
      .map((c) => {
        const clsSec = c.housing.change10ySecond >= 0 ? 'val-rise' : 'val-fall';
        const clsNew = c.housing.change10yNew >= 0 ? 'val-rise' : 'val-fall';
        const clsPop = c.macro.popChange5yPct >= 0 ? 'val-rise' : 'val-fall';
        const brTag = c.macro.birthRateScope === '省级参考' ? '<span class="caliber-tag">省</span>' : '';
        return `
          <tr data-city="${c.name}" class="${c.name === state.selectedCity ? 'selected-row' : ''}">
            <td><strong>${c.name}</strong> <span style="color:#8b929e;font-size:11.5px">${c.province.replace(/(省|市|自治区|壮族自治区|回族自治区|维吾尔自治区)/g, '')}</span></td>
            <td><span class="tier-tag ${tierClass(c.tier)}">${c.tier}</span></td>
            <td class="tabular ${clsSec}"><strong>${fmtSigned(c.housing.change10ySecond)}</strong></td>
            <td class="tabular ${clsNew}">${fmtSigned(c.housing.change10yNew)}</td>
            <td class="tabular val-fall">${fmtSigned(c.housing.drawdownSecond)}</td>
            <td class="tabular ${c.housing.yoySecond >= 0 ? 'val-rise' : 'val-fall'}">${fmtSigned(c.housing.yoySecond)}</td>
            <td class="tabular">${c.housing.refPriceSecond ? fmtInt(c.housing.refPriceSecond) : '--'}</td>
            <td class="tabular">${c.housing.priceToIncomeRatio != null ? fmtNum(c.housing.priceToIncomeRatio, 1) : '--'}</td>
            <td class="tabular">${c.macro.gdp != null ? fmtInt(c.macro.gdp) : '--'}</td>
            <td class="tabular">${c.macro.urbanIncome != null ? fmtInt(c.macro.urbanIncome) : '--'}</td>
            <td class="tabular">${c.macro.residentPop != null ? fmtNum(c.macro.residentPop, 1) : '--'}</td>
            <td class="tabular ${clsPop}">${fmtSigned(c.macro.popChange5yPct)}</td>
            <td class="tabular">${c.macro.birthRate != null ? fmtNum(c.macro.birthRate, 2) : '--'}${brTag}</td>
          </tr>
        `;
      })
      .join('');

    tbody.querySelectorAll('tr').forEach((tr) => {
      tr.addEventListener('click', () => {
        selectCity(tr.dataset.city);
      });
    });
  }

  function renderCompareChips() {
    const el = document.getElementById('compare-chips');
    if (!state.compareCities.length) {
      el.classList.remove('has-items');
      el.innerHTML = '';
      return;
    }
    el.classList.add('has-items');
    el.innerHTML =
      `<span>对比叠加：</span>` +
      state.compareCities
        .map(
          (cname, idx) => `
          <span class="chip">
            <span style="width:8px;height:8px;border-radius:50%;background:${COMPARE_COLORS[(idx + 1) % COMPARE_COLORS.length]}"></span>
            ${cname}
            <button class="chip-remove" data-remove="${cname}" title="移除">×</button>
          </span>
        `
        )
        .join('');
    el.querySelectorAll('.chip-remove').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.compareCities = state.compareCities.filter((x) => x !== btn.dataset.remove);
        renderCompareChips();
        renderHousingTrendChart();
      });
    });
  }

  function renderDossier() {
    const c = getCity(state.selectedCity);
    if (!c) return;

    document.getElementById('dossier-city-name').textContent = c.name;
    const tag = document.getElementById('dossier-tier-tag');
    tag.textContent = c.tier;
    tag.className = `tier-tag ${tierClass(c.tier)}`;
    document.getElementById('dossier-city-sub').textContent = `${c.province} · ${c.region}地区 · 最新二手同比 ${fmtSigned(c.housing.yoySecond)} / 环比 ${fmtSigned(c.housing.momSecond)}`;

    // KPIs
    const k10s = document.getElementById('kpi-10y-sec');
    k10s.textContent = fmtSigned(c.housing.change10ySecond);
    k10s.className = `kpi-val tabular ${c.housing.change10ySecond >= 0 ? 'val-rise' : 'val-fall'}`;
    document.getElementById('kpi-10y-new').textContent = `10年新房 ${fmtSigned(c.housing.change10yNew)}`;

    const kdd = document.getElementById('kpi-drawdown');
    kdd.textContent = fmtSigned(c.housing.drawdownSecond);
    kdd.className = 'kpi-val tabular val-fall';
    document.getElementById('kpi-peak-month').textContent = `高点 ${c.housing.peakSecondMonth || '--'}（指数 ${fmtNum(c.housing.peakSecondIdx, 1)}）`;

    document.getElementById('kpi-ref-price').textContent = c.housing.refPriceSecond ? `${fmtInt(c.housing.refPriceSecond)} 元/㎡` : '--';
    document.getElementById('kpi-pir').textContent = c.housing.priceToIncomeRatio ? `房价收入比 ${fmtNum(c.housing.priceToIncomeRatio, 1)} 年` : '房价收入比 --';

    document.getElementById('kpi-gdp-label').textContent = `城市 GDP（${c.macro.gdpYear || ''}）`;
    document.getElementById('kpi-gdp').textContent = c.macro.gdp ? `${fmtInt(c.macro.gdp)} 亿` : '--';
    document.getElementById('kpi-gdp-pc').textContent = c.macro.gdpPerCapita ? `人均 ${fmtNum(c.macro.gdpPerCapita, 1)} 万 · 增速 ${fmtSigned(c.macro.gdpGrowth)}` : '--';

    document.getElementById('kpi-inc-label').textContent = `城镇可支配收入（${c.macro.incomeYear || ''}）`;
    document.getElementById('kpi-income').textContent = c.macro.urbanIncome ? `${fmtInt(c.macro.urbanIncome)} 元` : '--';
    document.getElementById('kpi-income-all').textContent = c.macro.ruralIncome ? `农村居民 ${fmtInt(c.macro.ruralIncome)} 元` : '城镇常住口径';

    document.getElementById('kpi-pop').textContent = c.macro.residentPop ? `${fmtNum(c.macro.residentPop, 1)} 万` : '--';
    const popDeltaStr = c.macro.popChange5yPct != null ? `5年 ${fmtSigned(c.macro.popChange5yPct)}` : '';
    const brStr = c.macro.birthRate != null ? `出生率 ${fmtNum(c.macro.birthRate, 2)}‰` : '';
    const brScope = c.macro.birthRateScope === '省级参考' ? '（省）' : '';
    document.getElementById('kpi-pop-br').textContent = `${popDeltaStr}${popDeltaStr && brStr ? ' · ' : ''}${brStr}${brScope}`;

    renderCompareChips();
    renderHousingTrendChart();
    renderMacroTrendChart();
  }

  function renderHousingTrendChart() {
    if (!housingChart || !state.dataset) return;
    const c = getCity(state.selectedCity);
    const months = c.monthly.months;
    const bench = state.dataset.nationalBenchmark;
    const mode = state.housingChartMode;

    let series = [];
    if (mode === 'both' && !state.compareCities.length) {
      series = [
        {
          name: `${c.name} 二手住宅`,
          type: 'line',
          data: c.monthly.secIdx,
          showSymbol: false,
          smooth: 0.15,
          lineStyle: { width: 2.4, color: '#c83e2b' },
          itemStyle: { color: '#c83e2b' },
          markPoint: {
            symbolSize: 38,
            label: { fontSize: 10, color: '#fff', formatter: '高点' },
            data: [{ type: 'max', name: '高点' }],
          },
          markLine: {
            silent: true,
            symbol: 'none',
            lineStyle: { color: '#cbd5e1', type: 'dotted' },
            label: { show: false },
            data: [{ yAxis: 100 }],
          },
        },
        {
          name: `${c.name} 新建商品住宅`,
          type: 'line',
          data: c.monthly.newIdx,
          showSymbol: false,
          smooth: 0.15,
          lineStyle: { width: 2, color: '#1e3a5f' },
          itemStyle: { color: '#1e3a5f' },
        },
        {
          name: '70城二手均值',
          type: 'line',
          data: bench.secondHandIndex,
          showSymbol: false,
          lineStyle: { width: 1.4, type: 'dashed', color: '#94a3b8' },
          itemStyle: { color: '#94a3b8' },
        },
      ];
    } else {
      const isNew = mode === 'new';
      const targetCities = [c.name, ...state.compareCities.filter((x) => x !== c.name)];
      series = targetCities.map((cname, i) => {
        const cityObj = getCity(cname);
        const col = COMPARE_COLORS[i % COMPARE_COLORS.length];
        return {
          name: `${cname}${isNew ? ' 新房' : ' 二手'}`,
          type: 'line',
          data: isNew ? cityObj.monthly.newIdx : cityObj.monthly.secIdx,
          showSymbol: false,
          smooth: 0.15,
          lineStyle: { width: i === 0 ? 2.5 : 1.9, color: col },
          itemStyle: { color: col },
        };
      });
      series.push({
        name: isNew ? '70城新房均值' : '70城二手均值',
        type: 'line',
        data: isNew ? bench.newHomeIndex : bench.secondHandIndex,
        showSymbol: false,
        lineStyle: { width: 1.3, type: 'dashed', color: '#94a3b8' },
        itemStyle: { color: '#94a3b8' },
      });
    }

    housingChart.setOption(
      {
        animationDuration: 300,
        grid: { left: 42, right: 14, top: 32, bottom: 26 },
        legend: {
          top: 0,
          left: 0,
          icon: 'roundRect',
          itemWidth: 10,
          itemHeight: 3,
          textStyle: { fontSize: 11, color: '#525965' },
        },
        tooltip: {
          trigger: 'axis',
          backgroundColor: 'rgba(255,255,255,0.97)',
          borderColor: '#d9d3c7',
          textStyle: { color: '#181b20', fontSize: 12 },
          valueFormatter: (v) => (v == null ? '--' : `${Number(v).toFixed(1)}`),
        },
        xAxis: {
          type: 'category',
          data: months,
          axisLine: { lineStyle: { color: '#ddd6c9' } },
          axisLabel: {
            color: '#7d8592',
            fontSize: 10.5,
            interval: 23,
            formatter: (v) => v.slice(0, 4),
          },
        },
        yAxis: {
          type: 'value',
          scale: true,
          axisLabel: { color: '#7d8592', fontSize: 10.5 },
          splitLine: { lineStyle: { color: '#f0ece4' } },
        },
        series,
      },
      true
    );
  }

  function renderMacroTrendChart() {
    if (!macroChart || !state.dataset) return;
    const c = getCity(state.selectedCity);
    const ann = c.annual;
    const tab = state.macroChartTab;

    let series = [];
    let yName = '';
    if (tab === 'gdp') {
      yName = '亿元';
      series = [
        {
          name: '城市 GDP (亿元)',
          type: 'bar',
          barMaxWidth: 22,
          data: ann.gdp,
          itemStyle: { color: '#1e3a5f', borderRadius: [3, 3, 0, 0] },
        },
      ];
    } else if (tab === 'income') {
      yName = '元/年';
      series = [
        {
          name: '城镇居民可支配收入',
          type: 'line',
          smooth: 0.2,
          connectNulls: true,
          symbolSize: 6,
          data: ann.urbanIncome,
          lineStyle: { width: 2.3, color: '#b45309' },
          itemStyle: { color: '#b45309' },
          areaStyle: { color: 'rgba(180, 83, 9, 0.08)' },
        },
      ];
    } else if (tab === 'pop') {
      yName = '万人';
      series = [
        {
          name: '常住人口 (万人)',
          type: 'line',
          smooth: 0.2,
          connectNulls: true,
          symbolSize: 6,
          data: ann.residentPop,
          lineStyle: { width: 2.3, color: '#0f766e' },
          itemStyle: { color: '#0f766e' },
          areaStyle: { color: 'rgba(15, 118, 110, 0.08)' },
        },
      ];
    } else {
      yName = '‰';
      const provAnn = state.dataset.provinceBirthSeries?.[c.province];
      series = [
        {
          name: `${c.name} 出生率 (‰)`,
          type: 'line',
          smooth: 0.2,
          connectNulls: true,
          data: ann.birthRate,
          lineStyle: { width: 2.3, color: '#c83e2b' },
          itemStyle: { color: '#c83e2b' },
        },
      ];
      if (provAnn) {
        series.push({
          name: `${c.province.replace(/(省|市|自治区|壮族自治区|回族自治区|维吾尔自治区)/g, '')} 省级出生率`,
          type: 'line',
          smooth: 0.2,
          connectNulls: true,
          data: ann.years.map((y) => provAnn[y] ?? null),
          lineStyle: { width: 1.5, type: 'dashed', color: '#94a3b8' },
          itemStyle: { color: '#94a3b8' },
        });
      }
    }

    macroChart.setOption(
      {
        animationDuration: 280,
        grid: { left: 48, right: 16, top: 30, bottom: 24 },
        legend: {
          top: 0,
          left: 0,
          textStyle: { fontSize: 11, color: '#525965' },
        },
        tooltip: {
          trigger: 'axis',
          backgroundColor: 'rgba(255,255,255,0.97)',
          borderColor: '#d9d3c7',
          textStyle: { color: '#181b20', fontSize: 12 },
        },
        xAxis: {
          type: 'category',
          data: ann.years,
          axisLine: { lineStyle: { color: '#ddd6c9' } },
          axisLabel: { color: '#7d8592', fontSize: 10.5 },
        },
        yAxis: {
          type: 'value',
          name: yName,
          nameTextStyle: { color: '#7d8592', fontSize: 10.5 },
          scale: tab !== 'gdp',
          axisLabel: { color: '#7d8592', fontSize: 10.5 },
          splitLine: { lineStyle: { color: '#f0ece4' } },
        },
        series,
      },
      true
    );
  }

  function selectCity(name) {
    if (!state.dataset.cities.some((c) => c.name === name)) return;
    state.selectedCity = name;
    renderDossier();
    if (state.view === 'map') renderMap();
    if (state.view === 'scatter') renderScatter();
    if (state.view === 'table') renderTable();
  }

  function switchView(view) {
    state.view = view;
    document.querySelectorAll('.view-btn').forEach((b) => b.classList.toggle('active', b.dataset.view === view));
    document.getElementById('view-map').classList.toggle('hidden', view !== 'map');
    document.getElementById('view-scatter').classList.toggle('hidden', view !== 'scatter');
    document.getElementById('view-table').classList.toggle('hidden', view !== 'table');
    document.getElementById('metric-ribbon').classList.toggle('hidden', view !== 'map');

    if (view === 'map') {
      setTimeout(() => {
        mapChart.resize();
        renderMap();
      }, 20);
    } else if (view === 'scatter') {
      setTimeout(() => {
        scatterChart.resize();
        renderScatter();
      }, 20);
    } else if (view === 'table') {
      renderTable();
    }
  }

  function exportCsv() {
    const cities = getFilteredCities();
    const headers = [
      '城市', '省份', '能级', '区域',
      '10年二手房涨跌(%)', '10年新房涨跌(%)', '二手房峰值回撤(%)', '峰值月份', '最新二手房同比(%)',
      '二手参考均价(元/㎡)', '房价收入比(年)',
      'GDP(亿元)', '人均GDP(万元)', 'GDP年份',
      '城镇人均可支配收入(元)', '全体人均可支配收入(元)', '收入年份',
      '常住人口(万人)', '近5年人口变化(%)', '近10年人口变化(%)', '常住减户籍净流入(万人)',
      '出生率(‰)', '出生率口径'
    ];
    const rows = cities.map((c) => [
      c.name, c.province, c.tier, c.region,
      c.housing.change10ySecond ?? '', c.housing.change10yNew ?? '', c.housing.drawdownSecond ?? '', c.housing.peakSecondMonth ?? '', c.housing.yoySecond ?? '',
      c.housing.refPriceSecond ?? '', c.housing.priceToIncomeRatio ?? '',
      c.macro.gdp ?? '', c.macro.gdpPerCapita ?? '', c.macro.gdpYear ?? '',
      c.macro.urbanIncome ?? '', c.macro.allIncome ?? '', c.macro.incomeYear ?? '',
      c.macro.residentPop ?? '', c.macro.popChange5yPct ?? '', c.macro.popChange10yPct ?? '', c.macro.netInflowStock ?? '',
      c.macro.birthRate ?? '', c.macro.birthRateScope ?? ''
    ]);
    const csv = '\uFEFF' + [headers, ...rows].map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `china-70-cities-housing-macro-${state.tier}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  function bindEvents() {
    // View tabs
    document.querySelectorAll('.view-btn').forEach((btn) => {
      btn.addEventListener('click', () => switchView(btn.dataset.view));
    });

    // Tier filter
    document.querySelectorAll('.tier-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.tier = btn.dataset.tier;
        document.querySelectorAll('.tier-btn').forEach((b) => b.classList.toggle('active', b === btn));
        renderSummaryStrip();
        if (state.view === 'map') renderMap();
        if (state.view === 'scatter') renderScatter();
        if (state.view === 'table') renderTable();
      });
    });

    // Metric tabs
    document.querySelectorAll('.metric-tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.metric = btn.dataset.metric;
        document.querySelectorAll('.metric-tab').forEach((b) => b.classList.toggle('active', b === btn));
        renderSubControls();
        renderSummaryStrip();
        renderMap();
      });
    });

    // Search
    const searchInput = document.getElementById('city-search');
    const dropdown = document.getElementById('search-dropdown');
    searchInput.addEventListener('input', () => {
      const kw = searchInput.value.trim();
      if (!kw) {
        dropdown.classList.remove('open');
        return;
      }
      const matches = state.dataset.cities
        .filter((c) => c.name.includes(kw) || c.province.includes(kw))
        .slice(0, 10);
      if (!matches.length) {
        dropdown.innerHTML = `<div class="search-item" style="color:#7d8592;cursor:default">未找到匹配城市</div>`;
      } else {
        dropdown.innerHTML = matches
          .map(
            (c) => `
            <button class="search-item" data-pick="${c.name}">
              <span><strong>${c.name}</strong></span>
              <span class="search-item-sub">${c.province} · ${c.tier}</span>
            </button>
          `
          )
          .join('');
        dropdown.querySelectorAll('[data-pick]').forEach((el) => {
          el.addEventListener('click', () => {
            selectCity(el.dataset.pick);
            searchInput.value = '';
            dropdown.classList.remove('open');
          });
        });
      }
      dropdown.classList.add('open');
    });

    document.addEventListener('click', (e) => {
      if (!e.target.closest('.search-wrap')) dropdown.classList.remove('open');
    });

    // Reset map zoom
    document.getElementById('btn-map-reset').addEventListener('click', () => {
      mapChart.dispatchAction({ type: 'restore' });
      renderMap();
    });

    // Compare dropdown
    const cmpSel = document.getElementById('compare-select');
    state.dataset.cities
      .slice()
      .sort((a, b) => a.name.localeCompare(b.name, 'zh'))
      .forEach((c) => {
        const opt = document.createElement('option');
        opt.value = c.name;
        opt.textContent = `${c.name}（${c.tier}）`;
        cmpSel.appendChild(opt);
      });
    cmpSel.addEventListener('change', () => {
      const val = cmpSel.value;
      cmpSel.value = '';
      if (!val || val === state.selectedCity) return;
      if (!state.compareCities.includes(val) && state.compareCities.length < 3) {
        state.compareCities.push(val);
        if (state.housingChartMode === 'both') {
          state.housingChartMode = 'sec';
          document.querySelectorAll('#housing-chart-tabs .mini-tab').forEach((b) =>
            b.classList.toggle('active', b.dataset.htab === 'sec')
          );
        }
        renderCompareChips();
        renderHousingTrendChart();
      }
    });

    // Housing chart mode tabs
    document.querySelectorAll('#housing-chart-tabs .mini-tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.housingChartMode = btn.dataset.htab;
        document.querySelectorAll('#housing-chart-tabs .mini-tab').forEach((b) => b.classList.toggle('active', b === btn));
        renderHousingTrendChart();
      });
    });

    // Macro chart tabs
    document.querySelectorAll('#macro-chart-tabs .mini-tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.macroChartTab = btn.dataset.mtab;
        document.querySelectorAll('#macro-chart-tabs .mini-tab').forEach((b) => b.classList.toggle('active', b === btn));
        renderMacroTrendChart();
      });
    });

    // Scatter selectors
    const sx = document.getElementById('scatter-x');
    const sy = document.getElementById('scatter-y');
    SCATTER_FIELDS.forEach((f) => {
      sx.add(new Option(f.label, f.key));
      sy.add(new Option(f.label, f.key));
    });
    sx.value = state.scatterX;
    sy.value = state.scatterY;
    sx.addEventListener('change', () => {
      state.scatterX = sx.value;
      renderScatter();
    });
    sy.addEventListener('change', () => {
      state.scatterY = sy.value;
      renderScatter();
    });
    document.getElementById('scatter-size').addEventListener('change', (e) => {
      state.scatterSize = e.target.value;
      renderScatter();
    });

    // Table sorting
    document.querySelectorAll('#cities-table th[data-sort]').forEach((th) => {
      th.addEventListener('click', () => {
        const key = th.dataset.sort;
        if (state.sortKey === key) {
          state.sortDir = state.sortDir === 'desc' ? 'asc' : 'desc';
        } else {
          state.sortKey = key;
          state.sortDir = key === 'name' || key === 'tier' ? 'asc' : 'desc';
        }
        renderTable();
      });
    });

    document.getElementById('btn-export-csv').addEventListener('click', exportCsv);

    window.addEventListener('resize', () => {
      mapChart?.resize();
      scatterChart?.resize();
      housingChart?.resize();
      macroChart?.resize();
    });
  }

  async function init() {
    try {
      const [geoRes, dataRes] = await Promise.all([
        fetch('./data/china-provinces.json'),
        fetch('./data/cities-70.json'),
      ]);
      state.geoJson = await geoRes.json();
      state.dataset = await dataRes.json();

      echarts.registerMap('china', state.geoJson);

      mapChart = echarts.init(document.getElementById('china-map'));
      scatterChart = echarts.init(document.getElementById('scatter-chart'));
      housingChart = echarts.init(document.getElementById('housing-trend-chart'));
      macroChart = echarts.init(document.getElementById('macro-trend-chart'));

      mapChart.on('click', (params) => {
        if (params.seriesType === 'scatter' && params.data?.city) {
          selectCity(params.data.city.name);
        }
      });
      scatterChart.on('click', (params) => {
        if (params.data?.city) {
          selectCity(params.data.city.name);
        }
      });

      const [startM, endM] = state.dataset.meta.housingRange;
      document.getElementById('brand-meta').textContent = `国家统计局 ${startM}–${endM} · 70 个大中城市`;

      bindEvents();
      renderSubControls();
      renderSummaryStrip();
      renderMap();
      renderDossier();
    } catch (err) {
      console.error(err);
      document.getElementById('loading-mask').innerHTML = `<span style="color:#c83e2b">数据加载失败：${err.message}</span>`;
      return;
    }
    document.getElementById('loading-mask').classList.add('hidden');
  }

  init();
})();
