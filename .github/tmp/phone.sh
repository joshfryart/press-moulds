adb install -r -g app.apk
node .github/tmp/phone.mjs website/etsy.html /tmp/shots 2>&1 | tee /tmp/shots/log.txt
