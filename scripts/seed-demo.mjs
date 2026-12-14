// Demo data for the LOCAL database only: members, posts and sign-in test accounts.
// Run: npm run seed:demo   (re-running resets the demo posts)
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
if (!/^https?:\/\/(127\.0\.0\.1|localhost)[:/]/.test(url)) {
  console.error(`Refusing to seed ${url}: this script only runs against the local Supabase stack.`);
  process.exit(1);
}
const admin = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });

// Fake numbers in an unassigned-looking range. Do NOT put real numbers here: Contact opens a real WhatsApp chat.
const MEMBERS = [
  // sign-in demo accounts (phone + fixed code 123456, see supabase/config.jsonc)
  { key: "jean",   phone: "250788000001", name: "Jean Claude Habimana", company: "Habimana Transport", role: "truck_owner", lang: "rw", wa: "+250788000001" },
  { key: "grace",  phone: "250788000002", name: "Grace Mwangi",         company: "Mwangi Exporters",   role: "cargo_owner", lang: "en", wa: "+250788000002" },
  { key: "eric",   phone: "250788000003", name: "Eric Ndayisaba",       company: "Great Lakes Freight", role: "broker",     lang: "rw", wa: "+250788000003" },
  // poster-only members that make the board look alive
  { key: "hassan", email: "hassan@demo.local", name: "Hassan Mrema",   company: "Mrema Haulage",     role: "truck_owner", lang: "sw", wa: "+255700000011" },
  { key: "peter",  email: "peter@demo.local",  name: "Peter Okello",   company: "Okello Logistics",  role: "truck_owner", lang: "en", wa: "+256700000012" },
  { key: "faustin",email: "faustin@demo.local",name: "Faustin Mbusa",  company: "Kivu Cargo",        role: "cargo_owner", lang: "en", wa: "+243700000013" },
  { key: "joseph", email: "joseph@demo.local", name: "Joseph Kamau",   company: "Kamau Trucks",      role: "truck_owner", lang: "en", wa: "+254700000014" },
  { key: "aline",  email: "aline@demo.local",  name: "Aline Uwase",    company: null,                role: "cargo_owner", lang: "rw", wa: "+250788000015" },
];

// [owner, kind, from, to (one code or a list), lines, sizes, state, trucks, days from today, minutes ago, note]
const POSTS = [
  ["hassan", "truck", "dar_es_salaam", ["kigali", "bukavu", "goma"], ["NONE"], [], "none", 2, 1, 5, "Flatbed, any cargo going west"],
  ["grace",  "load",  "kigali",        "mombasa",  ["NONE"],             [],               "none",   3, 2, 12,   "Export goods, need flatbeds, no container"],
  ["hassan", "truck", "dar_es_salaam", "kigali",   ["MAERSK", "PIL"],    ["40ft"],         "empty",  3, 1, 8,    "Trucks ready at the port"],
  ["jean",   "truck", "kigali",        "dar_es_salaam", ["NONE"],        ["20ft", "40ft"], "empty",  2, 2, 35,   "Returning empty, good rate"],
  ["peter",  "truck", "mombasa",       "kampala",  ["MSC"],              ["40ft"],         "empty",  1, 1, 90,   null],
  ["joseph", "truck", "nairobi",       "kigali",   ["CMA_CGM", "MSC"],   ["20ft"],         "empty",  2, 3, 140,  "Via Busia and Katuna"],
  ["hassan", "truck", "dar_es_salaam", "goma",     ["CMA_CGM"],          ["40ft"],         "empty",  4, 4, 260,  null],
  ["jean",   "truck", "rusumo",        "kigali",   ["NONE"],             ["20ft", "40ft"], "loaded", 1, 0, 400,  "Available tomorrow morning"],
  ["peter",  "truck", "kampala",       "kigali",   ["PIL", "OTHER"],     ["40ft"],         "empty",  2, 2, 780,  null],
  ["joseph", "truck", "mombasa",       "nairobi",  ["MAERSK"],           ["20ft", "40ft"], "empty",  5, 1, 1500, "Daily trips"],
  ["hassan", "truck", "isaka",         "kigali",   ["NONE"],             ["40ft"],         "empty",  1, 5, 2900, null],
  ["grace",  "load",  "kigali",        "dar_es_salaam", ["MAERSK"],      ["40ft"],         "loaded", 2, 2, 20,   "Coffee for export, 2 containers"],
  ["faustin","load",  "goma",          "mombasa",  ["MSC"],              ["20ft"],         "loaded", 3, 3, 75,   null],
  ["eric",   "load",  "kigali",        "goma",     ["NONE"],             ["20ft", "40ft"], "loaded", 1, 1, 180,  "Building materials"],
  ["aline",  "load",  "rubavu",        "kigali",   ["NONE"],             ["20ft"],         "loaded", 1, 0, 320,  null],
  ["grace",  "load",  "kampala",       "kigali",   ["PIL"],              ["40ft"],         "empty",  2, 4, 640,  "Need empty 40ft for loading"],
  ["eric",   "load",  "dar_es_salaam", "kigali",   ["CMA_CGM", "MAERSK"],["40ft"],         "loaded", 4, 6, 1900, "Regular weekly shipment"],
];

async function ensureUser(m) {
  const attrs = m.phone
    ? { phone: m.phone, phone_confirm: true }
    : { email: m.email, email_confirm: true, password: "Demo-pass-123" };
  const { data, error } = await admin.auth.admin.createUser(attrs);
  if (!error) return data.user.id;
  const { data: list } = await admin.auth.admin.listUsers({ perPage: 1000 });
  const found = list.users.find((u) => (m.phone ? u.phone === m.phone : u.email === m.email));
  if (!found) throw error;
  return found.id;
}

// remove the throwaway accounts created while testing
const { data: all } = await admin.auth.admin.listUsers({ perPage: 1000 });
for (const u of all.users) if (["amina@test.local", "bosco@test.local"].includes(u.email)) await admin.auth.admin.deleteUser(u.id);

const ids = {};
for (const m of MEMBERS) {
  ids[m.key] = await ensureUser(m);
  const p = await admin.from("profiles").upsert({ id: ids[m.key], full_name: m.name, company: m.company, role: m.role, language: m.lang });
  if (p.error) throw p.error;
  const c = await admin.from("profile_contacts").upsert({ user_id: ids[m.key], whatsapp_e164: m.wa });
  if (c.error) throw c.error;
}

await admin.from("posts").delete().in("owner_id", Object.values(ids));
const day = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
const rows = POSTS.map(([owner, kind, from, to, lines, sizes, state, trucks, inDays, minsAgo, note]) => {
  const created = new Date(Date.now() - minsAgo * 60000);
  const toPlaces = Array.isArray(to) ? to : [to];
  return {
    owner_id: ids[owner], kind, from_place: from, to_place: toPlaces[0], to_places: toPlaces, shipping_lines: lines, sizes,
    container_state: state, trucks_count: trucks, available_on: day(inDays), note,
    created_at: created.toISOString(), expires_at: new Date(created.getTime() + 7 * 86400000).toISOString(),
  };
});
const ins = await admin.from("posts").insert(rows);
if (ins.error) throw ins.error;
console.log(`Seeded ${MEMBERS.length} members and ${rows.length} posts.`);
console.log("Sign in locally with +250 788000001 / 788000002 / 788000003 and code 123456.");
