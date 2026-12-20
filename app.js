/* =========================================================================
   PeriOP-ICU Interactive Clinical Analytics & Live Risk Calculator Engine
   Loads 100% genuine data from ./data/dashboard_data.json
   Zero mock data. Real ECharts 5 + exact client-side Logistic Regression.
   ========================================================================= */

(function () {
  "use strict";

  let DATA = null;
  let charts = {};
  let currentTheme = localStorage.getItem("periop_theme_v2") || "light";
  document.documentElement.setAttribute("data-theme", currentTheme);

  const PALETTE = {
    Ensemble: "#FF4D6D",
    LightGBM: "#38BDF8",
    XGBoost: "#00E5C3",
    RF: "#10B981",
    ExtraTrees: "#60A5FA",
    MLP: "#A78BFA",
    "L2-LR": "#FFB020",
    "Preop-Best": "#94A3B8",
  };
  const MODEL_NAMES = {
    Ensemble: "堆叠集成 (Ensemble)",
    LightGBM: "LightGBM",
    XGBoost: "XGBoost",
    RF: "随机森林 (RF)",
    ExtraTrees: "极端随机树 (ET)",
    MLP: "多层感知机 (MLP)",
    "L2-LR": "L2 Logistic 回归",
    "Preop-Best": "仅术前最优",
  };

  function getCSS(v) {
    return getComputedStyle(document.documentElement).getPropertyValue(v).trim();
  }

  function makeChart(id) {
    const el = document.getElementById(id);
    if (!el) return null;
    if (charts[id]) charts[id].dispose();
    const c = echarts.init(el, null, { renderer: "canvas" });
    charts[id] = c;
    return c;
  }

  function baseAxis() {
    const txt = getCSS("--chart-text");
    const ax = getCSS("--chart-axis");
    const sp = getCSS("--chart-split");
    return {
      axisLabel: { color: txt, fontSize: 11, fontFamily: "JetBrains Mono, Noto Sans SC, sans-serif" },
      nameTextStyle: { color: txt, fontSize: 11.5 },
      axisLine: { lineStyle: { color: ax } },
      splitLine: { lineStyle: { color: sp, type: "dashed" } },
    };
  }

  function tooltipStyle() {
    const dark = document.documentElement.getAttribute("data-theme") === "dark";
    return {
      backgroundColor: dark ? "rgba(10, 17, 31, 0.94)" : "rgba(255, 255, 255, 0.96)",
      borderColor: dark ? "rgba(0,229,195,0.4)" : "rgba(0,123,131,0.35)",
      textStyle: { color: dark ? "#F1F5F9" : "#0F172A", fontSize: 12 },
    };
  }

  // ------------------------------------------------------------------
  // Live Hero Multi-Channel Surgical Telemetry Canvas
  // ------------------------------------------------------------------
  function initVitalCanvas() {
    const canvas = document.getElementById("vitalCanvas");
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    let w = 0, h = 0, dpr = Math.min(window.devicePixelRatio || 1, 2), offset = 0;
    function resize() {
      w = canvas.clientWidth; h = canvas.clientHeight;
      canvas.width = w * dpr; canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    window.addEventListener("resize", resize);
    resize();
    function pqrst(t) {
      const g = (mu, s, a) => a * Math.exp(-Math.pow((t - mu) / s, 2) * 0.5);
      return g(0.18, 0.024, 0.16) + g(0.28, 0.011, -0.15) + g(0.31, 0.011, 1.0) + g(0.335, 0.013, -0.26) + g(0.52, 0.045, 0.25);
    }
    function art(t) {
      return 0.88 * Math.exp(-Math.pow((t - 0.22) / 0.06, 2) * 0.5)
           + 0.42 * Math.exp(-Math.pow((t - 0.39) / 0.08, 2) * 0.5)
           + 0.18 * Math.exp(-Math.pow((t - 0.56) / 0.12, 2) * 0.5);
    }
    function spo2(t) {
      return 0.72 * Math.exp(-Math.pow((t - 0.34) / 0.085, 2) * 0.5)
           + 0.26 * Math.exp(-Math.pow((t - 0.54) / 0.10, 2) * 0.5);
    }
    function drawWave(yBase, amp, fn, color, speed, shift) {
      ctx.beginPath(); ctx.strokeStyle = color; ctx.lineWidth = 1.65;
      const cycle = 270;
      for (let x = 0; x <= w; x += 2) {
        const t = ((x + offset * speed + shift) % cycle) / cycle;
        const y = yBase - fn(t) * amp;
        x === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    function tick() {
      ctx.clearRect(0, 0, w, h);
      const dark = document.documentElement.getAttribute("data-theme") === "dark";
      drawWave(h * 0.30, 56, pqrst, dark ? "rgba(0,229,195,0.45)" : "rgba(0,123,131,0.28)", 1.0, 0);
      drawWave(h * 0.52, 42, art, dark ? "rgba(255,77,109,0.34)" : "rgba(201,24,74,0.22)", 0.96, 60);
      drawWave(h * 0.72, 34, spo2, dark ? "rgba(56,189,248,0.30)" : "rgba(2,132,199,0.20)", 0.93, 110);
      offset += 1.4;
      requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  }

  // ------------------------------------------------------------------
  // Populate KPI Strip & Header Metadata
  // ------------------------------------------------------------------
  function renderOverview() {
    const c = DATA.consort;
    const la = DATA.lab_audit;
    const ml = DATA.ml;
    const best = ml.full_models[ml.best_full_model];
    document.getElementById("kpiRaw").textContent = c.raw_cases.toLocaleString();
    document.getElementById("kpiAdult").textContent = c.final_cohort.toLocaleString();
    document.getElementById("kpiAdultSub").textContent = `ICU 转入 ${c.icu_admit_n.toLocaleString()} (${c.icu_admit_pct}%)`;
    document.getElementById("kpiLabs").textContent = la.labs_raw_total.toLocaleString();
    document.getElementById("kpiLabsSub").textContent = `剔除术后 ${la.labs_discarded_postop_future_leakage.toLocaleString()} 条`;
    document.getElementById("kpiAuroc").textContent = best.auroc.toFixed(4);
    document.getElementById("kpiAurocSub").textContent = `${ml.best_full_model} (${best.auroc_ci_low.toFixed(3)}–${best.auroc_ci_high.toFixed(3)})`;
    document.getElementById("kpiDelta").textContent = `+${ml.full_vs_preop.delta_auroc.toFixed(4)}`;
    document.getElementById("kpiDeltaSub").textContent = `DeLong P ${ml.full_vs_preop.delong_p_str}`;
    document.getElementById("shaCases").textContent = DATA.meta.cases_sha256_prefix + "…";
    document.getElementById("shaLabs").textContent = DATA.meta.labs_sha256_prefix + "…";
    const down = ml.downstream;
    document.getElementById("downstreamBadge").textContent = `死亡AUROC ${down.death_inhosp.auroc.toFixed(3)}`;
  }

  // ------------------------------------------------------------------
  // Module 1: CONSORT + Missingness Audit
  // ------------------------------------------------------------------
  function renderPipeline() {
    const c = DATA.consort;
    const la = DATA.lab_audit;
    const sp = DATA.ml.split;
    document.getElementById("consortFlow").innerHTML = `
      <div class="cf-step">
        <div><span class="cf-title">1. VitalDB 原始手术队列 (cases.csv)</span><span class="cf-detail">覆盖 ${c.raw_subjects.toLocaleString()} 名唯一患者，74 个围手术期字段</span></div>
        <span class="cf-num">${c.raw_cases.toLocaleString()}</span>
      </div>
      <div class="cf-arrow">↓</div>
      <div class="cf-step warn">
        <div><span class="cf-title">2. 临床纳排排除标准</span><span class="cf-detail">未成年(&lt;18岁): ${c.excl_pediatric} | ASA VI 脑死亡供体: ${c.excl_asa6} | 异常时间戳: ${c.excl_bad_timestamps}</span></div>
        <span class="cf-num c-red">−${c.raw_cases - c.final_cohort}</span>
      </div>
      <div class="cf-arrow">↓</div>
      <div class="cf-step amber">
        <div><span class="cf-title">3. 关系检验表时间窗整合 (labs.csv, 928,448 条)</span><span class="cf-detail">术前30天窗 ${la.labs_preop_30d.toLocaleString()} + 术中窗 ${la.labs_intraop.toLocaleString()} | 严禁未来泄漏：剔除术后 ${la.labs_discarded_postop_future_leakage.toLocaleString()} 条</span></div>
        <span class="cf-num c-amber">dt ≤ opend</span>
      </div>
      <div class="cf-arrow">↓</div>
      <div class="cf-step highlight">
        <div><span class="cf-title">4. 最终成人队列 &amp; 患者完全隔离切分</span><span class="cf-detail">开发集 ${sp.dev_n.toLocaleString()} (${sp.dev_subjects.toLocaleString()} 患者) / 锁定测试集 ${sp.test_n.toLocaleString()} (${sp.test_subjects.toLocaleString()} 患者)</span></div>
        <span class="cf-num c-teal">${c.final_cohort.toLocaleString()}</span>
      </div>
    `;

    const miss = DATA.missingness_audit.slice(0, 16).reverse();
    const chart = makeChart("chartMissing");
    const ax = baseAxis();
    chart.setOption({
      tooltip: { ...tooltipStyle(), trigger: "axis", axisPointer: { type: "shadow" }, formatter: p => `${p[0].name}<br/>缺失率：<b>${p[0].value}%</b>` },
      grid: { left: 112, right: 32, top: 12, bottom: 32 },
      xAxis: { ...ax, type: "value", max: 100, name: "缺失率 (%)", nameLocation: "middle", nameGap: 20 },
      yAxis: { ...ax, type: "category", data: miss.map(m => m.column) },
      series: [{
        type: "bar",
        barWidth: "62%",
        data: miss.map(m => ({
          value: m.pct_missing,
          itemStyle: {
            borderRadius: [0, 6, 6, 0],
            color: m.pct_missing >= 80 ? "#FF4D6D" : (m.pct_missing >= 25 ? "#FFB020" : "#00E5C3"),
          },
        })),
        label: { show: true, position: "right", color: getCSS("--chart-text"), fontSize: 10.5, formatter: "{c}%" },
      }],
    });
  }

  // ------------------------------------------------------------------
  // Module 2: Dept × Approach, Forest Plot, RCS, Table 1
  // ------------------------------------------------------------------
  function renderDeptAndForest() {
    const da = DATA.stratified_epi.dept_approach;
    const depts = ["Thoracic surgery", "General surgery", "Urology", "Gynecology"];
    const dZh = { "Thoracic surgery": "胸外科", "General surgery": "普外科", Urology: "泌尿外科", Gynecology: "妇科" };
    const apps = [
      { key: "Open", label: "开放入路", color: "#FF4D6D" },
      { key: "Videoscopic", label: "腔镜微创", color: "#00E5C3" },
      { key: "Robotic", label: "机器人", color: "#38BDF8" },
    ];
    const ax = baseAxis();
    const cDept = makeChart("chartDept");
    cDept.setOption({
      tooltip: { ...tooltipStyle(), trigger: "axis", axisPointer: { type: "shadow" } },
      legend: { top: 0, textStyle: { color: getCSS("--chart-text"), fontSize: 11.5 } },
      grid: { left: 48, right: 18, top: 38, bottom: 34 },
      xAxis: { ...ax, type: "category", data: depts.map(d => dZh[d]) },
      yAxis: { ...ax, type: "value", name: "ICU 转入率 (%)" },
      series: apps.map(a => ({
        name: a.label,
        type: "bar",
        barMaxWidth: 28,
        itemStyle: { color: a.color, borderRadius: [6, 6, 0, 0] },
        data: depts.map(d => {
          const hit = da.find(x => x.department === d && x.approach === a.key);
          return hit ? hit.rate : null;
        }),
      })),
    });

    // Multivariable Forest Plot (Custom error bars on log scale)
    const reg = [...DATA.table2_regression].reverse();
    const cForest = makeChart("chartForest");
    cForest.setOption({
      tooltip: {
        ...tooltipStyle(),
        trigger: "item",
        formatter: p => {
          const r = reg[p.dataIndex];
          return `<b>${r.label_zh}</b><br/>aOR: <b>${r.adj_or.toFixed(2)}</b> (${r.adj_ci_low.toFixed(2)}–${r.adj_ci_high.toFixed(2)})<br/>P 值: ${r.adj_p_str} · VIF: ${r.vif}`;
        },
      },
      grid: { left: 138, right: 24, top: 14, bottom: 36 },
      xAxis: {
        ...ax, type: "log", min: 0.2, max: 10, name: "Adjusted OR (对数坐标)", nameLocation: "middle", nameGap: 22,
        axisLabel: { color: getCSS("--chart-text"), formatter: v => v },
      },
      yAxis: { ...ax, type: "category", data: reg.map(r => r.label_zh), axisLabel: { color: getCSS("--chart-text"), fontSize: 10.5 } },
      series: [
        {
          type: "custom",
          renderItem: (params, api) => {
            const y = api.coord([1, api.value(0)])[1];
            const lo = api.coord([api.value(1), api.value(0)])[0];
            const hi = api.coord([api.value(2), api.value(0)])[0];
            const r = reg[params.dataIndex];
            const col = r.adj_p < 0.05 ? (r.adj_or > 1 ? "#FF4D6D" : "#00E5C3") : "#64748B";
            return { type: "line", shape: { x1: lo, y1: y, x2: hi, y2: y }, style: { stroke: col, lineWidth: 2 } };
          },
          data: reg.map((r, i) => [i, Math.max(0.2, r.adj_ci_low), Math.min(10, r.adj_ci_high)]),
          silent: true,
        },
        {
          type: "scatter",
          symbolSize: 8,
          data: reg.map((r, i) => ({
            value: [r.adj_or, i],
            itemStyle: { color: r.adj_p < 0.05 ? (r.adj_or > 1 ? "#FF4D6D" : "#00E5C3") : "#64748B" },
          })),
          markLine: {
            symbol: "none",
            silent: true,
            lineStyle: { color: "#94A3B8", type: "dashed", width: 1.2 },
            data: [{ xAxis: 1 }],
            label: { show: false },
          },
        },
      ],
    });
  }

  let activeRcs = "op_dur_min";
  function renderRcs(key) {
    activeRcs = key;
    const r = DATA.rcs[key];
    document.getElementById("rcsMetaBar").innerHTML = `
      <span>样本量 <strong>n = ${r.n.toLocaleString()}</strong></span>
      <span>参考值 <strong>${r.ref_value} ${r.unit}</strong> (OR = 1.0)</span>
      <span>P<sub>overall</sub> <strong>${r.p_overall_str}</strong></span>
      <span>P<sub>nonlinear</sub> <strong>${r.p_nonlinear_str}</strong></span>
      <span>4个结节点：${r.knots.join(" / ")}</span>
    `;
    const c = makeChart("chartRcs");
    const ax = baseAxis();
    const maxCap = key === "op_dur_min" ? 14 : (key === "preop_alb" ? 9 : 6);
    const ciHi = r.ci_high.map(v => Math.min(v, maxCap));
    const orArr = r.or.map(v => Math.min(v, maxCap));
    const band = ciHi.map((hi, i) => hi - r.ci_low[i]);
    c.setOption({
      tooltip: {
        ...tooltipStyle(),
        trigger: "axis",
        formatter: ps => {
          const i = ps[0].dataIndex;
          return `<b>${r.label_zh}: ${r.x[i]} ${r.unit}</b><br/>Adjusted OR: <b>${r.or[i].toFixed(2)}</b><br/>95% CI: ${r.ci_low[i].toFixed(2)} – ${r.ci_high[i].toFixed(2)}`;
        },
      },
      grid: { left: 54, right: 24, top: 24, bottom: 44 },
      xAxis: { ...ax, type: "category", data: r.x.map(v => String(v)), name: `${r.label_zh} (${r.unit})`, nameLocation: "middle", nameGap: 26, axisLabel: { ...ax.axisLabel, interval: 9 } },
      yAxis: { ...ax, type: "value", name: "Adjusted OR", min: 0, max: maxCap },
      series: [
        { name: "CI Base", type: "line", stack: "ci", symbol: "none", lineStyle: { opacity: 0 }, areaStyle: { opacity: 0 }, data: r.ci_low, silent: true },
        { name: "95% CI", type: "line", stack: "ci", symbol: "none", lineStyle: { opacity: 0 }, areaStyle: { color: "rgba(0,229,195,0.20)" }, data: band, silent: true },
        {
          name: "Adjusted OR",
          type: "line",
          smooth: true,
          symbol: "none",
          lineStyle: { color: "#00E5C3", width: 2.6 },
          data: orArr,
          markLine: {
            symbol: "none",
            silent: true,
            lineStyle: { color: "#FF4D6D", type: "dashed", width: 1.3 },
            data: [{ yAxis: 1 }],
            label: { formatter: "OR = 1.0", color: "#FF4D6D", position: "insideEndTop" },
          },
        },
      ],
    });
  }

  function renderTable1() {
    const q = (document.getElementById("t1Search").value || "").trim().toLowerCase();
    const f = document.getElementById("t1Filter").value;
    const rows = DATA.table1.filter(r => {
      if (q && !(r.label_zh.toLowerCase().includes(q) || r.label_en.toLowerCase().includes(q) || r.key.toLowerCase().includes(q))) return false;
      if (f === "continuous" && r.type !== "continuous") return false;
      if (f === "binary" && r.type !== "binary") return false;
      if (f === "large_smd" && r.smd < 0.30) return false;
      return true;
    });
    const tbody = document.querySelector("#table1El tbody");
    tbody.innerHTML = rows.map(r => {
      const cls = r.smd >= 0.5 ? "smd-hi" : (r.smd >= 0.1 ? "smd-mid" : "smd-lo");
      return `<tr>
        <td><strong>${r.label_zh}</strong><br/><span style="font-size:11px;color:var(--muted)">${r.label_en}</span></td>
        <td class="mono">${r.overall}</td>
        <td class="mono">${r.non_icu}</td>
        <td class="mono">${r.icu}</td>
        <td class="mono">${r.p_str}</td>
        <td><span class="smd-badge ${cls}">${r.type === "outcome" ? "—" : r.smd.toFixed(3)}</span></td>
      </tr>`;
    }).join("");
  }

  // ------------------------------------------------------------------
  // Module 3: Model Leaderboard, ROC/PR, DCA/Cal, Threshold Slider, Subgroups
  // ------------------------------------------------------------------
  let activeSuite = "full";
  let activeDisc = "roc";
  let activeUtil = "dca";

  function renderLeaderboard() {
    const ml = DATA.ml;
    const dict = activeSuite === "full" ? ml.full_models : ml.preop_models;
    const best = activeSuite === "full" ? ml.best_full_model : ml.best_preop_model;
    const order = activeSuite === "full"
      ? ["Ensemble", "ExtraTrees", "RF", "XGBoost", "LightGBM", "L2-LR", "MLP"]
      : ["Ensemble", "L2-LR", "LightGBM", "XGBoost", "RF"];
    const tbody = document.querySelector("#leaderboardEl tbody");
    tbody.innerHTML = order.filter(m => dict[m]).map(m => {
      const r = dict[m];
      const isBest = m === best;
      return `<tr class="${isBest ? "best-row" : ""}">
        <td>${MODEL_NAMES[m]} ${isBest ? "🏆" : ""}</td>
        <td class="mono">${r.cv_auroc_mean.toFixed(4)} ± ${r.cv_auroc_std.toFixed(4)}</td>
        <td class="mono">${r.auroc.toFixed(4)} (${r.auroc_ci_low.toFixed(4)}–${r.auroc_ci_high.toFixed(4)})</td>
        <td class="mono">${r.auprc.toFixed(4)}</td>
        <td class="mono">${r.brier.toFixed(4)}</td>
        <td class="mono">${r.cal_slope.toFixed(2)}</td>
        <td class="mono">${r.f1.toFixed(3)}</td>
        <td class="mono">${r.delong_p_str}</td>
      </tr>`;
    }).join("");
  }

  function renderDiscChart() {
    const ml = DATA.ml;
    const ax = baseAxis();
    const c = makeChart("chartDisc");
    const list = ["Ensemble", "ExtraTrees", "RF", "XGBoost", "LightGBM", "MLP", "L2-LR"];
    if (activeDisc === "roc") {
      const series = list.filter(m => ml.roc_curves[m]).map(m => ({
        name: `${MODEL_NAMES[m]} (${ml.full_models[m].auroc.toFixed(4)})`,
        type: "line",
        symbol: "none",
        smooth: false,
        lineStyle: { color: PALETTE[m], width: m === ml.best_full_model ? 2.8 : 1.5, opacity: m === ml.best_full_model ? 1 : 0.78 },
        data: ml.roc_curves[m].fpr.map((f, i) => [f, ml.roc_curves[m].tpr[i]]),
      }));
      series.push({
        name: `仅术前最优 (${ml.preop_models[ml.best_preop_model].auroc.toFixed(4)})`,
        type: "line",
        symbol: "none",
        lineStyle: { color: "#94A3B8", width: 1.8, type: "dashed" },
        data: ml.roc_curves["Preop-Best"].fpr.map((f, i) => [f, ml.roc_curves["Preop-Best"].tpr[i]]),
      });
      series.push({ name: "随机基线", type: "line", symbol: "none", lineStyle: { color: "rgba(148,163,184,0.4)", type: "dotted", width: 1.2 }, data: [[0, 0], [1, 1]], silent: true });
      c.setOption({
        tooltip: { ...tooltipStyle(), trigger: "axis" },
        legend: { type: "scroll", bottom: 0, textStyle: { color: getCSS("--chart-text"), fontSize: 10.5 } },
        grid: { left: 48, right: 18, top: 16, bottom: 58 },
        xAxis: { ...ax, type: "value", min: 0, max: 1, name: "1 − 特异度 (FPR)", nameLocation: "middle", nameGap: 22 },
        yAxis: { ...ax, type: "value", min: 0, max: 1, name: "灵敏度 (TPR)" },
        series,
      });
    } else {
      const prev = DATA.ml.split.test_icu_pct / 100;
      const series = list.filter(m => ml.pr_curves[m]).map(m => ({
        name: `${MODEL_NAMES[m]} (${ml.full_models[m].auprc.toFixed(4)})`,
        type: "line",
        symbol: "none",
        lineStyle: { color: PALETTE[m], width: m === ml.best_full_model ? 2.8 : 1.5 },
        data: ml.pr_curves[m].recall.map((r, i) => [r, ml.pr_curves[m].precision[i]]),
      }));
      series.push({ name: `基线患病率 (${(prev * 100).toFixed(1)}%)`, type: "line", symbol: "none", lineStyle: { color: "#94A3B8", type: "dashed" }, data: [[0, prev], [1, prev]], silent: true });
      c.setOption({
        tooltip: { ...tooltipStyle(), trigger: "axis" },
        legend: { type: "scroll", bottom: 0, textStyle: { color: getCSS("--chart-text"), fontSize: 10.5 } },
        grid: { left: 48, right: 18, top: 16, bottom: 58 },
        xAxis: { ...ax, type: "value", min: 0, max: 1, name: "召回率 (Recall)", nameLocation: "middle", nameGap: 22 },
        yAxis: { ...ax, type: "value", min: 0, max: 1, name: "精确率 (PPV)" },
        series,
      });
    }
  }

  function renderUtilChart() {
    const ml = DATA.ml;
    const ax = baseAxis();
    const c = makeChart("chartUtil");
    if (activeUtil === "dca") {
      const dca = ml.dca_curves;
      const pts = dca.thresholds.map(t => +(t * 100).toFixed(1));
      const keep = [ml.best_full_model, "Ensemble", "LightGBM", "XGBoost", "L2-LR"].filter((v, i, a) => a.indexOf(v) === i);
      const series = [
        { name: "全部不干预 (None)", type: "line", symbol: "none", lineStyle: { color: "#94A3B8", width: 1.4 }, data: dca.treat_none },
        { name: "全部转入 ICU (All)", type: "line", symbol: "none", lineStyle: { color: "#64748B", type: "dashed", width: 1.3 }, data: dca.treat_all },
        ...keep.filter(m => dca.models[m]).map(m => ({
          name: MODEL_NAMES[m],
          type: "line",
          symbol: "none",
          lineStyle: { color: PALETTE[m], width: m === ml.best_full_model ? 2.8 : 1.7 },
          data: dca.models[m],
        })),
      ];
      c.setOption({
        tooltip: { ...tooltipStyle(), trigger: "axis" },
        legend: { type: "scroll", bottom: 0, textStyle: { color: getCSS("--chart-text"), fontSize: 10.5 } },
        grid: { left: 54, right: 18, top: 16, bottom: 58 },
        xAxis: { ...ax, type: "category", data: pts, name: "阈值概率 (%)", nameLocation: "middle", nameGap: 22, axisLabel: { ...ax.axisLabel, interval: 9 } },
        yAxis: { ...ax, type: "value", min: -0.02, max: 0.21, name: "净临床收益" },
        series,
      });
    } else {
      const keep = [ml.best_full_model, "Ensemble", "LightGBM", "XGBoost", "L2-LR"].filter((v, i, a) => a.indexOf(v) === i);
      const series = [
        { name: "完美校准 (y=x)", type: "line", symbol: "none", lineStyle: { color: "#94A3B8", type: "dashed", width: 1.3 }, data: [[0, 0], [1, 1]], silent: true },
        ...keep.filter(m => ml.full_models[m]).map(m => ({
          name: `${MODEL_NAMES[m]} (Brier ${ml.full_models[m].brier.toFixed(3)})`,
          type: "line",
          symbolSize: 7,
          lineStyle: { color: PALETTE[m], width: m === ml.best_full_model ? 2.6 : 1.5 },
          itemStyle: { color: PALETTE[m] },
          data: ml.full_models[m].cal_curve_pred.map((x, i) => [x, ml.full_models[m].cal_curve_true[i]]),
        })),
      ];
      c.setOption({
        tooltip: { ...tooltipStyle(), trigger: "item" },
        legend: { type: "scroll", bottom: 0, textStyle: { color: getCSS("--chart-text"), fontSize: 10.5 } },
        grid: { left: 48, right: 18, top: 16, bottom: 58 },
        xAxis: { ...ax, type: "value", min: 0, max: 1, name: "预测概率", nameLocation: "middle", nameGap: 22 },
        yAxis: { ...ax, type: "value", min: 0, max: 1, name: "实际发生比例" },
        series,
      });
    }
  }

  function updateThresholdUI(val) {
    const sweep = DATA.ml.threshold_sweep;
    const hit = sweep.reduce((best, cur) => Math.abs(cur.threshold - val) < Math.abs(best.threshold - val) ? cur : best, sweep[0]);
    document.getElementById("thrVal").textContent = hit.threshold.toFixed(2);
    const pct = v => `${(v * 100).toFixed(1)}%`;
    document.getElementById("mgSens").textContent = pct(hit.sensitivity);
    document.getElementById("barSens").style.width = `${hit.sensitivity * 100}%`;
    document.getElementById("mgSpec").textContent = pct(hit.specificity);
    document.getElementById("barSpec").style.width = `${hit.specificity * 100}%`;
    document.getElementById("mgPpv").textContent = pct(hit.ppv);
    document.getElementById("barPpv").style.width = `${hit.ppv * 100}%`;
    document.getElementById("mgNpv").textContent = pct(hit.npv);
    document.getElementById("barNpv").style.width = `${hit.npv * 100}%`;
    document.getElementById("mgF1").textContent = hit.f1.toFixed(3);
    document.getElementById("barF1").style.width = `${hit.f1 * 100}%`;
    document.getElementById("mgAcc").textContent = pct(hit.accuracy);
    document.getElementById("barAcc").style.width = `${hit.accuracy * 100}%`;
    document.getElementById("cmTp").textContent = hit.tp;
    document.getElementById("cmFp").textContent = hit.fp;
    document.getElementById("cmFn").textContent = hit.fn;
    document.getElementById("cmTn").textContent = hit.tn;
  }

  function renderSubgroupsAndQuartiles() {
    const subs = [...DATA.ml.subgroups].reverse();
    const overall = DATA.ml.full_models[DATA.ml.best_full_model].auroc;
    const ax = baseAxis();
    const cSub = makeChart("chartSubgroup");
    cSub.setOption({
      tooltip: {
        ...tooltipStyle(),
        trigger: "item",
        formatter: p => {
          const s = subs[p.dataIndex];
          return `<b>${s.subgroup}</b><br/>AUROC: <b>${s.auroc.toFixed(4)}</b> (${s.ci_low.toFixed(3)}–${s.ci_high.toFixed(3)})<br/>n = ${s.n} · ICU 率 = ${s.rate_pct}%`;
        },
      },
      grid: { left: 128, right: 28, top: 14, bottom: 34 },
      xAxis: { ...ax, type: "value", min: 0.72, max: 1.0, name: "亚组 AUROC", nameLocation: "middle", nameGap: 20 },
      yAxis: { ...ax, type: "category", data: subs.map(s => s.subgroup), axisLabel: { color: getCSS("--chart-text"), fontSize: 10.5 } },
      series: [
        {
          type: "custom",
          renderItem: (params, api) => {
            const y = api.coord([0.8, api.value(0)])[1];
            const lo = api.coord([api.value(1), api.value(0)])[0];
            const hi = api.coord([api.value(2), api.value(0)])[0];
            return { type: "line", shape: { x1: lo, y1: y, x2: hi, y2: y }, style: { stroke: "#38BDF8", lineWidth: 2.2 } };
          },
          data: subs.map((s, i) => [i, Math.max(0.72, s.ci_low), Math.min(1.0, s.ci_high)]),
          silent: true,
        },
        {
          type: "scatter",
          symbolSize: 8.5,
          itemStyle: { color: "#00E5C3" },
          data: subs.map((s, i) => [s.auroc, i]),
          markLine: {
            symbol: "none",
            silent: true,
            lineStyle: { color: "#FF4D6D", type: "dashed", width: 1.2 },
            data: [{ xAxis: overall }],
            label: { formatter: `总体 ${overall.toFixed(3)}`, color: "#FF4D6D", position: "insideEndTop" },
          },
        },
      ],
    });

    const qs = DATA.ml.downstream.risk_quartiles;
    const cQ = makeChart("chartQuartile");
    cQ.setOption({
      tooltip: { ...tooltipStyle(), trigger: "axis", axisPointer: { type: "shadow" } },
      legend: { top: 0, textStyle: { color: getCSS("--chart-text"), fontSize: 11 } },
      grid: { left: 48, right: 18, top: 36, bottom: 38 },
      xAxis: { ...ax, type: "category", data: qs.map(q => `${q.quartile}\n(${q.pred_range})`) },
      yAxis: { ...ax, type: "value", name: "实际发生率 (%)" },
      series: [
        { name: "术后 ICU 转入率", type: "bar", itemStyle: { color: "#FF4D6D", borderRadius: [5, 5, 0, 0] }, data: qs.map(q => q.icu_rate) },
        { name: "ICU 住院 ≥ 2天", type: "bar", itemStyle: { color: "#FFB020", borderRadius: [5, 5, 0, 0] }, data: qs.map(q => q.prolonged_icu_rate) },
        { name: "院内全因死亡率", type: "bar", itemStyle: { color: "#38BDF8", borderRadius: [5, 5, 0, 0] }, data: qs.map(q => q.mortality_rate) },
      ],
    });
  }

  // ------------------------------------------------------------------
  // Module 4: SHAP Studio
  // ------------------------------------------------------------------
  let activeCaseIdx = 0;
  function renderShap() {
    const sh = DATA.ml.shap;
    const top = [...sh.top15_global].reverse();
    const ax = baseAxis();
    const cG = makeChart("chartShapGlobal");
    cG.setOption({
      tooltip: { ...tooltipStyle(), trigger: "axis", axisPointer: { type: "shadow" } },
      grid: { left: 132, right: 32, top: 12, bottom: 34 },
      xAxis: { ...ax, type: "value", name: "Mean(|SHAP|)", nameLocation: "middle", nameGap: 20 },
      yAxis: { ...ax, type: "category", data: top.map(t => t.label_zh), axisLabel: { color: getCSS("--chart-text"), fontSize: 10.5 } },
      series: [{
        type: "bar",
        barWidth: "62%",
        data: top.map(t => t.mean_abs_shap),
        itemStyle: {
          borderRadius: [0, 6, 6, 0],
          color: new echarts.graphic.LinearGradient(0, 0, 1, 0, [{ offset: 0, color: "#0284C7" }, { offset: 1, color: "#00E5C3" }]),
        },
        label: { show: true, position: "right", color: getCSS("--chart-text"), fontSize: 10, formatter: p => p.value.toFixed(3) },
      }],
    });

    // Beeswarm scatter
    const bs = [...sh.beeswarm].reverse();
    const pts = [];
    bs.forEach((b, rowIdx) => {
      b.points.forEach(pt => {
        const jitter = pt[1] - Math.round(pt[1]);
        pts.push([pt[0], rowIdx + jitter, pt[2]]);
      });
    });
    const cB = makeChart("chartShapBee");
    cB.setOption({
      tooltip: {
        ...tooltipStyle(),
        trigger: "item",
        formatter: p => {
          const item = bs[Math.round(p.value[1])];
          return `<b>${item ? item.label_zh : ""}</b><br/>SHAP: <b>${p.value[0].toFixed(3)}</b><br/>特征分位: ${(p.value[2] * 100).toFixed(0)}%`;
        },
      },
      grid: { left: 132, right: 20, top: 12, bottom: 38 },
      visualMap: {
        show: false, min: 0, max: 1, dimension: 2,
        inRange: { color: ["#38BDF8", "#A78BFA", "#FF4D6D"] },
      },
      xAxis: { ...ax, type: "value", name: "SHAP (Log-Odds，>0 升高风险)", nameLocation: "middle", nameGap: 22 },
      yAxis: {
        ...ax, type: "value", min: -0.6, max: bs.length - 0.4, interval: 1,
        axisLabel: { color: getCSS("--chart-text"), fontSize: 10.5, formatter: v => (Number.isInteger(v) && bs[v]) ? bs[v].label_zh : "" },
      },
      series: [{
        type: "scatter",
        symbolSize: 4.5,
        itemStyle: { opacity: 0.72 },
        data: pts,
        markLine: { symbol: "none", silent: true, lineStyle: { color: "#94A3B8", type: "dashed" }, data: [{ xAxis: 0 }], label: { show: false } },
      }],
    });

    // Case switcher
    const sw = document.getElementById("caseSwitcher");
    sw.innerHTML = sh.cases.map((c, i) => `
      <button type="button" class="seg-btn ${i === activeCaseIdx ? "active" : ""}" data-ci="${i}">
        #${c.caseid} · ${c.id === "high_risk" ? "高危病例" : (c.id === "borderline" ? "临界病例" : "低危病例")}
      </button>
    `).join("");
    sw.querySelectorAll("button").forEach(btn => {
      btn.addEventListener("click", () => {
        activeCaseIdx = Number(btn.dataset.ci);
        sw.querySelectorAll("button").forEach(b => b.classList.toggle("active", b === btn));
        renderPatientWaterfall(activeCaseIdx);
      });
    });
    renderPatientWaterfall(activeCaseIdx);
  }

  function renderPatientWaterfall(idx) {
    const c = DATA.ml.shap.cases[idx];
    const s = c.summary;
    document.getElementById("caseMeta").innerHTML = `
      <div class="cm-kv"><span>病例 ID</span><strong>#${c.caseid}</strong></div>
      <div class="cm-kv"><span>年龄 / 性别 / ASA</span><strong>${s.age}岁 · ${s.sex} · ASA ${s.asa}</strong></div>
      <div class="cm-kv"><span>科室 / 入路</span><strong>${s.department} · ${s.approach}</strong></div>
      <div class="cm-kv"><span>手术时长 / 失血</span><strong>${s.op_dur_min}min · ${s.ebl_ml}mL</strong></div>
      <div class="cm-kv"><span>预测 ICU 概率</span><strong class="${c.pred_prob >= 0.5 ? "c-red" : (c.pred_prob >= 0.2 ? "c-amber" : "c-teal")}">${(c.pred_prob * 100).toFixed(1)}%</strong></div>
      <div class="cm-kv"><span>实际临床结局</span><strong>${c.actual_icu === 1 ? "转入 ICU" : "返回普通病房"}</strong></div>
    `;
    const items = [...c.contributions].reverse();
    const chart = makeChart("chartWaterfall");
    const ax = baseAxis();
    chart.setOption({
      tooltip: { ...tooltipStyle(), trigger: "axis", axisPointer: { type: "shadow" }, formatter: p => `${p[0].name}<br/>SHAP 贡献：<b>${p[0].value > 0 ? "+" : ""}${p[0].value.toFixed(3)}</b> (Log-Odds)` },
      grid: { left: 175, right: 42, top: 16, bottom: 38 },
      xAxis: { ...ax, type: "value", name: "Δ Log-Odds (基线 → 预测)", nameLocation: "middle", nameGap: 22 },
      yAxis: { ...ax, type: "category", data: items.map(it => `${it.label_zh} = ${it.value_str}`), axisLabel: { color: getCSS("--chart-text"), fontSize: 10.5 } },
      series: [{
        type: "bar",
        barWidth: "60%",
        data: items.map(it => ({
          value: it.shap,
          itemStyle: { color: it.shap >= 0 ? "#FF4D6D" : "#00E5C3", borderRadius: it.shap >= 0 ? [0, 5, 5, 0] : [5, 0, 0, 5] },
        })),
        label: { show: true, position: "right", color: getCSS("--chart-text"), fontSize: 10.5, formatter: p => `${p.value >= 0 ? "+" : ""}${p.value.toFixed(2)}` },
        markLine: { symbol: "none", silent: true, lineStyle: { color: "#94A3B8", type: "dashed" }, data: [{ xAxis: 0 }], label: { show: false } },
      }],
    });
  }

  // ------------------------------------------------------------------
  // Module 5: LIVE Client-Side Perioperative Risk Calculator
  // ------------------------------------------------------------------
  let calcMode = "full";
  let calcState = {};

  function initCalculator() {
    const calcs = DATA.ml.calculators;
    // Initialize state from first preset defaults
    calcs.full.features.forEach(f => {
      calcState[f.key] = f.default;
    });

    // Presets
    const pb = document.getElementById("calcPresets");
    pb.innerHTML = calcs.presets.map(p => `<button type="button" class="preset-btn" data-pid="${p.id}" title="${p.desc_zh}">${p.label_zh}</button>`).join("");
    pb.querySelectorAll("button").forEach(btn => {
      btn.addEventListener("click", () => {
        const preset = calcs.presets.find(x => x.id === btn.dataset.pid);
        if (preset) {
          calcState = { ...preset.values };
          renderCalcInputs();
          computeAndRenderCalc();
        }
      });
    });

    document.querySelectorAll("#calcModeToggle button").forEach(btn => {
      btn.addEventListener("click", () => {
        calcMode = btn.dataset.mode;
        document.querySelectorAll("#calcModeToggle button").forEach(b => b.classList.toggle("active", b === btn));
        renderCalcInputs();
        computeAndRenderCalc();
      });
    });

    renderCalcInputs();
    computeAndRenderCalc();
  }

  function renderCalcInputs() {
    const model = DATA.ml.calculators[calcMode];
    document.getElementById("calcAucTag").textContent = `Test AUROC ${model.test_auroc.toFixed(4)} · Brier ${model.test_brier.toFixed(4)}`;
    const box = document.getElementById("calcInputs");
    box.innerHTML = model.features.map(f => {
      const v = calcState[f.key];
      if (f.type === "binary") {
        return `<div class="inp-card">
          <div class="inp-top"><label>${f.label_zh}</label><span class="inp-val">${v ? "是" : "否"}</span></div>
          <div class="bin-toggle">
            <button type="button" class="bin-btn ${!v ? "active" : ""}" data-k="${f.key}" data-v="0">否 (No)</button>
            <button type="button" class="bin-btn ${v ? (f.coef > 0 ? "active-risk" : "active") : ""}" data-k="${f.key}" data-v="1">是 (Yes)</button>
          </div>
        </div>`;
      }
      return `<div class="inp-card">
        <div class="inp-top">
          <label for="inp_${f.key}">${f.label_zh}</label>
          <span class="inp-val" id="val_${f.key}">${v} ${f.unit}</span>
        </div>
        <input id="inp_${f.key}" type="range" min="${f.min}" max="${f.max}" step="${f.step}" value="${v}" data-k="${f.key}" />
      </div>`;
    }).join("");

    box.querySelectorAll("input[type='range']").forEach(inp => {
      inp.addEventListener("input", () => {
        const k = inp.dataset.k;
        const val = parseFloat(inp.value);
        calcState[k] = val;
        const feat = model.features.find(x => x.key === k);
        document.getElementById(`val_${k}`).textContent = `${val} ${feat.unit}`;
        computeAndRenderCalc();
      });
    });
    box.querySelectorAll(".bin-btn").forEach(btn => {
      btn.addEventListener("click", () => {
        const k = btn.dataset.k;
        calcState[k] = Number(btn.dataset.v);
        renderCalcInputs();
        computeAndRenderCalc();
      });
    });
  }

  function computeAndRenderCalc() {
    const model = DATA.ml.calculators[calcMode];
    let logit = model.intercept;
    const contribs = [];
    model.features.forEach(f => {
      let xRaw = Number(calcState[f.key] ?? f.default);
      if (f.type === "log_ml") xRaw = Math.log1p(Math.max(0, xRaw));
      const z = (xRaw - f.mean) / f.std;
      const c = z * f.coef;
      logit += c;
      contribs.push({ label: f.label_zh, val: c });
    });
    const prob = 1 / (1 + Math.exp(-logit));
    const pct = prob * 100;

    let tier = "低危（常规病房/PACU恢复）", cls = "", col = "#00E5C3", advice = "预测术后 ICU 转入风险较低，建议按常规 PACU 苏醒路径管理，拔管后评估生命体征平稳即可安全返回普通病房。";
    if (prob >= 0.50) {
      tier = "高危 / 极高危（建议预约 ICU 床位）"; cls = "high"; col = "#FF4D6D";
      advice = "模型提示高危 ICU 转入需求。建议麻醉科与外科、ICU 团队提前协同床位，维持血流动力学稳定，加强有创监测、保暖及器官功能保护策略。";
    } else if (prob >= 0.20) {
      tier = "中危（强化围术期监护与预案）"; cls = "mod"; col = "#FFB020";
      advice = "存在中等程度 ICU 转入风险。建议术前完善心肺储备评估，术中密切监测血气/乳酸与出入量平衡，并保留弹性术后重症监护转入预案。";
    }
    const banner = document.getElementById("riskBanner");
    banner.className = `risk-banner ${cls}`;
    document.getElementById("riskTierLabel").textContent = tier;
    document.getElementById("riskProbBig").textContent = `${pct.toFixed(1)}%`;
    document.getElementById("calcAdvice").style.borderLeftColor = col;
    document.getElementById("calcAdvice").textContent = advice;

    // Gauge
    const g = makeChart("chartGauge");
    g.setOption({
      series: [{
        type: "gauge",
        center: ["50%", "54%"],
        radius: "88%",
        startAngle: 205, endAngle: -25,
        min: 0, max: 100,
        progress: { show: true, width: 14, roundCap: true, itemStyle: { color: col } },
        axisLine: { roundCap: true, lineStyle: { width: 14, color: [[1, "rgba(148,163,184,0.18)"]] } },
        axisTick: { show: false },
        splitLine: { length: 7, distance: -14, lineStyle: { width: 1.5, color: "rgba(148,163,184,0.35)" } },
        axisLabel: { show: false },
        pointer: { length: "56%", width: 4, itemStyle: { color: col } },
        anchor: { show: true, size: 11, itemStyle: { color: col } },
        title: { offsetCenter: [0, "74%"], fontSize: 11.5, color: getCSS("--muted") },
        detail: { valueAnimation: true, fontSize: 28, fontFamily: "JetBrains Mono", fontWeight: 700, color: getCSS("--ink"), offsetCenter: [0, "38%"], formatter: v => `${v.toFixed(1)}%` },
        data: [{ value: +pct.toFixed(1), name: calcMode === "full" ? "术后转运风险概率" : "术前门诊预测概率" }],
      }],
    });

    // Top 8 absolute live contributions
    const topC = [...contribs].sort((a, b) => Math.abs(b.val) - Math.abs(a.val)).slice(0, 8).reverse();
    const wf = makeChart("chartCalcWf");
    const ax = baseAxis();
    wf.setOption({
      tooltip: { ...tooltipStyle(), trigger: "axis", axisPointer: { type: "shadow" }, formatter: p => `${p[0].name}<br/>Δ Log-Odds：<b>${p[0].value >= 0 ? "+" : ""}${p[0].value.toFixed(3)}</b>` },
      grid: { left: 118, right: 42, top: 8, bottom: 26 },
      xAxis: { ...ax, type: "value" },
      yAxis: { ...ax, type: "category", data: topC.map(x => x.label), axisLabel: { color: getCSS("--chart-text"), fontSize: 10.5 } },
      series: [{
        type: "bar",
        barWidth: "58%",
        data: topC.map(x => ({
          value: +x.val.toFixed(3),
          itemStyle: { color: x.val >= 0 ? "#FF4D6D" : "#00E5C3", borderRadius: x.val >= 0 ? [0, 4, 4, 0] : [4, 0, 0, 4] },
        })),
        label: { show: true, position: "right", color: getCSS("--chart-text"), fontSize: 10, formatter: p => `${p.value >= 0 ? "+" : ""}${p.value.toFixed(2)}` },
        markLine: { symbol: "none", silent: true, lineStyle: { color: "#94A3B8", type: "dashed" }, data: [{ xAxis: 0 }], label: { show: false } },
      }],
    });
  }

  function renderAllCharts() {
    renderPipeline();
    renderDeptAndForest();
    renderRcs(activeRcs);
    renderDiscChart();
    renderUtilChart();
    renderSubgroupsAndQuartiles();
    renderShap();
    computeAndRenderCalc();
  }

  function bindEvents() {
    document.getElementById("themeBtn").addEventListener("click", () => {
      currentTheme = currentTheme === "dark" ? "light" : "dark";
      document.documentElement.setAttribute("data-theme", currentTheme);
      localStorage.setItem("periop_theme_v2", currentTheme);
      renderAllCharts();
    });

    document.querySelectorAll("#rcsSwitcher button").forEach(btn => {
      btn.addEventListener("click", () => {
        document.querySelectorAll("#rcsSwitcher button").forEach(b => b.classList.toggle("active", b === btn));
        renderRcs(btn.dataset.rcs);
      });
    });

    document.getElementById("t1Search").addEventListener("input", renderTable1);
    document.getElementById("t1Filter").addEventListener("change", renderTable1);

    document.querySelectorAll("#suiteToggle button").forEach(btn => {
      btn.addEventListener("click", () => {
        activeSuite = btn.dataset.suite;
        document.querySelectorAll("#suiteToggle button").forEach(b => b.classList.toggle("active", b === btn));
        renderLeaderboard();
      });
    });

    document.querySelectorAll("#discToggle button").forEach(btn => {
      btn.addEventListener("click", () => {
        activeDisc = btn.dataset.chart;
        document.querySelectorAll("#discToggle button").forEach(b => b.classList.toggle("active", b === btn));
        renderDiscChart();
      });
    });

    document.querySelectorAll("#utilToggle button").forEach(btn => {
      btn.addEventListener("click", () => {
        activeUtil = btn.dataset.chart;
        document.querySelectorAll("#utilToggle button").forEach(b => b.classList.toggle("active", b === btn));
        renderUtilChart();
      });
    });

    const thrSlider = document.getElementById("thrSlider");
    const bestYouden = DATA.ml.full_models[DATA.ml.best_full_model].youden_threshold;
    thrSlider.value = bestYouden;
    document.getElementById("youdenPresetBtn").dataset.thr = bestYouden;
    document.getElementById("youdenPresetBtn").textContent = `Youden 最优 (${bestYouden.toFixed(2)})`;
    thrSlider.addEventListener("input", () => updateThresholdUI(parseFloat(thrSlider.value)));
    document.querySelectorAll(".mini-preset").forEach(btn => {
      btn.addEventListener("click", () => {
        const v = parseFloat(btn.dataset.thr);
        thrSlider.value = v;
        updateThresholdUI(v);
      });
    });
    updateThresholdUI(bestYouden);

    window.addEventListener("resize", () => {
      Object.values(charts).forEach(c => c && c.resize());
    });
  }

  async function boot() {
    initVitalCanvas();
    const banner = document.getElementById("loadingBanner");
    banner.hidden = false;
    try {
      const resp = await fetch("./data/dashboard_data.json", { cache: "no-store" });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      DATA = await resp.json();
      banner.hidden = true;
      renderOverview();
      renderTable1();
      renderLeaderboard();
      initCalculator();
      renderAllCharts();
      bindEvents();
    } catch (err) {
      banner.textContent = `数据加载失败：${err.message}（请通过 HTTP 服务或 GitHub Pages 访问）`;
      banner.style.background = "#FF4D6D";
      banner.style.color = "#fff";
    }
  }

  boot();
})();
