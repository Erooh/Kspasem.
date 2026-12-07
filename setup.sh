node gen-vapid.js > /tmp/k.txt
PUB=$(sed -n 2p /tmp/k.txt)
PRIV=$(sed -n 5p /tmp/k.txt)
sed -i "s/vapidPublicKey: '[^']*'/vapidPublicKey: '$PUB'/" push-config.js
sed -i "s/kspasem-v32/kspasem-v33/" sw.js
gh secret set VAPID_PUBLIC --body "$PUB"
gh secret set VAPID_PRIVATE --body "$PRIV"
git add push-config.js sw.js
git commit -m "new vapid key"
git push
echo "PRIVATE:"
echo "$PRIV"
