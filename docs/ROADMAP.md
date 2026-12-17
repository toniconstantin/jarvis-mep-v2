# Jarvis MEP v2 — Product Roadmap

Document viu pentru `toniconstantin/jarvis-mep-v2`. Înlocuiește vechiul roadmap v0/v1 bazat pe coada de prompturi Grok Build (arhivat în `archive/ROADMAP-v1-2026-12-13.md`). Dezvoltarea activă se face direct prin PR-uri pe GitHub, cu teste automate de regresie MEP și verificare live pe clădirea de referință KIT AC20.

- **Repo activ:** `toniconstantin/jarvis-mep-v3` (din 17 dec 2026; v2 rămâne pe GitHub, nearhivat)
- **Actualizat:** 17 dec 2026 (Europe/Bucharest), P51 — I30 unit în #25
- **Disciplina pilot:** Ventilație (RLT) pentru clădiri nerezidențiale (Germania); arhitectură deschisă către alte Gewerke în fazele ulterioare.

---

## 1. Principii de produs și ce păstrăm din v2

- **Co-design uman + AI:** inginerul decide; Jarvis propune, verifică și execută unelte deterministe pe modelul live (`mutates: true/false`, flux **Preview → Accept / Reject → Undo**).
- **Ghidaj fără lacăt:** pașii de proiectare ghidează, nu blochează ordinea de lucru; datele lipsă apar ca Findings, nu ca blocaje.
- **Ce funcționează bine deja și rămâne baza tehnică:**
  - Fluxul Preview → Accept/Reject → Undo și uneltele deterministe Jarvis (PR #6).
  - Motorul Colebrook–White, tabelul de reguli citate pe straturi și biblioteca reală de **5.098 componente** (TROX, SCHAKO etc.).
  - Routerul ortogonal pe 2 niveluri (`public/routing/routeCore.js`), plasarea minimă/simetrică a gurilor, lanțul determinist `BSK → VAV/CAV → Amortizor → Pieptene → Guri` (PR #1–#4).
  - Variante de proiectare (`public/variants.js`, PR #5) și UI curățat + Findings Action Center (PR #7).

---

## 2. Roadmap activ pe faze (în ordinea priorității)

### Faza 1 — Securitate, Teste de Regresie, CI și Igienă Repo (GATA · #7)
1. **Securizare `/api/jarvis`:** autentificare (`JARVIS_API_TOKEN`, fail-closed 503 în producție), verificare Origin (403), rate-limiting (30/min, 500/zi, 429 + `Retry-After`), validare strictă și sanitizare erori fără scurgeri de chei (`fix/api-security-ci-hygiene`).
2. **Teste automate MEP + Flow Oracle + CI:** suită de regresie pe fixture-ul KIT AC20 (conservarea debitului pe noduri/coloane/CTA, Colebrook–White, 120/120 guri conectate, 0 bucle `NET-LOOP`, 0 canale oblice, Δp critic, ratchet pe încrucișările ZUL/ABL, `routeCore.js` 0°/90°) + workflow GitHub Actions (`ci/github-actions-ci.yml` → `.github/workflows/ci.yml`).
3. **Igienă repo:** eliminarea fișierelor reziduale (`--selector`, `__pycache__`, 11 skill-uri de game-builder din `.grok/skills/`), scoaterea `.grok/status` din tracking, rescrierea `AGENTS.md` și commit-uri descriptive.

### Faza 2 — Goluri de bază TGA & BIM (Ventilație) (GATA · #13–#21)
> Ventilator/SFP #13 · IFC import/export + underlay PDF/DXF/imagine #14, #16, #17 (fără DWG) · rutare KIT, ζ pe fitting, ρ(T, altitudine), hol intrare #18 · propuneri unificate + plenum #19 · canale alăturate + propunere gol tavan #20 · router cu ocupare în A*, săli tehnice excluse #21. Rămas: router fără dimensiuni reale în timpul rutării, timeout DA, propunerile nu se salvează cu proiectul.
1. **Punct de funcționare ventilator & calcul SFP:** înlocuirea `"not calculated yet"` cu calculul real de putere ventilator și SFP (Wh/m³), legat direct la regulile `SFP-001` / `SFP-002` și eficiența recuperării de căldură.
2. **Import/Export IFC direct în aplicație + underlay PDF/DWG:** înlocuirea conversiei exclusiv offline (Python) cu import/export IFC real din aplicație (ex. `web-ifc` sau backend dedicat cu IfcOpenShell) + suport planuri PDF/DWG ca fundal scalat.
3. **Calitate rutare & fizică pe KIT AC20:**
   - Reducerea încrucișărilor ZUL/ABL (baseline actual: 55, ratchet activ în CI).
   - Rezolvarea camerei `Flur 117` (neconectată) și a cazurilor de margine pe holuri/foaier.
   - Rafinarea aproximațiilor de pierderi locale (ζ constant) și densitate aer (ρ = 1,2 kg/m³ fix).
4. **Obiect comun de propunere (I43) & Plenum tavan (Router 08):** staging unificat cu verificare stale per obiect + Reject cu notă în Corrections log; verificare înălțime liberă în plenum (`placă − tavan − grinzi`).

### Gata — Piese verticale reale în etaj (P46–P48 · #23)
Urcări/coborâri în etaj ca piese de rețea salvate, cu id (`VP12`), selecție și panou propriu, unealta Vertical (Shift+D) și uneltele Jarvis. Coturi 15/30/45/90°, fitinguri vizibile din nou, IFC cu coturi legate prin porturi. Unit în #23 (`0c91e6d`).

### Gata — Fixarea canalelor acceptate (I30 · P50+P51 · #25)
Un tronson sau un traseu întreg se poate fixa din panoul de proprietăți sau prin Jarvis (`pin_ducts`, previzualizare Accept/Reject). Fixarea îngheață dimensiunea și cota și blochează capetele. Mutarea, ștergerea, Fix/Reroute, side-by-side și dimensionarea le respectă, iar un gardian în `Be()` pune înapoi orice altă modificare. Conflictele cu regulile lui Toni apar ca PIN-HEIGHT / PIN-STACK / PIN-SBS. **P51:** Route storey re-rutează și zona cu canale fixate: routerul le tratează ca segmente fixe și ancore și se leagă la capetele lor. Zona e refuzată în plan doar dacă nu există drum liber. Canalele fixate au un contur violet discret și un marcaj pin în plan și 3D, și se salvează cu proiectul. Fixarea NU se exportă în IFC (decizia lui Toni). Dimensionarea urmează viteza maximă: dimensiunile automate (`autoSize`) se recalculează când se schimbă limita, iar cele fixate, blocate sau manuale rămân. Unit în #25 (`bb01114`). Limite: camerele de-a lungul unui tronson fixat se leagă doar la capete; un traseu fixat aflat departe de trunchi poate rămâne ramură moartă conectată.

### Gata — Propuneri complete (I37/I43 · P49 · #24)
Propunerile se salvează cu proiectul, au grad de încredere și un plan: ce se schimbă, ce rămâne, ce e refuzat, cu motiv. Acceptare parțială. Unit în #24 (`785236a`).

### Gata — Coordonata Z absolută (P45 · #22)
Cotă reală (m față de ±0,00 clădire) pe fiecare tronson și nod, derivată din cotele etajului și regula „sus sub placă” (Z nu e axă de rutare). Afișată la selecție (UK/OK), etichete pe plan, secțiune mică; aceeași cotă în export IFC (`Jarvis_Elevation`) și în verificări (`ELEV-VOID`). Unit în #22.

### Urmează — în ordinea agreată de Toni (16 dec 2026)
1. ~~**Propuneri complete (I37/I43)**~~ — GATA, unit în #24 (`785236a`).
2. ~~**Fixarea canalelor acceptate (I30)**~~ — GATA, unit în #25 (`bb01114`).
3. **URMĂTORUL — Regula de stratificare I33:** textul „Main lines low / branches drop” contrazice regula lui Toni „niciodată suprapuse, toate sus sub placă”; de corectat.

### Rămase din Idea Dump (de prioritizat)
- **I31 Atribuire riser–CTA:** azi doar pe șaht, nu pe fiecare riser și tip de aer.
- **I39 Resturi rutare:** router-ul nu cunoaște dimensiunile reale în timpul rutării; timeout pe DA; Dachboden-1 intră încă în dimensionarea golului.
- **I40 Benchmark KIT:** comparație cu o soluție de referință de la Toni (lipsește referința).
- **I38 Propuneri CTA și șahturi:** de verificat față de case de scări, nuclee și compartimente de incendiu.
- **I35 Moduri de proiectare (FSD / Co-design / Classic)** și **I36 Proiectare din text:** neîncepute, depind de obiectul de propunere.
- **I25** Sugestii afișate și în secțiune.
- **I16** Faza de detaliu: doar primul set de piese din bibliotecă.
- **I27** Ecran minimal: bara de unelte e încă vizibilă.
- **I15** Bibliotecă comună de reguli: doar prin fișier.
- **I42** Jurnal de acțiuni și replay (Later).
- **I44** Testarea mai multor seturi de ponderi A* pe benchmark: propusă de Idea Dump pe 14 dec, neconfirmată de Toni.
- **De clarificat cu Toni:** I21 (metodele Flow pentru debite par înlocuite de regulile pe categorii din #9).
- **Underlay DWG:** fundalul acceptă PDF, DXF și imagini, nu DWG.
- **Z, resturi din PR #22:** cota absolută nu se poate introduce direct (se editează abaterea față de mijlocul golului); etichetele de cotă aglomerează planul; pe DA, ZUL S395 coboară sub tavan (ELEV-VOID).

### Faza 3 — Modularizare Arhitectură & Curățare Cod
1. **Eliminarea scaffold-ului nefolosit React / TanStack / Better Auth / PGlite** care înfășoară `<iframe src="/jarvis.html">`, sau migrarea treptată a modulelor `public/js/01..24` în module ES reale (după modelul `public/routing/routeCore.js`).
2. **Eliminarea datoriei tehnice din frontend:**
   - Scoaterea încărcării dependente de ordine cu `document.write` și a `?v=` manual.
   - Redenumirea/curățarea fișierelor `*vendor*` care conțin cod propriu (`19-vendor-init-3.js`, `02-vendor-fns-2.js`, `three.js` inclus manual în `18-vendor-init-2.js`).
   - Reducerea celor ~652 de blocuri `catch {}` goale, 152 globale `window.__*` și 21 monkeypatch-uri.
   - Eliminarea ranker-ului ONNX cu XHR sincron (`route-rank.js`) în favoarea funcției deterministe directe.

### Faza 4+ — Extinderi Amânate Intenționat (Faze Ulterioare)
- **Sarcini termice reale:** necesar de încălzire (**EN 12831**) și sarcină de răcire (**VDI 2078**) — *amânate intenționat de Toni pentru fazele ulterioare*.
- **Acustică de normă:** calcul acustic complet pe traseu (**VDI 2081**) — *amânat intenționat de Toni pentru fazele ulterioare*.
- **Echilibrare hidraulică/aeraulică**, **GAEB / DIN 276** (devize și liste de cantități), schimb de probleme **BCF**.
- **Alte Gewerke:** Încălzire, Răcire, Sanitar, Electric, Sprinklere pe același model de clădire și același flux de co-design.

---

## 3. Referință separată: Repere HOAI LP1–LP9 (nu dictează ordinea din UI)

Fazele HOAI rămân o referință de domeniu (pentru scope-ul ales de inginer), separată de roadmap-ul de produs:

| Fază HOAI | Rol în proiectul TGA | Acoperire țintă în Jarvis MEP |
|---|---|---|
| **LP1–LP2** | Bază, concept de sistem, variante (CTA, puțuri, trasee principale) | Acoperit în v2 (cerințe camere, CTA, puțuri, variante, comparație Δp/lungime) |
| **LP3** | Entwurfsplanung — dimensionare, trasee principale/ramificații, verificări norme | Acoperit parțial (lipsec SFP/ventilator, plenum tavan, rafinare ζ/ρ) |
| **LP4–LP5** | Ausführungsplanung — lanț componente (BSK/VAV/amortizoare), detalii, export BIM/IFC | Lanț componente implementat; lipsesc IFC export, echilibrare, acustică VDI 2081 |
| **LP6–LP9** | Liste de cantități (GAEB/DIN 276), atribuire, urmărire șantier, FM | Faza 4+ |
