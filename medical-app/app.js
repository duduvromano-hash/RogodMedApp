// App State
const state = {
    questions: [], // Full database
    filteredQuestions: [], // For 'Questões' browse view
    currentSession: [], // Questions in current practice session
    currentQuestionIndex: 0,
    sessionAnswers: {}, // { questionId: selectedIndex }
    currentSessionResults: [], // { area: String, subarea: String, correct: Boolean }
    userStats: {
        totalAnswered: 0,
        correctCount: 0,
        logs: [], // { date: ISOString, area: String, subarea: String, theme: String, qId: String, correct: Boolean }
        aiHistory: [] // { date: ISOString, filter: String, text: String }
    },
    statsFilter: 'all', // 'today', 'week', 'month', 'all'
    itemsPerPage: 20,
    currentPage: 1
};

// Hierarchy Definitions (Source of Truth)
const hierarchy = {
    "Clínica Médica": [
        "Cardiologia", "Pneumologia", "Gastroenterologia", "Hepatologia", "Nefrologia",
        "Endocrinologia", "Reumatologia", "Hematologia", "Oncologia Clínica", "Infectologia",
        "Neurologia", "Geriatria", "Cuidados Paliativos", "Medicina Intensiva", "Medicina de Emergência"
    ],
    "Clínica Cirúrgica": [
        "Cirurgia Geral", "Cirurgia do Aparelho Digestivo", "Cirurgia Vascular", "Cirurgia Torácica",
        "Cirurgia Oncológica", "Coloproctologia", "Urologia", "Cirurgia Pediátrica", "Neurocirurgia", "Anestesiologia"
    ],
    "Pediatria": [
        "Pediatria Geral", "Neonatologia", "Infectologia Pediátrica", "Cardiologia Pediátrica",
        "Pneumologia Pediátrica", "Gastroenterologia Pediátrica", "Neurologia Pediátrica", "Emergências Pediátricas"
    ],
    "Ginecologia e Obstetrícia": [
        "Ginecologia", "Obstetrícia", "Medicina Fetal", "Reprodução Humana"
    ],
    "Medicina Social / Preventiva": [
        "Epidemiologia", "Medicina de Família e Comunidade", "Bioética", "Saúde Coletiva",
        "Políticas de Saúde", "Vigilância em Saúde"
    ]
};

// --- Initialization ---

document.addEventListener('DOMContentLoaded', () => {
    loadDatabase();
    setupNavigation();
    setupFilters();
    loadStats();
});

async function loadDatabase() {
    try {
        if (window.MED_DB) {
            state.questions = window.MED_DB;
            console.log("Loaded from local data.js");
        } else {
            const response = await fetch('database.json');
            if (!response.ok) throw new Error("Failed to load database.json");
            state.questions = await response.json();
            console.log("Loaded from fetch");
        }

        console.log(`Loaded ${state.questions.length} questions.`);

        // Extract Filters Data
        populateUniqueFilter('browse-prova', 'prova');
        populateUniqueFilter('browse-ano', 'ano');
        // Treino Config Filters
        populateUniqueFilter('filter-prova', 'prova');
        populateUniqueFilter('filter-ano', 'ano');

        // Initial render for Browsw View
        state.filteredQuestions = state.questions;
        renderQuestionsList();

        updateHubStats();

        // Populate Filter Dropdowns (Areas)
        populateAreaDropdown('filter-area');
        populateAreaDropdown('browse-area');

    } catch (error) {
        console.error(error);
        document.querySelector('#questions-list').innerHTML = `<p style="color:red">Erro ao carregar banco de dados: ${error.message}</p>`;
    }
}

function populateUniqueFilter(selectId, field) {
    const select = document.getElementById(selectId);
    const values = [...new Set(state.questions.map(q => q[field]))].sort().filter(v => v); // Unique, sort, non-empty

    values.forEach(val => {
        const opt = document.createElement('option');
        opt.value = val;
        opt.textContent = val;
        select.appendChild(opt);
    });
}

// --- Navigation ---

function setupNavigation() {
    const buttons = document.querySelectorAll('.nav-btn');
    buttons.forEach(btn => {
        btn.addEventListener('click', () => {
            const targetId = btn.getAttribute('data-target');
            navTo(targetId);
        });
    });
}

function navTo(sectionId) {
    if (sectionId === 'corrigir') return alert("Funcionalidade 'Corrigir Erros' em desenvolvimento.");

    // Update Header
    document.querySelectorAll('.nav-btn').forEach(btn => btn.classList.remove('active'));
    const activeBtn = document.querySelector(`.nav-btn[data-target="${sectionId}"]`);
    if (activeBtn) activeBtn.classList.add('active');

    // Show Section
    document.querySelectorAll('.page-section').forEach(sec => {
        sec.classList.remove('section-active');
        sec.classList.add('hidden');
    });

    const targetSection = document.getElementById(sectionId);
    if (targetSection) {
        targetSection.classList.remove('hidden');
        targetSection.classList.add('section-active');
    }

    if (sectionId === 'estatisticas') {
        renderStatisticsPage();
    }
}

// --- Filters & Hierarchy Logic ---

function populateAreaDropdown(selectId) {
    const select = document.getElementById(selectId);
    select.innerHTML = '<option value="">Todas as Áreas</option>';

    Object.keys(hierarchy).forEach(area => {
        const opt = document.createElement('option');
        opt.value = area;
        opt.textContent = area;
        select.appendChild(opt);
    });
}

function updateSubareas(areaSelectId, subareaSelectId) {
    const areaSelect = document.getElementById(areaSelectId);
    const subareaSelect = document.getElementById(subareaSelectId);

    const selectedArea = areaSelect.value;

    // Reset Subarea
    subareaSelect.innerHTML = '<option value="">Todas as Subáreas</option>';
    subareaSelect.disabled = true;

    if (selectedArea && hierarchy[selectedArea]) {
        subareaSelect.disabled = false;
        hierarchy[selectedArea].forEach(sub => {
            const opt = document.createElement('option');
            opt.value = sub;
            opt.textContent = sub;
            subareaSelect.appendChild(opt);
        });
    }
}

function setupFilters() {
    // Treino Config Filters
    document.getElementById('filter-area').addEventListener('change', () => updateSubareas('filter-area', 'filter-subarea'));

    // Browse Questões Filters
    document.getElementById('browse-area').addEventListener('change', () => updateSubareas('browse-area', 'browse-subarea'));

    document.getElementById('browse-filter-btn').addEventListener('click', applyBrowseFilters);

    // Start Treino Button
    document.getElementById('start-treino-btn').addEventListener('click', startPracticeSession);

    // Show/Hide Config Panel
    document.getElementById('btn-treino').addEventListener('click', () => {
        const panel = document.getElementById('config-treino');
        panel.classList.toggle('hidden');
    });
}

function applyBrowseFilters() {
    const prova = document.getElementById('browse-prova').value;
    const ano = document.getElementById('browse-ano').value;
    const area = document.getElementById('browse-area').value;
    const subarea = document.getElementById('browse-subarea').value;
    const search = document.getElementById('browse-search').value.toLowerCase();

    state.currentPage = 1;
    state.filteredQuestions = state.questions.filter(q => {
        if (prova && q.prova !== prova) return false;
        if (ano && q.ano !== ano) return false;
        if (area && q.area !== area) return false;
        if (subarea && q.subarea !== subarea) return false;
        if (search) {
            const content = `${q.enunciado} ${q.tema} ${q.palavrasChave ? q.palavrasChave.join(' ') : ''}`.toLowerCase();
            if (!content.includes(search)) return false;
        }
        return true;
    });

    renderQuestionsList();
}

// --- Rendering Questions List (Browser) ---

function renderQuestionsList() {
    const container = document.getElementById('questions-list');
    container.innerHTML = '';

    // Update count
    const countEl = document.getElementById('browse-count');
    if (countEl) countEl.textContent = state.filteredQuestions.length;

    const start = (state.currentPage - 1) * state.itemsPerPage;
    const end = start + state.itemsPerPage;
    const pageItems = state.filteredQuestions.slice(start, end);

    const totalPages = Math.ceil(state.filteredQuestions.length / state.itemsPerPage) || 1;
    document.getElementById('page-info').textContent = `${state.currentPage} / ${totalPages}`;

    pageItems.forEach(q => {
        const div = document.createElement('div');
        div.className = 'question-item';
        // Click to expand
        div.onclick = (e) => {
            if (e.target.tagName === 'BUTTON') return; // Don't toggle if clicking buttons inside
            div.classList.toggle('expanded');
        };

        div.innerHTML = `
            <div class="question-meta">
                <strong>${q.prova} (${q.ano})</strong> | ${q.area} > ${q.subarea} | Tema: ${q.tema}
                <span style="float:right; font-size: 0.8em; color: #999;">Cliq para expandir ▼</span>
            </div>
            <div class="question-enunciado">${formatText(q.enunciado)}</div>
            
            <div class="card-details">
                <div class="alternatives-preview">
                    <strong>Alternativas:</strong><br>
                    ${q.alternativas.map(alt => `
                        <div style="margin-top: 5px; padding: 5px; background: #f9f9f9; border-radius: 4px;">
                            <b>${alt.letra})</b> ${alt.texto}
                        </div>
                    `).join('')}
                </div>
                <div class="resolution-box" style="margin-top: 15px; padding: 10px; background: #eef; border-left: 4px solid #3498db;">
                    <strong>Resposta: ${q.respostaCorreta}</strong>
                    <hr>
                    <p>${formatText(q.comentarioGeral)}</p>
                    <p><strong>Análise:</strong><br>${formatText(q.analiseAlternativas)}</p>
                    <p><strong>Ponto-Chave:</strong><br>${formatText(q.pontoChave)}</p>
                </div>
            </div>
        `;
        container.appendChild(div);
    });

    // Pagination Listeners
    document.getElementById('prev-page').onclick = () => {
        if (state.currentPage > 1) { state.currentPage--; renderQuestionsList(); }
    };
    document.getElementById('next-page').onclick = () => {
        if (state.currentPage * state.itemsPerPage < state.filteredQuestions.length) { state.currentPage++; renderQuestionsList(); }
    };
}

function formatText(text) {
    if (!text) return '';
    return text.replace(/\n/g, '<br>');
}

// --- Practice Session Logic ---

function startPracticeSession() {
    const prova = document.getElementById('filter-prova').value;
    const ano = document.getElementById('filter-ano').value;
    const area = document.getElementById('filter-area').value;
    const subarea = document.getElementById('filter-subarea').value;
    const qtd = parseInt(document.getElementById('filter-qtd').value) || 10;

    console.log("Starting Practice Session with Filters:", { prova, ano, area, subarea, qtd });

    // Filter Pool
    let pool = state.questions.filter(q => {
        if (prova && q.prova !== prova) return false;
        if (ano && q.ano !== ano) return false;
        if (area && q.area !== area) return false;
        if (subarea && q.subarea !== subarea) return false;
        return true;
    });

    // Shuffle and Slice
    pool.sort(() => 0.5 - Math.random());
    state.currentSession = pool.slice(0, qtd);
    state.currentQuestionIndex = 0;
    state.sessionAnswers = {}; // Reset answers
    state.currentSessionResults = []; // Reset session results

    if (state.currentSession.length === 0) return alert("Nenhuma questão encontrada com esses filtros.");

    // Initial Render
    renderSessionQuestion();

    // Switch View
    document.querySelectorAll('.page-section').forEach(s => s.classList.add('hidden'));
    document.getElementById('session-view').classList.remove('hidden');
    document.getElementById('session-view').classList.add('section-active');
}

function renderSessionQuestion() {
    const q = state.currentSession[state.currentQuestionIndex];
    const container = document.getElementById('current-question-container');
    const total = state.currentSession.length;

    document.getElementById('session-progress').textContent = `Questão ${state.currentQuestionIndex + 1}/${total}`;

    // Reset Controls
    document.getElementById('confirm-btn').classList.remove('hidden');
    document.getElementById('next-question-btn').classList.add('hidden');

    container.innerHTML = `
        <div class="question-meta">
             <strong>${q.prova} (${q.ano})</strong> | ${q.area}
        </div>
        <div class="question-enunciado">${formatText(q.enunciado)}</div>
        <div class="alternatives-list" id="alt-list">
            ${q.alternativas.map((alt, idx) => `
                <div class="alternative-btn" data-idx="${idx}" onclick="selectAlternative(${idx})">
                    <strong>${alt.letra})</strong> ${alt.texto}
                </div>
            `).join('')}
        </div>
        <div id="feedback-area" class="feedback-box hidden"></div>
    `;

    // Bind Confirm
    document.getElementById('confirm-btn').onclick = confirmAnswer;
    document.getElementById('next-question-btn').onclick = nextQuestion;
}

let selectedAltIndex = -1;

function selectAlternative(idx) {
    if (document.getElementById('confirm-btn').classList.contains('hidden')) return; // Already answered

    selectedAltIndex = idx;
    document.querySelectorAll('.alternative-btn').forEach(btn => btn.classList.remove('selected'));
    document.querySelector(`.alternative-btn[data-idx="${idx}"]`).classList.add('selected');
}

function confirmAnswer() {
    if (selectedAltIndex === -1) return alert("Selecione uma alternativa.");

    const q = state.currentSession[state.currentQuestionIndex];
    const correctLetra = q.respostaCorreta.trim().toUpperCase();
    const selectedLetra = q.alternativas[selectedAltIndex].letra.trim().toUpperCase();

    const isCorrect = selectedLetra === correctLetra;

    // Record Result for Session Summary
    state.currentSessionResults.push({
        area: q.area,
        subarea: q.subarea,
        correct: isCorrect
    });

    // UI Feedback
    const alts = document.querySelectorAll('.alternative-btn');
    alts.forEach(btn => {
        const btnLetra = q.alternativas[btn.getAttribute('data-idx')].letra.toUpperCase();
        if (btnLetra === correctLetra) btn.classList.add('correct');
        if (btnLetra === selectedLetra && !isCorrect) btn.classList.add('incorrect');
    });

    // Show Explanation
    const feedback = document.getElementById('feedback-area');
    feedback.innerHTML = `
        <span class="feedback-title">${isCorrect ? '✅ Resposta Correta!' : '❌ Resposta Incorreta'}</span>
        <p>${formatText(q.comentarioGeral)}</p>
        <hr>
        <strong>Análise:</strong>
        <p>${formatText(q.analiseAlternativas)}</p>
        <hr>
        <strong>Ponto-Chave:</strong>
        <p>${formatText(q.pontoChave)}</p>
    `;
    feedback.classList.remove('hidden');

    // Update Global Stats
    updateStats(isCorrect, q);

    // Switch Buttons
    document.getElementById('confirm-btn').classList.add('hidden');
    document.getElementById('next-question-btn').classList.remove('hidden');
}

function nextQuestion() {
    if (state.currentQuestionIndex < state.currentSession.length - 1) {
        state.currentQuestionIndex++;
        selectedAltIndex = -1;
        renderSessionQuestion();
    } else {
        renderSessionSummary();
    }
}

function renderSessionSummary() {
    const results = state.currentSessionResults;
    const total = results.length;
    const correct = results.filter(r => r.correct).length;
    const acc = total ? Math.round((correct / total) * 100) : 0;

    // Breakdown by Area & Subarea
    const breakdown = {};
    results.forEach(r => {
        if (!breakdown[r.area]) breakdown[r.area] = { correct: 0, total: 0, subareas: {} };
        breakdown[r.area].total++;
        if (r.correct) breakdown[r.area].correct++;

        if (r.subarea) {
            if (!breakdown[r.area].subareas[r.subarea]) breakdown[r.area].subareas[r.subarea] = { correct: 0, total: 0 };
            breakdown[r.area].subareas[r.subarea].total++;
            if (r.correct) breakdown[r.area].subareas[r.subarea].correct++;
        }
    });

    const container = document.getElementById('summary-content');
    let breakdownHtml = '';

    Object.keys(breakdown).forEach(area => {
        const b = breakdown[area];
        const areaAcc = Math.round((b.correct / b.total) * 100);

        let subHtml = '';
        Object.keys(b.subareas).forEach(sub => {
            const sb = b.subareas[sub];
            const subAcc = Math.round((sb.correct / sb.total) * 100);
            subHtml += `
                <div class="stat-sub-row">
                    <span>${sub}</span>
                    <span>${subAcc}% (${sb.correct}/${sb.total})</span>
                </div>
            `;
        });

        breakdownHtml += `
            <div class="stat-card">
                <div class="stat-header">
                    <h3>${area}</h3>
                    <span class="badged ${areaAcc >= 70 ? 'good' : 'bad'}">${areaAcc}% (${b.correct}/${b.total})</span>
                </div>
                <div class="stat-details">
                    ${subHtml}
                </div>
            </div>
        `;
    });

    container.innerHTML = `
        <div class="stats-overview">
            <div class="card card-blue no-hover">
                <h3>Resultado Final</h3>
                <p class="stat-big">${acc}%</p>
                <small>${correct} acertos de ${total} questões</small>
            </div>
        </div>
        <h2>Desempenho Detalhado</h2>
        <div class="area-stats-grid">
            ${breakdownHtml}
        </div>
    `;

    // Switch View
    document.querySelectorAll('.page-section').forEach(s => s.classList.add('hidden'));
    document.getElementById('session-summary').classList.remove('hidden');
    document.getElementById('session-summary').classList.add('section-active');
}

function exitSession() {
    if (confirm("Deseja realmente sair da sessão atual?")) {
        navTo('hub');
    }
}

// --- Stats Logic ---

function loadStats() {
    const stored = localStorage.getItem('medAppStats');
    if (stored) {
        const parsed = JSON.parse(stored);
        if (!parsed.logs) parsed.logs = [];
        if (!parsed.aiHistory) parsed.aiHistory = [];
        state.userStats = parsed;
        updateHubStats();
    }
}

function updateStats(isCorrect, question) {
    state.userStats.totalAnswered++;
    if (isCorrect) state.userStats.correctCount++;

    // Push Log with enhanced metadata
    state.userStats.logs.push({
        date: new Date().toISOString(),
        area: question.area,
        subarea: question.subarea,
        theme: question.tema || "Sem tema",
        qId: question.id,
        correct: isCorrect
    });

    localStorage.setItem('medAppStats', JSON.stringify(state.userStats));
    updateHubStats();
}

function updateHubStats() {
    const logs = getFilteredLogs();

    const total = logs.length;
    const correct = logs.filter(l => l.correct).length;
    const acc = total === 0 ? 0 : Math.round((correct / total) * 100);

    const accEl = document.getElementById('hub-general-acc');
    const totalEl = document.getElementById('hub-total-done');

    if (accEl) accEl.textContent = `${acc}%`;
    if (totalEl) totalEl.textContent = total;
}

function setStatsFilter(period) { // 'today', 'week', 'month', 'all'
    state.statsFilter = period;

    // Update UI buttons
    document.querySelectorAll('.filter-pill').forEach(btn => btn.classList.remove('active'));
    document.getElementById(`btn-filter-${period}`).classList.add('active');

    // Refresh Stats View
    renderStatisticsPage();
    updateHubStats(); // Also update Hub as per requirement
}

function getFilteredLogs() {
    const now = new Date();
    const logs = state.userStats.logs || [];

    return logs.filter(l => {
        const d = new Date(l.date);

        if (state.statsFilter === 'all') return true;

        if (state.statsFilter === 'today') {
            return d.getDate() === now.getDate() &&
                d.getMonth() === now.getMonth() &&
                d.getFullYear() === now.getFullYear();
        }

        if (state.statsFilter === 'week') {
            const day = now.getDay() || 7;
            const monday = new Date(now);
            monday.setHours(0, 0, 0, 0);
            monday.setDate(now.getDate() - day + 1);
            return d >= monday;
        }

        if (state.statsFilter === 'month') {
            return d.getMonth() === now.getMonth() &&
                d.getFullYear() === now.getFullYear();
        }

        return true;
    });
}

function clearStatsFiltered() {
    const period = getPeriodLabel();
    if (!confirm(`Tem certeza que deseja apagar permanentemente todas as estatísticas referente ao período: "${period}"?`)) return;

    const now = new Date();
    const logsBefore = state.userStats.logs.length;

    state.userStats.logs = state.userStats.logs.filter(l => {
        const d = new Date(l.date);

        if (state.statsFilter === 'all') return false; // Delete all

        if (state.statsFilter === 'today') {
            const isToday = d.getDate() === now.getDate() &&
                d.getMonth() === now.getMonth() &&
                d.getFullYear() === now.getFullYear();
            return !isToday;
        }

        if (state.statsFilter === 'week') {
            const day = now.getDay() || 7;
            const monday = new Date(now);
            monday.setHours(0, 0, 0, 0);
            monday.setDate(now.getDate() - day + 1);
            return d < monday;
        }

        if (state.statsFilter === 'month') {
            const isThisMonth = d.getMonth() === now.getMonth() &&
                d.getFullYear() === now.getFullYear();
            return !isThisMonth;
        }

        return true;
    });

    const logsAfter = state.userStats.logs.length;
    const deleted = logsBefore - logsAfter;

    // Recalculate global totals (not strictly necessary since we use logs for everything now, but good for sync)
    state.userStats.totalAnswered = state.userStats.logs.length;
    state.userStats.correctCount = state.userStats.logs.filter(l => l.correct).length;

    localStorage.setItem('medAppStats', JSON.stringify(state.userStats));
    renderStatisticsPage();
    updateHubStats();

    alert(`${deleted} registros removidos com sucesso.`);
}

function renderStatisticsPage() {
    const container = document.getElementById('stats-container');
    const logs = getFilteredLogs();

    const total = logs.length;
    const correct = logs.filter(l => l.correct).length;
    const acc = total ? Math.round((correct / total) * 100) : 0;

    // Area Stats
    const areaStats = {};
    logs.forEach(l => {
        if (!areaStats[l.area]) areaStats[l.area] = { correct: 0, total: 0, subareas: {} };
        areaStats[l.area].total++;
        if (l.correct) areaStats[l.area].correct++;

        if (l.subarea) {
            if (!areaStats[l.area].subareas[l.subarea]) areaStats[l.area].subareas[l.subarea] = { correct: 0, total: 0 };
            areaStats[l.area].subareas[l.subarea].total++;
            if (l.correct) areaStats[l.area].subareas[l.subarea].correct++;
        }
    });

    let areaHtml = '';
    const sortedAreas = Object.keys(hierarchy);

    sortedAreas.forEach(area => {
        const s = areaStats[area] || { correct: 0, total: 0, subareas: {} };
        const areaAcc = s.total ? Math.round((s.correct / s.total) * 100) : 0;

        let subHtml = '';
        Object.keys(s.subareas).forEach(sub => {
            const ss = s.subareas[sub];
            const subAcc = ss.total ? Math.round((ss.correct / ss.total) * 100) : 0;
            subHtml += `
                <div class="stat-sub-row">
                    <span>${sub}</span>
                    <span>${subAcc}% (${ss.correct}/${ss.total})</span>
                </div>
            `;
        });

        areaHtml += `
            <div class="stat-card">
                <div class="stat-header" onclick="this.nextElementSibling.classList.toggle('hidden')">
                    <h3>${area}</h3>
                    <span class="badged ${areaAcc >= 70 ? 'good' : 'bad'}">${areaAcc}% (${s.correct}/${s.total})</span>
                </div>
                <div class="stat-details hidden">
                    ${subHtml || '<p style="color:#999; font-size:0.9em; padding:10px;">Sem dados de subárea.</p>'}
                </div>
            </div>
        `;
    });

    container.innerHTML = `
        <div class="stats-overview">
            <div class="card card-blue no-hover">
                <h3>Desempenho (${getPeriodLabel()})</h3>
                <p class="stat-big">${acc}%</p>
                <small>${correct}/${total} Questões</small>
            </div>
        </div>
        
        <h2>Por Área (${getPeriodLabel()})</h2>
        <div class="area-stats-grid">
            ${areaHtml}
        </div>
        
        <div class="ai-section" style="margin-top: 2rem; border-top: 2px solid #000; padding-top: 1rem;">
            <h2>Análise Inteligente</h2>
            <p style="color: #666; margin-bottom: 1rem;">Baseado em registros de: <strong>${getPeriodLabel()}</strong></p>
            <button class="action-btn" onclick="generateAIAnalysis()">Gerar Análise IA</button>
            <div id="ai-output" class="ai-box hidden"></div>
        </div>
    `;
}

function getPeriodLabel() {
    switch (state.statsFilter) {
        case 'today': return 'Hoje';
        case 'week': return 'Essa Semana';
        case 'month': return 'Esse Mês';
        default: return 'Desde Sempre';
    }
}

function generateAIAnalysis() {
    const logs = getFilteredLogs();
    const period = getPeriodLabel();
    const out = document.getElementById('ai-output');

    if (logs.length < 5) {
        out.innerHTML = `<p class="warning-text">⚠️ Poucos dados para análise (${logs.length} questões). Responda mais questões em "${period}" para um diagnóstico preciso.</p>`;
        out.classList.remove('hidden');
        return;
    }

    // --- Data Crunching ---
    const total = logs.length;
    const correct = logs.filter(l => l.correct).length;
    const globalAcc = correct / total;

    const areas = {};
    logs.forEach(l => {
        if (!areas[l.area]) areas[l.area] = { c: 0, t: 0, n: l.area };
        areas[l.area].t++;
        if (l.correct) areas[l.area].c++;
    });

    const areasArr = Object.values(areas).map(a => ({ ...a, acc: a.c / a.t }));
    areasArr.sort((a, b) => a.acc - b.acc);

    const weakestArea = areasArr[0];
    const strongestArea = areasArr[areasArr.length - 1];
    const asymmetry = strongestArea ? (strongestArea.acc - weakestArea.acc) : 0;

    const subareas = {};
    logs.forEach(l => {
        if (l.subarea) {
            if (!subareas[l.subarea]) subareas[l.subarea] = { c: 0, t: 0, n: l.subarea, area: l.area };
            subareas[l.subarea].t++;
            if (l.correct) subareas[l.subarea].c++;
        }
    });

    const subsArr = Object.values(subareas)
        .filter(s => s.t >= 2)
        .map(s => ({ ...s, acc: s.c / s.t }))
        .sort((a, b) => a.acc - b.acc);

    const errors = logs.filter(l => !l.correct);
    const themeErrors = {};
    errors.forEach(l => {
        const theme = l.theme || "Geral";
        themeErrors[theme] = (themeErrors[theme] || 0) + 1;
    });

    const topThemes = Object.entries(themeErrors)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 3)
        .map(e => e[0] + ` (${e[1]} erros)`);

    // --- Text Generation ---
    let diagnosis = "";
    if (globalAcc < 0.5) diagnosis += "Desempenho Crítico. Há lacunas conceituais importantes.";
    else if (globalAcc < 0.75) diagnosis += "Desempenho em Construção. Consistência média, mas com oscilações.";
    else diagnosis += "Desempenho Sólido. Você domina os fundamentos, foco agora é refino.";

    if (asymmetry > 0.4) diagnosis += ` Atenção à assimetria: ${weakestArea.n} está muito abaixo de ${strongestArea.n}.`;

    const priorities = [];
    if (weakestArea) priorities.push(`Prioridade 1: **${weakestArea.n}** (Percentual: ${Math.round(weakestArea.acc * 100)}%)`);
    if (subsArr.length > 0 && subsArr[0].acc < 0.6) priorities.push(`Foco específico: Subárea **${subsArr[0].n}** está crítica.`);
    if (topThemes.length > 0) priorities.push(`Temas problemáticos: ${topThemes.join(', ')}.`);

    const actionPlan = [];
    actionPlan.push(`1. Realizar treino de 20 questões focado exclusivamente em **${weakestArea ? weakestArea.n : 'Geral'}**.`);
    if (subsArr.length > 0) actionPlan.push(`2. Revisar teoria de **${subsArr[0].n}**.`);
    actionPlan.push(`3. Revisar seus erros recentes em temas: ${topThemes.slice(0, 2).join(', ') || 'Variados'}.`);

    const timestamp = new Date().toLocaleString('pt-BR');

    const html = `
        <div class="ai-report">
            <div class="report-header">
                <strong>Data:</strong> ${timestamp} | <strong>Filtro:</strong> ${period}
            </div>
            
            <div class="report-block">
                <h4>🩺 Diagnóstico</h4>
                <p>${diagnosis}</p>
                <p><strong>Global:</strong> ${Math.round(globalAcc * 100)}% de acertos em ${total} questões.</p>
            </div>
            
            <div class="report-block">
                <h4>🎯 Prioridades Objetivas</h4>
                <ul>${priorities.map(p => `<li>${p}</li>`).join('')}</ul>
            </div>
            
            <div class="report-block">
                <h4>📝 Plano de Ação</h4>
                <ul>${actionPlan.map(p => `<li>${p}</li>`).join('')}</ul>
            </div>
            
            ${total < 15 ? `<div class="report-alert">⚠️ <strong>Alerta de Viés:</strong> Amostra pequena (${total} questões). Aumente o volume para conclusões mais robustas.</div>` : ''}
        </div>
    `;

    out.innerHTML = html;
    out.classList.remove('hidden');

    // Save to History
    state.userStats.aiHistory.push({
        date: new Date().toISOString(),
        filter: period,
        text: diagnosis
    });
    localStorage.setItem('medAppStats', JSON.stringify(state.userStats));
}

function exportStats() {
    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(state.userStats, null, 2));
    const downloadAnchorNode = document.createElement('a');
    downloadAnchorNode.setAttribute("href", dataStr);
    downloadAnchorNode.setAttribute("download", "med_app_stats.json");
    document.body.appendChild(downloadAnchorNode);
    downloadAnchorNode.click();
    downloadAnchorNode.remove();
}

// Expose functions to window
window.selectAlternative = selectAlternative;
window.navTo = navTo;
window.exportStats = exportStats;
window.generateAIAnalysis = generateAIAnalysis;
window.setStatsFilter = setStatsFilter;
window.clearStatsFiltered = clearStatsFiltered;
window.exitSession = exitSession;
