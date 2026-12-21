'use strict';
const { test, before, after } = require('node:test');
const assert = require('node:assert');
const app = require('../server');

let server, base, admin, doctor, staff;
async function req(method, path, body, token) {
  const res = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    body: body ? JSON.stringify(body) : undefined });
  return { status: res.status, data: await res.json().catch(() => ({})) };
}
before(async () => {
  await new Promise(r => { server = app.listen(0, r); });
  base = 'http://127.0.0.1:' + server.address().port;
  admin = (await req('POST', '/api/auth/login', { email: 'admin@shebaerp.app', password: 'Admin@123' })).data.token;
  doctor = (await req('POST', '/api/auth/login', { email: 'doctor@shebaerp.app', password: 'Doctor@123' })).data.token;
  staff = (await req('POST', '/api/auth/login', { email: 'staff@shebaerp.app', password: 'Staff@123' })).data.token;
});
after(() => server.close());

test('health + login success/failure + auth guard', async () => {
  assert.equal((await req('GET', '/api/health')).data.ok, true);
  assert.ok(admin && doctor && staff);
  assert.equal((await req('POST', '/api/auth/login', { email: 'admin@shebaerp.app', password: 'wrong' })).status, 401);
  assert.equal((await req('GET', '/api/patients')).status, 401);
  assert.equal((await req('GET', '/api/patients', null, 'bad.token.here')).status, 401);
});

test('role permissions enforced', async () => {
  assert.equal((await req('GET', '/api/accounts/summary', null, staff)).status, 403);
  assert.equal((await req('GET', '/api/audit', null, doctor)).status, 403);
  assert.equal((await req('POST', '/api/doctors', { name: 'Dr X', department: 'Medicine' }, staff)).status, 403);
  assert.equal((await req('GET', '/api/accounts/summary', null, admin)).status, 200);
  assert.equal((await req('GET', '/api/dashboard', null, doctor)).status, 200);
});

test('dashboard KPIs consistent with seed', async () => {
  const { data } = await req('GET', '/api/dashboard', null, admin);
  assert.ok(data.kpis.todayAppointments >= 10);
  assert.equal(data.kpis.admitted, 5);
  assert.equal(data.kpis.occupiedBeds, 5);
  assert.equal(data.kpis.totalBeds, 32);
  assert.ok(data.kpis.expiryAlerts >= 3); // medicines expiring <=30d
  assert.ok(data.expiry.every(m => m.daysLeft <= 30));
});

test('patient registration + search + profile', async () => {
  const created = await req('POST', '/api/patients', { name: 'Test Patient', phone: '01999999999', age: 40 }, staff);
  assert.equal(created.status, 201);
  const found = await req('GET', '/api/patients?q=01999999999', null, staff);
  assert.equal(found.data.length, 1);
  const profile = await req('GET', '/api/patients/1', null, doctor);
  assert.ok(Array.isArray(profile.data.appointments) && Array.isArray(profile.data.bills));
});

test('appointment booking + slot conflict', async () => {
  const today = new Date().toISOString().slice(0, 10);
  const ok = await req('POST', '/api/appointments', { patientId: 2, doctorId: 1, date: today, time: '20:30', reason: 'Checkup' }, staff);
  assert.equal(ok.status, 201);
  assert.ok(ok.data.serial >= 1);
  const clash = await req('POST', '/api/appointments', { patientId: 3, doctorId: 1, date: today, time: '20:30' }, staff);
  assert.equal(clash.status, 409);
  const moved = await req('PATCH', `/api/appointments/${ok.data.id}/status`, { status: 'in-chamber' }, doctor);
  assert.equal(moved.data.status, 'in-chamber');
});

test('admission occupies bed, double-book blocked, discharge frees + bills bed charge', async () => {
  const wards = (await req('GET', '/api/wards', null, staff)).data;
  const free = wards.flatMap(w => w.bedsList).find(b => b.status === 'free');
  const adm = await req('POST', '/api/admissions', { patientId: 6, doctorId: 5, bedId: free.id, diagnosis: 'Observation' }, staff);
  assert.equal(adm.status, 201);
  const again = await req('POST', '/api/admissions', { patientId: 7, bedId: free.id }, staff);
  assert.equal(again.status, 409);
  const dis = await req('PATCH', `/api/admissions/${adm.data.id}/discharge`, {}, staff);
  assert.equal(dis.data.status, 'discharged');
  assert.ok(dis.data.bedCharge > 0 && dis.data.bill && dis.data.bill.total === dis.data.bedCharge);
  const wards2 = (await req('GET', '/api/wards', null, staff)).data;
  assert.equal(wards2.flatMap(w => w.bedsList).find(b => b.id === free.id).status, 'free');
});

test('billing math, partial payment and due', async () => {
  const bill = (await req('POST', '/api/bills', { patientId: 2, items: [
    { label: 'Consultation', type: 'Consultation', qty: 1, rate: 1000 },
    { label: 'Lab panel', type: 'Lab', qty: 2, rate: 500 }], discount: 100, paid: 1200 }, staff)).data;
  assert.equal(bill.subtotal, 2000); assert.equal(bill.total, 1900);
  assert.equal(bill.due, 700); assert.equal(bill.status, 'partial');
  const paid = (await req('POST', `/api/bills/${bill.id}/pay`, { amount: 700 }, staff)).data;
  assert.equal(paid.due, 0); assert.equal(paid.status, 'paid');
});

test('large discount needs approval; approving applies it', async () => {
  const bill = (await req('POST', '/api/bills', { patientId: 3, items: [{ label: 'Surgery package', type: 'Package', qty: 1, rate: 60000 }], discount: 10000, paid: 0 }, staff)).data;
  assert.equal(bill.approvalStatus, 'pending');
  assert.equal(bill.discount, 0); assert.equal(bill.total, 60000);
  const approvals = (await req('GET', '/api/approvals', null, admin)).data;
  const pending = approvals.find(a => a.refId === bill.id && a.status === 'pending');
  assert.ok(pending);
  assert.equal((await req('PATCH', `/api/approvals/${pending.id}/decide`, { decision: 'approved' }, staff)).status, 403);
  await req('PATCH', `/api/approvals/${pending.id}/decide`, { decision: 'approved' }, admin);
  const afterBill = (await req('GET', '/api/bills/' + bill.id, null, admin)).data;
  assert.equal(afterBill.discount, 10000); assert.equal(afterBill.total, 50000);
});

test('pharmacy dispense reduces stock, blocks over-stock, purchase restocks', async () => {
  const meds = (await req('GET', '/api/medicines', null, staff)).data;
  const med = meds.find(m => m.stock > 100 && m.daysToExpiry > 30);
  const out = await req('POST', `/api/medicines/${med.id}/dispense`, { qty: 25, patientId: 2, paid: 1 }, staff);
  assert.equal(out.data.medicine.stock, med.stock - 25);
  assert.ok(out.data.bill && out.data.bill.status === 'paid');
  assert.equal((await req('POST', `/api/medicines/${med.id}/dispense`, { qty: 999999 }, staff)).status, 409);
  const bought = await req('POST', `/api/medicines/${med.id}/purchase`, { qty: 50, supplier: 'Test Supplier' }, staff);
  assert.equal(bought.data.stock, med.stock - 25 + 50);
});

test('expiry alert logic flags near-expiry and low stock', async () => {
  const meds = (await req('GET', '/api/medicines', null, staff)).data;
  const soon = meds.filter(m => m.daysToExpiry <= 30);
  assert.ok(soon.length >= 3);
  assert.ok(meds.some(m => m.lowStock));
  const report = (await req('GET', '/api/reports/pharmacy', null, admin)).data;
  assert.equal(report.rows.length, meds.length);
});

test('lab order creates bill, report entry marks reported', async () => {
  const order = (await req('POST', '/api/lab-orders', { patientId: 2, testId: 1, doctorId: 5, paid: 1 }, staff)).data;
  assert.equal(order.status, 'ordered');
  assert.ok(order.bill && order.bill.total === 400);
  const reported = (await req('PATCH', `/api/lab-orders/${order.id}`, { result: 'Hb 13.2 g/dL — normal' }, doctor)).data;
  assert.equal(reported.status, 'reported');
});

test('reports CSV + audit log records actions', async () => {
  const res = await fetch(base + '/api/reports/occupancy?format=csv', { headers: { Authorization: 'Bearer ' + admin } });
  assert.match(res.headers.get('content-type'), /text\/csv/);
  assert.match(await res.text(), /Ward/);
  const audit = (await req('GET', '/api/audit', null, admin)).data;
  assert.ok(audit.length > 5);
});

test('reset restores seed (admin only)', async () => {
  assert.equal((await req('POST', '/api/reset', {}, staff)).status, 403);
  assert.equal((await req('POST', '/api/reset', {}, admin)).status, 200);
  const dash = (await req('GET', '/api/dashboard', null, admin)).data;
  assert.equal(dash.kpis.admitted, 5);
});
