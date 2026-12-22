// Keep images out of the polling catalogue. A published design only holds an owned URL.
export function saveBranding(input, id, revision, { run, get, str, check }) {
  if (!input) {
    run("DELETE FROM job_covers WHERE job=?", id);
    return null;
  }
  check(
    typeof input === "object" &&
      /^#[a-f0-9]{6}$/i.test(input.color) &&
      Array.isArray(input.blocks) &&
      input.blocks.length <= 6,
    400,
    "Проверьте оформление вакансии",
  );
  const result = {
    color: input.color,
    wide: input.wide === true,
    headline: str(input.headline || "", 120, 0),
    blocks: input.blocks.map((block) => {
      check(block && ["text", "list", "cards"].includes(block.type));
      return {
        type: block.type,
        title: str(block.title || "", 100, 0),
        body: str(block.body || "", 1800, 0),
      };
    }),
  };
  if (input.image) {
    const url = "/vacancy-cover/" + id + "/";
    check(typeof input.image === "string");
    if (input.image.startsWith(url)) {
      check(
        get("SELECT job FROM job_covers WHERE job=?", id),
        400,
        "Загрузите обложку заново",
      );
    } else {
      check(
        input.image.length <= 250000 &&
          /^data:image\/jpeg;base64,[a-zA-Z0-9+/]+=*$/.test(input.image),
        400,
        "Загрузите изображение меньшего размера",
      );
      const data = Buffer.from(input.image.split(",")[1], "base64");
      check(
        data.length > 4 &&
          data.readUInt16BE() === 0xffd8 &&
          data.readUInt16BE(data.length - 2) === 0xffd9,
      );
      run("INSERT OR REPLACE INTO job_covers VALUES(?,?)", id, data);
    }
    result.image = url + revision;
  } else run("DELETE FROM job_covers WHERE job=?", id);
  return result;
}
