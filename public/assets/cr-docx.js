// Compte-rendu de séance en Word (.docx), version modifiable envoyée au secrétaire de séance.
// Généré dans le navigateur avec la bibliothèque docx 9.5.1 (MIT, servie localement : /assets/docx.iife.min.js, chargée à la demande).
// window.crDocx(o, meta) -> Promise<Blob>   mêmes paramètres que window.crPdf (o = compte-rendu, meta = { title, date, place, people, meetMs, sim, brand }).
(function () {
  const TW = 9866; // largeur utile de la page A4 en twips (marges de 1020)
  const dxa = (pct) => Math.round(TW * pct / 100);
  const G = "00855A", INK = "0F1A14", MUTE = "55635A", DARK = "04110C", YEL = "FCD116", LINE = "D5DDD7";
  let libP = null;
  function lib() {
    if (window.docx) return Promise.resolve(window.docx);
    if (!libP) libP = new Promise((res, rej) => {
      const s = document.createElement("script"); s.src = "/assets/docx.iife.min.js";
      s.onload = () => (window.docx ? res(window.docx) : rej(new Error("docx_lib")));
      s.onerror = () => { libP = null; rej(new Error("docx_lib")); };
      document.head.appendChild(s);
    });
    return libP;
  }
  // Image (dataURL ou adresse) -> { data: Uint8Array, type, ratio }, convertie en PNG par un canevas pour être sûre d'être lue par Word.
  async function img(src, maxH) {
    if (!src) return null;
    try {
      const im = await new Promise((r, j) => { const i = new Image(); i.onload = () => r(i); i.onerror = j; i.src = src; });
      const h = Math.min(maxH, im.naturalHeight), w = Math.max(1, Math.round(h * im.naturalWidth / im.naturalHeight));
      const c = document.createElement("canvas"); c.width = w; c.height = h; c.getContext("2d").drawImage(im, 0, 0, w, h);
      const b64 = c.toDataURL("image/png").split(",")[1], bin = atob(b64), data = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) data[i] = bin.charCodeAt(i);
      return { data, type: "png", ratio: w / h };
    } catch (e) { return null; }
  }
  const mmss = (ms) => { const s = Math.round((ms || 0) / 1000); return s >= 60 ? Math.floor(s / 60) + " min " + String(s % 60).padStart(2, "0") : s + " s"; };

  window.crDocx = async function (o, meta) {
    const D = await lib();
    const { Document, Packer, Paragraph, TextRun, ImageRun, Table, TableRow, TableCell, WidthType, BorderStyle, ShadingType, AlignmentType, Header, Footer, PageNumber, VerticalAlign } = D;
    const B = meta.brand || {}, people = meta.people || [];
    const none = { style: BorderStyle.NONE, size: 0, color: "FFFFFF" };
    const noBorders = { top: none, bottom: none, left: none, right: none, insideHorizontal: none, insideVertical: none };
    const run = (text, opt = {}) => new TextRun({ text: String(text == null ? "" : text), font: "Arial", size: opt.size || 21, bold: !!opt.bold, italics: !!opt.italics, color: opt.color || INK, break: opt.break });
    const p = (children, opt = {}) => new Paragraph({ children: Array.isArray(children) ? children : [children], spacing: { after: opt.after == null ? 80 : opt.after, before: opt.before || 0 }, alignment: opt.align, indent: opt.indent, border: opt.border, keepNext: opt.keepNext });
    const lines = (t, opt) => String(t || "").split(/\n/).map((l, i) => run(l, { ...opt, break: i ? 1 : 0 }));

    // ---- en-tête : organisateur (logo, nom, adresse, contact) ; sinon Timmy
    const orgLogo = await img(B.orgLogo, 240), timmy = await img("/assets/timmy-logo-blanc.png", 90);
    let header;
    if (B.orgName || orgLogo) {
      const left = [];
      if (orgLogo) { let h = 60, w = h * orgLogo.ratio; if (w > 150) { w = 150; h = w / orgLogo.ratio; } left.push(p(new ImageRun({ type: "png", data: orgLogo.data, transformation: { width: Math.round(w), height: Math.round(h) } }), { after: 0 })); }
      const mid = [];
      if (B.orgName) mid.push(p(run(B.orgName, { bold: true, size: 24 }), { after: 40 }));
      if (B.orgAddr) mid.push(p(lines(B.orgAddr, { size: 17, color: MUTE }), { after: 20 }));
      if (B.orgContact) mid.push(p(lines(B.orgContact, { size: 17, color: MUTE }), { after: 0 }));
      const right = [p(run("COMPTE-RENDU DE SÉANCE", { bold: true, size: 19, color: G }), { align: AlignmentType.RIGHT, after: 20 }), p(run("Rédigé par Prisca Biyogo, secrétaire de séance", { size: 16, color: MUTE }), { align: AlignmentType.RIGHT, after: 0 })];
      const cells = [];
      if (left.length) cells.push(new TableCell({ children: left, width: { size: dxa(24), type: WidthType.DXA }, verticalAlign: VerticalAlign.CENTER, borders: noBorders }));
      cells.push(new TableCell({ children: mid.length ? mid : [p(run(""))], width: { size: dxa(left.length ? 46 : 70), type: WidthType.DXA }, verticalAlign: VerticalAlign.CENTER, borders: noBorders }));
      cells.push(new TableCell({ children: right, width: { size: dxa(30), type: WidthType.DXA }, verticalAlign: VerticalAlign.CENTER, borders: noBorders }));
      header = new Header({ children: [
        new Table({ rows: [new TableRow({ children: cells })], width: { size: TW, type: WidthType.DXA }, columnWidths: (left.length ? [24, 46, 30] : [70, 30]).map(dxa), borders: noBorders }),
        p(run(""), { after: 0, border: { bottom: { style: BorderStyle.SINGLE, size: 18, color: G, space: 1 } } }),
      ] });
    } else {
      header = new Header({ children: [new Table({ width: { size: TW, type: WidthType.DXA }, columnWidths: [dxa(40), dxa(60)], borders: noBorders, rows: [new TableRow({ children: [
        new TableCell({ shading: { fill: DARK, type: ShadingType.CLEAR, color: "auto" }, borders: noBorders, margins: { top: 120, bottom: 120, left: 200, right: 200 }, children: [p(timmy ? new ImageRun({ type: "png", data: timmy.data, transformation: { width: Math.round(20 * timmy.ratio), height: 20 } }) : run("Timmy", { bold: true, color: "FFFFFF" }), { after: 0 })] }),
        new TableCell({ shading: { fill: DARK, type: ShadingType.CLEAR, color: "auto" }, borders: noBorders, margins: { top: 120, bottom: 120, left: 200, right: 200 }, children: [p(run("COMPTE-RENDU DE SÉANCE", { bold: true, size: 19, color: "FFFFFF" }), { align: AlignmentType.RIGHT, after: 0 }), p(run("Rédigé par Prisca Biyogo, secrétaire de séance", { size: 16, color: "B4D2C3" }), { align: AlignmentType.RIGHT, after: 0 })] }),
      ] })] })] });
    }

    // ---- pied de page : bandeau Timmy (logo, présentation, contacts) + numéro de page
    const site = String(B.timSite || "timmy.africa/workers/prisca-biyogo").trim();
    const contacts = [B.timName ? "Contact : " + B.timName : "", B.timTel, B.timMail, site.replace(/^https?:\/\//i, "").replace(/\/$/, "")].filter(Boolean).join("   ·   ");
    const dark = { fill: DARK, type: ShadingType.CLEAR, color: "auto" };
    const footer = new Footer({ children: [
      p([run("Page ", { size: 15, color: MUTE }), new TextRun({ children: [PageNumber.CURRENT], font: "Arial", size: 15, color: MUTE }), run(" / ", { size: 15, color: MUTE }), new TextRun({ children: [PageNumber.TOTAL_PAGES], font: "Arial", size: 15, color: MUTE })], { align: AlignmentType.RIGHT, after: 60 }),
      new Table({ width: { size: TW, type: WidthType.DXA }, columnWidths: [dxa(18), dxa(82)], borders: noBorders, rows: [new TableRow({ children: [
        new TableCell({ shading: dark, borders: { ...noBorders, top: { style: BorderStyle.SINGLE, size: 12, color: G } }, width: { size: dxa(18), type: WidthType.DXA }, verticalAlign: VerticalAlign.CENTER, margins: { top: 140, bottom: 140, left: 200, right: 120 },
          children: [p(timmy ? new ImageRun({ type: "png", data: timmy.data, transformation: { width: Math.round(18 * timmy.ratio), height: 18 } }) : run("Timmy", { bold: true, color: "FFFFFF" }), { after: 0 })] }),
        new TableCell({ shading: dark, borders: { ...noBorders, top: { style: BorderStyle.SINGLE, size: 12, color: G } }, width: { size: dxa(82), type: WidthType.DXA }, verticalAlign: VerticalAlign.CENTER, margins: { top: 140, bottom: 140, left: 120, right: 200 }, children: [
          p(run("Rédigé en direct par Prisca Biyogo, assistante de direction IA de Timmy.", { bold: true, size: 17, color: "FFFFFF" }), { after: 20 }),
          p(run("Elle écoute vos réunions, rédige le compte-rendu et l'envoie à chaque participant. Recrutez-la pour votre entreprise.", { size: 15, color: "BED6C9" }), { after: 40 }),
          p(run(contacts, { bold: true, size: 16, color: YEL }), { after: 0 }),
        ] }),
      ] })] }),
    ] });

    // ---- corps
    const body = [];
    const section = (t) => body.push(p(run(t, { bold: true, size: 25, color: G }), { before: 240, after: 100, keepNext: true, border: { bottom: { style: BorderStyle.SINGLE, size: 4, color: LINE, space: 2 } } }));
    const item = (label, bold, t) => body.push(p([run(label + "  ", { bold: true, color: G }), ...(bold ? [run(bold, { bold: true }), run(t ? " : " : "")] : []), run(t || "")], { indent: { left: 360, hanging: 360 }, after: 60 }));
    const table = (head, rows, widths, opt = {}) => {
      const cell = (t, i, h, ri) => new TableCell({
        width: { size: dxa(widths[i]), type: WidthType.DXA },
        shading: h ? { fill: G, type: ShadingType.CLEAR, color: "auto" } : ri % 2 ? { fill: "F6F9F7", type: ShadingType.CLEAR, color: "auto" } : undefined,
        margins: { top: 60, bottom: 60, left: 100, right: 100 },
        borders: { top: none, left: none, right: none, bottom: { style: BorderStyle.SINGLE, size: 4, color: LINE } },
        children: [p(run(t, { bold: h || (opt.bold || []).includes(i), size: 19, color: h ? "FFFFFF" : (opt.color && opt.color(i, t)) || INK }), { after: 0 })],
      });
      body.push(new Table({ width: { size: TW, type: WidthType.DXA }, columnWidths: widths.map(dxa), rows: [new TableRow({ tableHeader: true, children: head.map((t, i) => cell(t, i, true, 0)) }), ...rows.map((r, ri) => new TableRow({ children: r.map((t, i) => cell(t, i, false, ri)) }))] }));
      body.push(p(run(""), { after: 60 }));
    };

    body.push(p(run(o.titre || meta.title || "Séance", { bold: true, size: 38 }), { after: 80 }));
    const info = [meta.date, meta.place, meta.meetMs ? "Durée " + mmss(meta.meetMs) : "", people.length ? people.length + " participant" + (people.length > 1 ? "s" : "") : ""].filter(Boolean).join("  ·  ");
    if (info) body.push(p(run(info, { size: 19, color: MUTE }), { after: 120 }));
    if (meta.sim) body.push(p(run("Document de répétition (simulation) : le contenu n'est pas issu d'une vraie réunion.", { bold: true, size: 19, color: "A87400" })));
    if (o.synthese) { section("Synthèse"); body.push(p(run(o.synthese))); }
    if (o.decisions && o.decisions.length) { section("Décisions actées"); o.decisions.forEach((d, i) => item(i + 1 + ".", d.t, d.d)); }
    if (o.arbitrages && o.arbitrages.length) { section("Arbitrages"); table(["Sujet", "Options étudiées", "Retenu", "Motif"], o.arbitrages.map((a) => [a.s, a.o, a.r, a.m]), [20, 28, 26, 26], { bold: [0, 2] }); }
    if (o.actions && o.actions.length) {
      section("Matrice d'actions");
      const pc = (i, t) => { if (i !== 3) return null; const s = String(t || "").toLowerCase(); return /haut|urg|crit/.test(s) ? "C62828" : /bas|faib/.test(s) ? MUTE : "A87400"; };
      table(["Qui", "Quoi", "Quand", "Priorité"], o.actions.map((a) => [a.qui, a.quoi, a.quand, a.p]), [22, 46, 20, 12], { bold: [0, 3], color: pc });
    }
    if (o.suspens && o.suspens.length) { section("Points en suspens"); o.suspens.forEach((s) => item("•", "", s)); }
    if (o.prochaine) { section("Prochaine séance"); body.push(p(run(o.prochaine.date, { bold: true }))); (o.prochaine.odj || []).forEach((s, i) => item(i + 1 + ".", "", s)); }
    if (people.length) { section("Participants"); body.push(p(run(people.map((x) => (x.civ ? x.civ + " " : "") + x.name + (x.org ? " (" + x.org + ")" : "")).join(", ") + ".", { size: 19 }))); }
    body.push(p(run("Pour le secrétariat de séance,"), { before: 300, after: 60 }));
    body.push(p(run("Prisca Biyogo", { bold: true }), { after: 20 }));
    body.push(p(run("Office Manager & Secrétaire de séance · Timmy", { size: 19, color: MUTE })));

    const doc = new Document({
      creator: "Prisca Biyogo (Timmy)", title: "Compte-rendu - " + (o.titre || meta.title || "Séance"),
      styles: { default: { document: { run: { font: "Arial", size: 21 } } } },
      sections: [{ properties: { page: { margin: { top: 1900, bottom: 1700, left: 1020, right: 1020, header: 500, footer: 400 } } }, headers: { default: header }, footers: { default: footer }, children: body }],
    });
    return Packer.toBlob(doc);
  };
  window.crDocxName = (title, date) => (window.crPdfName ? window.crPdfName(title, date) : "Compte-rendu.pdf").replace(/\.pdf$/i, ".docx");
})();
