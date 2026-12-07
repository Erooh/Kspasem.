// Գեներացնում է Web Push (VAPID) բանալիները: node gen-vapid.js
const c = require('crypto');
const { publicKey, privateKey } = c.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
const j = privateKey.export({ format: 'jwk' });
const b = (s) => Buffer.from(s, 'base64url');
const pub = Buffer.concat([Buffer.from([4]), b(j.x), b(j.y)]).toString('base64url');
console.log('PUBLIC  (push-config.js-ի մեջ և GitHub secret VAPID_PUBLIC)։\n' + pub);
console.log('\nPRIVATE (ՄԻԱՅՆ GitHub secret VAPID_PRIVATE. ոչ մեկին մի ցույց տուր)։\n' + j.d);
