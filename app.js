// --- SIMULATION CORE ---
class Patient {
    constructor() { this.reset(); }
    reset(scenario = null) {
        this.scenario = scenario || 'overdose';
        this.vitals = { hr: 48, bp_sys: 85, bp_dia: 55, spo2: 82, rr: 6, gcs: 3, co2: 32, bg: 5.4 };
        this.statusMsg = "Pacient v bezvědomí, cyanóza rtů, mělké dýchání.";
        this.pupilsMsg = "Zornice: Myóza (špendlíkové), minimální reakce."; // Default for Overdose

        this.anamnesis = {
            overdose: { s: "Jen... spát...", a: "Nevím...", m: "Prášky na spaní.", p: "Deprese.", l: "Nepamatuju si.", e: "Byl jsem smutný..." },
            hypo: { s: "Je mi... divně...", a: "Ne.", m: "Inzulín.", p: "Cukrovka.", l: "Nestihl jsem snídani.", e: "Šel jsem si zaběhat." },
            sepsis: { s: "Všechno mě bolí... zima...", a: "Pyl.", m: "Nic.", p: "Před týdnem operace.", l: "Čaj.", e: "Horečka od rána." },
            anaphylaxis: { s: "Nemůžu... dýchat...", a: "Ořechy.", m: "Epipen.", p: "Alergie.", l: "Sušenka.", e: "Park." }
        };

        if (scenario === 'hypo') { 
            this.vitals = { hr: 110, bp_sys: 105, bp_dia: 65, spo2: 96, rr: 14, gcs: 3, co2: 38, bg: 1.8 }; 
            this.statusMsg = "Bezvědomí, opocen, bledost.";
            this.pupilsMsg = "Zornice: Izokorie, reagují na osvit.";
        }
        else if (scenario === 'sepsis') { 
            this.vitals = { hr: 132, bp_sys: 75, bp_dia: 40, spo2: 91, rr: 24, gcs: 12, co2: 28, bg: 6.8 }; 
            this.statusMsg = "Zmatenost, horkost, tachypnoe.";
            this.pupilsMsg = "Zornice: Izokorie, mydriáza, reagují.";
        }
        else if (scenario === 'anaphylaxis') { 
            this.vitals = { hr: 125, bp_sys: 82, bp_dia: 48, spo2: 87, rr: 28, gcs: 14, co2: 42, bg: 5.6 }; 
            this.statusMsg = "Dušnost, otok, pískoty.";
            this.pupilsMsg = "Zornice: Izokorie, reagují na osvit.";
        }

        this.activeModifiers = [];
        this.devices = { spo2: false, nibp: false, leads: false, co2: false, glu: false };
        this.isMeasuringBP = false; this.lastBP = "--/--"; this.lastBG = "--"; this.bpTimer = 0;
        this.inventory = []; this.history = []; this.hasIV = false; this.isIntubated = false;
        this.isCPRActive = false; this.isDead = false; this.deathTimer = 0;
        this.isTransporting = false; this.transportTime = 0; this.shockArtifact = 0;
    }
    logAction(action) { this.history.push({ action, time: Date.now() }); }
    update() {
        if (this.isDead) { this.vitals.hr = 0; this.vitals.bp_sys = 0; this.vitals.bp_dia = 0; this.vitals.spo2 = 0; return; }
        if (this.shockArtifact > 0) this.shockArtifact--;
        if (this.isCPRActive) { this.vitals.spo2 += 0.05; this.vitals.bp_sys = 65 + (Math.random() * 15); this.vitals.bp_dia = 35 + (Math.random() * 10); }
        else {
            if (!this.isIntubated && this.vitals.rr < 8) { this.vitals.spo2 -= 0.15; this.vitals.co2 += 0.15; }
            else if (this.isIntubated) { this.vitals.spo2 += 0.25; this.vitals.co2 = 35 + (Math.random() * 2); }
            if (this.vitals.spo2 < 75 || this.vitals.bp_sys < 60) { this.vitals.hr -= 0.2; this.deathTimer++; }
            else this.deathTimer = Math.max(0, this.deathTimer - 0.5);
            if (this.deathTimer > 90 || this.vitals.hr < 10) this.isDead = true;
        }
        this.activeModifiers = this.activeModifiers.filter(mod => { mod.duration--; for (let stat in mod.effect) this.vitals[stat] += mod.effect[stat]; return mod.duration > 0; });
        if (this.isMeasuringBP) { this.bpTimer++; if (this.bpTimer >= 10) { this.isMeasuringBP = false; this.bpTimer = 0; this.lastBP = `${Math.round(this.vitals.bp_sys)}/${Math.round(this.vitals.bp_dia)}`; } }
        this.vitals.spo2 = Math.min(100, Math.max(0, this.vitals.spo2)); this.vitals.bg = Math.max(0.1, this.vitals.bg);
        if (this.isTransporting && this.transportTime > 0) this.transportTime--;
    }
    getVitals() {
        return { hr: (this.devices.leads) ? (this.isDead ? "0" : (this.isCPRActive ? "CPR" : Math.round(this.vitals.hr))) : "--", spo2: this.devices.spo2 ? Math.round(this.vitals.spo2) : "--", co2: this.devices.co2 ? Math.round(this.vitals.co2) : "--", bg: this.lastBG, bp: this.lastBP, isMeasuringBP: this.isMeasuringBP, gcs: Math.round(this.vitals.gcs), isDead: this.isDead, raw: this.vitals, status: this.statusMsg, transportTime: this.transportTime, isTransporting: this.isTransporting };
    }
}

const Simulation = {
    patient: new Patient(),
    interval: null,
    start(onUpdate) {
        if (this.interval) clearInterval(this.interval);
        this.interval = setInterval(() => { this.patient.update(); onUpdate(this.patient.getVitals()); }, 1000);
    }
};

const elements = {
    startScreen: document.getElementById('start-screen'),
    handoverModal: document.getElementById('handover-modal'),
    debriefScreen: document.getElementById('debrief-screen'),
    historyModal: document.getElementById('history-modal'),
    mainUi: document.getElementById('main-ui'),
    randomCaseBtn: document.getElementById('btn-random-case'),
    nextCaseBtn: document.getElementById('btn-next-case'),
    debriefCloseBtn: document.getElementById('btn-debrief-close'),
    debriefContent: document.getElementById('debrief-content'),
    debriefTitle: document.getElementById('debrief-title'),
    transportTimer: document.getElementById('transport-timer'),
    vitals: { hr: document.getElementById('v-hr'), spo2: document.getElementById('v-spo2'), co2: document.getElementById('v-co2'), bg: document.getElementById('v-glu'), bp: document.getElementById('v-bp'), gcs: document.getElementById('p-gcs'), bpStatus: document.getElementById('bp-status') },
    log: document.getElementById('event-log'),
    inventory: document.getElementById('inventory-list'),
    drugModal: document.getElementById('drug-modal'),
    openModalBtn: document.getElementById('open-drug-modal'),
    closeModalBtn: document.getElementById('close-modal'),
    finishPrepBtn: document.getElementById('finish-prep'),
    patientStatus: document.getElementById('p-status'),
    hwNibpBtn: document.getElementById('hw-nibp'),
    hwShockBtn: document.getElementById('hw-shock'),
    historyCloseBtn: document.getElementById('close-history'),
    qResponse: document.getElementById('q-response'),
    handoverDiag: document.getElementById('handover-diag'),
    handoverText: document.getElementById('handover-text'),
    submitHandoverBtn: document.getElementById('btn-submit-handover')
};

function addLog(msg) {
    if (!elements.log) return;
    const line = document.createElement('div');
    line.className = 'log-line';
    if (msg.includes("CHYBA") || msg.includes("ZEMŘEL") || msg.includes("PROHRA")) line.style.color = "var(--lp-red)";
    if (msg.includes("VÝHRA")) line.style.color = "#2ecc71";
    line.innerHTML = `<span class="time">${new Date().toLocaleTimeString()}</span> ${msg}`;
    elements.log.prepend(line);
}

let gameEnded = false;

function evaluateHandover() {
    const p = Simulation.patient;
    const diag = elements.handoverDiag.value;
    const text = elements.handoverText.value.toLowerCase();
    let report = [];

    // 1. Diagnosis
    if (diag === p.scenario) report.push("✅ <span style='color:#2ecc71'>DIAGNÓZA: Správně určena.</span>");
    else report.push(`❌ <span style='color:var(--lp-red)'>DIAGNÓZA: Chybně určena. Pacient měl ${p.scenario.toUpperCase()}.</span>`);

    // 2. Text Analysis (Keywords)
    const keywords = {
        overdose: { required: ["naloxon", "opioid"], optional: ["zornice", "dýchání", "bezvědomí"] },
        hypo: { required: ["glukóza", "cukr"], optional: ["glykémie", "diabetes", "inzulín"] },
        sepsis: { required: ["tekutiny", "ringer"], optional: ["šok", "horečka", "infekce"] },
        anaphylaxis: { required: ["adrenalin", "alergie"], optional: ["otok", "dušnost", "šok"] }
    };

    const keys = keywords[p.scenario];
    const missingReq = keys.required.filter(k => !text.includes(k));
    const foundOpt = keys.optional.filter(k => text.includes(k));

    if (missingReq.length === 0) report.push("✅ <span style='color:#2ecc71'>HLÁŠENÍ: Obsahuje klíčové léčebné postupy.</span>");
    else report.push(`❌ <span style='color:var(--lp-red)'>HLÁŠENÍ: Zapomněl jste zmínit: ${missingReq.join(", ")}.</span>`);

    if (foundOpt.length > 0) report.push(`ℹ️ DOPLNĚNÍ: Dobře, že jste zmínil i: ${foundOpt.join(", ")}.`);

    if (text.length < 30) report.push("⚠️ <span style='color:var(--lp-yellow)'>VAROVÁNÍ: Zpráva je příliš stručná, příště buďte konkrétnější.</span>");

    elements.debriefTitle.textContent = p.isDead ? "VYHODNOCENÍ - PROHRA" : "VYHODNOCENÍ - VÝHRA";
    elements.debriefContent.innerHTML = report.map(line => `<p style="margin-bottom:10px;">${line}</p>`).join("");
    elements.debriefScreen.classList.remove('hidden');
}

function updateUI(vitals) {
    if (gameEnded) return;
    if (vitals.isDead) { gameEnded = true; addLog("PACIENT ZEMŘEL."); elements.handoverModal.classList.remove('hidden'); return; }
    if (vitals.isTransporting && vitals.transportTime <= 0) { gameEnded = true; addLog("TRANSPORT DOKONČEN."); elements.handoverModal.classList.remove('hidden'); return; }
    Object.keys(elements.vitals).forEach(k => { if (elements.vitals[k] && vitals[k]) elements.vitals[k].textContent = vitals[k]; });
    if (elements.vitals.bpStatus) elements.vitals.bpStatus.textContent = vitals.isMeasuringBP ? 'MĚŘENÍ...' : 'PŘIPRAVENO';
    if (vitals.isTransporting) elements.transportTimer.textContent = `PŘEDÁNÍ ZA: ${vitals.transportTime}s`;
    if (elements.patientStatus) elements.patientStatus.textContent = vitals.status;
}

function renderInventory() {
    if (!elements.inventory) return;
    elements.inventory.innerHTML = '';
    Simulation.patient.inventory.forEach((s, index) => {
        const card = document.createElement('div');
        card.className = 'inventory-item';
        card.innerHTML = `<div style="font-size:0.7rem; color:var(--lp-yellow);">${s.label} (${s.remainingVolume}ml zbývá)</div><div style="display:flex; gap:5px; align-items:center;"><input type="number" value="1" min="1" max="${s.remainingVolume}" class="lp-input" style="width:40px; font-size:0.7rem;"><button class="lp-btn tiny" style="flex:1;">PODAT</button></div>`;
        const btn = card.querySelector('button');
        const input = card.querySelector('input');
        btn.onclick = () => {
            if (!Simulation.patient.hasIV) { addLog("CHYBA: Chybí I.V. vstup!"); return; }
            const amount = parseFloat(input.value);
            if (isNaN(amount) || amount <= 0 || amount > s.remainingVolume) return;
            const ratio = amount / s.totalVolume;
            applyDrugEffect(s.drug, ratio);
            s.remainingVolume -= amount;
            Simulation.patient.logAction(`Podáno ${amount}ml ${s.drug}`);
            addLog(`Podáno: ${amount}ml ${s.drug}`);
            if (s.remainingVolume <= 0) Simulation.patient.inventory.splice(index, 1);
            renderInventory();
        };
        elements.inventory.appendChild(card);
    });
}

function applyDrugEffect(drug, ratio) {
    const p = Simulation.patient;
    if (drug === 'Noradrenalin') p.activeModifiers.push({ effect: { bp_sys: 2.0 * ratio, bp_dia: 1.5 * ratio, hr: 0.2 * ratio }, duration: 120 });
    else if (drug === 'Naloxon') p.activeModifiers.push({ effect: { gcs: 0.4 * ratio, rr: 0.4 * ratio, spo2: 0.2 * ratio }, duration: 180 });
    else if (drug === 'Adrenalin') p.activeModifiers.push({ effect: { hr: 0.8 * ratio, bp_sys: 3.0 * ratio, bp_dia: 2.0 * ratio }, duration: 120 });
    else if (drug.includes("Glukóza")) p.activeModifiers.push({ effect: { bg: 1.5 * ratio, gcs: 0.4 * ratio }, duration: 60 });
    else if (drug === 'Ringer') p.activeModifiers.push({ effect: { bp_sys: 0.4 * ratio, bp_dia: 0.3 * ratio }, duration: 300 });
}

const canvases = { ecg: document.getElementById('ecg-canvas'), pleth: document.getElementById('pleth-canvas'), co2: document.getElementById('co2-canvas') };
const contexts = {};
let xPos = 0;

function getECGValue(x, hr) {
    if (Simulation.patient.isDead) return 50;
    const cycle = (60 * 60) / hr; const phase = (x % cycle) / cycle;
    let y = 0;
    if (phase > 0.1 && phase < 0.2) y = -5 * Math.sin((phase - 0.1) * 10 * Math.PI);
    if (phase > 0.3 && phase < 0.32) y = 10;
    if (phase > 0.32 && phase < 0.35) y = -50;
    if (phase > 0.35 && phase < 0.38) y = 20;
    if (phase > 0.6 && phase < 0.8) y = -10 * Math.sin((phase - 0.6) * 5 * Math.PI);
    return y + 50;
}

function draw() {
    const hr = Simulation.patient.vitals.hr; const rr = Simulation.patient.vitals.rr; const step = 2.5;
    if (Simulation.patient.devices.leads && contexts.ecg) {
        contexts.ecg.strokeStyle = Simulation.patient.isDead ? '#ff4444' : '#2ecc71'; contexts.ecg.lineWidth = 2;
        let y = 50;
        if (Simulation.patient.shockArtifact > 0) y = (Math.random() > 0.5 ? -100 : 200);
        else if (Simulation.patient.isCPRActive) { const cprPhase = (xPos % 30) / 30; y = 50 + (cprPhase < 0.5 ? -40 : 40) + (Math.random() * 10); }
        else y = getECGValue(xPos, hr);
        contexts.ecg.beginPath(); if (window.lastY_ecg === undefined) window.lastY_ecg = 50;
        contexts.ecg.moveTo(xPos - step, window.lastY_ecg); contexts.ecg.lineTo(xPos, y); contexts.ecg.stroke();
        window.lastY_ecg = y;
    }
    if (Simulation.patient.devices.spo2 && contexts.pleth) {
        contexts.pleth.strokeStyle = '#3498db'; contexts.pleth.lineWidth = 2;
        const y = 50 + Math.sin(xPos * 0.1) * 15;
        contexts.pleth.beginPath(); if (window.lastY_pleth === undefined) window.lastY_pleth = 50;
        contexts.pleth.moveTo(xPos - step, window.lastY_pleth); contexts.pleth.lineTo(xPos, y); contexts.pleth.stroke();
        window.lastY_pleth = y;
    }
    if (Simulation.patient.devices.co2 && contexts.co2) {
        contexts.co2.strokeStyle = '#f1c40f'; contexts.co2.lineWidth = 2;
        const cycle = (60 * 60) / rr; const phase = (xPos % cycle) / cycle;
        const y = (phase > 0.4 && phase < 0.8) ? 30 : 80;
        contexts.co2.beginPath(); if (window.lastY_co2 === undefined) window.lastY_co2 = 80;
        contexts.co2.moveTo(xPos - step, window.lastY_co2); contexts.co2.lineTo(xPos, y); contexts.co2.stroke();
        window.lastY_co2 = y;
    }
    xPos += step; const width = canvases.ecg ? canvases.ecg.width : 1000;
    if (xPos > width) { xPos = 0; Object.keys(contexts).forEach(k => { contexts[k].clearRect(0, 0, width, 100); window[`lastY_${k}`] = undefined; }); }
    requestAnimationFrame(draw);
}

function init() {
    function startNewCase() {
        gameEnded = false; elements.nextCaseBtn.classList.add('hidden'); elements.debriefScreen.classList.add('hidden'); elements.handoverModal.classList.add('hidden');
        elements.handoverText.value = ""; elements.handoverDiag.value = "";
        const scenarios = ['overdose', 'hypo', 'sepsis', 'anaphylaxis'];
        Simulation.patient.reset(scenarios[Math.floor(Math.random() * scenarios.length)]);
        elements.startScreen.classList.add('hidden'); elements.mainUi.classList.remove('hidden');
        Object.keys(canvases).forEach(k => { if (canvases[k]) { contexts[k] = canvases[k].getContext('2d'); canvases[k].width = canvases[k].parentElement.clientWidth; canvases[k].height = 100; contexts[k].clearRect(0, 0, canvases[k].width, 100); }});
        document.querySelectorAll('.lp-btn.active').forEach(b => b.classList.remove('active'));
        addLog("Výjezd zahájen."); Simulation.start(updateUI); xPos = 0;
    }

    elements.randomCaseBtn.onclick = startNewCase;
    elements.nextCaseBtn.onclick = startNewCase;
    elements.debriefCloseBtn.onclick = () => { elements.debriefScreen.classList.add('hidden'); elements.startScreen.classList.remove('hidden'); elements.mainUi.classList.add('hidden'); };
    elements.submitHandoverBtn.onclick = () => { elements.handoverModal.classList.add('hidden'); evaluateHandover(); };

    if (elements.hwNibpBtn) elements.hwNibpBtn.onclick = () => { if (gameEnded) return; Simulation.patient.isMeasuringBP = true; addLog("NIBP..."); };
    if (elements.hwShockBtn) elements.hwShockBtn.onclick = () => { if (gameEnded) return; Simulation.patient.shockArtifact = 10; addLog("VÝBOJ!"); };

    document.querySelectorAll('.lp-btn[data-action]').forEach(btn => {
        btn.onclick = () => {
            if (gameEnded) return;
            const action = btn.dataset.action; Simulation.patient.logAction(action);
            if (action.startsWith('connect_')) { Simulation.patient.devices[action.replace('connect_', '')] = true; btn.classList.add('active'); }
            else if (action === 'iv_access') { Simulation.patient.hasIV = true; btn.classList.add('active'); }
            else if (action === 'measure_glu') { Simulation.patient.lastBG = Simulation.patient.vitals.bg.toFixed(1); addLog(`GLUKOMETR: ${Simulation.patient.lastBG}`); btn.classList.add('active'); }
            else if (action === 'talk_to_patient') addLog(Simulation.patient.vitals.gcs <= 3 ? "Bez reakce." : "Pacient reaguje.");
            else if (action === 'ask_history') { if (Simulation.patient.vitals.gcs <= 8) addLog("Nelze."); else elements.historyModal.classList.remove('hidden'); }
            else if (action === 'cpr_start') { Simulation.patient.isCPRActive = !Simulation.patient.isCPRActive; btn.textContent = Simulation.patient.isCPRActive ? "Stop KPR" : "KPR"; }
            else if (action === 'transport_start') { Simulation.patient.isTransporting = true; Simulation.patient.transportTime = 90; btn.classList.add('active'); }
            else if (action === 'check_pupils') addLog(Simulation.patient.pupilsMsg);
        };
    });

    document.querySelectorAll('.q-btn').forEach(btn => { btn.onclick = () => { elements.qResponse.textContent = Simulation.patient.anamnesis[Simulation.patient.scenario][btn.dataset.q]; }; });
    elements.historyCloseBtn.onclick = () => elements.historyModal.classList.add('hidden');
    elements.openModalBtn.onclick = () => elements.drugModal.classList.remove('hidden');
    elements.closeModalBtn.onclick = () => elements.drugModal.classList.add('hidden');

    const inputDose = document.getElementById('input-dose'); const inputSize = document.getElementById('input-size');
    const state = { selectedDrug: null, selectedDose: null };
    function checkReady() { if (state.selectedDrug && state.selectedDose) elements.finishPrepBtn.classList.remove('hidden'); else elements.finishPrepBtn.classList.add('hidden'); }
    inputDose.oninput = () => { state.selectedDose = inputDose.value; checkReady(); };
    document.querySelectorAll('[data-preset-dose]').forEach(btn => { btn.onclick = () => { inputDose.value = btn.dataset.presetDose; state.selectedDose = inputDose.value; checkReady(); };});
    document.querySelectorAll('.option-btn[data-drug]').forEach(btn => { btn.onclick = () => { document.querySelectorAll('.option-btn[data-drug]').forEach(b => b.classList.remove('selected')); btn.classList.add('selected'); state.selectedDrug = btn.dataset.drug; checkReady(); };});
    elements.finishPrepBtn.onclick = () => {
        const dose = parseFloat(state.selectedDose); const size = parseFloat(inputSize.value || 1);
        Simulation.patient.inventory.push({ drug: state.selectedDrug, label: `${state.selectedDrug} ${dose}${state.selectedDrug.includes('Gluk')?'ml':'mg'}`, totalDose: dose, totalVolume: size, remainingVolume: size });
        renderInventory(); elements.drugModal.classList.add('hidden');
    };
    draw();
}
window.onload = init;
