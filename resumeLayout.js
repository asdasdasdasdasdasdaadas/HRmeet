// A4 layout, in points. Keep all candidate data as selectable text.
export function renderResume(pdf, p, sections, skills, logo) {
  const width = pdf.internal.pageSize.getWidth();
  const height = pdf.internal.pageSize.getHeight();
  const left = 43,
    right = width - left,
    body = right - left;
  const bottom = height - 64;
  const ink = "#171b20",
    text = "#333b43",
    muted = "#525e66";
  const line = "#dce1e3",
    green = "#d6fa43";
  pdf.setProperties({
    title: [p.title, p.name].filter(Boolean).join(" — "),
    creator: "HRmeet",
  });
  pdf.setLanguage("ru");
  let y = 44;
  const clean = (value) =>
    String(value ?? "")
      .replace(/\r\n?/g, "\n")
      .replace(/\t/g, "    ")
      .trim();
  function wrap(value, size, space = body) {
    pdf.setFontSize(size);
    return pdf.splitTextToSize(clean(value), space - 2);
  }
  function put(value, x, base, size, color = ink, bold = false) {
    pdf
      .setFontSize(size)
      .setTextColor(color)
      .setDrawColor(color)
      .setLineWidth(size * 0.032);
    pdf.text(value, x, base, {
      renderingMode: bold ? "fillThenStroke" : "fill",
    });
  }
  function rule(base) {
    pdf.setDrawColor(line).setLineWidth(0.7).line(left, base, right, base);
  }
  const shortName = wrap(p.name, 9, body - 40)[0] || "";
  function room(points) {
    if (y + points <= bottom) return false;
    pdf.addPage();
    pdf.setFillColor(green).circle(left + 4, 37, 4, "F");
    put(shortName, left + 16, 40, 9, muted, true);
    rule(54);
    y = 73;
    return true;
  }
  function lines(rows, x, size, leading, color = text, bold = false, link) {
    rows.forEach((s, i) => {
      if (rows.length - i === 2) room(leading * 2);
      room(leading);
      put(s, x, y + size, size, color, bold);
      if (link && s)
        pdf.link(x, y, pdf.getTextWidth(s), leading, { url: link });
      y += leading;
    });
  }
  const initials = clean(p.name)
    .split(/\s+/)
    .slice(0, 2)
    .map((s) => Array.from(s)[0])
    .join("")
    .toUpperCase();
  const top = y;
  pdf.setFillColor(green).roundedRect(left, y, 61, 61, 17, 17, "F");
  pdf.setFontSize(22);
  put(
    initials,
    left + (61 - pdf.getTextWidth(initials)) / 2,
    y + 38,
    22,
    ink,
    true,
  );
  const x = left + 78;
  const nameSize = wrap(p.name, 25, body - 78).length > 1 ? 21 : 25;
  lines(
    wrap(p.name, nameSize, body - 78),
    x,
    nameSize,
    nameSize + 5,
    ink,
    true,
  );
  y += 4;
  lines(wrap(p.title, 15, body - 78), x, 15, 20, text);
  y = Math.max(top + 61, y) + 16;

  const meta = [
    p.salary,
    p.city,
    p.format,
    p.employment,
    p.exp === "Без опыта" ? p.exp : p.exp && "Стаж " + p.exp,
  ]
    .map(clean)
    .filter(Boolean);
  if (meta.length) {
    lines(wrap(meta.join("   ·   "), 11), left, 11, 16, ink, true);
    y += 11;
  }
  const contacts = [
    [p.phone, "tel:" + clean(p.phone).replace(/[^+\d]/g, "")],
    [p.contact, "mailto:" + clean(p.contact)],
    [p.url, /^https?:\/\//i.test(clean(p.url)) ? clean(p.url) : null],
  ].filter(([value]) => clean(value));
  let cx = left;
  for (const [value, link] of contacts) {
    const rows = wrap(value, 10, body);
    const w = pdf.getTextWidth(rows[0]);
    if (cx > left && (cx + w > right || rows.length > 1)) {
      y += 16;
      cx = left;
    }
    if (rows.length > 1) {
      lines(rows, left, 10, 15, muted, false, link);
      continue;
    }
    if (room(16)) cx = left;
    if (cx > left) pdf.setFillColor("#879198").circle(cx - 11, y + 6, 1.3, "F");
    put(rows[0], cx, y + 10, 10, muted);
    if (link) pdf.link(cx, y, w, 14, { url: link });
    cx += w + 22;
  }
  if (cx > left) y += 14;
  y += 14;
  rule(y);

  function heading(label, need) {
    if (!room(20 + 27 + need)) y += 20;
    pdf.setFillColor(green).roundedRect(left, y + 2, 5, 14, 2, 2, "F");
    put(label, left + 13, y + 14, 14, ink, true);
    y += 27;
  }
  function experience(value, label) {
    const items = clean(value).split(/\n\s*\n/);
    items.forEach((entry, index) => {
      const [first, ...rest] = entry.split("\n");
      const title = wrap(first, 11.5, body - 19);
      const dated = rest.length && /\d{4}|настоящее время/i.test(rest[0]);
      const dates = dated ? wrap(rest.shift(), 9.5, body - 19) : [];
      const notes = rest.length ? wrap(rest.join("\n"), 10.5, body - 19) : [];
      const need =
        Math.min(title.length, 3) * 16 +
        Math.min(dates.length, 2) * 15 +
        Math.min(notes.length, 2) * 15 +
        4;
      if (index === 0) heading(label, need);
      else if (!room(need + 12)) y += 12;
      const start = y,
        page = pdf.getNumberOfPages();
      pdf.setFillColor(ink).circle(left + 4, y + 7, 3, "F");
      lines(title, left + 19, 11.5, 16, ink, true);
      if (dates.length) lines(dates, left + 19, 9.5, 15, muted);
      if (notes.length) {
        y += 3;
        lines(notes, left + 19, 10.5, 15);
      }
      if (page === pdf.getNumberOfPages() && y - start > 23)
        pdf
          .setDrawColor(line)
          .setLineWidth(1)
          .line(left + 4, start + 15, left + 4, y - 2);
    });
  }
  function tags(label) {
    if (!skills.length) return;
    const rows = [[]];
    let used = 0;
    for (const skill of skills) {
      for (const row of wrap(skill, 9.5, body - 20)) {
        const w = pdf.setFontSize(9.5).getTextWidth(row) + 20;
        if (used && used + w > body) {
          rows.push([]);
          used = 0;
        }
        rows.at(-1).push({ row, w, offset: used });
        used += w + 6;
      }
    }
    // Move short skill groups together. Keep two rows on either side of a split.
    heading(label, Math.min(rows.length, 6) * 28 - 6);
    rows.forEach((items, i) => {
      if (i) y += 28;
      room(rows.length - i === 2 ? 50 : 22);
      for (const { row, w, offset } of items) {
        pdf
          .setFillColor("#eef1f2")
          .roundedRect(left + offset, y, w, 22, 7, 7, "F");
        put(row, left + offset + 10, y + 14.5, 9.5, ink);
      }
    });
    y += 22;
  }
  for (const [key, label] of sections) {
    const value = clean(p[key]);
    if (!value) continue;
    if (key === "skills") tags(label);
    else if (key === "history") experience(value, label);
    else {
      const rows = wrap(value, 10.5);
      heading(label, Math.min(rows.length, 3) * 15.5);
      lines(rows, left, 10.5, 15.5);
    }
  }
  const pages = pdf.getNumberOfPages();
  for (let n = 1; n <= pages; n++) {
    pdf.setPage(n);
    rule(height - 48);
    if (logo) {
      try {
        pdf.addImage(logo, "PNG", left, height - 36, 53, 15, "hrmeet");
      } catch {
        logo = null;
      }
    }
    if (!logo) put("HRmeet", left, height - 25, 10, ink, true);
    const number = n + "  /  " + pages;
    pdf.setFontSize(9);
    put(number, right - pdf.getTextWidth(number), height - 25, 9, muted);
  }
}
