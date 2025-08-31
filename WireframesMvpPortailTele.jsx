'use client';
import React, { useMemo, useState, useEffect } from "react";

/**
 * Wireframes MVP — Portail Télé (React mockups)
 * v0.48 — Fixes build errors + safe JSX + smoke tests
 *
 * Fixes
 * - Resolved "Unterminated template" by completing the CSS template string.
 * - Removed stray top‑level code that caused "return outside of function".
 * - Restored missing helpers/derived state (miniDays, builderSubteams, timeSlots, callsheetsForUserAndDate).
 * - Kept existing behavior; added non‑breaking smoke tests (console).
 *
 * Features (unchanged)
 * - Schedule builder by sous‑équipe with anti‑overlap per sous‑équipe
 * - Milestones (Début/Fin) have zero duration and never overlap
 * - Auto‑adjust HH:00 → (HH‑1):59 for end times
 * - Edit / Delete / Duplicate to one or all other sous‑équipes
 */

// -----------------------------
// Sample domain data (static demo)
// -----------------------------
const CURRENT_USER_ID = "u-1";

const PRODUCTIONS = [
  { id: "p-a", title: "Série A", color: "#d7263d" },
  { id: "p-b", title: "Série B", color: "#5b8def" },
  { id: "p-c", title: "Doc C", color: "#19a974" },
];

const CALENDARS = [
  { id: "c-a", title: "Principal A", productionId: "p-a" },
  { id: "c-b", title: "Secondaire B", productionId: "p-b" },
  { id: "c-c", title: "Tournage Doc", productionId: "p-c" },
];

const WORKDAYS = [
  { id: "wd-2025-09-14", calendarId: "c-c", date: "2025-09-14" },
  { id: "wd-2025-09-18", calendarId: "c-a", date: "2025-09-18" },
  { id: "wd-2025-09-26", calendarId: "c-c", date: "2025-09-26" },
];

const ACTIONS = [
  { id: "act-1", title: "Générer les feuilles de service", productionId: "p-a", calendarId: "c-a", date: "2025-09-18" },
  { id: "act-2", title: "Réunir signatures des feuilles de temps", productionId: "p-b", calendarId: "c-b", date: "2025-09-18" },
  { id: "act-3", title: "Envoyer rappel \"Appel 07:00\"", productionId: "p-c", calendarId: "c-c", date: "2025-09-18" },
  { id: "act-4", title: "Valider permissions de tournage (Ville)", productionId: "p-a", calendarId: "c-a", date: "2025-09-18" },
];

const CALLSHEETS = [
  { id: "cs-1", userId: CURRENT_USER_ID, workDayId: "wd-2025-09-18", pdfUrl: "#", status: "pending" },
  { id: "cs-2", userId: CURRENT_USER_ID, workDayId: "wd-2025-09-14", pdfUrl: "#", status: "signed" },
];

const SUBTEAMS = [
  { id: "st-camA", title: "Cam A", calendarId: "c-a", color: "#d7263d" },
  { id: "st-son1", title: "Son 1", calendarId: "c-a", color: "#5b8def" },
  { id: "st-elec", title: "Élec", calendarId: "c-a", color: "#19a974" },
  { id: "st-cb-cam", title: "Cam B", calendarId: "c-b", color: "#5b8def" },
  { id: "st-doc", title: "Doc Unit", calendarId: "c-c", color: "#19a974" },
];

const BLOCK_TYPE_OPTIONS = [
  { value: 'debut', label: 'Début de journée' },
  { value: 'travail', label: 'Travail' },
  { value: 'transport', label: 'Transport' },
  { value: 'pause', label: 'Pause repas' },
  { value: 'fin', label: 'Fin de journée' },
];

const ACTION_TYPES = [
  "Installation",
  "Tournage",
  "Désinstallation",
  "Transport",
  "Repérage",
  "Montage offline",
  "Assemblage",
  "Colorisation",
  "Montage Online",
  "Mix sonore",
];

// -----------------------------
// Utilities (pure functions)
// -----------------------------
const DAYS_FR = ["dim.","lun.","mar.","mer.","jeu.","ven.","sam."];
const MONTHS_FR_SHORT = ["janv.","févr.","mars","avr.","mai","juin","juill.","août","sept.","oct.","nov.","déc."];

function formatDateFr(iso) {
  const d = new Date(iso);
  const dow = DAYS_FR[d.getDay()];
  const day = d.getDate();
  const month = MONTHS_FR_SHORT[d.getMonth()];
  const year = d.getFullYear();
  return `${dow} ${day} ${month} ${year}`;
}

function getProduction(prodId) { return PRODUCTIONS.find(p => p.id === prodId); }
function workDayByDate(iso) { return WORKDAYS.find(w => w.date === iso) || null; }
function addDays(iso, delta) {
  const d = new Date(iso); d.setDate(d.getDate() + delta);
  const y = d.getFullYear(); const m = String(d.getMonth()+1).padStart(2,"0"); const day = String(d.getDate()).padStart(2,"0");
  return `${y}-${m}-${day}`;
}

function uniqueCalendarsForUser(userId) {
  const set = new Set();
  for (const cs of CALLSHEETS) {
    if (cs.userId !== userId) continue;
    const wd = WORKDAYS.find(w => w.id === cs.workDayId);
    if (wd) set.add(wd.calendarId);
  }
  return Array.from(set);
}
function calendarsFromIds(ids) { return CALENDARS.filter(c => ids.includes(c.id)); }
function calendarsByProduction(prodId) { return CALENDARS.filter(c => c.productionId === prodId).map(c => c.id); }
function uniqueProductionsForUser(userId) {
  const set = new Set();
  for (const cs of CALLSHEETS) {
    if (cs.userId !== userId) continue;
    const wd = WORKDAYS.find(w => w.id === cs.workDayId); if (!wd) continue;
    const cal = CALENDARS.find(c => c.id === wd.calendarId); if (cal) set.add(cal.productionId);
  }
  return Array.from(set);
}
function calendarsForUserByProduction(userId, prodId) {
  const set = new Set();
  for (const cs of CALLSHEETS) {
    if (cs.userId !== userId) continue;
    const wd = WORKDAYS.find(w => w.id === cs.workDayId); if (!wd) continue;
    const cal = CALENDARS.find(c => c.id === wd.calendarId); if (cal && cal.productionId === prodId) set.add(cal.id);
  }
  return Array.from(set);
}

function isValidTimeRange(start, end) {
  const re = /^\d{2}:\d{2}$/; if (!re.test(start) || !re.test(end)) return false; return end > start;
}

function hmToMin(hm) { const [h,m] = hm.split(":" ).map(Number); return h*60 + m; }
function minToHm(min) { const h = Math.floor(min/60); const m = min%60; return `${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}`; }
function makeSlots(start, end, stepMin = 30) {
  const out = []; let t = hmToMin(start); const endM = hmToMin(end);
  while (t <= endM) { out.push(minToHm(t)); t += stepMin; } return out;
}
function hexToRgba(hex, a = 0.18) {
  const m = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  if (!m) return `rgba(0,0,0,${a})`; const r = parseInt(m[1],16), g = parseInt(m[2],16), b = parseInt(m[3],16);
  return `rgba(${r},${g},${b},${a})`;
}

const BASE_TIME = '06:00';
const STEP_MIN = 30;

function spanIndices(start, end, base = BASE_TIME, step = STEP_MIN) {
  const s = Math.max(0, Math.floor((hmToMin(start) - hmToMin(base)) / step));
  const eRaw = Math.ceil((hmToMin(end) - hmToMin(base)) / step);
  const e = Math.max(s + 1, eRaw);
  return [s, e];
}

function adjustEndBoundary(end) {
  const parts = end.split(":" ); const h = parseInt(parts[0],10); const m = parseInt(parts[1],10);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return end;
  if (m === 0 && h > 0) { const hh = String(h-1).padStart(2,'0'); return `${hh}:59`; }
  return end;
}

function isMilestone(type) { return type === 'debut' || type === 'fin'; }
function derivedEndForType(start, end, type) { if (isMilestone(type)) return start; return adjustEndBoundary(end); }

function rangesOverlap(aStart, aEnd, bStart, bEnd) {
  const as = hmToMin(aStart), ae = hmToMin(aEnd), bs = hmToMin(bStart), be = hmToMin(bEnd);
  return Math.max(as, bs) < Math.min(ae, be);
}
function wouldOverlap(list, cand, ignoreId) {
  if (isMilestone(cand.type)) return false;
  return list.some(b => (
    b.subteamId === cand.subteamId && b.id !== ignoreId && !isMilestone(b.type) && rangesOverlap(cand.start, cand.end, b.start, b.end)
  ));
}

// -----------------------------
// Smoke tests (console only)
// -----------------------------
function runSmokeTests() {
  try {
    const r = [];
    // Time/format helpers
    if (hmToMin('07:30') === 450) r.push('hmToMin 07:30 = 450');
    if (minToHm(450) === '07:30') r.push('minToHm 450 = 07:30');
    const slots = makeSlots('06:00','07:00',30); if (slots[0]==='06:00' && slots[2]==='07:00') r.push('makeSlots inclusive ok');
    if (adjustEndBoundary('14:00') === '13:59' && adjustEndBoundary('14:30') === '14:30') r.push('adjustEndBoundary ok');

    // Overlap logic
    const base = [
      { id:'a', subteamId:'st-camA', start:'07:00', end:'12:00', type:'travail' },
      { id:'b', subteamId:'st-camA', start:'13:00', end:'18:00', type:'travail' },
    ];
    if (rangesOverlap('11:30','12:00','07:00','12:00')) r.push('rangesOverlap true #1');
    if (!rangesOverlap('12:00','13:00','07:00','12:00')) r.push('rangesOverlap false border');
    if (wouldOverlap(base, { id:'x', subteamId:'st-camA', start:'11:45', end:'12:15', type:'travail' })) r.push('wouldOverlap same ST true');
    if (!wouldOverlap(base, { id:'y', subteamId:'st-camA', start:'12:00', end:'13:00', type:'travail' })) r.push('wouldOverlap border false');
    if (!wouldOverlap(base, { id:'z', subteamId:'st-elec', start:'11:45', end:'12:15', type:'travail' })) r.push('wouldOverlap other ST false');
    if (!wouldOverlap(base, { id:'m', subteamId:'st-camA', start:'07:00', end:'07:00', type:'debut' })) r.push('milestones ignore overlap');

    // Data filters
    const ca = calendarsByProduction('p-a'); const cb = calendarsByProduction('p-b'); const cc = calendarsByProduction('p-c');
    if (ca.length===1 && ca[0]==='c-a' && cb[0]==='c-b' && cc[0]==='c-c') r.push('calendarsByProduction ok');

    console.log('✓ Smoke tests (', r.length, '):\n - ' + r.join('\n - '));
  } catch (e) {
    console.warn('Smoke tests failed:', e);
  }
}
if (typeof window !== 'undefined') setTimeout(runSmokeTests, 0);

// -----------------------------
// Component
// -----------------------------
export default function WireframesMvpPortailTele() {
  const [tab, setTab] = useState("sommaire"); // 'sommaire' | 'affectation'
  const [selectedDate, setSelectedDate] = useState("2025-09-18");
  const [selectedCalId, setSelectedCalId] = useState("c-a");
  const [prodFilter, setProdFilter] = useState('ALL');
  const [actProdId, setActProdId] = useState('p-a');
  const [actCalId, setActCalId] = useState('c-a');
  const [actType, setActType] = useState(ACTION_TYPES[0]);
  const [actDate, setActDate] = useState('2025-09-18');
  const [actMode, setActMode] = useState('action'); // 'action' | 'sousEquipe'
  const [actTitle, setActTitle] = useState('');
  const [actDetailed, setActDetailed] = useState(false);

  // Schedule builder state
  const [blocks, setBlocks] = useState([
    { id: 'blk1', subteamId: 'st-camA', start: '07:00', end: '12:00', type: 'travail', title: 'Pré-light' },
    { id: 'blk2', subteamId: 'st-camA', start: '13:00', end: '18:00', type: 'travail', title: 'Tournage' },
  ]);
  const [newType, setNewType] = useState('travail');
  const [newTitle, setNewTitle] = useState('');
  const [newSubteam, setNewSubteam] = useState('');
  const [newStart, setNewStart] = useState('07:00');
  const [newEnd, setNewEnd] = useState('12:00');

  const [editingId, setEditingId] = useState(null);
  const [modal, setModal] = useState({ open: false, message: '' });

  // Duplication modal state
  const [dupModal, setDupModal] = useState({ open: false, block: null });
  const [dupTarget, setDupTarget] = useState('one'); // 'one' | 'all'
  const [dupSubteamId, setDupSubteamId] = useState('');

  const selectedCalendar = useMemo(() => CALENDARS.find(c => c.id === selectedCalId) || null, [selectedCalId]);

  // Limit calendars to those with callsheets for the user
  const calendarsForUser = useMemo(() => calendarsFromIds(uniqueCalendarsForUser(CURRENT_USER_ID)), []);
  useEffect(() => { if (calendarsForUser.length && !calendarsForUser.some(c => c.id === selectedCalId)) { setSelectedCalId(calendarsForUser[0].id); } }, [calendarsForUser, selectedCalId]);

  const prodOptions = useMemo(() => {
    const ids = Array.from(new Set(calendarsForUser.map(c => c.productionId)));
    return PRODUCTIONS.filter(p => ids.includes(p.id));
  }, [calendarsForUser]);

  const filteredCalendars = useMemo(() => { if (prodFilter === 'ALL') return calendarsForUser; return calendarsForUser.filter(c => c.productionId === prodFilter); }, [calendarsForUser, prodFilter]);
  useEffect(() => { if (filteredCalendars.length && !filteredCalendars.some(c => c.id === selectedCalId)) { setSelectedCalId(filteredCalendars[0].id); } }, [filteredCalendars, selectedCalId]);

  const actionCalendars = useMemo(() => CALENDARS.filter(c => c.productionId === actProdId), [actProdId]);
  useEffect(() => { if (actionCalendars.length && !actionCalendars.some(c => c.id === actCalId)) { setActCalId(actionCalendars[0].id); } }, [actionCalendars, actCalId]);

  const actionsForSelectedDate = useMemo(() => ACTIONS.filter(a => a.date === selectedDate && a.calendarId === selectedCalId), [selectedDate, selectedCalId]);

  // Extra derived state that was previously missing
  const miniDays = useMemo(() => Array.from({ length: 30 }, (_, i) => i + 1), []);
  const builderSubteams = useMemo(() => SUBTEAMS.filter(s => s.calendarId === actCalId), [actCalId]);
  useEffect(() => { if (builderSubteams.length && !builderSubteams.some(s => s.id === newSubteam)) { setNewSubteam(builderSubteams[0].id); } }, [builderSubteams, newSubteam]);
  const timeSlots = useMemo(() => makeSlots(BASE_TIME, '22:00', STEP_MIN), []);

  const callsheetsForUserAndDate = useMemo(() => {
    const wd = workDayByDate(selectedDate); if (!wd) return [];
    return CALLSHEETS.filter(cs => cs.userId === CURRENT_USER_ID && cs.workDayId === wd.id);
  }, [selectedDate]);

  // Actions: delete/edit/save
  function deleteBlock() {
    if (!editingId) return;
    setBlocks(prev => prev.filter(b => b.id !== editingId));
    setEditingId(null);
    setNewTitle('');
  }

  function startEdit(b) {
    setEditingId(b.id);
    setNewType(b.type);
    setNewTitle(b.title || '');
    setNewSubteam(b.subteamId);
    setNewStart(b.start);
    setNewEnd(b.end);
  }

  function saveBlock() {
    if (!newSubteam) return;
    const isMil = isMilestone(newType);
    const effectiveEnd = isMil ? newStart : derivedEndForType(newStart, newEnd, newType);
    if (!isMil && !isValidTimeRange(newStart, effectiveEnd)) {
      setModal({ open: true, message: "Plage horaire invalide (la fin doit être après le début)." });
      return;
    }
    const id = editingId || `blk-${Date.now()}`;
    const candidate = { id, subteamId: newSubteam, start: newStart, end: effectiveEnd, type: newType, title: newTitle || undefined };

    if (wouldOverlap(blocks, candidate, editingId || undefined)) {
      setModal({ open: true, message: "Chevauchement détecté : ce bloc empiète sur un bloc existant de la même sous-équipe. Ajustez le début/la fin." });
      return;
    }

    if (editingId) {
      setBlocks(prev => prev.map(b => (b.id === editingId ? candidate : b)));
    } else {
      setBlocks(prev => [...prev, candidate]);
    }
    setEditingId(null);
    setNewTitle('');
  }

  function duplicateCurrentBlock(target, targetSubteamId) {
    if (!dupModal.block) return;
    const src = dupModal.block;

    const isMil = isMilestone(src.type);
    const effEnd = isMil ? src.start : derivedEndForType(src.start, src.end, src.type);
    const baseCandidate = { start: src.start, end: effEnd, type: src.type, title: src.title };

    const targets = target === 'all'
      ? builderSubteams.map(s => s.id).filter(id => id !== src.subteamId)
      : (targetSubteamId ? [targetSubteamId] : []);

    if (targets.length === 0) {
      setModal({ open: true, message: "Aucune sous-équipe sélectionnée pour la duplication." });
      return;
    }

    const newOnes = [];
    for (const stId of targets) {
      const cand = { id: `blk-${Date.now()}-${Math.random().toString(36).slice(2,7)}`, subteamId: stId, ...baseCandidate };
      if (wouldOverlap(blocks, cand)) {
        const stTitle = (builderSubteams.find(s => s.id === stId) || {}).title || stId;
        setModal({ open: true, message: `Chevauchement détecté pour la sous-équipe « ${stTitle} ». Ajustez l’horaire avant de dupliquer.` });
        return;
      }
      newOnes.push(cand);
    }

    setBlocks(prev => [...prev, ...newOnes]);
    setDupModal({ open: false, block: null });
  }

  return (
    <div className="wrap">
      <header className="hdr">
        <h1>Portail télé — Mockups statiques v0.48 (React)</h1>
        <div className="note">Palette claire · UI statique · Constructeur d'horaire multi sous-équipes · Duplication de bloc</div>
      </header>

      {/* 1) Connexion (mock) */}
      <section className="screen">
        <h2>1) Connexion</h2>
        <div className="card w-480 center">
          <div className="brand"><div className="brand-mark">PT</div><div className="brand-name">Portail Télé</div></div>
          <label>Courriel</label><div className="input" />
          <label>Mot de passe</label><div className="input" />
          <div className="space" />
          <div className="btn">Se connecter</div>
          <div className="sep"><div className="sep-line" /><div className="sep-text">ou</div><div className="sep-line" /></div>
          <div className="sso-grid">
            <div className="sso-btn google"><span className="sso-ico" /> Continuer avec Google</div>
            <div className="sso-btn microsoft"><span className="sso-ico" /> Continuer avec Microsoft</div>
            <div className="sso-btn apple"><span className="sso-ico" /> Continuer avec Apple</div>
            <div className="sso-btn facebook"><span className="sso-ico" /> Continuer avec Facebook</div>
          </div>
          <div className="hint">SSO activables plus tard (OAuth)</div>
        </div>
      </section>

      <div className="page-sep">Page suivante — Dashboard</div>

      {/* 2) Dashboard Administrateur */}
      <section className="screen screen--dashboard">
        <h2>2) Dashboard Administrateur</h2>
        <div className="toolbar">
          <div className="welcome">Bienvenue <span className="u-name">Jean-Pierre</span></div>
          <div>
            <label className="sr-only" htmlFor="screen-select">Écran</label>
            <select id="screen-select" className="screen-select" defaultValue="Dashboard">
              <option>Dashboard</option><option>Calendrier</option><option>Jour de travail</option><option>Gestion des équipes</option><option>Vue mobile</option>
            </select>
          </div>
        </div>

        <div className="view-toggle">
          <span className="vt-label">Vue :</span>
          <div className="seg">
            <div className={`seg-item ${tab === "sommaire" ? "is-active" : ""}`} onClick={() => setTab("sommaire")}>Sommaire</div>
            <div className={`seg-item ${tab === "affectation" ? "is-active" : ""}`} onClick={() => setTab("affectation")}>Affectation</div>
          </div>
        </div>

        {tab === "sommaire" && (
          <>
            <div className="grid-3">
              <div className="kpi"><div className="kpi-label">Productions actives</div><div className="kpi-value">3</div></div>
              <div className="kpi"><div className="kpi-label">Jours planifiés (mois)</div><div className="kpi-value">28</div></div>
              <div className="kpi"><div className="kpi-label">Signature et approbation en attente</div><div className="kpi-value">12</div></div>
            </div>
            <div className="space" />
            <div className="grid-4">
              <div className="btn outline">Ajouter une production</div>
              <div className="btn outline">Ajouter un calendrier</div>
              <div className="btn outline">Ajouter un événement</div>
              <div className="btn outline">Ajouter une équipe</div>
            </div>
            <div className="grid-2 dash-split mt">
              <div className="card mini-cal-card">
                <div className="title title--cal-sum">Tous mes calendriers</div>
                <div className="mini-cal">
                  <div className="mini-hd"><span className="mini-nav" aria-hidden="true">◀</span><span className="mini-title">Septembre 2025</span><span className="mini-nav" aria-hidden="true">▶</span></div>
                  <div className="mini-grid">
                    {['L','M','M','J','V','S','D'].map((w) => (<div key={w} className="wd">{w}</div>))}
                    {miniDays.map((d) => { const iso = `2025-09-${String(d).padStart(2, "0")}`; const selected = selectedDate === iso; const cn = `mini-cell${selected ? " is-selected" : ""}`;
                      return (<div key={"aff-"+d} className={cn} onClick={() => setSelectedDate(iso)}><div className="num">{d}</div></div>);
                    })}
                  </div>
                  <div className="legend">Légende :
                    <span className="dot" style={{ ['--c' as any]: '#d7263d' } as React.CSSProperties} /> Série A ·
                    <span className="dot" style={{ ['--c' as any]: '#5b8def' } as React.CSSProperties} /> Série B ·
                    <span className="dot" style={{ ['--c' as any]: '#19a974' } as React.CSSProperties} /> Doc C
                  </div>
                </div>
              </div>
              <div className="v-sep" role="separator" aria-hidden="true" />
              <div className="card actions-card">
                <div className="title">Actions prévues aujourd’hui</div>
                <div className="subdate-row">
                  <button className="day-nav" aria-label="Jour précédent" onClick={() => setSelectedDate(addDays(selectedDate, -1))}>◀</button>
                  <div className="subdate">{formatDateFr(selectedDate)}</div>
                  <button className="day-nav" aria-label="Jour suivant" onClick={() => setSelectedDate(addDays(selectedDate, 1))}>▶</button>
                </div>
                <div className="actions">
                  {actionsForSelectedDate.map((a) => (
                    <div className="action" key={a.id}>
                      <div className="action-title">{a.title}</div>
                      <div className="action-meta">
                        <span className="pill" style={{ ['--c' as any]: (getProduction(a.productionId) || {}).color || '#ccc' } as React.CSSProperties}>{(getProduction(a.productionId) || {}).title || '—'}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </>
        )}

        {tab === "affectation" && (
          <>
            <div className="row" style={{ margin: '4px 0 8px 0' }}>
              <label className="sr-only" htmlFor="prod-filter">Filtrer par production</label>
              <select id="prod-filter" className="screen-select" value={prodFilter} onChange={(e) => setProdFilter(e.target.value)}>
                <option value="ALL">Toutes les productions</option>
                {prodOptions.map((p) => (<option key={p.id} value={p.id}>{p.title}</option>))}
              </select>
              <div className="select">Calendrier : <b>{selectedCalendar ? selectedCalendar.title : "—"}</b></div>
              <div className="select">Date : <b>{formatDateFr(selectedDate)}</b></div>
            </div>

            <div className="assign-grid">
              <div className="card">
                <div className="title">Mes calendriers</div>
                <div className="pool">
                  {filteredCalendars.map((c) => (
                    <div key={c.id} className={`user-card ${c.id === selectedCalId ? "is-active" : ""}`} onClick={() => setSelectedCalId(c.id)}>
                      <div><div className="user-name">{c.title}</div><div className="user-meta">{(getProduction(c.productionId) || {}).title || '—'}</div></div>
                      <div className="badges"><span className="badge ok">Affecté</span></div>
                    </div>
                  ))}
                </div>
                <div className="mini-cal mt">
                  <div className="mini-hd"><span className="mini-nav" aria-hidden="true">◀</span><span className="mini-title">Septembre 2025</span><span className="mini-nav" aria-hidden="true">▶</span></div>
                  <div className="mini-grid">
                    {['L','M','M','J','V','S','D'].map((w) => (<div key={w} className="wd">{w}</div>))}
                    {miniDays.map((d) => { const iso = `2025-09-${String(d).padStart(2, "0")}`; const selected = selectedDate === iso; const cn = `mini-cell${selected ? " is-selected" : ""}`;
                      return (<div key={"aff-"+d} className={cn} onClick={() => setSelectedDate(iso)}><div className="num">{d}</div></div>);
                    })}
                  </div>
                </div>
              </div>
              <div className="v-sep" role="separator" aria-hidden="true" />
              <div className="card">
                <div className="title">Mes feuilles de service</div>
                <div className="row" style={{ marginBottom: 8 }}>
                  <div className="btn sm outline">Exporter tout (ZIP)</div><div className="btn sm outline">M’envoyer par courriel</div><div className="btn sm outline">Marquer reçu</div>
                </div>
                {callsheetsForUserAndDate.length === 0 ? (
                  <div className="hint">Aucune feuille de service pour cette date.</div>
                ) : (
                  <div className="fs">
                    {callsheetsForUserAndDate.map((cs) => {
                      const wd = WORKDAYS.find(w => w.id === cs.workDayId);
                      const cal = wd ? CALENDARS.find(c => c.id === wd.calendarId) : null;
                      const prod = cal ? getProduction(cal.productionId) : null;
                      return (
                        <div key={cs.id} className="fs-item">
                          <div><div className="fs-name">{wd ? formatDateFr(wd.date) : '—'}</div><div className="fs-meta">{prod ? prod.title : '—'} · {cal ? cal.title : '—'}</div></div>
                          <div className="row" style={{ gap: 8 }}><span className={`chip ${cs.status === 'signed' ? 'chip-ok' : 'chip-warn'}`}>{cs.status === 'signed' ? 'Signée' : 'En attente'}</span><div className="btn sm outline">PDF</div></div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </>
        )}
      </section>

      {/* 3) Calendrier de production (placeholder) */}
      <section className="screen">
        <h2>3) Calendrier de production</h2>
        <div className="hint">(Section maquette — à implémenter selon la source de données réelle)</div>
      </section>

      {/* 4) Ajouter une action */}
      <section className="screen">
        <h2>4) Ajouter une action</h2>
        <div className="card form-card">
          {/* Toggle Action / Sous-équipe */}
          <div className="row" style={{ justifyContent: 'center', marginBottom: 12 }}>
            <div className="seg">
              <div className={`seg-item ${actMode === 'action' ? 'is-active' : ''}`} onClick={() => setActMode('action')}>Action</div>
              <div className={`seg-item ${actMode === 'sousEquipe' ? 'is-active' : ''}`} onClick={() => setActMode('sousEquipe')}>Sous-équipe</div>
            </div>
          </div>

          {actMode === 'action' ? (
            <>
              <div className="form-grid">
                <div className="field"><label htmlFor="act-prod">Production</label>
                  <select id="act-prod" className="screen-select" value={actProdId} onChange={(e) => setActProdId(e.target.value)}>
                    {PRODUCTIONS.map((p) => (<option key={p.id} value={p.id}>{p.title}</option>))}
                  </select>
                </div>
                <div className="field"><label htmlFor="act-cal">Calendrier</label>
                  <select id="act-cal" className="screen-select" value={actCalId} onChange={(e) => setActCalId(e.target.value)}>
                    {CALENDARS.filter(c => c.productionId === actProdId).map((c) => (<option key={c.id} value={c.id}>{c.title}</option>))}
                  </select>
                </div>
                <div className="field"><label htmlFor="act-type">Type d'action</label>
                  <select id="act-type" className="screen-select" value={actType} onChange={(e) => setActType(e.target.value)}>
                    {ACTION_TYPES.map((t) => (<option key={t} value={t}>{t}</option>))}
                  </select>
                </div>
                <div className="field"><label htmlFor="act-title">Titre</label>
                  <input id="act-title" className="screen-select" placeholder="Ex.: Tournage – Épisode 3" value={actTitle} onChange={(e) => setActTitle(e.target.value)} />
                </div>
                <div className="field"><label htmlFor="act-date">Date</label>
                  <input id="act-date" type="date" className="screen-select" value={actDate} onChange={(e) => setActDate(e.target.value)} />
                  <div className="hint">Format: {formatDateFr(actDate)}</div>
                </div>
                <div className="field"><label>Horaire détaillé</label>
                  <div className="row"><button type="button" className={`toggle ${actDetailed ? 'on' : ''}`} aria-pressed={actDetailed} aria-label="Activer l'horaire détaillé" onClick={() => setActDetailed(v => !v)} />
                    <span className="hint">{actDetailed ? 'Activé' : 'Désactivé'}</span>
                  </div>
                </div>
              </div>
              <div className="hint" style={{marginTop: 8}}>Les calendriers se filtrent automatiquement selon la production choisie.</div>
            </>
          ) : (
            <div className="hint">Sélection « Sous-équipe » — maquette à compléter (Sélecteurs : Production, Calendrier, Sous-équipe, Date).</div>
          )}
        </div>

        {/* Schedule Builder */}
        {actMode === 'action' && actDetailed && (
          <div className="card schedule-card mt">
            <div className="title">Constructeur d'horaire (X: sous-équipes · Y: temps)</div>

            {/* Add/Edit Block */}
            <div className="subcard">
              <div className="title-sm">Ajouter un bloc</div>
              <div className="form-grid">
                <div className="field">
                  <label htmlFor="nb-type">Type de bloc</label>
                  <select id="nb-type" className="screen-select" value={newType} onChange={(e)=>setNewType(e.target.value)}>
                    {BLOCK_TYPE_OPTIONS.map(o => (<option key={o.value} value={o.value}>{o.label}</option>))}
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="nb-title">Titre</label>
                  <input id="nb-title" className="screen-select" placeholder="Ex.: Montage caméra" value={newTitle} onChange={(e)=>setNewTitle(e.target.value)} />
                </div>
                <div className="field">
                  <label htmlFor="nb-st">Sous-équipe</label>
                  <select id="nb-st" className="screen-select" value={newSubteam} onChange={(e)=>setNewSubteam(e.target.value)}>
                    {builderSubteams.map(st => (<option key={st.id} value={st.id}>{st.title}</option>))}
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="nb-start">Début</label>
                  <input id="nb-start" type="time" className="screen-select" value={newStart} onChange={(e)=>setNewStart(e.target.value)} />
                </div>
                {!(newType==='debut' || newType==='fin') && (
                  <div className="field">
                    <label htmlFor="nb-end">Fin</label>
                    <input id="nb-end" type="time" className="screen-select" value={newEnd} onChange={(e)=>setNewEnd(e.target.value)} />
                  </div>
                )}
                <div className="field" style={{alignSelf:'end'}}>
                  <div className="row" style={{ gap: 8, alignItems: 'center' }}>
                    <div className="btn sm" onClick={saveBlock}>{editingId ? "Enregistrer la modification" : "Ajouter le bloc"}</div>
                    {editingId && (<div className="btn sm outline danger" onClick={deleteBlock}>Supprimer le bloc</div>)}
                    {editingId && (
                      <div className="btn sm outline" onClick={() => {
                        const b = blocks.find(x => x.id === editingId) || null;
                        setDupSubteamId(newSubteam || (builderSubteams[0] ? builderSubteams[0].id : ''));
                        setDupTarget('one');
                        setDupModal({ open: true, block: b });
                      }}>Dupliquer…</div>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Time grid */}
            {builderSubteams.length === 0 ? (
              <div className="hint">Aucune sous-équipe pour ce calendrier.</div>
            ) : (
              <div className="timeboard">
                <div className="tb-head" style={{ display:'grid', gridTemplateColumns: `120px ${builderSubteams.map(()=> '1fr').join(' ')}` }}>
                  <div className="tb-hcell tb-hcell--time">Heure</div>
                  {builderSubteams.map(st => (<div key={st.id} className="tb-hcell tb-hcell--st">{st.title}</div>))}
                </div>
                <div className="tb-body" style={{ display:'grid', gridTemplateColumns: `120px ${builderSubteams.map(()=> '1fr').join(' ')}`, gridAutoRows: '22px', position: 'relative' }}>
                  {timeSlots.map((ts, rowIdx) => (
                    <React.Fragment key={ts}>
                      <div className="tb-time" style={{ gridColumn: 1, gridRow: rowIdx + 1 }}>{ts}</div>
                      {builderSubteams.map((st, colIdx) => (
                        <div key={`${ts}-${st.id}`} className="tb-cell-bg" style={{ gridColumn: colIdx + 2, gridRow: rowIdx + 1 }} />
                      ))}
                    </React.Fragment>
                  ))}

                  {blocks.map((b) => {
                    const st = builderSubteams.find(s => s.id === b.subteamId);
                    if (!st) return null;
                    const colIdx = builderSubteams.findIndex(s => s.id === b.subteamId);
                    const [sIdx, eIdx] = spanIndices(b.start, b.end);
                    const mil = isMilestone(b.type);
                    let style;
                    if (mil) {
                      style = { gridColumn: colIdx + 2, gridRow: `${sIdx + 1} / ${sIdx + 2}`, height: 2, margin: '10px 3px', background: st.color, borderRadius: 1, cursor:'pointer' };
                    } else {
                      style = { gridColumn: colIdx + 2, gridRow: `${sIdx + 1} / ${eIdx + 1}`, background: hexToRgba(st.color,0.28), border: `1px solid ${st.color}`, borderRadius: 6, display:'flex', alignItems:'center', justifyContent:'center', fontSize:11, color:'#1f2937', margin:'2px 3px', padding:'0 6px', textAlign:'center', cursor:'pointer' };
                    }
                    const typeLabel = (BLOCK_TYPE_OPTIONS.find(o=>o.value===b.type) || {}).label || '';
                    const txt = mil ? '' : (b.title ? `${b.title} — ${b.start}–${b.end}` : `${typeLabel} — ${b.start}–${b.end}`);
                    return (<div key={b.id} className="tb-block" style={style} title={mil ? `${typeLabel} — ${b.start}` : typeLabel} onClick={() => startEdit(b)}>{txt}</div>);
                  })}
                </div>
              </div>
            )}

            <div className="row" style={{marginTop:12}}>
              <div className="btn sm outline">Dupliquer la journée</div>
              <div className="btn sm">Enregistrer l'horaire</div>
            </div>

            <div className="hint">Les jalons (début/fin de journée) <b>n’ont pas de durée</b> et peuvent coexister à la même heure qu’un bloc de travail.</div>
          </div>
        )}
      </section>

      <section className="screen"><h2>5) Gestion des équipes</h2><div className="hint">(Section maquette)</div></section>
      <section className="screen"><h2>6) Vue mobile — Technicien</h2><div className="hint">(Section maquette)</div></section>

      <div className="ftr" role="contentinfo"><div>v0.48 · Maquettes statiques prêtes pour validation UX/UI et priorisation de dev.</div></div>

      {/* Duplication modal */}
      {dupModal.open && dupModal.block && (
        <div className="modal-overlay" role="dialog" aria-modal="true">
          <div className="modal">
            <div className="title">Dupliquer le bloc</div>
            <div className="modal-body">
              <div className="hint" style={{marginBottom:8}}>
                {dupModal.block.title ? <b>{dupModal.block.title}</b> : <b>{(BLOCK_TYPE_OPTIONS.find(o=>o.value===dupModal.block.type)||{}).label}</b>} — {dupModal.block.start}{!isMilestone(dupModal.block.type) ? `–${dupModal.block.end}` : ''}
              </div>

              <div className="row" style={{marginBottom:8}}>
                <label className="sr-only" htmlFor="dup-mode">Cible</label>
                <select id="dup-mode" className="screen-select" value={dupTarget} onChange={(e)=>setDupTarget(e.target.value)}>
                  <option value="one">Dupliquer vers une sous-équipe</option>
                  <option value="all">Dupliquer vers toutes les autres sous-équipes</option>
                </select>
              </div>

              {dupTarget === 'one' && (
                <div className="row" style={{marginBottom:8}}>
                  <label className="sr-only" htmlFor="dup-st">Sous-équipe cible</label>
                  <select id="dup-st" className="screen-select" value={dupSubteamId} onChange={(e)=>setDupSubteamId(e.target.value)}>
                    {builderSubteams
                      .filter(st => dupModal.block && st.id !== dupModal.block.subteamId)
                      .map(st => (<option key={st.id} value={st.id}>{st.title}</option>))}
                  </select>
                </div>
              )}

              <div className="row" style={{ justifyContent: 'flex-end', marginTop: 12 }}>
                <div className="btn sm outline" onClick={()=>setDupModal({ open:false, block:null })}>Annuler</div>
                <div className="btn sm" onClick={()=>{
                  if (dupTarget==='one') duplicateCurrentBlock('one', dupSubteamId);
                  else duplicateCurrentBlock('all');
                }}>Dupliquer</div>
              </div>
            </div>
          </div>
        </div>
      )}

      {modal.open && (
        <div className="modal-overlay" role="dialog" aria-modal="true">
          <div className="modal">
            <div className="title">Chevauchement détecté</div>
            <div className="modal-body">{modal.message || "Le bloc que vous tentez d'ajouter/modifier chevauche un bloc existant dans la même sous-équipe. Veuillez ajuster l'horaire."}</div>
            <div className="row" style={{ justifyContent: 'flex-end', marginTop: 12 }}>
              <div className="btn sm" onClick={() => setModal({ open: false, message: '' })}>Fermer</div>
            </div>
          </div>
        </div>
      )}

      <style>{`
  :root{--bg:#f7f9fc;--card:#ffffff;--muted:#4b5563;--text:#0f172a;--line:#e5e7eb;--accent:#2563eb}
  *{box-sizing:border-box} body{margin:0}
  .wrap{background:var(--bg);color:var(--text);font-family:system-ui,-apple-system,Segoe UI,Roboto}
  .hdr,.ftr{max-width:1200px;margin:0 auto;padding:16px}
  .note{color:var(--muted);font-size:12px}
  .screen{max-width:1200px;margin:0 auto;padding:16px}
  .card{background:var(--card);border:1px solid var(--line);border-radius:16px;padding:16px;box-shadow:0 2px 12px rgba(0,0,0,.08)}
  .title{font-weight:700;margin-bottom:8px}
  .w-480{max-width:480px}
  .center{margin:0 auto}
  label{font-size:12px;color:var(--muted);display:block;margin-top:8px}
  .input{height:40px;background:#ffffff;border:1px solid var(--line);border-radius:12px;margin-top:4px}
  .btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;background:var(--accent);color:#fff;border:1px solid transparent;border-radius:14px;padding:12px 14px;font-weight:800;letter-spacing:.2px;box-shadow:0 1px 0 rgba(0,0,0,.05),0 8px 16px rgba(37,99,235,.15);transition:transform .06s ease,box-shadow .2s ease,background-color .2s ease,border-color .2s ease;text-align:center}
  .btn.outline{background:#ffffff;border:1px solid var(--line);color:var(--text);box-shadow:0 1px 0 rgba(0,0,0,.02)}
  .btn.sm{padding:8px 10px;font-size:12px;border-radius:12px}
  .hint{color:var(--muted);font-size:12px;margin-top:8px}
  .space{height:12px}
  .grid-3{display:grid;gap:16px;grid-template-columns:1fr}
  .grid-4{display:grid;gap:12px;grid-template-columns:1fr 1fr}
  @media(min-width:1000px){.grid-3{grid-template-columns:1fr 1fr 1fr}.grid-4{grid-template-columns:repeat(4,1fr)}}
  .kpi{border:1px solid var(--line);border-radius:16px;padding:12px}
  .kpi-label{font-size:11px;color:var(--muted)}
  .kpi-value{font-size:24px;font-weight:900}
  .row{display:flex;align-items:center;gap:12px;flex-wrap:wrap}
  .select{border:1px dashed var(--line);border-radius:12px;padding:8px}
  .pill{display:inline-block;background:#f8fafc;border:1px solid var(--line);border-left:8px solid var(--c,#2563eb);padding:4px 10px;border-radius:999px}
  .legend{color:var(--muted);font-size:12px}
  .dot{display:inline-block;width:10px;height:10px;border-radius:50%;background:var(--c,#5b8def);margin:0 6px 0 4px}

  /* Calendar */
  .calendar{margin-top:8px}
  .cal-hd{font-weight:800;margin-bottom:6px}
  .cal-grid{display:grid;grid-template-columns:repeat(7,1fr);gap:6px}
  .wd{font-size:10px;color:var(--muted);text-align:center}
  .cell{border:1px solid var(--line);border-radius:12px;min-height:64px;padding:8px}
  .cell.muted{opacity:.3}
  .cell.work{outline:2px solid rgba(215,38,61,.6)}

  .mt{margin-top:16px}

  /* Branding (logo) */
  .brand{display:flex;flex-direction:column;align-items:center;gap:6px;margin-bottom:8px}
  .brand-mark{width:64px;height:64px;border-radius:14px;display:grid;place-items:center;font-weight:900;letter-spacing:1px;background:linear-gradient(135deg, var(--accent), #d7263d)}
  .brand-name{font-weight:800;letter-spacing:.5px}

  /* SSO buttons */
  .sep{display:flex;align-items:center;gap:8px;margin:12px 0}
  .sep-line{flex:1;height:1px;background:var(--line)}
  .sep-text{color:var(--muted);font-size:12px}
  .sso-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px}
  .sso-btn{display:flex;align-items:center;gap:8px;background:#ffffff;border:1px solid var(--line);border-radius:12px;padding:10px;font-weight:700}
  .sso-ico{width:18px;height:18px;border-radius:4px;background:var(--brand,#5b8def)}
  .sso-btn.google{--brand:#4285F4}
  .sso-btn.microsoft{--brand:#F25022}
  .sso-btn.apple{--brand:#000000}
  .sso-btn.facebook{--brand:#1877F2}

  /* Toolbar */
  .toolbar{display:flex;align-items:center;justify-content:space-between;gap:12px;margin:8px 0 12px;flex-wrap:wrap}
  .welcome{font-weight:800;font-size:clamp(18px,2.2vw,24px)}
  .welcome .u-name{font-weight:900}
  .screen-select{background:#ffffff;border:1px solid var(--line);border-radius:12px;padding:12px 14px;color:var(--text);font-size:16px;min-width:220px}
  .sr-only{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}

  .page-sep{max-width:1200px;margin:24px auto;border-top:2px dashed var(--line);padding-top:12px;text-align:center;color:var(--muted)}

  /* Toggle */
  .view-toggle{display:flex;align-items:center;gap:8px;margin:4px 0 12px}
  .vt-label{color:var(--muted);font-size:12px}
  .seg{display:inline-flex;border:1px solid var(--line);border-radius:12px;overflow:hidden;background:#ffffff}
  .seg-item{padding:8px 12px;font-weight:700;color:var(--text);cursor:pointer}
  .seg-item + .seg-item{border-left:1px solid var(--line)}
  .seg-item.is-active{background:var(--accent);color:#ffffff}

  /* Button states */
  .btn:hover{transform:translateY(-1px);box-shadow:0 2px 0 rgba(0,0,0,.06),0 10px 20px rgba(37,99,235,.18)}
  .btn:active{transform:translateY(0);box-shadow:0 1px 0 rgba(0,0,0,.04),0 6px 12px rgba(37,99,235,.15)}
  .btn:focus-visible{outline:3px solid #bfdbfe;outline-offset:2px}
  .btn[aria-disabled="true"], .btn.disabled{opacity:.55;cursor:not-allowed;box-shadow:none}
  .btn.outline:hover{background:#f6f8ff;border-color:#c7d2fe}
  .btn.outline:active{background:#eef2ff}
  .btn.block{display:flex;width:100%;justify-content:center}
  .btn .ico{width:18px;height:18px;border-radius:6px;display:inline-block;background:rgba(255,255,255,.18)}

  /* Dashboard split zone */
  .grid-2{display:grid;gap:16px;grid-template-columns:1fr}
  .v-sep{height:1px;width:100%;background:var(--line);border-radius:1px}
  @media(min-width:1000px){
    .grid-2{grid-template-columns:1fr 1fr}
    .dash-split{grid-template-columns:1fr minmax(1px,1px) 1fr; gap:24px; align-items:stretch}
    .dash-split .mini-cal-card{grid-column:1}
    .dash-split .v-sep{grid-column:2; height:100%; width:1px}
    .dash-split .actions-card{grid-column:3}
  }

  /* Mini calendrier */
  .mini-cal{display:block}
  .mini-hd{display:flex;align-items:center;justify-content:center;gap:8px;font-weight:800;margin-bottom:6px}
  .mini-grid{display:grid;grid-template-columns:repeat(7,1fr);gap:6px}
  .mini-cell{border:1px solid var(--line);border-radius:10px;min-height:44px;padding:6px;position:relative;background:#fff;cursor:pointer}
  .mini-cell .num{font-size:12px;color:var(--muted)}
  .mini-cell.is-selected{border-color:#93c5fd;background:#eff6ff;box-shadow:inset 0 0 0 2px #bfdbfe}
  .mini-title{min-width:160px;text-align:center}
  .mini-nav{border:1px solid var(--line);border-radius:8px;padding:2px 8px;background:#fff;color:var(--text);line-height:1}

  /* Actions prévues */
  .actions-card .title{ margin-bottom:4px; text-align:center; text-transform:uppercase; letter-spacing:.04em }
  .actions-card .subdate-row{display:flex;align-items:center;justify-content:center;gap:8px;margin:4px 0 16px}
  .actions-card .subdate{ min-width:160px; text-align:center; font-weight:800; color:var(--text) }
  .actions-card .day-nav{border:1px solid var(--line);border-radius:8px;padding:2px 8px;background:#fff;color:var(--text);line-height:1;cursor:pointer}
  .actions{display:grid;gap:8px}
  .action{display:flex;align-items:center;justify-content:space-between;border:1px solid var(--line);border-radius:12px;padding:10px;background:#fff}
  .action-title{font-weight:700}
  .action-meta{display:flex;align-items:center;gap:8px}

  /* Assignation (vue perso admin) */
  .assign-grid{display:grid;gap:16px;grid-template-columns:1fr}
  @media(min-width:1000px){.assign-grid{grid-template-columns:1.2fr minmax(1px,1px) 1.8fr}}
  .pool{display:grid;gap:8px}
  .user-card{display:flex;align-items:center;justify-content:space-between;border:1px solid var(--line);border-radius:12px;padding:10px;background:#fff;cursor:pointer}
  .user-card.is-active{outline:2px solid #93c5fd}
  .user-name{font-weight:700}
  .user-meta{color:var(--muted);font-size:12px}
  .badge{display:inline-block;border:1px solid var(--line);border-radius:999px;padding:2px 8px;font-size:11px}
  .badge.ok{background:#ecfdf5;border-color:#a7f3d0}
  .badge.warn{background:#fff7ed;border-color:#fed7aa}
  .badge.note{background:#f3f4f6}

  /* Feuilles de service */
  .fs{display:grid;gap:10px}
  .fs-item{display:flex;align-items:center;justify-content:space-between;border:1px solid var(--line);border-radius:12px;padding:10px;background:#fff}
  .fs-name{font-weight:800}
  .fs-meta{color:var(--muted);font-size:12px}
  .chip{display:inline-flex;align-items:center;gap:6px;border:1px solid var(--line);border-radius:999px;padding:4px 8px;font-size:11px;background:#fff}
  .chip-ok{background:#ecfdf5;border-color:#a7f3d0}
  .chip-warn{background:#fff7ed;border-color:#fed7aa}

  /* Form Ajouter une action */
  .form-card{max-width:980px;margin:0 auto}
  .form-grid{display:grid;gap:12px;grid-template-columns:1fr}
  @media(min-width:700px){.form-grid{grid-template-columns:1fr 1fr 1fr}}
  .field label{display:block;font-size:12px;color:var(--muted);margin-bottom:6px}
  .field .screen-select{width:100%}
  .date-input{appearance:auto}

  /* Subcard (tuile interne) pour Ajout de bloc */
  .subcard{border:1px dashed var(--line);border-radius:12px;padding:12px;background:#fff;margin-bottom:12px}
  .title-sm{font-weight:800;font-size:12px;color:var(--muted);margin-bottom:8px}

  /* Toggle switch */
  .toggle{position:relative;width:44px;height:24px;border-radius:999px;background:#e5e7eb;border:1px solid var(--line);cursor:pointer;outline:none}
  .toggle::after{content:"";position:absolute;left:2px;top:2px;width:18px;height:18px;border-radius:50%;background:#fff;box-shadow:0 1px 2px rgba(0,0,0,.15);transition:transform .15s ease}
  .toggle.on{background:var(--accent)}
  .toggle.on::after{transform:translateX(20px)}

  /* Schedule builder */
  .schedule-card{max-width:980px;margin:0 auto}
  .timeboard{border:1px solid var(--line);border-radius:12px;overflow:hidden;background:#fff}
  .tb-head{background:#f8fafc;border-bottom:1px solid var(--line)}
  .tb-hcell{padding:8px 10px;font-weight:700;text-align:center;border-right:1px solid var(--line)}
  .tb-hcell--time{text-align:right}
  .tb-body{}
  .tb-time{padding:6px 8px;text-align:right;color:#64748b;border-right:1px solid var(--line);font-size:12px}
  .tb-cell-bg{border-right:1px solid var(--line);border-bottom:1px solid var(--line)}
  .tb-block{box-shadow:inset 0 1px 0 rgba(255,255,255,.6), 0 1px 2px rgba(0,0,0,.04)}

  /* Titre Calendrier sommaire: centré + majuscules */
  .title--cal-sum{text-align:center;text-transform:uppercase;letter-spacing:.04em}
  /* Modal */
  .modal-overlay{position:fixed;inset:0;background:rgba(15,23,42,.45);display:grid;place-items:center;z-index:50}
  .modal{background:#fff;border:1px solid var(--line);border-radius:14px;padding:16px;max-width:460px;width:92%}
  .modal-body{color:var(--muted);font-size:14px;margin-top:6px}
  /* Interactions supplémentaires */
  .tb-block{cursor:pointer}
  .btn.outline.danger{border-color:#fecaca;color:#b91c1c}
  .btn.outline.danger:hover{background:#fff1f2;border-color:#fca5a5}
`}</style>
    </div>
  );
}
