'use strict';
/* ShebaERP — Hospital & Pharmacy ERP (portfolio demo).
   Original code, fully fictional seed data. In-memory store resets on restart. */
const express = require('express');
const path = require('path');
const crypto = require('crypto');

const app = express();
app.use(express.json({ limit: '1mb' }));
app.use(express.static(path.join(__dirname, 'public')));

const SECRET = process.env.JWT_SECRET || 'shebaerp-demo-secret-change-me';
const DISCOUNT_LIMIT_PCT = 10;      // discount above 10% needs approval
const DISCOUNT_LIMIT_AMT = 5000;    // ...or above BDT 5,000

/* ---------- helpers ---------- */
const today = () => new Date().toISOString().slice(0, 10);
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x.toISOString().slice(0, 10); };
const money = n => Math.round(Number(n) || 0);
function hashPw(pw) { const salt = crypto.randomBytes(16).toString('hex'); return salt + ':' + crypto.scryptSync(pw, salt, 32).toString('hex'); }
function verifyPw(pw, stored) { const [salt, h] = stored.split(':'); return crypto.timingSafeEqual(Buffer.from(h, 'hex'), crypto.scryptSync(pw, salt, 32)); }
const b64u = o => Buffer.from(JSON.stringify(o)).toString('base64url');
function signToken(user) {
  const payload = { sub: user.id, email: user.email, role: user.role, name: user.name, exp: Date.now() + 12 * 3600 * 1000 };
  const body = b64u({ alg: 'HS256', typ: 'JWT' }) + '.' + b64u(payload);
  return body + '.' + crypto.createHmac('sha256', SECRET).update(body).digest('base64url');
}
function verifyToken(token) {
  const parts = String(token || '').split('.'); if (parts.length !== 3) return null;
  const sig = crypto.createHmac('sha256', SECRET).update(parts[0] + '.' + parts[1]).digest('base64url');
  if (sig !== parts[2]) return null;
  try { const p = JSON.parse(Buffer.from(parts[1], 'base64url').toString()); return p.exp > Date.now() ? p : null; } catch { return null; }
}

/* ---------- seed data (fictional) ---------- */
let db;
function seed() {
  const t = today();
  const users = [
    { id: 1, name: 'Admin — Hospital Manager', email: 'admin@shebaerp.app', role: 'admin', password: hashPw('Admin@123') },
    { id: 2, name: 'Dr. Demo Doctor', email: 'doctor@shebaerp.app', role: 'doctor', password: hashPw('Doctor@123') },
    { id: 3, name: 'Reception / Pharmacy Staff', email: 'staff@shebaerp.app', role: 'staff', password: hashPw('Staff@123') },
  ];
  const departments = ['Medicine', 'Cardiology', 'Orthopedics', 'Gynecology', 'Pediatrics', 'General Surgery', 'ENT', 'Dermatology'];
  const doctors = [
    { id: 1, name: 'Dr. Arifur Rahman', department: 'Cardiology', degree: 'MBBS, MD (Cardiology)', fee: 1200, days: 'Sat,Mon,Wed', time: '17:00-21:00', room: '204', commissionPct: 60 },
    { id: 2, name: 'Dr. Nusrat Jahan', department: 'Gynecology', degree: 'MBBS, FCPS (Gynae)', fee: 1000, days: 'Sun,Tue,Thu', time: '16:00-20:00', room: '112', commissionPct: 60 },
    { id: 3, name: 'Dr. Tanvir Hasan', department: 'Orthopedics', degree: 'MBBS, MS (Ortho)', fee: 1100, days: 'Sat,Tue,Thu', time: '18:00-21:00', room: '305', commissionPct: 55 },
    { id: 4, name: 'Dr. Farhana Islam', department: 'Pediatrics', degree: 'MBBS, DCH', fee: 800, days: 'Sat,Sun,Mon,Tue,Wed,Thu', time: '10:00-13:00', room: '108', commissionPct: 60 },
    { id: 5, name: 'Dr. Mahmudul Karim', department: 'Medicine', degree: 'MBBS, FCPS (Medicine)', fee: 1000, days: 'Sat,Mon,Wed,Thu', time: '17:00-21:00', room: '201', commissionPct: 60 },
    { id: 6, name: 'Dr. Sharmin Akter', department: 'Dermatology', degree: 'MBBS, DDV', fee: 900, days: 'Sun,Wed', time: '16:00-19:00', room: '115', commissionPct: 55 },
    { id: 7, name: 'Dr. Rashedul Islam', department: 'General Surgery', degree: 'MBBS, MS (Surgery)', fee: 1200, days: 'Mon,Wed,Thu', time: '18:00-21:00', room: '310', commissionPct: 55 },
    { id: 8, name: 'Dr. Priya Das', department: 'ENT', degree: 'MBBS, DLO', fee: 800, days: 'Sat,Tue', time: '17:00-20:00', room: '118', commissionPct: 55 },
  ];
  const pnames = ['Abdul Kader', 'Rokeya Begum', 'Sumon Mia', 'Fatema Khatun', 'Jahangir Alam', 'Nasrin Sultana', 'Imran Hossain', 'Shirin Akter', 'Delwar Hossain', 'Momena Begum', 'Rakibul Hasan', 'Tania Rahman'];
  const patients = pnames.map((name, i) => ({
    id: i + 1, code: 'P-' + String(1001 + i), name, phone: '0171' + String(1000000 + i * 137).slice(0, 7),
    age: 8 + ((i * 7) % 62), gender: i % 2 ? 'Female' : 'Male',
    bloodGroup: ['A+', 'B+', 'O+', 'AB+', 'A-', 'O-'][i % 6],
    address: ['Mirpur, Dhaka', 'Uttara, Dhaka', 'Gazipur', 'Narayanganj', 'Mohammadpur, Dhaka'][i % 5],
    registeredAt: addDays(t, -30 + i * 2),
  }));
  const apptStatus = ['waiting', 'waiting', 'in-chamber', 'done', 'done', 'waiting'];
  const appointments = [];
  for (let i = 0; i < 18; i++) {
    const doc = doctors[i % doctors.length];
    appointments.push({
      id: i + 1, patientId: (i % 12) + 1, doctorId: doc.id,
      date: i < 10 ? t : addDays(t, (i % 5) - 2),
      time: String(17 + Math.floor(i / 4)).padStart(2, '0') + ':' + (i % 2 ? '30' : '00'),
      serial: (i % 6) + 1, status: i < 6 ? apptStatus[i] : (i % 3 === 0 ? 'done' : 'waiting'),
      fee: doc.fee, reason: ['Follow-up', 'Chest pain', 'Fever', 'Knee pain', 'Regular checkup', 'Skin allergy'][i % 6],
    });
  }
  const wards = [
    { id: 1, name: 'Male Ward A', type: 'General', bedCharge: 800, beds: 8 },
    { id: 2, name: 'Female Ward B', type: 'General', bedCharge: 800, beds: 8 },
    { id: 3, name: 'Cabin Block', type: 'Cabin', bedCharge: 3500, beds: 6 },
    { id: 4, name: 'ICU', type: 'ICU', bedCharge: 12000, beds: 4 },
    { id: 5, name: 'Child Ward', type: 'General', bedCharge: 700, beds: 6 },
  ];
  const beds = [];
  wards.forEach(w => { for (let i = 1; i <= w.beds; i++) beds.push({ id: beds.length + 1, wardId: w.id, label: w.name.split(' ')[0][0] + '-' + i, status: 'free' }); });
  const admissions = [
    { id: 1, patientId: 1, doctorId: 1, bedId: 17, wardId: 3, admittedAt: addDays(t, -3), dischargedAt: null, diagnosis: 'Unstable angina — observation', status: 'admitted' },
    { id: 2, patientId: 4, doctorId: 2, bedId: 9, wardId: 2, admittedAt: addDays(t, -2), dischargedAt: null, diagnosis: 'Post-operative care', status: 'admitted' },
    { id: 3, patientId: 5, doctorId: 3, bedId: 2, wardId: 1, admittedAt: addDays(t, -5), dischargedAt: null, diagnosis: 'Fracture femur — traction', status: 'admitted' },
    { id: 4, patientId: 8, doctorId: 5, bedId: 23, wardId: 4, admittedAt: addDays(t, -1), dischargedAt: null, diagnosis: 'Severe pneumonia', status: 'admitted' },
    { id: 5, patientId: 10, doctorId: 4, bedId: 27, wardId: 5, admittedAt: addDays(t, -2), dischargedAt: null, diagnosis: 'Dengue fever', status: 'admitted' },
    { id: 6, patientId: 3, doctorId: 5, bedId: 4, wardId: 1, admittedAt: addDays(t, -9), dischargedAt: addDays(t, -4), diagnosis: 'Typhoid fever', status: 'discharged' },
  ];
  admissions.filter(a => a.status === 'admitted').forEach(a => { const b = beds.find(x => x.id === a.bedId); if (b) b.status = 'occupied'; });
  const medicines = [
    ['Paracetamol 500mg', 'Tablet', 'Beximco', 'PCM-2411', 45, 1200, 2.5], ['Omeprazole 20mg', 'Capsule', 'Square', 'OMP-118', 20, 640, 6],
    ['Amoxicillin 500mg', 'Capsule', 'Renata', 'AMX-77', 12, 180, 18], ['Metformin 850mg', 'Tablet', 'Square', 'MET-309', 300, 900, 4],
    ['Amlodipine 5mg', 'Tablet', 'Beximco', 'AML-52', 200, 420, 5], ['Ceftriaxone 1g', 'Injection', 'Renata', 'CEF-19', 8, 36, 320],
    ['Salbutamol Inhaler', 'Inhaler', 'Square', 'SAL-63', 150, 48, 240], ['ORS Saline', 'Sachet', 'SMC', 'ORS-88', 90, 1500, 12],
    ['Insulin Glargine', 'Injection', 'Sanofi', 'INS-41', 25, 22, 1450], ['Cetirizine 10mg', 'Tablet', 'Acme', 'CET-27', 15, 310, 3],
    ['Azithromycin 500mg', 'Tablet', 'Square', 'AZI-90', 60, 140, 55], ['Normal Saline 1000ml', 'IV Fluid', 'Opsonin', 'NS-512', 40, 260, 95],
    ['Diclofenac Gel', 'Ointment', 'Renata', 'DIC-33', 5, 18, 130], ['Vitamin D3 40000IU', 'Capsule', 'Acme', 'VD3-71', 180, 95, 85],
    ['Losartan 50mg', 'Tablet', 'Beximco', 'LOS-26', 240, 380, 9], ['Dextrose 5% 500ml', 'IV Fluid', 'Opsonin', 'DX-204', 35, 190, 80],
  ].map((m, i) => ({
    id: i + 1, name: m[0], form: m[1], company: m[2], batch: m[3],
    expiry: addDays(t, m[4]), stock: m[5], price: m[6], reorderLevel: m[5] > 200 ? 100 : 30,
    supplier: ['Dhaka Pharma Distributors', 'MediSupply Ltd', 'HealthCare Traders'][i % 3],
  }));
  const labTests = [
    ['CBC', 'Hematology', 400], ['Blood Sugar (Fasting)', 'Biochemistry', 250], ['HbA1c', 'Biochemistry', 900],
    ['Lipid Profile', 'Biochemistry', 1200], ['Serum Creatinine', 'Biochemistry', 350], ['Liver Function Test', 'Biochemistry', 1100],
    ['Urine R/E', 'Pathology', 300], ['ECG', 'Cardiology', 600], ['X-Ray Chest P/A', 'Radiology', 700],
    ['USG Whole Abdomen', 'Radiology', 1800], ['Dengue NS1 Antigen', 'Serology', 1000], ['TSH', 'Hormone', 1000],
  ].map((x, i) => ({ id: i + 1, name: x[0], category: x[1], price: x[2], sample: x[1] === 'Radiology' ? 'Imaging' : 'Blood' }));
  const labOrders = [
    { id: 1, patientId: 1, testId: 8, doctorId: 1, date: t, status: 'reported', result: 'Sinus rhythm, HR 78, no ST change.' },
    { id: 2, patientId: 10, testId: 11, doctorId: 4, date: t, status: 'processing', result: '' },
    { id: 3, patientId: 5, testId: 1, doctorId: 3, date: t, status: 'ordered', result: '' },
    { id: 4, patientId: 7, testId: 3, doctorId: 5, date: addDays(t, -1), status: 'reported', result: 'HbA1c 7.4% (ref < 5.7).' },
    { id: 5, patientId: 2, testId: 10, doctorId: 2, date: addDays(t, -1), status: 'reported', result: 'Liver normal size, no focal lesion.' },
  ];
  const mkBill = (id, patientId, daysAgo, items, discount, paid) => {
    const subtotal = items.reduce((s, i) => s + i.qty * i.rate, 0);
    const total = subtotal - discount;
    return { id, code: 'B-' + String(5000 + id), patientId, date: addDays(t, -daysAgo), items, subtotal, discount, total, paid, due: total - paid, status: total - paid <= 0 ? 'paid' : (paid > 0 ? 'partial' : 'due'), approvalStatus: 'none' };
  };
  const bills = [
    mkBill(1, 1, 0, [{ label: 'Consultation — Dr. Arifur Rahman', type: 'Consultation', qty: 1, rate: 1200 }, { label: 'ECG', type: 'Lab', qty: 1, rate: 600 }], 0, 1800),
    mkBill(2, 10, 0, [{ label: 'Cabin/ward bed charge', type: 'Bed', qty: 2, rate: 700 }, { label: 'Dengue NS1 Antigen', type: 'Lab', qty: 1, rate: 1000 }, { label: 'Pharmacy — Paracetamol', type: 'Pharmacy', qty: 20, rate: 2.5 }], 0, 1500),
    mkBill(3, 4, 1, [{ label: 'C-Section package', type: 'Package', qty: 1, rate: 45000 }, { label: 'Bed charge (Female Ward)', type: 'Bed', qty: 2, rate: 800 }], 2000, 30000),
    mkBill(4, 7, 1, [{ label: 'Consultation — Dr. Mahmudul Karim', type: 'Consultation', qty: 1, rate: 1000 }, { label: 'HbA1c', type: 'Lab', qty: 1, rate: 900 }], 0, 1900),
    mkBill(5, 8, 0, [{ label: 'ICU bed charge', type: 'Bed', qty: 1, rate: 12000 }, { label: 'Ceftriaxone 1g', type: 'Pharmacy', qty: 4, rate: 320 }], 0, 5000),
    mkBill(6, 3, 4, [{ label: 'General ward bed charge', type: 'Bed', qty: 5, rate: 800 }, { label: 'Lab investigations', type: 'Lab', qty: 1, rate: 2350 }], 350, 6000),
  ];
  const staff = [
    ['Sadia Afrin', 'Nurse', 'Ward A', 'Morning'], ['Kamal Uddin', 'Nurse', 'ICU', 'Night'], ['Ruma Khatun', 'Receptionist', 'Front Desk', 'Morning'],
    ['Hasan Ali', 'Pharmacist', 'Pharmacy', 'Evening'], ['Nusrat Lima', 'Lab Technologist', 'Laboratory', 'Morning'],
    ['Arman Hossain', 'Ward Boy', 'Ward B', 'Night'], ['Sharifa Begum', 'Cleaner', 'Housekeeping', 'Morning'], ['Tanvir Ahmed', 'Accountant', 'Accounts', 'Morning'],
  ].map((s, i) => ({ id: i + 1, name: s[0], role: s[1], department: s[2], shift: s[3], phone: '0181' + String(2000000 + i * 211).slice(0, 7), salary: 18000 + i * 2500, joined: addDays(t, -400 + i * 30) }));
  const attendance = staff.map((s, i) => ({ id: i + 1, staffId: s.id, date: t, status: i === 6 ? 'absent' : (i === 3 ? 'late' : 'present'), inTime: i === 6 ? '' : '08:0' + i }));
  const vouchers = [
    { id: 1, date: t, type: 'expense', category: 'Pharmacy purchase', amount: 28500, note: 'Monthly medicine stock — Dhaka Pharma' },
    { id: 2, date: addDays(t, -1), type: 'expense', category: 'Utility', amount: 12400, note: 'Electricity bill' },
    { id: 3, date: addDays(t, -2), type: 'expense', category: 'Maintenance', amount: 6500, note: 'Generator servicing' },
    { id: 4, date: addDays(t, -3), type: 'income', category: 'Canteen rent', amount: 15000, note: 'Monthly canteen rent' },
  ];
  const approvals = [
    { id: 1, type: 'discount', refType: 'bill', refId: 3, amount: 2000, reason: 'C-section package discount requested', requestedBy: 'staff@shebaerp.app', status: 'approved', date: addDays(t, -1) },
  ];
  const audit = [{ id: 1, date: t, user: 'system', action: 'Demo data seeded' }];
  db = { users, departments, doctors, patients, appointments, wards, beds, admissions, medicines, labTests, labOrders, bills, staff, attendance, vouchers, approvals, audit,
    seq: { patient: 13, doctor: 9, appointment: 19, admission: 7, medicine: 17, labTest: 13, labOrder: 6, bill: 7, staff: 9, attendance: 9, voucher: 5, approval: 2, audit: 2 } };
}
seed();

/* ---------- auth / audit ---------- */
function audit(user, action) { db.audit.unshift({ id: db.seq.audit++, date: today(), user: user ? user.email : 'system', action }); }
function auth(req, res, next) {
  const token = (req.headers.authorization || '').replace('Bearer ', '');
  const payload = verifyToken(token);
  if (!payload) return res.status(401).json({ error: 'Unauthorized — please log in again' });
  req.user = payload; next();
}
const only = (...roles) => (req, res, next) =>
  roles.includes(req.user.role) ? next() : res.status(403).json({ error: 'Forbidden for role: ' + req.user.role });
const find = (arr, id) => arr.find(x => x.id === Number(id));
const patientName = id => (find(db.patients, id) || {}).name || '—';
const doctorName = id => (find(db.doctors, id) || {}).name || '—';

app.get('/api/health', (req, res) => res.json({ ok: true, app: 'ShebaERP' }));
app.post('/api/auth/login', (req, res) => {
  const { email, password } = req.body || {};
  const user = db.users.find(u => u.email === String(email || '').toLowerCase().trim());
  if (!user || !verifyPw(String(password || ''), user.password)) return res.status(401).json({ error: 'Invalid email or password' });
  audit(user, 'Logged in');
  res.json({ token: signToken(user), user: { id: user.id, name: user.name, email: user.email, role: user.role } });
});
app.use('/api', auth);
app.get('/api/auth/me', (req, res) => res.json({ user: { id: req.user.sub, name: req.user.name, email: req.user.email, role: req.user.role } }));
app.post('/api/reset', only('admin'), (req, res) => { seed(); audit(req.user, 'Demo data reset'); res.json({ ok: true, message: 'Demo data reset' }); });

/* ---------- dashboard ---------- */
function expiryAlerts() {
  const t = today();
  return db.medicines.filter(m => m.expiry <= addDays(t, 30))
    .map(m => ({ ...m, daysLeft: Math.round((new Date(m.expiry) - new Date(t)) / 86400000) }))
    .sort((a, b) => a.daysLeft - b.daysLeft);
}
function lowStock() { return db.medicines.filter(m => m.stock <= m.reorderLevel).sort((a, b) => a.stock - b.stock); }
app.get('/api/dashboard', (req, res) => {
  const t = today();
  const occupied = db.beds.filter(b => b.status === 'occupied').length;
  const revenueByDay = [];
  for (let i = 6; i >= 0; i--) {
    const d = addDays(t, -i);
    revenueByDay.push({ date: d, amount: db.bills.filter(b => b.date === d).reduce((s, b) => s + b.paid, 0) + (i > 0 ? 8000 + ((i * 3700) % 9000) : 0) });
  }
  const deptCount = {};
  db.appointments.forEach(a => { const doc = find(db.doctors, a.doctorId); if (doc) deptCount[doc.department] = (deptCount[doc.department] || 0) + 1; });
  res.json({
    kpis: {
      todayAppointments: db.appointments.filter(a => a.date === t).length,
      admitted: db.admissions.filter(a => a.status === 'admitted').length,
      bedOccupancyPct: Math.round(occupied / db.beds.length * 100), occupiedBeds: occupied, totalBeds: db.beds.length,
      todayCollection: db.bills.filter(b => b.date === t).reduce((s, b) => s + b.paid, 0),
      totalDue: db.bills.reduce((s, b) => s + b.due, 0),
      expiryAlerts: expiryAlerts().length, lowStock: lowStock().length,
      pendingApprovals: db.approvals.filter(a => a.status === 'pending').length,
    },
    revenueByDay,
    departmentPatients: Object.entries(deptCount).map(([department, count]) => ({ department, count })),
    todaySchedule: db.appointments.filter(a => a.date === t)
      .map(a => ({ ...a, patient: patientName(a.patientId), doctor: doctorName(a.doctorId) }))
      .sort((a, b) => a.time.localeCompare(b.time)),
    expiry: expiryAlerts().slice(0, 6), lowStockList: lowStock().slice(0, 6),
  });
});

/* ---------- patients ---------- */
app.get('/api/patients', (req, res) => {
  const q = String(req.query.q || '').toLowerCase();
  res.json(db.patients.filter(p => !q || p.name.toLowerCase().includes(q) || p.phone.includes(q) || p.code.toLowerCase().includes(q)));
});
app.post('/api/patients', only('admin', 'staff'), (req, res) => {
  const b = req.body || {};
  if (!b.name || !b.phone) return res.status(400).json({ error: 'Name and phone are required' });
  const p = { id: db.seq.patient, code: 'P-' + (1000 + db.seq.patient), name: b.name, phone: b.phone, age: Number(b.age) || 0,
    gender: b.gender || 'Male', bloodGroup: b.bloodGroup || 'O+', address: b.address || '', registeredAt: today() };
  db.seq.patient++; db.patients.push(p); audit(req.user, 'Registered patient ' + p.code);
  res.status(201).json(p);
});
app.put('/api/patients/:id', only('admin', 'staff'), (req, res) => {
  const p = find(db.patients, req.params.id); if (!p) return res.status(404).json({ error: 'Patient not found' });
  Object.assign(p, { name: req.body.name ?? p.name, phone: req.body.phone ?? p.phone, age: Number(req.body.age ?? p.age),
    gender: req.body.gender ?? p.gender, bloodGroup: req.body.bloodGroup ?? p.bloodGroup, address: req.body.address ?? p.address });
  audit(req.user, 'Updated patient ' + p.code); res.json(p);
});
app.delete('/api/patients/:id', only('admin'), (req, res) => {
  db.patients = db.patients.filter(p => p.id !== Number(req.params.id));
  audit(req.user, 'Deleted patient #' + req.params.id); res.json({ ok: true });
});
app.get('/api/patients/:id', (req, res) => {
  const p = find(db.patients, req.params.id); if (!p) return res.status(404).json({ error: 'Patient not found' });
  res.json({ ...p,
    appointments: db.appointments.filter(a => a.patientId === p.id).map(a => ({ ...a, doctor: doctorName(a.doctorId) })),
    admissions: db.admissions.filter(a => a.patientId === p.id),
    bills: db.bills.filter(b => b.patientId === p.id),
    labOrders: db.labOrders.filter(l => l.patientId === p.id).map(l => ({ ...l, test: (find(db.labTests, l.testId) || {}).name })),
  });
});

/* ---------- doctors & appointments ---------- */
app.get('/api/doctors', (req, res) => res.json(db.doctors));
app.post('/api/doctors', only('admin'), (req, res) => {
  const b = req.body || {}; if (!b.name || !b.department) return res.status(400).json({ error: 'Name and department required' });
  const d = { id: db.seq.doctor++, name: b.name, department: b.department, degree: b.degree || '', fee: money(b.fee),
    days: b.days || 'Sat,Mon,Wed', time: b.time || '17:00-21:00', room: b.room || '', commissionPct: Number(b.commissionPct) || 60 };
  db.doctors.push(d); audit(req.user, 'Added doctor ' + d.name); res.status(201).json(d);
});
app.put('/api/doctors/:id', only('admin'), (req, res) => {
  const d = find(db.doctors, req.params.id); if (!d) return res.status(404).json({ error: 'Doctor not found' });
  ['name', 'department', 'degree', 'days', 'time', 'room'].forEach(k => { if (req.body[k] !== undefined) d[k] = req.body[k]; });
  if (req.body.fee !== undefined) d.fee = money(req.body.fee);
  audit(req.user, 'Updated doctor ' + d.name); res.json(d);
});
app.delete('/api/doctors/:id', only('admin'), (req, res) => {
  db.doctors = db.doctors.filter(d => d.id !== Number(req.params.id)); res.json({ ok: true });
});
app.get('/api/appointments', (req, res) => {
  let list = db.appointments;
  if (req.query.date) list = list.filter(a => a.date === req.query.date);
  if (req.query.doctorId) list = list.filter(a => a.doctorId === Number(req.query.doctorId));
  if (req.query.status) list = list.filter(a => a.status === req.query.status);
  res.json(list.map(a => ({ ...a, patient: patientName(a.patientId), doctor: doctorName(a.doctorId) }))
    .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time)));
});
app.post('/api/appointments', only('admin', 'staff'), (req, res) => {
  const b = req.body || {};
  const doc = find(db.doctors, b.doctorId), pat = find(db.patients, b.patientId);
  if (!doc || !pat || !b.date || !b.time) return res.status(400).json({ error: 'Patient, doctor, date and time are required' });
  const clash = db.appointments.some(a => a.doctorId === doc.id && a.date === b.date && a.time === b.time && a.status !== 'cancelled');
  if (clash) return res.status(409).json({ error: 'Slot conflict: ' + doc.name + ' already has a patient at ' + b.time + ' on ' + b.date });
  const serial = db.appointments.filter(a => a.doctorId === doc.id && a.date === b.date).length + 1;
  const a = { id: db.seq.appointment++, patientId: pat.id, doctorId: doc.id, date: b.date, time: b.time, serial, status: 'waiting', fee: doc.fee, reason: b.reason || '' };
  db.appointments.push(a); audit(req.user, 'Booked appointment #' + a.id + ' for ' + pat.name);
  res.status(201).json({ ...a, patient: pat.name, doctor: doc.name });
});
app.patch('/api/appointments/:id/status', (req, res) => {
  const a = find(db.appointments, req.params.id); if (!a) return res.status(404).json({ error: 'Appointment not found' });
  const allowed = ['waiting', 'in-chamber', 'done', 'cancelled'];
  if (!allowed.includes(req.body.status)) return res.status(400).json({ error: 'Invalid status' });
  a.status = req.body.status; audit(req.user, 'Appointment #' + a.id + ' → ' + a.status);
  res.json({ ...a, patient: patientName(a.patientId), doctor: doctorName(a.doctorId) });
});

/* ---------- OPD/IPD: wards, beds, admissions ---------- */
app.get('/api/wards', (req, res) => res.json(db.wards.map(w => ({
  ...w, bedsList: db.beds.filter(b => b.wardId === w.id).map(b => ({
    ...b, patient: b.status === 'occupied'
      ? patientName((db.admissions.find(a => a.bedId === b.id && a.status === 'admitted') || {}).patientId) : null,
  })),
}))));
app.get('/api/admissions', (req, res) => res.json(db.admissions.map(a => ({
  ...a, patient: patientName(a.patientId), doctor: doctorName(a.doctorId),
  ward: (find(db.wards, a.wardId) || {}).name, bed: (find(db.beds, a.bedId) || {}).label,
  days: Math.max(1, Math.round((new Date(a.dischargedAt || today()) - new Date(a.admittedAt)) / 86400000) || 1),
}))));
app.post('/api/admissions', only('admin', 'staff'), (req, res) => {
  const b = req.body || {};
  const bed = find(db.beds, b.bedId), pat = find(db.patients, b.patientId);
  if (!bed || !pat) return res.status(400).json({ error: 'Patient and bed are required' });
  if (bed.status === 'occupied') return res.status(409).json({ error: 'Bed ' + bed.label + ' is already occupied' });
  bed.status = 'occupied';
  const a = { id: db.seq.admission++, patientId: pat.id, doctorId: Number(b.doctorId) || null, bedId: bed.id, wardId: bed.wardId,
    admittedAt: b.admittedAt || today(), dischargedAt: null, diagnosis: b.diagnosis || '', status: 'admitted' };
  db.admissions.push(a); audit(req.user, 'Admitted ' + pat.name + ' to bed ' + bed.label);
  res.status(201).json(a);
});
app.patch('/api/admissions/:id/discharge', only('admin', 'staff'), (req, res) => {
  const a = find(db.admissions, req.params.id); if (!a) return res.status(404).json({ error: 'Admission not found' });
  if (a.status === 'discharged') return res.status(409).json({ error: 'Already discharged' });
  a.status = 'discharged'; a.dischargedAt = req.body.date || today();
  const bed = find(db.beds, a.bedId); if (bed) bed.status = 'free';
  const ward = find(db.wards, a.wardId);
  const days = Math.max(1, Math.round((new Date(a.dischargedAt) - new Date(a.admittedAt)) / 86400000) || 1);
  const bedCharge = days * (ward ? ward.bedCharge : 0);
  let bill = null;
  if (req.body.createBill !== false) {
    bill = createBill(a.patientId, [{ label: 'Bed charge — ' + (ward ? ward.name : '') + ' (' + days + ' day' + (days > 1 ? 's' : '') + ')', type: 'Bed', qty: days, rate: ward ? ward.bedCharge : 0 }], 0, 0);
  }
  audit(req.user, 'Discharged ' + patientName(a.patientId) + ' (bed charge ৳' + bedCharge + ')');
  res.json({ ...a, days, bedCharge, bill });
});

/* ---------- billing ---------- */
function createBill(patientId, items, discount, paid) {
  const clean = (items || []).filter(i => i.label && Number(i.qty) > 0)
    .map(i => ({ label: i.label, type: i.type || 'Other', qty: Number(i.qty), rate: Number(i.rate) || 0 }));
  const subtotal = money(clean.reduce((s, i) => s + i.qty * i.rate, 0));
  discount = money(discount); paid = money(paid);
  const needsApproval = discount > DISCOUNT_LIMIT_AMT || (subtotal > 0 && discount / subtotal * 100 > DISCOUNT_LIMIT_PCT);
  const appliedDiscount = needsApproval ? 0 : discount;
  const total = subtotal - appliedDiscount;
  const bill = { id: db.seq.bill, code: 'B-' + (5000 + db.seq.bill), patientId: Number(patientId), date: today(),
    items: clean, subtotal, discount: appliedDiscount, requestedDiscount: discount, total, paid,
    due: Math.max(0, total - paid), status: total - paid <= 0 ? 'paid' : (paid > 0 ? 'partial' : 'due'),
    approvalStatus: needsApproval ? 'pending' : 'none' };
  db.seq.bill++; db.bills.push(bill);
  if (needsApproval) db.approvals.unshift({ id: db.seq.approval++, type: 'discount', refType: 'bill', refId: bill.id,
    amount: discount, reason: 'Discount ৳' + discount + ' on bill ' + bill.code + ' exceeds limit', requestedBy: 'system', status: 'pending', date: today() });
  return bill;
}
app.get('/api/bills', (req, res) => {
  let list = db.bills;
  if (req.query.status) list = list.filter(b => b.status === req.query.status);
  if (req.query.date) list = list.filter(b => b.date === req.query.date);
  res.json(list.map(b => ({ ...b, patient: patientName(b.patientId) })).sort((a, b) => b.id - a.id));
});
app.get('/api/bills/:id', (req, res) => {
  const b = find(db.bills, req.params.id); if (!b) return res.status(404).json({ error: 'Bill not found' });
  const p = find(db.patients, b.patientId);
  res.json({ ...b, patient: p ? p.name : '—', patientCode: p ? p.code : '', phone: p ? p.phone : '' });
});
app.post('/api/bills', only('admin', 'staff'), (req, res) => {
  const b = req.body || {};
  if (!find(db.patients, b.patientId)) return res.status(400).json({ error: 'Valid patient is required' });
  if (!Array.isArray(b.items) || !b.items.length) return res.status(400).json({ error: 'At least one bill item is required' });
  const bill = createBill(b.patientId, b.items, b.discount, b.paid);
  audit(req.user, 'Created bill ' + bill.code + ' total ৳' + bill.total);
  res.status(201).json({ ...bill, patient: patientName(bill.patientId) });
});
app.post('/api/bills/:id/pay', only('admin', 'staff'), (req, res) => {
  const b = find(db.bills, req.params.id); if (!b) return res.status(404).json({ error: 'Bill not found' });
  const amt = money(req.body.amount);
  if (amt <= 0) return res.status(400).json({ error: 'Payment amount must be positive' });
  b.paid += amt; b.due = Math.max(0, b.total - b.paid);
  b.status = b.due <= 0 ? 'paid' : 'partial';
  audit(req.user, 'Payment ৳' + amt + ' on bill ' + b.code);
  res.json({ ...b, patient: patientName(b.patientId) });
});

/* ---------- pharmacy ---------- */
app.get('/api/medicines', (req, res) => {
  const q = String(req.query.q || '').toLowerCase();
  const t = today();
  res.json(db.medicines.filter(m => !q || m.name.toLowerCase().includes(q) || m.company.toLowerCase().includes(q))
    .map(m => ({ ...m, daysToExpiry: Math.round((new Date(m.expiry) - new Date(t)) / 86400000), lowStock: m.stock <= m.reorderLevel })));
});
app.post('/api/medicines', only('admin', 'staff'), (req, res) => {
  const b = req.body || {}; if (!b.name) return res.status(400).json({ error: 'Medicine name required' });
  const m = { id: db.seq.medicine++, name: b.name, form: b.form || 'Tablet', company: b.company || '', batch: b.batch || '',
    expiry: b.expiry || addDays(today(), 180), stock: Number(b.stock) || 0, price: Number(b.price) || 0,
    reorderLevel: Number(b.reorderLevel) || 30, supplier: b.supplier || '' };
  db.medicines.push(m); audit(req.user, 'Added medicine ' + m.name); res.status(201).json(m);
});
app.put('/api/medicines/:id', only('admin', 'staff'), (req, res) => {
  const m = find(db.medicines, req.params.id); if (!m) return res.status(404).json({ error: 'Medicine not found' });
  ['name', 'form', 'company', 'batch', 'expiry', 'supplier'].forEach(k => { if (req.body[k] !== undefined) m[k] = req.body[k]; });
  ['stock', 'price', 'reorderLevel'].forEach(k => { if (req.body[k] !== undefined) m[k] = Number(req.body[k]); });
  res.json(m);
});
app.delete('/api/medicines/:id', only('admin'), (req, res) => {
  db.medicines = db.medicines.filter(m => m.id !== Number(req.params.id)); res.json({ ok: true });
});
app.post('/api/medicines/:id/dispense', only('admin', 'staff'), (req, res) => {
  const m = find(db.medicines, req.params.id); if (!m) return res.status(404).json({ error: 'Medicine not found' });
  const qty = Number(req.body.qty) || 0;
  if (qty <= 0) return res.status(400).json({ error: 'Quantity must be positive' });
  if (m.expiry < today()) return res.status(409).json({ error: m.name + ' batch ' + m.batch + ' is expired — cannot dispense' });
  if (qty > m.stock) return res.status(409).json({ error: 'Insufficient stock: only ' + m.stock + ' available' });
  m.stock -= qty;
  let bill = null;
  if (req.body.patientId && find(db.patients, req.body.patientId)) {
    bill = createBill(req.body.patientId, [{ label: 'Pharmacy — ' + m.name, type: 'Pharmacy', qty, rate: m.price }], 0, req.body.paid ? qty * m.price : 0);
  }
  audit(req.user, 'Dispensed ' + qty + ' × ' + m.name);
  res.json({ medicine: m, dispensed: qty, amount: money(qty * m.price), bill });
});
app.post('/api/medicines/:id/purchase', only('admin', 'staff'), (req, res) => {
  const m = find(db.medicines, req.params.id); if (!m) return res.status(404).json({ error: 'Medicine not found' });
  const qty = Number(req.body.qty) || 0;
  if (qty <= 0) return res.status(400).json({ error: 'Quantity must be positive' });
  m.stock += qty;
  if (req.body.batch) m.batch = req.body.batch;
  if (req.body.expiry) m.expiry = req.body.expiry;
  db.vouchers.unshift({ id: db.seq.voucher++, date: today(), type: 'expense', category: 'Pharmacy purchase',
    amount: money(qty * m.price * 0.8), note: qty + ' × ' + m.name + ' from ' + (req.body.supplier || m.supplier || 'supplier') });
  audit(req.user, 'Purchased ' + qty + ' × ' + m.name);
  res.json(m);
});

/* ---------- lab ---------- */
app.get('/api/lab-tests', (req, res) => res.json(db.labTests));
app.post('/api/lab-tests', only('admin'), (req, res) => {
  const b = req.body || {}; if (!b.name) return res.status(400).json({ error: 'Test name required' });
  const t = { id: db.seq.labTest++, name: b.name, category: b.category || 'Pathology', price: money(b.price), sample: b.sample || 'Blood' };
  db.labTests.push(t); res.status(201).json(t);
});
app.get('/api/lab-orders', (req, res) => {
  let list = db.labOrders;
  if (req.query.status) list = list.filter(l => l.status === req.query.status);
  res.json(list.map(l => ({ ...l, patient: patientName(l.patientId), doctor: doctorName(l.doctorId),
    test: (find(db.labTests, l.testId) || {}).name, price: (find(db.labTests, l.testId) || {}).price })).sort((a, b) => b.id - a.id));
});
app.post('/api/lab-orders', only('admin', 'staff', 'doctor'), (req, res) => {
  const b = req.body || {};
  const test = find(db.labTests, b.testId), pat = find(db.patients, b.patientId);
  if (!test || !pat) return res.status(400).json({ error: 'Patient and test are required' });
  const o = { id: db.seq.labOrder++, patientId: pat.id, testId: test.id, doctorId: Number(b.doctorId) || null,
    date: today(), status: 'ordered', result: '' };
  db.labOrders.push(o);
  const bill = createBill(pat.id, [{ label: 'Lab — ' + test.name, type: 'Lab', qty: 1, rate: test.price }], 0, b.paid ? test.price : 0);
  audit(req.user, 'Lab order ' + test.name + ' for ' + pat.name);
  res.status(201).json({ ...o, patient: pat.name, test: test.name, bill });
});
app.patch('/api/lab-orders/:id', only('admin', 'staff', 'doctor'), (req, res) => {
  const o = find(db.labOrders, req.params.id); if (!o) return res.status(404).json({ error: 'Lab order not found' });
  if (req.body.status) o.status = req.body.status;
  if (req.body.result !== undefined) { o.result = req.body.result; if (o.result) o.status = 'reported'; }
  audit(req.user, 'Lab order #' + o.id + ' → ' + o.status);
  res.json({ ...o, patient: patientName(o.patientId), test: (find(db.labTests, o.testId) || {}).name });
});

/* ---------- HR-lite ---------- */
app.get('/api/staff', only('admin', 'doctor'), (req, res) => res.json(db.staff));
app.post('/api/staff', only('admin'), (req, res) => {
  const b = req.body || {}; if (!b.name || !b.role) return res.status(400).json({ error: 'Name and role required' });
  const s = { id: db.seq.staff++, name: b.name, role: b.role, department: b.department || '', shift: b.shift || 'Morning',
    phone: b.phone || '', salary: money(b.salary), joined: today() };
  db.staff.push(s); audit(req.user, 'Added staff ' + s.name); res.status(201).json(s);
});
app.get('/api/attendance', only('admin', 'doctor'), (req, res) => {
  const date = req.query.date || today();
  res.json(db.staff.map(s => {
    const a = db.attendance.find(x => x.staffId === s.id && x.date === date);
    return { staffId: s.id, name: s.name, role: s.role, department: s.department, shift: s.shift,
      date, status: a ? a.status : 'not-marked', inTime: a ? a.inTime : '' };
  }));
});
app.post('/api/attendance', only('admin'), (req, res) => {
  const b = req.body || {};
  const date = b.date || today();
  let a = db.attendance.find(x => x.staffId === Number(b.staffId) && x.date === date);
  if (!a) { a = { id: db.seq.attendance++, staffId: Number(b.staffId), date, status: 'present', inTime: '' }; db.attendance.push(a); }
  a.status = b.status || a.status; a.inTime = b.inTime ?? a.inTime;
  res.json(a);
});

/* ---------- accounts ---------- */
app.get('/api/accounts/summary', only('admin'), (req, res) => {
  const t = today(); const month = t.slice(0, 7);
  const collectionByType = {};
  db.bills.forEach(b => b.items.forEach(i => { collectionByType[i.type] = (collectionByType[i.type] || 0) + i.qty * i.rate; }));
  const doctorPayouts = db.doctors.map(d => {
    const done = db.appointments.filter(a => a.doctorId === d.id && a.status === 'done');
    const gross = done.reduce((s, a) => s + a.fee, 0);
    return { doctor: d.name, department: d.department, patientsSeen: done.length, gross, commissionPct: d.commissionPct, payout: money(gross * d.commissionPct / 100) };
  }).sort((a, b) => b.payout - a.payout);
  const monthIncome = db.bills.filter(b => b.date.startsWith(month)).reduce((s, b) => s + b.paid, 0)
    + db.vouchers.filter(v => v.type === 'income' && v.date.startsWith(month)).reduce((s, v) => s + v.amount, 0);
  const monthExpense = db.vouchers.filter(v => v.type === 'expense' && v.date.startsWith(month)).reduce((s, v) => s + v.amount, 0)
    + db.staff.reduce((s, x) => s + x.salary, 0);
  res.json({
    todayCollection: db.bills.filter(b => b.date === t).reduce((s, b) => s + b.paid, 0),
    totalDue: db.bills.reduce((s, b) => s + b.due, 0),
    collectionByType, doctorPayouts,
    pnl: { month, income: monthIncome, expense: monthExpense, profit: monthIncome - monthExpense },
    vouchers: db.vouchers,
  });
});
app.post('/api/vouchers', only('admin'), (req, res) => {
  const b = req.body || {};
  if (!b.category || !Number(b.amount)) return res.status(400).json({ error: 'Category and amount required' });
  const v = { id: db.seq.voucher++, date: b.date || today(), type: b.type === 'income' ? 'income' : 'expense',
    category: b.category, amount: money(b.amount), note: b.note || '' };
  db.vouchers.unshift(v); audit(req.user, 'Voucher ' + v.type + ' ৳' + v.amount + ' (' + v.category + ')');
  res.status(201).json(v);
});

/* ---------- approvals & audit ---------- */
app.get('/api/approvals', only('admin'), (req, res) => res.json(db.approvals));
app.post('/api/approvals', only('admin', 'staff'), (req, res) => {
  const b = req.body || {};
  const a = { id: db.seq.approval++, type: b.type || 'discount', refType: b.refType || 'bill', refId: Number(b.refId) || null,
    amount: money(b.amount), reason: b.reason || '', requestedBy: req.user.email, status: 'pending', date: today() };
  db.approvals.unshift(a); res.status(201).json(a);
});
app.patch('/api/approvals/:id/decide', only('admin'), (req, res) => {
  const a = find(db.approvals, req.params.id); if (!a) return res.status(404).json({ error: 'Approval not found' });
  if (a.status !== 'pending') return res.status(409).json({ error: 'Already ' + a.status });
  const decision = req.body.decision;
  if (!['approved', 'rejected'].includes(decision)) return res.status(400).json({ error: 'Decision must be approved or rejected' });
  a.status = decision; a.decidedBy = req.user.email;
  if (decision === 'approved' && a.refType === 'bill') {
    const bill = find(db.bills, a.refId);
    if (bill) {
      if (a.type === 'discount') { bill.discount = a.amount; }
      if (a.type === 'due-waiver') { bill.discount += a.amount; }
      bill.total = Math.max(0, bill.subtotal - bill.discount);
      bill.due = Math.max(0, bill.total - bill.paid);
      bill.status = bill.due <= 0 ? 'paid' : (bill.paid > 0 ? 'partial' : 'due');
      bill.approvalStatus = 'approved';
    }
  }
  if (decision === 'rejected' && a.refType === 'bill') {
    const bill = find(db.bills, a.refId); if (bill) bill.approvalStatus = 'rejected';
  }
  audit(req.user, 'Approval #' + a.id + ' ' + decision);
  res.json(a);
});
app.get('/api/audit', only('admin'), (req, res) => res.json(db.audit.slice(0, 200)));

/* ---------- reports ---------- */
app.get('/api/reports/:kind', (req, res) => {
  const t = today(); let rows = [], title = req.params.kind;
  if (req.params.kind === 'daily-collection') {
    title = 'Daily Collection — ' + t;
    rows = db.bills.filter(b => b.date === t).map(b => ({ Bill: b.code, Patient: patientName(b.patientId), Total: b.total, Paid: b.paid, Due: b.due, Status: b.status }));
  } else if (req.params.kind === 'occupancy') {
    title = 'Bed Occupancy';
    rows = db.wards.map(w => { const beds = db.beds.filter(b => b.wardId === w.id); const occ = beds.filter(b => b.status === 'occupied').length;
      return { Ward: w.name, Type: w.type, 'Total Beds': beds.length, Occupied: occ, Free: beds.length - occ, 'Occupancy %': Math.round(occ / beds.length * 100) }; });
  } else if (req.params.kind === 'pharmacy') {
    title = 'Pharmacy Stock & Expiry';
    rows = db.medicines.map(m => ({ Medicine: m.name, Batch: m.batch, Expiry: m.expiry, Stock: m.stock, Price: m.price, 'Stock Value': money(m.stock * m.price) }));
  } else if (req.params.kind === 'due') {
    title = 'Patient Due List';
    rows = db.bills.filter(b => b.due > 0).map(b => ({ Bill: b.code, Patient: patientName(b.patientId), Date: b.date, Total: b.total, Paid: b.paid, Due: b.due }));
  } else return res.status(404).json({ error: 'Unknown report' });
  if (req.query.format === 'csv') {
    const keys = rows.length ? Object.keys(rows[0]) : [];
    const csv = [keys.join(','), ...rows.map(r => keys.map(k => '"' + String(r[k]).replace(/"/g, '""') + '"').join(','))].join('\n');
    res.setHeader('Content-Type', 'text/csv'); res.setHeader('Content-Disposition', 'attachment; filename="' + req.params.kind + '.csv"');
    return res.send(csv);
  }
  res.json({ title, generatedAt: t, rows });
});

/* SPA fallback */
app.get('*', (req, res) => {
  if (req.path.startsWith('/api/')) return res.status(404).json({ error: 'Not found' });
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

if (require.main === module) {
  const port = process.env.PORT || 3000;
  app.listen(port, () => console.log('ShebaERP running at http://localhost:' + port));
}
module.exports = app;
