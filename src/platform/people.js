import { stripAccents } from './clock';

// Vietnamese names put the family name first ("Ngô Thùy Linh" → Linh); western ones the given name ("Ava Patel" → Ava)
const VN_FAMILY = new Set(['nguyen', 'tran', 'le', 'pham', 'hoang', 'huynh', 'phan', 'vu', 'vo', 'dang', 'bui', 'do', 'ho', 'ngo', 'duong', 'ly', 'trinh', 'dinh', 'lam', 'truong', 'luong']);
// marks only Vietnamese uses: đ, dot below, hook above, horn (ơ ư), breve (ă)
const VN_MARKS = /[đĐ̛̣̉̆]/;
/** What to call someone: their preferred name when set, else a guess from the full name. Accepts a name or a person {name, nick}. */
export function givenName(who = '') {
  if (who && typeof who === 'object') return who.nick || givenName(who.name || '');
  const name = who;
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (parts.length < 2) return parts[0] || '';
  const vn = VN_MARKS.test(String(name).normalize('NFD')) || VN_FAMILY.has(stripAccents(parts[0]).toLowerCase());
  return vn ? parts[parts.length - 1] : parts[0];
}

// ---- people directory of the current tenant (kept in sync by the platform store) ----
let DIRECTORY = {};
let SOURCE = null;
export function setDirectory(users) {
  if (SOURCE === users) return;
  SOURCE = users;
  DIRECTORY = Object.fromEntries(users.map((u) => [u.id, u]));
}
/** The tenant user record for an id, or undefined */
export const personById = (id) => DIRECTORY[id];
export const initialsOf = (name = '') =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .map((p) => p[0])
    .slice(-2)
    .join('')
    .toUpperCase();
