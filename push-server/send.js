// Ուղարկում է ծանուցումները փակ ապպին։ Աշխատում է GitHub Actions-ով ամեն 5 րոպեն մեկ (.github/workflows/push.yml)
//  • Web Push՝ pushSubs/* (iPhone Home Screen / վեբ)՝ ժամանակացույցով ծանուցումներ + զույգի իրադարձություններ
//  • FCM՝ fcmTokens/* (Android APK)՝ զույգի իրադարձություններ
// Զույգի իրադարձություններ՝ կապակցման նամակ, չեղարկում, անջատում, ամսաթվերի/նկարի/երգի/անվան/հատուկ օրի փոփոխություն
const admin = require('firebase-admin');
const webpush = require('web-push');

const WINDOW_MS = 6 * 3600 * 1000;          // ավելի հին ծանուցումներ չենք ուղարկում
const KEEP_SENT_MS = 3 * 24 * 3600 * 1000;

admin.initializeApp({ credential: admin.credential.cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)) });
webpush.setVapidDetails(process.env.VAPID_SUBJECT || 'mailto:admin@example.com', process.env.VAPID_PUBLIC, process.env.VAPID_PRIVATE);
const db = admin.firestore();

(async () => {
  const now = Date.now();
  const [subsSnap, tokSnap, coupleSnap, reqSnap, sentSnap] = await Promise.all([
    db.collection('pushSubs').get(), db.collection('fcmTokens').get(), db.collection('couples').get(),
    db.collection('linkRequests').get(), db.collection('pushSent').get(),
  ]);
  const subs = {}, toks = {}, reqs = {}, sentDocs = {};
  subsSnap.docs.forEach((d) => { subs[d.id] = d; });
  tokSnap.docs.forEach((d) => { toks[d.id] = d; });
  reqSnap.docs.forEach((d) => { reqs[d.id] = d.data(); });
  sentSnap.docs.forEach((d) => { sentDocs[d.id] = d.data().sent || {}; });
  const codes = new Set([...Object.keys(subs), ...Object.keys(toks)]);
  let sentCount = 0, removed = 0;

  for (const code of codes) {
    const subDoc = subs[code], tokDoc = toks[code];
    const d = subDoc ? subDoc.data() : {};
    const sub = d.sub && d.sub.endpoint ? d.sub : null;

    // 1) Զույգի իրադարձություններ (բոլոր սարքերին)
    const events = [];
    const req = reqs[code];
    if (req && req.status === 'pending') {
      const at = Date.parse(req.date);
      events.push({ id: 'link_' + at, at, title: '💌 Կապակցման նամակ', body: req.fromCode + ' կոդով օգտատերը ուզում է կապակցվել քեզ հետ։', tag: 'kspasem-link' });
    }
    if (req && req.status === 'cancelled') {
      const at = Date.parse(req.cancelledAt);
      events.push({ id: 'cancel_' + at, at, title: 'Հայտը չեղարկվեց', body: req.fromCode + ' կոդով օգտատերը չեղարկել է կապակցման հայտը։', tag: 'kspasem-link' });
    }
    for (const c of coupleSnap.docs) {
      const x = c.data();
      if (!c.id.split('_').includes(code)) continue;
      if (x.disconnectedAt && x.disconnectedBy && x.disconnectedBy !== code) {
        const at = Date.parse(x.disconnectedAt);
        events.push({ id: 'unlink_' + at, at, title: 'Կապակցումը չեղարկվեց', body: x.disconnectedBy + ' կոդով օգտատերը չեղարկել է կապակցումը։', tag: 'kspasem-link' });
      }
      const e = x.lastEvent;
      if (e && e.fromCode !== code) events.push({ id: e.id, at: e.at, title: e.title, body: e.body, tag: 'kspasem-couple' });
    }
    const evSent = Object.assign({}, sentDocs[code] || {});
    let evChanged = false, goneSub = false, goneTok = false;
    for (const ev of events.filter((e) => now - e.at < WINDOW_MS && !evSent[e.id]).sort((a, b) => a.at - b.at)) {
      let ok = false;
      if (sub && !goneSub) {
        try { await webpush.sendNotification(sub, JSON.stringify({ title: ev.title, body: ev.body, tag: ev.tag }), { TTL: 6 * 3600, urgency: 'high' }); ok = true; }
        catch (e) { if (e.statusCode === 404 || e.statusCode === 410) goneSub = true; else console.error(code, e.statusCode, e.body || e.message); }
      }
      if (tokDoc && tokDoc.data().token && !goneTok) {
        try {
          await admin.messaging().send({ token: tokDoc.data().token, notification: { title: ev.title, body: ev.body },
            android: { priority: 'high', notification: { channelId: 'kspasem-push', tag: ev.tag } } });
          ok = true;
        } catch (e) {
          if (/registration-token-not-registered|invalid-registration-token/.test(e.code || '')) goneTok = true; else console.error(code, e.code || e.message);
        }
      }
      if (ok) { evSent[ev.id] = now; evChanged = true; sentCount++; }
    }
    Object.keys(evSent).forEach((k) => { if (now - evSent[k] > KEEP_SENT_MS) { delete evSent[k]; evChanged = true; } });
    if (evChanged) await db.collection('pushSent').doc(code).set({ sent: evSent });
    if (goneTok) { await tokDoc.ref.delete(); removed++; }

    // 2) Ժամանակացույցով ծանուցումներ (միայն վեբ)
    if (!subDoc || !sub || !Array.isArray(d.items)) continue;
    if (goneSub) { await subDoc.ref.delete(); removed++; continue; }
    const sent = Object.assign({}, d.sent || {});
    const due = d.items.filter((it) => it.at <= now && now - it.at < WINDOW_MS && !sent[it.id]).sort((a, b) => a.at - b.at);
    let gone = false;
    for (const it of due) {
      try {
        await webpush.sendNotification(sub, JSON.stringify({ title: it.title, body: it.body, tag: it.tag }), { TTL: 6 * 3600, urgency: 'high' });
        sent[it.id] = now; sentCount++;
      } catch (e) {
        if (e.statusCode === 404 || e.statusCode === 410) { gone = true; break; }   // բաժանորդագրությունը վերացել է
        console.error(code, e.statusCode, e.body || e.message);
      }
    }
    if (gone) { await subDoc.ref.delete(); removed++; continue; }
    Object.keys(sent).forEach((k) => { if (now - sent[k] > KEEP_SENT_MS) delete sent[k]; });
    if (due.length) await subDoc.ref.update({ sent });
  }
  console.log('devices:', codes.size, 'sent:', sentCount, 'removed:', removed);
})().catch((e) => { console.error(e); process.exit(1); });