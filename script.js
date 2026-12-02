// ===== LOGIN RELATÓRIO - CASA DE TINTAS =====
const LOGIN_PERMITIDO = "Admin";
const SENHA_PERMITIDA = "adm-tintas2026";
const PERFIL_PERMITIDO = "Casa de tintas";

function estaLogadoRelatorio(){
  return sessionStorage.getItem('relatorio_logado') === PERFIL_PERMITIDO;
}
function fazerLoginRelatorio(){
  const usuario = document.getElementById('login-usuario')?.value.trim();
  const senha = document.getElementById('login-senha')?.value;
  const erro = document.getElementById('login-erro');
  if(usuario && usuario.toLowerCase() === LOGIN_PERMITIDO.toLowerCase() && senha === SENHA_PERMITIDA){
    sessionStorage.setItem('relatorio_logado', PERFIL_PERMITIDO);
    document.getElementById('tela-login').style.display = 'none';
    document.body.style.overflow = '';
    if(erro) erro.textContent = '';
    renderApp();
  } else {
    if(erro) erro.textContent = 'Login ou senha incorretos.';
    const cs = document.getElementById('login-senha');
    if(cs){ cs.value=''; cs.focus(); }
  }
}
function sairRelatorio(){
  if(!confirm('Sair do Relatório?')) return;
  sessionStorage.removeItem('relatorio_logado');
  location.reload();
}
window.addEventListener('load', ()=>{
  if(!estaLogadoRelatorio()){
    const t = document.getElementById('tela-login');
    if(t) t.style.display = 'flex';
    document.body.style.overflow = 'hidden';
  } else {
    const t = document.getElementById('tela-login');
    if(t) t.style.display = 'none';
  }
});

// ACETECH EMBALAGENS — Relatório - Perfomance Casa de Tintas
// Sistema desenvolvido por Henrique Pereira Lima
const STORAGE_KEY = 'acetech_casa_tinta_standalone_v1';
const THEME_KEY = 'acetech_casa_tinta_theme_v1';
const DELTA_LIMIT = 3.0;
const VISC_LIMIT = 30;
let reports = [];
let activeTab = 'overview';
let selectedColorista = '';
let periodDateFrom = '';
let periodDateTo = '';
let periodTurno = 'TODOS';
if (window.pdfjsLib) {
  window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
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
  if (!frontItems) throw new Error('Arquivo fora do padrão FR-032 ACETECH EMBALAGENS.');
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
  const yr = dm ? (dm[3].length === 2 ? `20${dm[3]}` : dm[3]) : new Date().toISOString().slice(0, 4);
  const dataIso = dm ? `${yr}-${dm[2].padStart(2, '0')}-${dm[1].padStart(2, '0')}` : new Date().toISOString().slice(0, 10);
  const mesAno = dm ? `${yr}-${dm[2].padStart(2, '0')}` : new Date().toISOString().slice(0, 7);
  const mesLabel = dm ? `${dm[2].padStart(2, '0')}/${yr}` : mesAno;
  const alerts = [];
  stations.forEach((s) => {
    if (s.deltaMaquina !== null && s.deltaMaquina >= DELTA_LIMIT) alerts.push({ severidade: s.deltaMaquina > DELTA_LIMIT ? 'Crítico' : 'Atenção', msg: `Estação ${s.estacao} (${s.cor || 'Tinta'}) chegou na máquina com Delta Máquina ${s.deltaMaquina} (>= 3.0)` });
    if (s.deltaCasaTinta !== null && s.deltaCasaTinta >= DELTA_LIMIT) alerts.push({ severidade: s.deltaCasaTinta > DELTA_LIMIT ? 'Crítico' : 'Atenção', msg: `Estação ${s.estacao} (${s.cor || 'Tinta'}) saiu da Casa de Tinta para a máquina com Delta ${s.deltaCasaTinta} (>= 3.0)` });
    if (s.viscosidade !== null && s.viscosidade >= VISC_LIMIT) alerts.push({ severidade: 'Crítico', msg: `Estação ${s.estacao} (${s.cor || 'Tinta'}) Viscosidade ${s.viscosidade}s (>= 30)` });
  });
  if (/lavad|solvente|refaz|refeit/i.test(observacoes)) alerts.push({ severidade: 'Crítico', msg: `Retrabalho na OP ${op}: "${observacoes}"` });
  return {
    id: 'rep-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
    fileName: file.name, cliente, produto, op, dataBr, dataIso, mesAno, mesLabel, turno, maquina,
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
  if(!confirm('Limpar TODOS os relatórios da tela? Isso não apaga do Controle, só da tela.')) return;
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
  if(!estaLogadoRelatorio()) return;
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
        <thead><tr><th>OP / Cliente</th><th>Data · Turno</th><th>Colorista</th><th>Máquina</th><th>Acerto</th><th>Ajuste</th><th>Observações</th><th>Ações</th></tr></thead>
        <tbody>
          ${list.length ? list.map((r) => `<tr><td class="mono"><b>OP ${esc(r.op)}</b> · ${esc(r.cliente)}</td><td class="mono">${esc(r.dataBr)} · ${esc(r.turno)}</td><td>${esc(r.colorista)}</td><td>${esc(r.maquina)}</td><td class="mono">${r.tempoAcertoMin}m</td><td class="mono text-warn">${r.tempoAjusteMin}m</td><td>${esc(r.observacoes || '—')}</td><td style="white-space:nowrap;"><button type="button" class="btn btn-blue" style="padding:4px 8px;font-size:11px;" onclick="gerarPdfFicha('${r.id}')">📄 PDF</button> <button type="button" class="btn" style="padding:4px 8px;font-size:11px;background:#dc2626;color:#fff;border-color:#dc2626;" onclick="excluirFichaDaLista('${r.id}')">🗑️</button></td></tr>`).join('') : '<tr><td colspan="8" style="text-align:center;color:var(--muted);">Nenhum PDF importado ainda.</td></tr>'}
        </tbody>
      </table>
    </div>`;
  const buildShiftStats = (src) => ['1º Turno', '2º Turno', '3º Turno'].map((t) => {
    const sub = src.filter((r) => r.turno === t);
    const avgAcerto = sub.length ? +(sub.reduce((s, r) => s + r.tempoAcertoMin, 0) / sub.length).toFixed(1) : 0;
    const avgSetup = sub.length ? +(sub.reduce((s, r) => s + r.tempoTotalSetupMin, 0) / sub.length).toFixed(1) : 0;
    const slow = [...sub].sort((a, b) => b.tempoTotalSetupMin - a.tempoTotalSetupMin)[0];
    const casaVals = sub.flatMap((r) => r.stations.map((st) => st.deltaCasaTinta).filter((v) => v !== null));
    const highCasa = casaVals.filter((v) => v >= DELTA_LIMIT).length;
    const maxCasa = casaVals.length ? Math.max(...casaVals) : 0;
    return { t, ops: sub.length, avgAcerto, avgSetup, slow, highCasa, maxCasa, alerts: sub.reduce((s, r) => s + r.alerts.length, 0) };
  });
  const buildColoristPerf = (src) => {
    const map = new Map();
    src.forEach((r) => {
      const k = `${r.turno}|||${r.colorista || 'Não informado'}`;
      if (!map.has(k)) map.set(k, []);
      map.get(k).push(r);
    });
    const arr = [...map.entries()].map(([k, sub]) => {
      const [turno, colorista] = k.split('|||');
      const avgAcerto = +(sub.reduce((s, r) => s + r.tempoAcertoMin, 0) / sub.length).toFixed(1);
      const avgSetup = +(sub.reduce((s, r) => s + r.tempoTotalSetupMin, 0) / sub.length).toFixed(1);
      let totalC = 0, badC = 0;
      sub.forEach((r) => r.stations.forEach((st) => {
        if (st.deltaMaquina !== null) { totalC++; if (st.deltaMaquina >= DELTA_LIMIT) badC++; }
        if (st.deltaCasaTinta !== null) { totalC++; if (st.deltaCasaTinta >= DELTA_LIMIT) badC++; }
        if (st.viscosidade !== null) { totalC++; if (st.viscosidade >= VISC_LIMIT) badC++; }
      }));
      const conf = totalC > 0 ? +(((totalC - badC) / totalC) * 100).toFixed(1) : 100;
      return { turno, colorista, ops: sub.length, avgAcerto, avgSetup, conf };
    });
    const byFastest = [...arr].sort((a, b) => a.avgSetup - b.avgSetup || a.avgAcerto - b.avgAcerto);
    const fastest = byFastest[0];
    const slowest = byFastest.length > 1 ? byFastest[byFastest.length - 1] : null;
    return arr.map((x) => {
      const isFastest = Boolean(fastest && fastest.turno === x.turno && fastest.colorista === x.colorista);
      const isSlowest = Boolean(slowest && slowest.turno === x.turno && slowest.colorista === x.colorista && !isFastest);
      return { ...x, isFastest, isSlowest };
    });
  };
  const renderColoristSvg = (perfs, chartId) => {
    if (!perfs.length) return '<p style="color:var(--muted);">Sem dados de coloristas.</p>';
    const w = Math.max(560, perfs.length * 95 + 60), h = 215, pL = 38, pB = 50, pT = 30, pH = h - pT - pB;
    const maxM = Math.max(40, ...perfs.map((p) => p.avgSetup + 6));
    const gW = (w - pL - 20) / perfs.length;
    return `<div class="svg-scroll"><svg id="${chartId}" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}">${perfs.map((p, i) => {
      const cx = pL + i * gW + gW / 2, bH = (p.avgAcerto / maxM) * pH;
      const fillCol = p.isFastest ? '#16a34a' : (p.isSlowest ? '#dc2626' : '#1d4ed8');
      return `<rect x="${cx - 14}" y="${pT + pH - bH}" width="28" height="${Math.max(2, bH)}" rx="2" fill="${fillCol}" />` +
        (p.isFastest ? `<text x="${cx}" y="14" text-anchor="middle" font-size="9" font-weight="bold" fill="#16a34a">MENOR TEMPO</text>` : '') +
        (p.isSlowest ? `<text x="${cx}" y="14" text-anchor="middle" font-size="9" font-weight="bold" fill="#dc2626">MAIOR TEMPO</text>` : '') +
        `<text x="${cx}" y="${pT + pH - bH - 4}" text-anchor="middle" font-size="10" font-family="monospace" fill="currentColor">${p.avgAcerto}m</text>` +
        `<text x="${cx}" y="${pT + pH + 14}" text-anchor="middle" font-size="10" font-weight="bold" fill="currentColor">${esc(p.colorista.slice(0, 13))}</text>` +
        `<text x="${cx}" y="${pT + pH + 27}" text-anchor="middle" font-size="9" fill="#64748b">${esc(p.turno)} (${p.conf}%)</text>`;
    }).join('')}</svg></div>
    <div class="no-print" style="margin-top:8px;display:flex;justify-content:flex-end;">
      <button type="button" class="btn btn-blue" onclick="exportStandaloneSvgPng('${chartId}', 'desempenho-turnos-coloristas.png')">Exportar Gráfico (PNG)</button>
    </div>`;
  };
  const renderDeltaCasaSvg = (sh) => {
    const w = 580, h = 200, pL = 38, pB = 45, pT = 24, pH = h - pT - pB;
    const maxD = Math.max(6, ...sh.map((s) => s.maxCasa + 0.8));
    const limY = pT + pH - (DELTA_LIMIT / maxD) * pH;
    const gW = (w - pL - 20) / sh.length;
    return `<div class="svg-scroll"><svg viewBox="0 0 ${w} ${h}">` +
      sh.map((s, i) => {
        const cx = pL + i * gW + gW / 2, bH = (s.maxCasa / maxD) * pH;
        const col = s.maxCasa >= DELTA_LIMIT ? '#dc2626' : '#16a34a';
        return `<rect x="${cx - 16}" y="${pT + pH - bH}" width="32" height="${Math.max(2, bH)}" rx="2" fill="${col}" />` +
          `<text x="${cx}" y="${pT + pH - bH - 4}" text-anchor="middle" font-size="10" font-family="monospace" font-weight="bold" fill="currentColor">${s.maxCasa.toFixed(1)}</text>` +
          `<text x="${cx}" y="${pT + pH + 14}" text-anchor="middle" font-size="10" font-weight="bold" fill="currentColor">${esc(s.t)}</text>` +
          `<text x="${cx}" y="${pT + pH + 27}" text-anchor="middle" font-size="9" fill="#dc2626">${s.highCasa} saída(s) >= 3.0</text>`;
      }).join('') +
      `<line x1="${pL}" y1="${limY}" x2="${w - 10}" y2="${limY}" stroke="#dc2626" stroke-dasharray="5 3" />` +
      `<text x="${w - 14}" y="${limY - 4}" text-anchor="end" font-size="9" font-family="monospace" fill="#dc2626">LIMITE &lt; 3.0</text>` +
      `</svg></div>`;
  };
  const shifts = buildShiftStats(list);
  const perfs = buildColoristPerf(list);
  const machines = [...new Set(list.map((r) => r.maquina))];
  const machineCards = machines.map((mq) => {
    const sub = list.filter((r) => r.maquina === mq);
    const avg = (sub.reduce((s, r) => s + r.tempoTotalSetupMin, 0) / sub.length).toFixed(1);
    const cols = [...new Set(sub.map((r) => `${r.colorista} (${r.turno})`))].map((k) => {
      const mList = sub.filter((r) => `${r.colorista} (${r.turno})` === k);
      return { k, ops: mList.length, ac: (mList.reduce((s, r) => s + r.tempoAcertoMin, 0) / mList.length).toFixed(1), aj: (mList.reduce((s, r) => s + r.tempoAjusteMin, 0) / mList.length).toFixed(1), st: (mList.reduce((s, r) => s + r.tempoTotalSetupMin, 0) / mList.length).toFixed(1) };
    });
    return `<div class="card"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;"><strong>${esc(mq)}</strong><span class="mono">Setup Médio: <b>${avg}m</b></span></div><div class="desktop-only"><table><thead><tr><th>Colorista / Turno</th><th>OPs</th><th>Acerto</th><th>Ajuste</th><th>Setup</th></tr></thead><tbody>${cols.map((c) => `<tr><td>${esc(c.k)}</td><td class="mono">${c.ops}</td><td class="mono">${c.ac}m</td><td class="mono text-warn">${c.aj}m</td><td class="mono"><b>${c.st}m</b></td></tr>`).join('')}</tbody></table></div></div>`;
  }).join('');
  tr.innerHTML = `<div class="kpi-grid">${shifts.map((s) => `<div class="card"><strong>${s.t}</strong><div style="margin-top:8px;">OPs: <b class="mono">${s.ops}</b> · Setup Médio: <b class="mono">${s.avgSetup} min</b> · Δ Casa &ge; 3.0: <b class="mono text-danger">${s.highCasa} (Máx ${s.maxCasa.toFixed(1)})</b></div><div style="margin-top:6px;color:var(--muted);">Mais demorada: ${s.slow ? `OP ${esc(s.slow.op)} (${esc(s.slow.cliente)}) - ${s.slow.tempoTotalSetupMin}m` : '—'}</div></div>`).join('')}</div><div class="card"><strong>Coloristas por Turno — Menor Tempo e Maior Tempo de Acerto</strong>${renderColoristSvg(perfs, 'svg-turnos-coloristas')}</div><div class="card"><strong>Deltas Altos na Saída da Casa de Tinta por Turno</strong>${renderDeltaCasaSvg(shifts)}</div>${machineCards}`;
  const alertsHtml = list.flatMap((r) => r.alerts.map((a) => `<div class="alert-card"><strong class="${a.severidade === 'Crítico' ? 'text-danger' : 'text-warn'}">${a.severidade} · OP ${esc(r.op)} (${esc(r.turno)})</strong><div>${esc(a.msg)}</div></div>`)).join('');
  const stRows = list.flatMap((r) => r.stations.filter((s) => s.cor || s.deltaCasaTinta !== null || s.deltaMaquina !== null).map((s) => {
    const dmCls = s.deltaMaquina === null ? '' : s.deltaMaquina < DELTA_LIMIT ? 'text-ok' : s.deltaMaquina === DELTA_LIMIT ? 'text-warn' : 'text-danger';
    return `<tr><td class="mono">OP ${esc(r.op)}</td><td class="mono">Est. ${s.estacao}</td><td>${esc(s.cor)}</td><td class="mono">${esc(s.loteTinta)}</td><td class="mono">${s.deltaCasaTinta ?? '—'}</td><td class="mono ${dmCls}">${s.deltaMaquina ?? '—'}</td><td class="mono">${s.viscosidade ?? '—'}</td></tr>`;
  })).join('');
  es.innerHTML = `<div class="card"><strong>Alertas Automáticos</strong><div class="alert-grid" style="margin-top:10px;">${alertsHtml || '<div class="text-ok">Nenhum alerta ativo.</div>'}</div></div><div class="card desktop-only" style="display:block;"><strong>Estações (1 a 8), Delta &lt; 3.0 e Viscosidade &lt; 30</strong><table style="margin-top:10px;"><thead><tr><th>OP</th><th>Estação</th><th>Cor</th><th>Lote</th><th>Δ Casa</th><th>Δ Máquina</th><th>Viscosidade</th></tr></thead><tbody>${stRows || '<tr><td colspan="7">Sem medições.</td></tr>'}</tbody></table></div>`;
  const cols = [...new Set(list.map((r) => r.colorista))];
  if (!cols.includes(selectedColorista)) selectedColorista = cols[0] || '';
  const cList = list.filter((r) => r.colorista === selectedColorista);
  co.innerHTML = `<div class="card no-print" style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;"><div style="display:flex;gap:6px;flex-wrap:wrap;">${cols.map((c) => `<button type="button" class="btn ${c === selectedColorista ? 'btn-blue' : 'btn-outline'}" onclick="selectedColorista='${esc(c)}';renderApp()">${esc(c)}</button>`).join('')}</div><button type="button" class="btn btn-blue" onclick="window.print()">Imprimir Relatório do Colorista</button></div><div class="card"><strong>Relatório Individual — ${esc(selectedColorista || 'Nenhum')}</strong><p style="color:var(--muted);">OPs: ${cList.length} · Setup Médio: ${cList.length ? (cList.reduce((s, r) => s + r.tempoTotalSetupMin, 0) / cList.length).toFixed(1) : 0} min</p><table><thead><tr><th>OP</th><th>Cliente</th><th>Turno</th><th>Acerto</th><th>Ajuste</th><th>Observações</th></tr></thead><tbody>${cList.map((r) => `<tr><td class="mono">${esc(r.op)}</td><td>${esc(r.cliente)}</td><td>${esc(r.turno)}</td><td class="mono">${r.tempoAcertoMin}m</td><td class="mono">${r.tempoAjusteMin}m</td><td>${esc(r.observacoes || '—')}</td></tr>`).join('')}</tbody></table></div>`;
  const pList = reports.filter((r) => {
    const iso = r.dataIso || '';
    if (periodDateFrom && iso < periodDateFrom) return false;
    if (periodDateTo && iso > periodDateTo) return false;
    if (periodTurno !== 'TODOS' && r.turno !== periodTurno) return false;
    return true;
  });
  const pShifts = buildShiftStats(pList);
  const pPerfs = buildColoristPerf(pList);
  me.innerHTML = `<div class="card no-print"><div class="period-controls"><div><label>Do dia</label><input type="date" value="${esc(periodDateFrom)}" onchange="periodDateFrom=this.value;renderApp()" /></div><div><label>Até o dia</label><input type="date" value="${esc(periodDateTo)}" onchange="periodDateTo=this.value;renderApp()" /></div><div><label>Turno para Impressão</label><select onchange="periodTurno=this.value;renderApp()"><option value="TODOS" ${periodTurno === 'TODOS' ? 'selected' : ''}>Todos os Turnos</option><option value="1º Turno" ${periodTurno === '1º Turno' ? 'selected' : ''}>1º Turno</option><option value="2º Turno" ${periodTurno === '2º Turno' ? 'selected' : ''}>2º Turno</option><option value="3º Turno" ${periodTurno === '3º Turno' ? 'selected' : ''}>3º Turno</option></select></div><div><button type="button" class="btn btn-blue" style="width:100%;" onclick="window.print()">Imprimir do Período</button></div></div></div><div class="card"><strong>Relatório - Perfomance Casa de Tintas · Consolidado por Período (${esc(periodTurno)})</strong><p style="color:var(--muted);">OPs no filtro: ${pList.length} · Período: ${periodDateFrom || 'Início'} até ${periodDateTo || 'Atual'}</p><div style="margin-top:12px;"><strong>Coloristas por Turno — Menor Tempo e Maior Tempo</strong>${renderColoristSvg(pPerfs, 'svg-periodo-coloristas')}</div><div style="margin-top:16px;"><strong>Deltas Altos da Casa de Tinta por Turno</strong>${renderDeltaCasaSvg(pShifts)}</div><div style="margin-top:16px;padding-top:10px;border-top:1px solid var(--border);text-align:center;font-size:11px;color:var(--muted);">Sistema desenvolvido por Henrique Pereira Lima</div></div>`;
}
function exportStandaloneSvgPng(svgId, fileName) {
  const svg = document.getElementById(svgId);
  if (!svg) return;
  const vb = svg.viewBox.baseVal;
  const w = vb.width || 620, h = vb.height || 220;
  const xml = new XMLSerializer().serializeToString(svg).replace(/currentColor/g, '#0f172a');
  const blob = new Blob([xml], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const img = new Image();
  img.onload = function () {
    const c = document.createElement('canvas');
    c.width = (w + 40) * 2; c.height = (h + 70) * 2;
    const ctx = c.getContext('2d');
    ctx.scale(2, 2);
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, w + 40, h + 70);
    ctx.fillStyle = '#0f172a'; ctx.font = 'bold 13px Arial';
    ctx.fillText('Relatório - Perfomance Casa de Tintas', 20, 22);
    ctx.drawImage(img, 20, 34, w, h);
    ctx.fillStyle = '#64748b'; ctx.font = '10px Arial';
    ctx.fillText('Sistema desenvolvido por Henrique Pereira Lima', 20, h + 56);
    URL.revokeObjectURL(url);
    const a = document.createElement('a');
    a.href = c.toDataURL('image/png'); a.download = fileName;
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
  };
  img.src = url;
}
function openTutorialModal() {
  const m = document.getElementById('tutorial-modal');
  if (m) m.style.display = 'flex';
}
function closeTutorialModal() {
  const m = document.getElementById('tutorial-modal');
  if (m) m.style.display = 'none';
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
if(estaLogadoRelatorio()){ renderApp(); }

// ===== INTEGRAÇÃO FIREBASE - FICHAS DO CONTROLE =====
function _numFirebase(v){
  if(v===null||v===undefined||v==='') return null;
  const n = parseFloat(String(v).replace(',','.').replace(/[^\d.-]/g,''));
  return Number.isFinite(n) ? n : null;
}
function converterFichaParaReport(f, id){
  const stations = (f.tintasCasaTinta || []).map((linha, idx)=>{
    const arr = Array.isArray(linha) ? linha : [];
    return { estacao: idx+1, cor: arr[0] || '', fornecedor: arr[1] || '', loteTinta: '', deltaCasaTinta: _numFirebase(arr[2]), deltaMaquina: _numFirebase(arr[3]), viscosidade: _numFirebase(arr[4]) };
  });
  while(stations.length < 8) stations.push({ estacao: stations.length+1, cor:'', fornecedor:'', loteTinta:'', deltaCasaTinta:null, deltaMaquina:null, viscosidade:null });
  const tempoAcertoMin = parseMinutes(String(f.acertoMin||'0'));
  const tempoAjusteMin = parseMinutes(String(f.ajusteMin||'0'));
  let dataIso = f.data || '';
  if(!dataIso && f.dataCriacao) dataIso = f.dataCriacao.slice(0,10);
  if(!dataIso) dataIso = new Date().toISOString().slice(0,10);
  const partes = dataIso.split('-');
  const dataBr = partes.length===3 ? partes[2]+'/'+partes[1]+'/'+partes[0] : dataIso;
  const mesAno = dataIso.slice(0,7);
  const mesLabel = dataIso.slice(5,7)+'/'+dataIso.slice(0,4);
  const maquina = (f.maquina||'').includes('Grandes') ? 'Comexi Grandes Formatos' : 'Comexi';
  const turno = f.turno || '1º Turno';
  const alerts = [];
  stations.forEach(s=>{
    if(s.deltaMaquina!==null && s.deltaMaquina>=3.0) alerts.push({ severidade: s.deltaMaquina>3.0?'Crítico':'Atenção', msg:`Estação ${s.estacao} (${s.cor||'Tinta'}) chegou na máquina com Delta Máquina ${s.deltaMaquina} (>= 3.0)` });
    if(s.deltaCasaTinta!==null && s.deltaCasaTinta>=3.0) alerts.push({ severidade: s.deltaCasaTinta>3.0?'Crítico':'Atenção', msg:`Estação ${s.estacao} (${s.cor||'Tinta'}) saiu da Casa de Tinta para a máquina com Delta ${s.deltaCasaTinta} (>= 3.0)` });
    if(s.viscosidade!==null && s.viscosidade>=30) alerts.push({ severidade:'Crítico', msg:`Estação ${s.estacao} (${s.cor||'Tinta'}) Viscosidade ${s.viscosidade}s (>= 30)` });
  });
  return {
    id: 'firebase-'+id,
    fileName: 'Ficha do Controle - OP '+(f.op||''),
    cliente: f.cliente || 'Não informado',
    produto: f.produto || 'Não informado',
    op: f.op || 'S/N',
    dataBr, dataIso, mesAno, mesLabel, turno, maquina,
    colorista: f.colorista || 'Não informado',
    observacoes: (f.obs||'') + (f.acertoCores? ' | Acerto: '+f.acertoCores : '') + (f.ajusteCores? ' | Ajuste: '+f.ajusteCores : ''),
    tempoAcertoMin, tempoAjusteMin,
    tempoTotalSetupMin: tempoAcertoMin + tempoAjusteMin,
    stations, alerts,
    origemFirebase: true
  };
}
let fichasDisponiveis = {};
function getFirebaseConfig(){
  return { apiKey: "AIzaSyBg962d3YVRI8marsy1X88jFj914tmGYLg", authDomain: "acetech-tintas.firebaseapp.com", databaseURL: "https://acetech-tintas-default-rtdb.firebaseio.com", projectId: "acetech-tintas", storageBucket: "acetech-tintas.firebasestorage.app", messagingSenderId: "466619613691", appId: "1:466619613691:web:88cc07b6d64bb7b12f0b5e" };
}
function buscarFichasControle(){
  const m = document.getElementById('modal-periodo');
  if(m) m.style.display = 'flex';
  carregarListaOps();
}
function fecharModalPeriodo(){
  const m = document.getElementById('modal-periodo');
  if(m) m.style.display = 'none';
}
async function carregarListaOps(){
  const listaDiv = document.getElementById('lista-ops-buscar');
  if(listaDiv) listaDiv.innerHTML = '🔄 Carregando OPs do Controle...';
  try{
    const { initializeApp } = await import("https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js");
    const { getDatabase, ref, get } = await import("https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js");
    const app = initializeApp(getFirebaseConfig());
    const db = getDatabase(app);
    const snap = await get(ref(db,'fichas'));
    fichasDisponiveis = snap.val() || {};
    renderListaOps();
  }catch(e){
    if(listaDiv) listaDiv.innerHTML = '❌ Erro: '+e.message;
  }
}
function renderListaOps(){
  const listaDiv = document.getElementById('lista-ops-buscar');
  if(!listaDiv) return;
  const filtro = (document.getElementById('buscar-op-filtro')?.value || '').toLowerCase();
  const de = document.getElementById('buscar-de')?.value || '';
  const ate = document.getElementById('buscar-ate')?.value || '';
  const ids = Object.keys(fichasDisponiveis).sort((a,b)=>{
    const da = fichasDisponiveis[a].data || ''; const db = fichasDisponiveis[b].data || '';
    return db.localeCompare(da);
  });
  let html = '';
  ids.forEach(id=>{
    const f = fichasDisponiveis[id];
    const dataF = f.data || '';
    if(de && dataF < de) return;
    if(ate && dataF > ate) return;
    const texto = `${f.op||''} ${f.cliente||''} ${f.produto||''} ${f.colorista||''}`.toLowerCase();
    if(filtro && !texto.includes(filtro)) return;
    const jaNoRelatorio = reports.some(r=> r.id === 'firebase-'+id);
    html += `<label style="display:flex;gap:8px;align-items:center;border:1px solid var(--border);padding:8px;border-radius:6px;cursor:pointer;background:${jaNoRelatorio ? '#ecfdf5' : 'var(--surface)'}">
      <input type="checkbox" class="check-op" data-id="${id}" ${jaNoRelatorio ? '' : 'checked'}>
      <span style="flex:1;"><b>OP ${esc(f.op||'S/N')}</b> - ${esc(f.cliente||'')} <br><small style="color:var(--muted);">${esc(f.produto||'')} | ${dataF.split('-').reverse().join('/')} | ${esc(f.turno||'')} | ${esc(f.colorista||'')} ${jaNoRelatorio ? ' | ✅ Já está no relatório' : ''}</small></span>
      <button type="button" class="btn btn-outline" style="padding:4px 8px;font-size:11px;" onclick="event.preventDefault();gerarPdfFichaDireto('${id}')">📄 PDF</button>
    </label>`;
  });
  listaDiv.innerHTML = html || '<p style="color:var(--muted);">Nenhuma OP encontrada nesse filtro / período. Apague as datas para ver todas.</p>';
}
function filtrarListaOps(){ renderListaOps(); }
function marcarTodasOps(marcar){ document.querySelectorAll('.check-op').forEach(c=> c.checked = marcar); }
function getOpsSelecionadas(){ return [...document.querySelectorAll('.check-op:checked')].map(c=> c.dataset.id); }
function confirmarBuscarSelecionadas(){
  const selecionadas = getOpsSelecionadas();
  if(!selecionadas.length){ alert('Marque pelo menos 1 OP'); return; }
  let novos = 0;
  selecionadas.forEach(id=>{
    if(reports.some(r=> r.id === 'firebase-'+id)) return;
    reports.unshift(converterFichaParaReport(fichasDisponiveis[id], id));
    novos++;
  });
  saveAndRefresh();
  fecharModalPeriodo();
  const fb = document.getElementById('firebase-feedback');
  if(fb){ fb.style.display='block'; fb.innerHTML = `✅ <b>${novos} OP(s)</b> trazidas para o Relatório! Total: ${reports.length}`; }
}
async function excluirSelecionadasFirebase(){
  const selecionadas = getOpsSelecionadas();
  if(!selecionadas.length){ alert('Marque pelo menos 1 OP para excluir'); return; }
  if(!confirm(`Tem certeza? Vai apagar ${selecionadas.length} OP(s) do Controle e do Relatório. Baixou o PDF antes?`)) return;
  try{
    const { initializeApp } = await import("https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js");
    const { getDatabase, ref, remove } = await import("https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js");
    const app = initializeApp(getFirebaseConfig());
    const db = getDatabase(app);
    for(const id of selecionadas){
      await remove(ref(db, 'fichas/'+id));
      delete fichasDisponiveis[id];
      reports = reports.filter(r=> r.id !== 'firebase-'+id);
    }
    saveAndRefresh();
    renderListaOps();
    alert('Excluídas com sucesso!');
  }catch(e){ alert('Erro ao excluir: '+e.message); }
}
function baixarPdfSelecionadas(){
  const selecionadas = getOpsSelecionadas();
  if(!selecionadas.length){ alert('Marque pelo menos 1 OP'); return; }
  alert(`Vai abrir ${selecionadas.length} PDF(s), um por vez. Em cada um, clique em IMPRIMIR / SALVAR COMO PDF.`);
  selecionadas.forEach((id, i)=>{ setTimeout(()=> gerarPdfFichaDireto(id), i * 800); });
}
function gerarPdfFichaDireto(firebaseId){
  let r = reports.find(x=> x.id === 'firebase-'+firebaseId);
  if(!r && fichasDisponiveis[firebaseId]) r = converterFichaParaReport(fichasDisponiveis[firebaseId], firebaseId);
  if(!r) return;
  gerarPdfFichaObjeto(r);
}
function gerarPdfFicha(id){
  const r = reports.find(x=> x.id === id);
  if(!r){ alert('Ficha não encontrada'); return; }
  gerarPdfFichaObjeto(r);
}
function gerarPdfFichaObjeto(r){
  const linhas = r.stations.map(s=>`<tr><td style="text-align:center;">${s.estacao}</td><td>${esc(s.cor||'')}</td><td>${esc(s.fornecedor||'')}</td><td>${esc(s.loteTinta||'')}</td><td style="text-align:center;">${s.deltaCasaTinta ?? '-'}</td><td style="text-align:center;">${s.deltaMaquina ?? '-'}</td><td style="text-align:center;">${s.viscosidade ?? '-'}</td></tr>`).join('');
  const w = window.open('', '_blank');
  w.document.write(`<html><head><title>Ficha OP ${esc(r.op)} - ${esc(r.cliente)}</title><style>body{font-family:Arial,sans-serif;padding:20px;color:#111;font-size:12px;}h1{font-size:18px;margin:0;}h2{font-size:12px;color:#666;margin:2px 0 14px;}table{width:100%;border-collapse:collapse;margin-top:10px;}th,td{border:1px solid #999;padding:6px 8px;text-align:left;}th{background:#eee;font-size:11px;}.grid{display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px;margin-top:10px;}.box{border:1px solid #999;padding:8px;border-radius:4px;}.footer{margin-top:20px;font-size:11px;color:#666;text-align:center;border-top:1px solid #ccc;padding-top:10px;}@media print{ .no-print{display:none;} }</style></head><body><h1>ACETECH EMBALAGENS - FR-032</h1><h2>CONTROLE DE ACOMPANHAMENTO CASA DE TINTA</h2><div class="grid"><div class="box"><b>CLIENTE:</b> ${esc(r.cliente)}</div><div class="box"><b>PRODUTO:</b> ${esc(r.produto)}</div><div class="box"><b>OP:</b> ${esc(r.op)}</div><div class="box"><b>DATA:</b> ${esc(r.dataBr)}</div><div class="box"><b>TURNO:</b> ${esc(r.turno)}</div><div class="box"><b>MÁQUINA:</b> ${esc(r.maquina)}</div><div class="box"><b>COLORISTA:</b> ${esc(r.colorista)}</div><div class="box"><b>ACERTO:</b> ${r.tempoAcertoMin} min</div><div class="box"><b>AJUSTE:</b> ${r.tempoAjusteMin} min &nbsp; | &nbsp; <b>TOTAL:</b> ${r.tempoTotalSetupMin} min</div></div><table><thead><tr><th>Nº</th><th>COR</th><th>FORNECEDOR</th><th>LOTE</th><th>DELTA CASA</th><th>DELTA MÁQUINA</th><th>VISCOSIDADE</th></tr></thead><tbody>${linhas}</tbody></table><p><b>OBSERVAÇÕES:</b> ${esc(r.observacoes || '-')}</p>${r.alerts.length ? `<p><b>ALERTAS:</b><br>${r.alerts.map(a=> esc(a.severidade)+' - '+esc(a.msg)).join('<br>')}</p>` : ''}<div class="footer">Sistema desenvolvido por Henrique Pereira Lima - ACETECH EMBALAGENS</div><div class="no-print" style="margin-top:16px;text-align:center;"><button onclick="window.print()" style="padding:10px 30px;font-size:14px;background:#1d4ed8;color:#fff;border:0;border-radius:6px;cursor:pointer;">🖨️ IMPRIMIR / SALVAR COMO PDF</button></div></body></html>`);
  w.document.close();
}
async function excluirFichaDaLista(id){
  const r = reports.find(x=> x.id === id);
  if(!r) return;
  if(!confirm(`Apagar OP ${r.op} - ${r.cliente} da tela?\n\nClique em CANCELAR se ainda não baixou o PDF.\nPara apagar também do Controle (para não voltar), use o botão EXCLUIR dentro do Buscar Fichas.`)) return;
  reports = reports.filter(x=> x.id !== id);
  saveAndRefresh();
}
