// Ուղարկում է ժամկետը եկած ծանուցումները Firestore-ի pushSubs/* փաստաթղթերից (Web Push)։
// Աշխատեցնում է GitHub Actions-ը ամեն 5 րոպեն մեկ (.github/workflows/push.yml)
const admin = require('firebase-admin');
const webpush = require('web-push');

const WINDOW_MS = 6 * 3600 * 1000;          // ավելի հին ծանուցումներ չենք ուղարկում
const KEEP_SENT_MS = 3 * 24 * 3600 * 1000;

admin.initializeApp({ credential: admin.credential.cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)) });
webpush.setVapidDetails(process.env.VAPID_SUBJECT || 'mailto:admin@example.com', process.env.VAPID_PUBLIC, process.env.VAPID_PRIVATE);
const db = admin.firestore();

(async () => {
  const now = Date.now();
  const snap = await db.collection('pushSubs').get();
  let sentCount = 0, removed = 0;
  const couples = (await db.collection('couples').get()).docs;
  for (const doc of snap.docs) {
    const d = doc.data();
    if (!d.sub || !d.sub.endpoint || !Array.isArray(d.items)) continue;
    const sent = Object.assign({}, d.sent || {});
    const due = d.items.filter((it) => it.at <= now && now - it.at < WINDOW_MS && !sent[it.id]).sort((a, b) => a.at - b.at);
    // Կապակցման նամակ. եթե այս սարքին հայտ է եկել, ուղարկում ենք մեկ անգամ
    const req = (await db.collection('linkRequests').doc(doc.id).get()).data();
    if (req && req.status === 'pending') {
      const at = Date.parse(req.date), id = 'link_' + at;
      if (now - at < WINDOW_MS && !sent[id]) due.push({ id, title: '💌 Կապակցման նամակ', body: req.fromCode + ' կոդով օգտատերը ուզում է կապակցվել քեզ հետ։', tag: 'kspasem-link' });
    }
    if (req && req.status === 'cancelled') {
      const at = Date.parse(req.cancelledAt), id = 'cancel_' + at;
      if (now - at < WINDOW_MS && !sent[id]) due.push({ id, title: 'Հայտը չեղարկվեց', body: req.fromCode + ' կոդով օգտատերը չեղարկել է կապակցման հայտը։', tag: 'kspasem-link' });
    }
    // Կապակցումը անջատել է զույգը
    for (const c of couples) {
      const x = c.data(), codes = c.id.split('_');
      if (!x.disconnectedAt || !codes.includes(doc.id) || x.disconnectedBy === doc.id) continue;
      const at = Date.parse(x.disconnectedAt), id = 'unlink_' + at;
      if (now - at < WINDOW_MS && !sent[id]) due.push({ id, title: 'Կապակցումը չեղարկվեց', body: x.disconnectedBy + ' կոդով օգտատերը չեղարկել է կապակցումը։', tag: 'kspasem-link' });
    }
    let gone = false;
    for (const it of due) {
      try {
        await webpush.sendNotification(d.sub, JSON.stringify({ title: it.title, body: it.body, tag: it.tag }), { TTL: 6 * 3600, urgency: 'high' });
        sent[it.id] = now; sentCount++;
      } catch (e) {
        if (e.statusCode === 404 || e.statusCode === 410) { gone = true; break; }   // բաժանորդագրությունը վերացել է
        console.error(doc.id, e.statusCode, e.body || e.message);
      }
    }
    if (gone) { await doc.ref.delete(); removed++; continue; }
    Object.keys(sent).forEach((k) => { if (now - sent[k] > KEEP_SENT_MS) delete sent[k]; });
    if (due.length) await doc.ref.update({ sent });
  }
  console.log('devices:', snap.size, 'sent:', sentCount, 'removed:', removed);
})().catch((e) => { console.error(e); process.exit(1); });