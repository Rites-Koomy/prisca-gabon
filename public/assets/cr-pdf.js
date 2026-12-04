// Compte-rendu de séance en PDF (aux couleurs de Timmy), généré dans le navigateur avec jsPDF + jspdf-autotable (servis localement).
// window.crPdf(o, meta) -> Promise<jsPDF>   o = compte-rendu parsé (titre, synthese, decisions, arbitrages, actions, suspens, prochaine)
// meta = { title, date, place, people:[{civ,name,org,email}], meetMs, sim, brand }
// brand = { orgName, orgAddr, orgContact, orgLogo (dataURL png/jpeg), timName, timSite, timMail, timTel } : en-tête de l'organisateur, pied de page Timmy.
(function () {
  const G = [0, 133, 90], INK = [15, 26, 20], MUTE = [85, 99, 90], DARK = [4, 17, 12], YEL = [252, 209, 22];
  // Les polices standard du PDF ne couvrent que le jeu WinAnsi : on remplace les quelques caractères typographiques hors de ce jeu.
  const safe = (s) => String(s == null ? "" : s)
    .replace(/[‘’ʼ]/g, "'").replace(/[“”]/g, '"').replace(/[–—−]/g, "-")
    .replace(/…/g, "...").replace(/[   ]/g, " ").replace(/œ/g, "oe").replace(/Œ/g, "OE")
    .replace(/€/g, "EUR").replace(/[^\x00-\xff]/g, "");
  let logoCache = null;
  async function logo() {
    if (logoCache !== null) return logoCache;
    try {
      const b = await (await fetch("/assets/timmy-logo-blanc.png")).blob();
      const url = await new Promise((r, j) => { const f = new FileReader(); f.onload = () => r(f.result); f.onerror = j; f.readAsDataURL(b); });
      const img = await new Promise((r, j) => { const i = new Image(); i.onload = () => r(i); i.onerror = j; i.src = url; });
      const h = 90, w = Math.round(h * img.naturalWidth / img.naturalHeight), c = document.createElement("canvas");
      c.width = w; c.height = h; c.getContext("2d").drawImage(img, 0, 0, w, h);
      logoCache = { url: c.toDataURL("image/png"), ratio: w / h };
    } catch (e) { logoCache = false; }
    return logoCache;
  }
  const imgCache = {};
  async function imgInfo(url) {
    if (!url) return null;
    if (imgCache[url] !== undefined) return imgCache[url];
    try {
      const img = await new Promise((r, j) => { const i = new Image(); i.onload = () => r(i); i.onerror = j; i.src = url; });
      imgCache[url] = { ratio: img.naturalWidth / img.naturalHeight, fmt: /^data:image\/jpe?g/i.test(url) ? "JPEG" : "PNG" };
    } catch (e) { imgCache[url] = null; }
    return imgCache[url];
  }
  const mmss = (ms) => { const s = Math.round((ms || 0) / 1000); return s >= 60 ? Math.floor(s / 60) + " min " + String(s % 60).padStart(2, "0") : s + " s"; };

  window.crPdf = async function (o, meta) {
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ unit: "mm", format: "a4", compress: true });
    const B = meta.brand || {};
    const FH = 25; // hauteur du bandeau Timmy en pied de page
    const W = 210, M = 18, CW = W - 2 * M, BOTTOM = 297 - FH - 9;
    let y = 0;
    const lg = await logo();
    const orgLg = await imgInfo(B.orgLogo);

    if (B.orgName || orgLg) {
      // En-tête de l'organisateur (papier à en-tête) : logo, nom, adresse, contact
      const top = 12; let x = M, bottom = top;
      if (orgLg) {
        let h = 22, w = h * orgLg.ratio; if (w > 52) { w = 52; h = w / orgLg.ratio; }
        doc.addImage(B.orgLogo, orgLg.fmt, M, top, w, h); x = M + w + 6; bottom = top + h;
      }
      const tw = W - M - 58 - x; let ty = top + 4.5;
      if (B.orgName) {
        doc.setFont("helvetica", "bold"); doc.setFontSize(12.5); doc.setTextColor(...INK);
        const nl = doc.splitTextToSize(safe(B.orgName), tw); doc.text(nl, x, ty); ty += nl.length * 5.2;
      }
      doc.setFont("helvetica", "normal"); doc.setFontSize(8.6); doc.setTextColor(...MUTE);
      for (const part of [B.orgAddr, B.orgContact]) {
        if (!part) continue;
        const ll = doc.splitTextToSize(safe(String(part).replace(/\s*\n\s*/g, "\n")), tw);
        doc.text(ll, x, ty); ty += ll.length * 3.9;
      }
      bottom = Math.max(bottom, ty - 2);
      doc.setFont("helvetica", "bold"); doc.setFontSize(10); doc.setTextColor(...G);
      doc.text("COMPTE-RENDU DE SÉANCE", W - M, top + 4.5, { align: "right" });
      doc.setFont("helvetica", "normal"); doc.setFontSize(8.3); doc.setTextColor(...MUTE);
      doc.text("Rédigé par Prisca Biyogo", W - M, top + 9.5, { align: "right" });
      doc.text("secrétaire de séance", W - M, top + 13.4, { align: "right" });
      const ry = Math.max(bottom, top + 16) + 5;
      doc.setFillColor(...G); doc.rect(M, ry, CW, 1.1, "F");
      doc.setFillColor(...YEL); doc.rect(M, ry + 1.1, CW, 0.6, "F");
      y = ry + 13;
    } else {
    // En-tête (sans organisateur renseigné) : bandeau Timmy
    doc.setFillColor(...DARK); doc.rect(0, 0, W, 34, "F");
    doc.setFillColor(...G); doc.rect(0, 34, W, 1.6, "F");
    doc.setFillColor(...YEL); doc.rect(0, 35.6, W, 0.8, "F");
    if (lg) doc.addImage(lg.url, "PNG", M, 11, 9 * lg.ratio, 9);
    else { doc.setTextColor(255, 255, 255); doc.setFont("helvetica", "bold"); doc.setFontSize(18); doc.text("Timmy", M, 19); }
    doc.setTextColor(255, 255, 255); doc.setFont("helvetica", "bold"); doc.setFontSize(10);
    doc.text("COMPTE-RENDU DE SÉANCE", W - M, 15, { align: "right" });
    doc.setFont("helvetica", "normal"); doc.setFontSize(8.5); doc.setTextColor(180, 210, 195);
    doc.text("Rédigé par Prisca Biyogo, secrétaire de séance", W - M, 21, { align: "right" });
    y = 48;
    }

    // Titre et informations
    doc.setTextColor(...INK); doc.setFont("helvetica", "bold"); doc.setFontSize(19);
    const tl = doc.splitTextToSize(safe(o.titre || meta.title || "Séance"), CW);
    doc.text(tl, M, y); y += tl.length * 7.6;
    const people = meta.people || [];
    const info = [meta.date, meta.place, meta.meetMs ? "Durée " + mmss(meta.meetMs) : "", people.length ? people.length + " participant" + (people.length > 1 ? "s" : "") : ""].filter(Boolean).join("  ·  ");
    doc.setFont("helvetica", "normal"); doc.setFontSize(10); doc.setTextColor(...MUTE);
    doc.text(safe(info), M, y); y += 4;
    if (meta.sim) { y += 4; doc.setTextColor(168, 116, 0); doc.setFont("helvetica", "bold"); doc.text("Document de répétition (simulation) : le contenu n'est pas issu d'une vraie réunion.", M, y); }
    y += 6;

    const need = (h) => { if (y + h > BOTTOM) { doc.addPage(); y = 20; } };
    const section = (t) => {
      need(16); y += 4;
      doc.setFont("helvetica", "bold"); doc.setFontSize(12.5); doc.setTextColor(...G); doc.text(safe(t), M, y);
      const tw = doc.getTextWidth(safe(t));
      doc.setDrawColor(213, 221, 215); doc.setLineWidth(0.3); doc.line(M + tw + 3, y - 1.3, W - M, y - 1.3); y += 6;
      doc.setTextColor(...INK); doc.setFont("helvetica", "normal"); doc.setFontSize(10.5);
    };
    const para = (t, opt = {}) => {
      doc.setFont("helvetica", opt.bold ? "bold" : "normal"); doc.setFontSize(opt.size || 10.5);
      const lines = doc.splitTextToSize(safe(t), CW - (opt.indent || 0));
      for (const l of lines) { need(5.2); doc.text(l, M + (opt.indent || 0), y); y += 5.2; }
    };
    const item = (label, t, bold) => {
      // puce ou numéro + texte (partie en gras éventuelle)
      doc.setFontSize(10.5); doc.setFont("helvetica", "bold"); doc.setTextColor(...G);
      need(5.2); doc.text(label, M + 1, y); doc.setTextColor(...INK);
      const ind = 8, full = safe((bold ? bold + (t ? " : " : "") : "") + (t || ""));
      const lines = doc.splitTextToSize(full, CW - ind);
      lines.forEach((l, i) => {
        need(5.2);
        if (i === 0 && bold) {
          const b = safe(bold); doc.setFont("helvetica", "bold"); doc.text(b, M + ind, y); const bw = doc.getTextWidth(b);
          const rest = l.slice(b.length); doc.setFont("helvetica", "normal"); doc.text(rest, M + ind + bw, y);
        } else { doc.setFont("helvetica", "normal"); doc.text(l, M + ind, y); }
        y += 5.2;
      });
      y += 1;
    };
    const table = (head, body, widths, extra = {}) => {
      doc.autoTable({
        startY: y, head: [head.map(safe)], body: body.map((r) => r.map(safe)), margin: { left: M, right: M, bottom: FH + 10, top: 20 },
        styles: { font: "helvetica", fontSize: 9.5, textColor: INK, cellPadding: 2.4, lineColor: [213, 221, 215], lineWidth: { bottom: 0.25 } },
        headStyles: { fillColor: G, textColor: 255, fontStyle: "bold", lineWidth: 0 },
        alternateRowStyles: { fillColor: [246, 249, 247] },
        columnStyles: Object.fromEntries(widths.map((w, i) => [i, { cellWidth: w }])),
        ...extra,
      });
      y = doc.lastAutoTable.finalY + 4;
    };

    if (o.synthese) { section("Synthèse"); para(o.synthese); }
    if (o.decisions && o.decisions.length) { section("Décisions actées"); o.decisions.forEach((d, i) => item(i + 1 + ".", d.d, d.t)); }
    if (o.arbitrages && o.arbitrages.length) {
      section("Arbitrages");
      table(["Sujet", "Options étudiées", "Retenu", "Motif"], o.arbitrages.map((a) => [a.s, a.o, a.r, a.m]), [36, 50, 48, "auto"], { columnStyles: { 0: { cellWidth: 36, fontStyle: "bold" }, 1: { cellWidth: 50 }, 2: { cellWidth: 48, fontStyle: "bold" } } });
    }
    if (o.actions && o.actions.length) {
      section("Matrice d'actions");
      const pc = (p) => { const s = String(p || "").toLowerCase(); return /haut|urg|crit/.test(s) ? [198, 40, 40] : /bas|faib/.test(s) ? MUTE : [168, 116, 0]; };
      table(["Qui", "Quoi", "Quand", "Priorité"], o.actions.map((a) => [a.qui, a.quoi, a.quand, a.p]), [38, "auto", 36, 22], {
        columnStyles: { 0: { cellWidth: 38, fontStyle: "bold" }, 2: { cellWidth: 36 }, 3: { cellWidth: 22, fontStyle: "bold" } },
        didParseCell: (d) => { if (d.section === "body" && d.column.index === 3) d.cell.styles.textColor = pc(d.cell.raw); },
      });
    }
    if (o.suspens && o.suspens.length) { section("Points en suspens"); o.suspens.forEach((s) => item("•", s)); }
    if (o.prochaine) {
      section("Prochaine séance"); para(o.prochaine.date, { bold: true }); y += 1;
      (o.prochaine.odj || []).forEach((s, i) => item(i + 1 + ".", s));
    }
    if (people.length) {
      section("Participants");
      doc.setFontSize(9.5); para(people.map((p) => (p.civ ? p.civ + " " : "") + p.name + (p.org ? " (" + p.org + ")" : "")).join(", ") + ".", { size: 9.5 });
    }

    // Signature
    need(22); y += 4;
    doc.setFont("helvetica", "normal"); doc.setFontSize(10.5); doc.setTextColor(...INK); doc.text("Pour le secrétariat de séance,", M, y); y += 6;
    doc.setFont("helvetica", "bold"); doc.text("Prisca Biyogo", M, y); y += 5;
    doc.setFont("helvetica", "normal"); doc.setFontSize(9.5); doc.setTextColor(...MUTE); doc.text("Office Manager & Secrétaire de séance · Timmy", M, y);

    // Pied de page : bandeau Timmy (logo, présentation de Prisca, contacts, QR code vers le site) sur chaque page
    const site = String(B.timSite || "timmy.africa/workers/prisca-biyogo").trim();
    const siteUrl = /^https?:\/\//i.test(site) ? site : "https://" + site;
    // Ligne 1 : la personne à contacter (nom, téléphone, email) ; ligne 2 : le site. Sans nom : email · téléphone · site sur une ligne.
    const siteTxt = site.replace(/^https?:\/\//i, "").replace(/\/$/, "");
    const person = [B.timName ? "Contact : " + B.timName : "", B.timTel, B.timMail].filter(Boolean).map((x) => safe(String(x).trim())).join("   ·   ");
    const contacts = B.timName ? person : [B.timMail, B.timTel, siteTxt].filter(Boolean).map((x) => safe(String(x).trim())).join("   ·   ");
    let qr = null;
    try { if (window.qrcode) { qr = window.qrcode(0, "M"); qr.addData(siteUrl); qr.make(); } } catch (e) { qr = null; }
    const n = doc.getNumberOfPages();
    for (let i = 1; i <= n; i++) {
      doc.setPage(i);
      const fy = 297 - FH;
      doc.setFont("helvetica", "normal"); doc.setFontSize(7.5); doc.setTextColor(...MUTE);
      doc.text("Page " + i + " / " + n, W - M, fy - 3.5, { align: "right" });
      if (meta.date || meta.title) doc.text(safe((o.titre || meta.title || "") + (meta.date ? " · " + meta.date : "")).slice(0, 110), M, fy - 3.5);
      doc.setFillColor(...DARK); doc.rect(0, fy, W, FH, "F");
      doc.setFillColor(...G); doc.rect(0, fy, W, 1, "F");
      doc.setFillColor(...YEL); doc.rect(0, fy + 1, W, 0.5, "F");
      const qs = 17, qx = W - M - qs, qy = fy + (FH - qs) / 2 + 0.4;
      let tx = M;
      if (lg) { doc.addImage(lg.url, "PNG", M, fy + 6, 5.6 * lg.ratio, 5.6); tx = M + 5.6 * lg.ratio + 6; }
      const tw = qx - 5 - tx;
      doc.setTextColor(255, 255, 255); doc.setFont("helvetica", "bold"); doc.setFontSize(9);
      doc.text(doc.splitTextToSize("Rédigé en direct par Prisca Biyogo, assistante de direction IA de Timmy.", tw)[0], tx, fy + 8);
      doc.setFont("helvetica", "normal"); doc.setFontSize(8); doc.setTextColor(190, 214, 201);
      if (B.timName) {
        doc.text(doc.splitTextToSize("Elle écoute vos réunions, rédige le compte-rendu et l'envoie à chaque participant.", tw)[0], tx, fy + 12.4);
        doc.setFont("helvetica", "bold"); doc.setFontSize(8.4); doc.setTextColor(...YEL);
        doc.text(doc.splitTextToSize(contacts, tw)[0], tx, fy + 17.4);
        doc.setFont("helvetica", "normal"); doc.setFontSize(8); doc.setTextColor(190, 214, 201);
        doc.text(doc.splitTextToSize(safe(siteTxt), tw)[0], tx, fy + 21.4);
      } else {
        doc.text(doc.splitTextToSize("Elle écoute vos réunions, rédige le compte-rendu et l'envoie à chaque participant. Recrutez-la pour votre entreprise.", tw).slice(0, 2), tx, fy + 12.4);
        doc.setFont("helvetica", "bold"); doc.setFontSize(8.4); doc.setTextColor(...YEL);
        doc.text(doc.splitTextToSize(contacts, tw)[0], tx, fy + 21);
      }
      if (qr) {
        const k = qr.getModuleCount(), q = 1, cell = (qs - 2 * q) / k;
        doc.setFillColor(255, 255, 255); doc.roundedRect(qx, qy, qs, qs, 1, 1, "F");
        doc.setFillColor(...DARK);
        for (let r = 0; r < k; r++) for (let c = 0; c < k; c++) if (qr.isDark(r, c)) doc.rect(qx + q + c * cell, qy + q + r * cell, cell + 0.02, cell + 0.02, "F");
      }
      doc.link(qx, qy, qs, qs, { url: siteUrl }); doc.link(tx, fy + (B.timName ? 18.8 : 17.5), tw, 4, { url: siteUrl });
    }
    doc.setProperties({ title: safe("Compte-rendu - " + (o.titre || meta.title || "Séance")), author: "Prisca Biyogo (Timmy)", creator: "Prisca Biyogo" });
    return doc;
  };
  window.crPdfName = function (title, date) {
    const t = safe(title || "Seance").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^A-Za-z0-9 ._-]/g, "").trim().slice(0, 60) || "Seance";
    const d = safe(date || "").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^A-Za-z0-9 ]/g, "").trim();
    return ("Compte-rendu - " + t + (d ? " - " + d : "")).replace(/\s+/g, " ") + ".pdf";
  };
})();
