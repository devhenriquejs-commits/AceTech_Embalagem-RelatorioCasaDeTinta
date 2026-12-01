// ACETECH EMBALAGENS — Casa de Tinta · Relatório de Acertos em Máquinas
// Sistema desenvolvido por Henrique Pereira Lima

const STORAGE_KEY = 'acetech_casa_tinta_standalone_v1';
const THEME_KEY = 'acetech_casa_tinta_theme_v1';
const DELTA_LIMIT = 3.0;
const VISC_LIMIT = 30;

let reports = [];
let activeTab = 'overview';
let selectedColorista = '';

if (window.pdfjsLib) {
  window.pdfjsLib.GlobalWorkerOptions.workerSrc =
    'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
}

(function initIntro() {
  const overlay = document.getElementById('intro-overlay');
  const canvas = document.getElementById('intro-canvas');
  if (!overlay || !canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  let w = window.innerWidth, h = window.innerHeight;
  const resize = () => { w = canvas.width = window.innerWidth; h = canvas.height = window.innerHeight; };
  resize(); window.addEventListener('resize', resize);
  const colors = ['rgba(0,180,230,0.6)', 'rgba(230,0,126,0.6)', 'rgba(255,214,0,0.6)', 'rgba(20,24,36,0.8)'];
  const blobs = Array.from({ length: 8 }, (_, i) => ({ a: i * 0.9, c: colors[i % 4] }));
  let t = 0;
  function loop() {
    if (overlay.style.display === 'none') return;
    t += 0.015;
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = 'rgba(4,4,7,0.22)';
    ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'screen';
    const r = Math.min(w, h) * 0.2;
    blobs.forEach((b, i) => {
      const bx = w / 2 + Math.cos(t * (i % 2 ? 1 : -1) + b.a) * w * 0.16;
      const by = h / 2 + Math.sin(t * 1.2 + b.a) * h * 0.14;
      const g = ctx.createRadialGradient(bx, by, 10, bx, by, r);
      g.addColorStop(0, b.c); g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(bx, by, r, 0, Math.PI * 2); ctx.fill();
    });
    requestAnimationFrame(loop);
  }
  loop();
})();

function enterApp() {
  const overlay = document.getElementById('intro-overlay');
  if (overlay) overlay.style.display = 'none';
}

function toggleDarkMode() {
  document.body.classList.toggle('dark');
  const isDark = document.body.classList.contains('dark');
  try { localStorage.setItem(THEME_KEY, isDark ? 'dark' : 'light'); } catch (_) {}
  const btn = document.getElementById('theme-toggle-btn');
  if (btn) btn.textContent = isDark ? 'Modo Claro' : 'Modo Escuro';
}

function switchTab(tab) {
  activeTab = tab;
  document.querySelectorAll('.nav-tab').forEach((b) => b.classList.toggle('active', b.dataset.tab === tab));
  document.querySelectorAll('.tab-panel').forEach((p) => p.classList.toggle('active', p.id === 'tab-' + tab));
  renderApp();
}

function esc(str) {
  return String(str || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function parseNum(raw) {
  if (!raw) return null;
  const c = raw.replace(',', '.').replace(/[^\d.-]/g, '');
  if (!c || c === '-' || c === '.') return null;
  const n = parseFloat(c);
  return Number.isFinite(n) ? n : null;
}

function parseMinutes(raw) {
  if (!raw) return 0;
  const m = raw.toLowerCase().match(/(\d+)\s*[h:]\s*(\d{1,2})/);
  if (m) return parseInt(m[1], 10) * 60 + parseInt(m[2], 10);
  const n = parseNum(raw);
  return n !== null && n >= 0 ? n : 0;
}

function normalizeTurno(raw) {
  const s = (raw || '').toLowerCase();
  if (s.includes('2')) return '2º Turno';
  if (s.includes('3')) return '3º Turno';
  if (s.includes('geral')) return 'Geral';
  return '1º Turno';
}

async function parseFR032File(file) {
  const buf = await file.arrayBuffer();
  const doc = await window.pdfjsLib.getDocument({ data: new Uint8Array(buf) }).promise;
  let frontItems = null;

  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const vp = page.getViewport({ scale: 1 });
    const tc = await page.getTextContent();
    const items = tc.items.filter((i) => i.str && i.str.trim()).map((i) => ({
      xr: i.transform[4] / vp.width,
      yr: (vp.height - i.transform[5]) / vp.height,
      s: i.str.trim()
    }));
    const full = items.map((i) => i.s).join(' ');
    if (/FR-032/i.test(full) && /ACETECH/i.test(full) && /CONTROLE DE ACOMPANHAMENTO CASA DE TINTA/i.test(full)) {
      frontItems = items;
      break;
    }
  }

  if (!frontItems) {
    throw new Error('Arquivo fora do padrão FR-032 ACETECH EMBALAGENS.');
  }

  const find = (re) => frontItems.find((i) => re.test(i.s));
  const region = (x1, x2, y1, y2) =>
    frontItems.filter((i) => i.xr >= x1 && i.xr <= x2 && i.yr >= y1 && i.yr <= y2).map((i) => i.s).join(' ').trim();

  const cLbl = find(/^CLIENTE:?$/i), dLbl = find(/^DATA:?$/i), pLbl = find(/^PRODUTO:?$/i), opLbl = find(/^O\.?P:?$/i);
  const hy = cLbl ? cLbl.yr : 0.16;
  const cliente = region((cLbl ? cLbl.xr : 0.03) - 0.01, (dLbl ? dLbl.xr : 0.34) - 0.01, hy + 0.005, hy + 0.055) || 'Não informado';
  const dataRaw = region((dLbl ? dLbl.xr : 0.34) - 0.01, (pLbl ? pLbl.xr : 0.5) - 0.01, hy + 0.005, hy + 0.055);
  const produto = region((pLbl ? pLbl.xr : 0.5) - 0.01, (opLbl ? opLbl.xr : 0.81) - 0.01, hy + 0.005, hy + 0.055) || 'Não informado';
  const op = region((opLbl ? opLbl.xr : 0.81) - 0.01, 0.99, hy + 0.005, hy + 0.055) || 'S/N';

  const tLbl = find(/^TURNO:?$/i), iLbl = find(/^IMPRESSORA:?$/i);
  const ty = tLbl ? tLbl.yr : 0.26;
  const turno = normalizeTurno(region(0.02, (iLbl ? iLbl.xr : 0.26) - 0.01, ty + 0.004, ty + 0.055));
  const maqTxt = region(iLbl ? iLbl.xr : 0.25, 0.95, ty - 0.01, ty + 0.055);
  const maquina = /\[x\]\s*COMEXI(?!\s*GRANDES)/i.test(maqTxt) ? 'Comexi' : 'Comexi Grandes Formatos';

  const hNo = find(/^Nº$/i), hCor = find(/^COR$/i), hForn = find(/^FORNECEDOR$/i), hLote = find(/^LOTE TINTA$/i);
  const hDc = find(/^DELTA CASA/i), hDm = find(/^DELTA MÁQUINA/i), hV = frontItems.find((i) => /^VISCOSIDADE$/i.test(i.s) && i.xr < 0.68);
  const hS = frontItems.find((i) => /^SECAGEM$/i.test(i.s) && i.xr < 0.72);

  const xNoEnd = hCor ? hCor.xr - 0.04 : 0.065;
  const xCorEnd = hForn ? hForn.xr - 0.025 : 0.16;
  const xFornEnd = hLote ? hLote.xr - 0.09 : 0.255;
  const xLoteEnd = hDc ? hDc.xr - 0.01 : 0.47;
  const xDcEnd = hDm ? hDm.xr - 0.005 : 0.53;
  const xDmEnd = hV ? hV.xr - 0.005 : 0.595;
  const xVEnd = hS ? hS.xr - 0.005 : 0.66;
  const tableY = hNo ? hNo.yr : 0.375;

  const nums = frontItems.filter((i) => /^[1-8]$/.test(i.s) && i.xr >= 0.02 && i.xr <= xNoEnd && i.yr > tableY + 0.01 && i.yr < 0.7);
  const stations = [];
  for (let n = 1; n <= 8; n++) {
    const m = nums.find((x) => parseInt(x.s, 10) === n);
    const yc = m ? m.yr : tableY + 0.035 + (n - 1) * 0.03;
    stations.push({
      estacao: n,
      cor: region(xNoEnd, xCorEnd, yc - 0.014, yc + 0.014),
      fornecedor: region(xCorEnd, xFornEnd, yc - 0.014, yc + 0.014),
      loteTinta: region(xFornEnd, xLoteEnd, yc - 0.014, yc + 0.014),
      deltaCasaTinta: parseNum(region(xLoteEnd, xDcEnd, yc - 0.014, yc + 0.014)),
      deltaMaquina: parseNum(region(xDcEnd, xDmEnd, yc - 0.014, yc + 0.014)),
      viscosidade: parseNum(region(xDmEnd, xVEnd, yc - 0.014, yc + 0.014)),
    });
  }

  const acLbl = find(/^TEMPO DE ACERTO$/i), ajLbl = find(/^TEMPO DE AJUSTE$/i);
  const timingY = acLbl ? acLbl.yr : 0.72;
  const xAj = ajLbl ? ajLbl.xr - 0.01 : 0.5;
  const tempoAcertoMin = parseMinutes(region(0.02, 0.13, timingY + 0.008, timingY + 0.05));
  const tempoAjusteMin = parseMinutes(region(xAj, xAj + 0.095, timingY + 0.008, timingY + 0.05));

  const colLbl = find(/^COLORISTA$/i), obsLbl = find(/^OBSERVAÇÕES$/i), lidLbl = find(/LÍDER/i);
  const xObs = obsLbl ? obsLbl.xr - 0.01 : 0.265;
  const xLid = lidLbl ? lidLbl.xr - 0.08 : 0.73;
  const colorista = region(0.02, xObs - 0.01, (colLbl ? colLbl.yr : 0.857) - 0.045, (colLbl ? colLbl.yr : 0.857) - 0.004) || 'Não informado';
  const observacoes = region(xObs, xLid, (obsLbl ? obsLbl.yr : 0.833) + 0.006, (obsLbl ? obsLbl.yr : 0.833) + 0.055);

  const dm = dataRaw.replace(/\s+/g, '').match(/(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})/);
  const dataBr = dm ? `${dm[1].padStart(2, '0')}/${dm[2].padStart(2, '0')}/${dm[3]}` : new Date().toLocaleDateString('pt-BR');
  const mesAno = dm ? `${dm[3]}-${dm[2].padStart(2, '0')}` : new Date().toISOString().slice(0, 7);
  const mesLabel = dm ? `${dm[2].padStart(2, '0')}/${dm[3]}` : mesAno;

  const alerts = [];
  stations.forEach((s) => {
    if (s.deltaMaquina !== null && s.deltaMaquina >= DELTA_LIMIT) {
      alerts.push({ severidade: s.deltaMaquina > DELTA_LIMIT ? 'Crítico' : 'Atenção', msg: `Estação ${s.estacao} (${s.cor || 'Tinta'}) Delta Máquina ${s.deltaMaquina} (>= 3.0)` });
    }
    if (s.deltaCasaTinta !== null && s.deltaCasaTinta >= DELTA_LIMIT) {
      alerts.push({ severidade: 'Atenção', msg: `Estação ${s.estacao} (${s.cor || 'Tinta'}) Delta Casa ${s.deltaCasaTinta} (>= 3.0)` });
    }
    if (s.viscosidade !== null && s.viscosidade >= VISC_LIMIT) {
      alerts.push({ severidade: 'Crítico', msg: `Estação ${s.estacao} (${s.cor || 'Tinta'}) Viscosidade ${s.viscosidade}s (>= 30)` });
    }
  });
  if (/lavad|solvente|refaz|refeit/i.test(observacoes)) {
    alerts.push({ severidade: 'Crítico', msg: `Retrabalho na OP ${op}: "${observacoes}"` });
  }

  return {
    id: 'rep-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
    fileName: file.name, cliente, produto, op, dataBr, mesAno, mesLabel, turno, maquina,
    colorista, observacoes, tempoAcertoMin, tempoAjusteMin,
    tempoTotalSetupMin: tempoAcertoMin + tempoAjusteMin,
    stations, alerts
  };
}

async function handlePdfUpload(fileList) {
  const files = Array.from(fileList || []);
  const rejected = [];
  let accepted = 0;
  for (const f of files) {
    try {
      const rep = await parseFR032File(f);
      reports.unshift(rep);
      accepted++;
    } catch (e) {
      rejected.push(`${f.name}: ${e.message}`);
    }
  }
  saveAndRefresh();
  const fb = document.getElementById('import-feedback');
  if (fb) {
    fb.style.display = 'block';
    fb.innerHTML = `<strong>Leitura concluída:</strong> ${accepted} PDF(s) aceito(s).` +
      (rejected.length ? `<div class="text-danger" style="margin-top:4px;">Rejeitados: ${rejected.map(esc).join(' | ')}</div>` : '');
  }
}

function saveAndRefresh() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(reports)); } catch (_) {}
  syncFilterOptions();
  renderApp();
}

function clearAllReports() {
  reports = [];
  saveAndRefresh();
}

function syncFilterOptions() {
  const fill = (id, vals, def) => {
    const el = document.getElementById(id);
    if (!el) return;
    const prev = el.value;
    el.innerHTML = `<option value="TODOS">${def}</option>` + vals.map((v) => `<option value="${esc(v)}">${esc(v)}</option>`).join('');
    if (vals.includes(prev)) el.value = prev;
  };
  fill('filter-colorista', [...new Set(reports.map((r) => r.colorista))], 'Todos os Coloristas');
  fill('filter-maquina', [...new Set(reports.map((r) => r.maquina))], 'Todas as Máquinas');
  fill('filter-mes', [...new Set(reports.map((r) => r.mesLabel))], 'Todos os Meses');
}

function getFiltered() {
  const q = (document.getElementById('filter-search')?.value || '').trim().toLowerCase();
  const t = document.getElementById('filter-turno')?.value || 'TODOS';
  const c = document.getElementById('filter-colorista')?.value || 'TODOS';
  const m = document.getElementById('filter-maquina')?.value || 'TODOS';
  const mes = document.getElementById('filter-mes')?.value || 'TODOS';
  return reports.filter((r) => {
    if (t !== 'TODOS' && r.turno !== t) return false;
    if (c !== 'TODOS' && r.colorista !== c) return false;
    if (m !== 'TODOS' && r.maquina !== m) return false;
    if (mes !== 'TODOS' && r.mesLabel !== mes) return false;
    if (q && !`${r.op} ${r.cliente} ${r.produto} ${r.colorista} ${r.observacoes}`.toLowerCase().includes(q)) return false;
    return true;
  });
}

function renderApp() {
  const list = getFiltered();
  const ov = document.getElementById('tab-overview');
  const tr = document.getElementById('tab-turnos');
  const es = document.getElementById('tab-estacoes');
  const co = document.getElementById('tab-coloristas');
  const me = document.getElementById('tab-mensal');

  const avgSetup = list.length ? (list.reduce((s, r) => s + r.tempoTotalSetupMin, 0) / list.length).toFixed(1) : '0';
  const totalAlerts = list.reduce((s, r) => s + r.alerts.length, 0);
  const slowest = [...list].sort((a, b) => b.tempoTotalSetupMin - a.tempoTotalSetupMin)[0];

  ov.innerHTML = `
    <div class="dropzone">
      <strong>Importar Vários PDFs no Padrão FR-032 ACETECH EMBALAGENS</strong>
      <p style="color:var(--muted);margin:6px 0 12px;">Apenas PDFs no padrão oficial FR-032 são aceitos na leitura automática.</p>
      <button type="button" class="btn btn-blue" onclick="document.getElementById('pdf-input').click()">Selecionar PDFs FR-032</button>
    </div>
    <div class="kpi-grid">
      <div class="card"><div class="kpi-title">Relatórios Importados</div><div class="kpi-value">${list.length}</div></div>
      <div class="card"><div class="kpi-title">Setup Médio Total</div><div class="kpi-value">${avgSetup} min</div></div>
      <div class="card"><div class="kpi-title">Alertas Automáticos</div><div class="kpi-value text-danger">${totalAlerts}</div></div>
      <div class="card"><div class="kpi-title">OP Mais Demorada</div><div style="font-weight:700;margin-top:6px;">${slowest ? `OP ${esc(slowest.op)} · ${esc(slowest.cliente)} (${slowest.tempoTotalSetupMin}m)` : '—'}</div></div>
    </div>
    <div class="card">
      <strong>Relatórios Processados</strong>
      <table style="margin-top:10px;">
        <thead><tr><th>OP / Cliente</th><th>Data · Turno</th><th>Colorista</th><th>Máquina</th><th>Acerto</th><th>Ajuste</th><th>Observações</th></tr></thead>
        <tbody>
          ${list.length ? list.map((r) => `<tr><td class="mono"><b>OP ${esc(r.op)}</b> · ${esc(r.cliente)}</td><td class="mono">${esc(r.dataBr)} · ${esc(r.turno)}</td><td>${esc(r.colorista)}</td><td>${esc(r.maquina)}</td><td class="mono">${r.tempoAcertoMin}m</td><td class="mono text-warn">${r.tempoAjusteMin}m</td><td>${esc(r.observacoes || '—')}</td></tr>`).join('') : '<tr><td colspan="7" style="text-align:center;color:var(--muted);">Nenhum PDF importado ainda.</td></tr>'}
        </tbody>
      </table>
    </div>`;

  const shifts = ['1º Turno', '2º Turno', '3º Turno'].map((t) => {
    const sub = list.filter((r) => r.turno === t);
    const avg = sub.length ? (sub.reduce((s, r) => s + r.tempoTotalSetupMin, 0) / sub.length).toFixed(1) : '0';
    const slow = [...sub].sort((a, b) => b.tempoTotalSetupMin - a.tempoTotalSetupMin)[0];
    return { t, ops: sub.length, avg, slow, alerts: sub.reduce((s, r) => s + r.alerts.length, 0) };
  });

  tr.innerHTML = `<div class="kpi-grid">${shifts.map((s) => `
    <div class="card">
      <strong>${s.t}</strong>
      <div style="margin-top:8px;">OPs: <b class="mono">${s.ops}</b> · Setup Médio: <b class="mono">${s.avg} min</b> · Alertas: <b class="mono text-danger">${s.alerts}</b></div>
      <div style="margin-top:6px;color:var(--muted);">Mais demorada: ${s.slow ? `OP ${esc(s.slow.op)} (${esc(s.slow.cliente)}) - ${s.slow.tempoTotalSetupMin}m` : '—'}</div>
    </div>`).join('')}</div>`;

  const alertsHtml = list.flatMap((r) => r.alerts.map((a) => `<div class="alert-card"><strong class="${a.severidade === 'Crítico' ? 'text-danger' : 'text-warn'}">${a.severidade} · OP ${esc(r.op)} (${esc(r.turno)})</strong><div>${esc(a.msg)}</div></div>`)).join('');
  const stRows = list.flatMap((r) => r.stations.filter((s) => s.cor || s.deltaCasaTinta !== null || s.deltaMaquina !== null).map((s) => {
    const dmCls = s.deltaMaquina === null ? '' : s.deltaMaquina < DELTA_LIMIT ? 'text-ok' : s.deltaMaquina === DELTA_LIMIT ? 'text-warn' : 'text-danger';
    return `<tr><td class="mono">OP ${esc(r.op)}</td><td class="mono">Est. ${s.estacao}</td><td>${esc(s.cor)}</td><td class="mono">${esc(s.loteTinta)}</td><td class="mono">${s.deltaCasaTinta ?? '—'}</td><td class="mono ${dmCls}">${s.deltaMaquina ?? '—'}</td><td class="mono">${s.viscosidade ?? '—'}</td></tr>`;
  })).join('');
  es.innerHTML = `
    <div class="card"><strong>Alertas Automáticos</strong><div class="alert-grid" style="margin-top:10px;">${alertsHtml || '<div class="text-ok">Nenhum alerta ativo.</div>'}</div></div>
    <div class="card"><strong>Estações (1 a 8), Delta &lt; 3.0 e Viscosidade &lt; 30</strong><table style="margin-top:10px;"><thead><tr><th>OP</th><th>Estação</th><th>Cor</th><th>Lote</th><th>Δ Casa</th><th>Δ Máquina</th><th>Viscosidade</th></tr></thead><tbody>${stRows || '<tr><td colspan="7">Sem medições.</td></tr>'}</tbody></table></div>`;

  const cols = [...new Set(list.map((r) => r.colorista))];
  if (!cols.includes(selectedColorista)) selectedColorista = cols[0] || '';
  const cList = list.filter((r) => r.colorista === selectedColorista);
  co.innerHTML = `
    <div class="card no-print" style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
      <div style="display:flex;gap:6px;flex-wrap:wrap;">${cols.map((c) => `<button type="button" class="btn ${c === selectedColorista ? 'btn-blue' : 'btn-outline'}" onclick="selectedColorista='${esc(c)}';renderApp()">${esc(c)}</button>`).join('')}</div>
      <button type="button" class="btn btn-blue" onclick="window.print()">Imprimir Relatório do Colorista</button>
    </div>
    <div class="card">
      <strong>Relatório Individual — ${esc(selectedColorista || 'Nenhum')}</strong>
      <p style="color:var(--muted);">OPs: ${cList.length} · Setup Médio: ${cList.length ? (cList.reduce((s, r) => s + r.tempoTotalSetupMin, 0) / cList.length).toFixed(1) : 0} min</p>
      <table><thead><tr><th>OP</th><th>Cliente</th><th>Turno</th><th>Acerto</th><th>Ajuste</th><th>Observações</th></tr></thead>
      <tbody>${cList.map((r) => `<tr><td class="mono">${esc(r.op)}</td><td>${esc(r.cliente)}</td><td>${esc(r.turno)}</td><td class="mono">${r.tempoAcertoMin}m</td><td class="mono">${r.tempoAjusteMin}m</td><td>${esc(r.observacoes || '—')}</td></tr>`).join('')}</tbody></table>
    </div>`;

  me.innerHTML = `<div class="card"><div style="display:flex;justify-content:space-between;align-items:center;"><strong>Relatório Mensal Consolidado</strong><button type="button" class="btn btn-blue no-print" onclick="window.print()">Imprimir Mensal</button></div><p style="color:var(--muted);">Total de OPs: ${list.length} · Alertas totais: ${totalAlerts}</p></div>`;
}

function openCodeModal() {
  document.getElementById('code-modal').style.display = 'flex';
  showCodeTab('index');
}
function closeCodeModal() {
  document.getElementById('code-modal').style.display = 'none';
}
async function showCodeTab(kind) {
  ['index', 'script', 'style'].forEach((k) => {
    const b = document.getElementById('code-tab-' + k);
    if (b) { b.classList.toggle('btn-blue', k === kind); b.classList.toggle('btn-outline', k !== kind); }
  });
  const ta = document.getElementById('code-textarea');
  const map = { index: 'index.html', script: 'script.js', style: 'style.css' };
  ta.value = 'Carregando...';
  try {
    const res = await fetch(map[kind], { cache: 'no-store' });
    ta.value = await res.text();
  } catch (_) {
    ta.value = 'Não foi possível carregar o arquivo.';
  }
}
async function copyModalCode() {
  const ta = document.getElementById('code-textarea');
  const btn = document.getElementById('copy-code-btn');
  try { await navigator.clipboard.writeText(ta.value); } catch (_) { ta.select(); document.execCommand('copy'); }
  btn.textContent = 'Copiado!';
  setTimeout(() => { btn.textContent = 'Copiar Código'; }, 2000);
}

try {
  if (localStorage.getItem(THEME_KEY) === 'dark') {
    document.body.classList.add('dark');
    const tb = document.getElementById('theme-toggle-btn');
    if (tb) tb.textContent = 'Modo Claro';
  }
  const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
  if (Array.isArray(saved)) reports = saved;
} catch (_) {}
syncFilterOptions();
renderApp();
