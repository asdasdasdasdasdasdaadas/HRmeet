import { api, online, remote, send, uncertainWrite } from "./remote";
import { readJSON } from "./browserData";
// The demo catalogue is append-only so existing job links and applications stay valid.
import { jobs, selectionTerms } from "./data";
const base = online ? 0 : jobs.length;
const read = (key, fallback) => readJSON(localStorage, key, fallback);
const listings = "hrmeet-listings";
export function hydrate(firms) {
  if (online) jobs.length = 0;
  (online ? remote.listings : read(listings, [])).forEach(({ assignment: retiredAssignment, ...job }, i) => {
    const id = online ? job.id : base + i;
    jobs[id] = {
      ...job,
      test: selectionTerms(job.test),
      id,
      age: Math.max(0, Math.floor((Date.now() - job.published) / 60000)),
    };
    if (job.owner !== "demo")
      firms[job.company] = ["local-" + job.owner, job.field || "Работодатель", job.about || "Описание компании пока не добавлено."];
  });
}
export function publishJob(firms, owner, company, p, info) {
  const list = online ? remote.listings : read(listings, []);
  const i = list.findIndex((j) => j.position === p.id && j.owner === owner);
  const job = {
    owner,
    company,
    position: p.id,
    passport: {
      base: +p.min,
      bonus: p.max - p.min,
      trial: +p.trial,
      trialPay: +p.trial ? +p.trialPay : +p.min,
      schedule: p.schedule,
      overtime: p.overtime,
      reason: p.reason,
      places: +p.places,
      stages: +p.stages,
      optional: p.optional,
      manager: !!p.manager,
      blind: !!p.blind,
      reserve: !!p.reserve,
    },
    title: p.title,
    city: p.location,
    address: p.address, point: p.point,
    format: p.format,
    exp: p.exp,
    min: p.min / 1000,
    max: p.max / 1000,
    contract: p.contract,
    test: selectionTerms(p.test),
    task: p.details,
    branding: p.branding ?? null,
    skills: p.skills,
    part: p.part === "on",
    days: +p.days,
    published: list[i]?.published || Date.now(),
    field: info.field || "Работодатель",
    about: info.about || "Компания пока не добавила описание.",
  };
  if (online)
    return send(
      "jobs",
      { job, expectedRevision: p.revision },
      { handled: true },
    ).then(
      ({ id, job: saved, profileRev }) => {
        remote.listings[id] = { ...job, ...saved, id };
        if (Number.isFinite(profileRev) && profileRev >= remote.rev) {
          remote.rev = profileRev;
          remote.db = {
            ...remote.db,
            positions: (remote.db.positions || []).filter(
              (v) => v?.id !== p.id,
            ),
          };
        }
        hydrate(firms);
      },
      async (error) => {
        if (!uncertainWrite(error)) throw error;
        const current = await api("state").catch(() => null);
        const live = current?.listings.find(
          (item) => item.owner === owner && item.position === job.position,
        );
        if (
          !current ||
          current.uid !== remote.uid ||
          !live ||
          Object.entries(job).some(
            ([key, value]) =>
              !["field", "about", "published", "passport"].includes(key) &&
              JSON.stringify(live[key]) !== JSON.stringify(value),
          ) ||
          Object.entries(job.passport).some(
            ([key, value]) => live.passport?.[key] !== value,
          )
        )
          throw error;
        remote.listings = current.listings;
        if (current.rev >= remote.rev) {
          remote.rev = current.rev;
          remote.db = current.db;
        }
        hydrate(firms);
      },
    );
  list[i < 0 ? list.length : i] = job;
  localStorage.setItem(listings, JSON.stringify(list));
  hydrate(firms);
}
export function describeCompany(firms, owner, info) {
  if (online) return;
  localStorage.setItem(
    listings,
    JSON.stringify(
      read(listings, []).map((j) =>
        j.owner === owner ? { ...j, ...info } : j,
      ),
    ),
  );
  hydrate(firms);
}
export function readThreads() {
  return online ? remote.threads || {} : read("hrmeet-incoming", {});
}
export function saveThread(a) {
  const next = { ...readThreads(), [a.thread]: a };
  localStorage.setItem("hrmeet-incoming", JSON.stringify(next));
  return next;
}
