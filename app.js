/* ===== Նկարների/ֆայլերի ընտրության ապահով օգնականներ =====
   Ինչու էր ծրագիրը փակվում. (1) ամբողջ չափի (օր. 12MP, 5–10ՄԲ) նկարը FileReader-ով
   վերածվում էր հսկա base64-ի ու դրվում 8 էկրանի CSS-ի մեջ + պահվում IndexedDB-ում՝ WebView-ն
   վերջանում էր հիշողությունից և փակվում. (2) թույլտվության հարցումը ու ֆայլի ընտրիչը բացվում էին
   միաժամանակ. Այժմ՝ թույլտվությունը նախ հարցվում է, իսկ նկարը փոքրացվում է մինչև պահելը։ */
function kspToastMsg(text){
  try{
    var t = document.createElement('div');
    t.textContent = text;
    t.style.cssText = 'position:fixed;left:50%;bottom:calc(90px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);max-width:86%;padding:11px 16px;border-radius:14px;background:rgba(10,30,20,0.94);color:#fff;font-size:13.5px;line-height:1.35;text-align:center;z-index:99999;box-shadow:0 6px 24px rgba(0,0,0,0.45);';
    document.body.appendChild(t);
    setTimeout(function(){ try{ t.remove(); }catch(e){} }, 3200);
  }catch(e){}
}

/* Նկարը կարդում է Blob URL-ով (առանց հսկա base64-ի հիշողության մեջ) և փոքրացնում է canvas-ով։
   cb(dataUrl) — հաջողության դեպքում, cb(null) — եթե նկարը չբացվեց */
function kspResizeImage(file, maxDim, quality, cb){
  var done = false;
  function finish(v){ if(done) return; done = true; cb(v); }
  var url = null;
  try{
    url = URL.createObjectURL(file);
    var img = new Image();
    img.onload = function(){
      try{
        var w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
        if(!w || !h){ finish(null); return; }
        var k = Math.min(1, maxDim / Math.max(w, h));
        var cw = Math.max(1, Math.round(w * k)), ch = Math.max(1, Math.round(h * k));
        var c = document.createElement('canvas');
        c.width = cw; c.height = ch;
        c.getContext('2d').drawImage(img, 0, 0, cw, ch);
        var out = c.toDataURL('image/jpeg', quality);
        c.width = c.height = 0;
        finish(out && out.length > 100 ? out : null);
      }catch(err){ finish(null); }
      try{ URL.revokeObjectURL(url); }catch(e){}
    };
    img.onerror = function(){ try{ URL.revokeObjectURL(url); }catch(e){} finish(null); };
    img.src = url;
  }catch(err){ finish(null); }
  setTimeout(function(){ finish(null); }, 20000);
}

/* Ընտրիչը բացվում է սովորական <input type=file>-ով (այն աշխատում է առանց լրացուցիչ թույլտվության)։
   ԿԱՐԵՎՈՐ. այստեղ չի կանչվում Camera/Filesystem plugin-ի requestPermissions։ Այդ կանչը,
   երբ թույլտվությունը APK-ի manifest-ում հայտարարված չէ, ծրագիրը անմիջապես փակում էր։ */
function kspOpenPicker(kind, input){
  try{ input.click(); }catch(e){ kspToastMsg('Չհաջողվեց բացել ընտրիչը'); }
}

function parseLocalDate(s){
  var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || '');
  return m ? new Date(+m[1], +m[2] - 1, +m[3]) : new Date(s);
}
function localDayKey(d){
  d = d || new Date();
  return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
}
/* «Իմ տեղակայումը» բաժինը հեռացված է. հին պահված տեղակայման տվյալները զրոյացվում են */
try{ localStorage.removeItem('kspasemLocation'); localStorage.removeItem('kspasemMyLocation'); }catch(e){}

  document.addEventListener('touchmove', function(e){
    if(e.target.closest('.scrollable')) return;
    e.preventDefault();
  }, { passive:false });

  function proceedAfterOnboarding(){
    var setup = document.getElementById('setup');
    var savedSetup = null;
    try{ savedSetup = JSON.parse(localStorage.getItem('kspasemSetupData') || 'null'); }catch(err){}

    if(savedSetup && savedSetup.name && savedSetup.startDate && savedSetup.returnDate){
      nameInput.value = savedSetup.name;
      startInput.value = savedSetup.startDate;
      returnInput.value = savedSetup.returnDate;
      document.getElementById('cdNameText').textContent = savedSetup.name;
      setup.style.display = 'none';
      document.getElementById('countdown').classList.add('active');
      document.getElementById('mainDock').classList.add('visible');
      refreshCountdownCard();
    } else {
      setup.classList.add('active');
    }
  }

  /* ===== Գովազդի պատուհան (splash-ից հետո, ապպ մտնելիս) ===== */
  var AD_FETCH_TIMEOUT_MS = 2500;
  var AD_CLOSE_DELAY_SEC = 5;

  function adParseTimeToMinutes(t){
    var parts = (t || '').split(':');
    var h = parseInt(parts[0], 10);
    var m = parseInt(parts[1], 10);
    if(isNaN(h) || isNaN(m)) return null;
    return h * 60 + m;
  }

  function isWithinAdWindow(timeStart, timeEnd){
    var startM = adParseTimeToMinutes(timeStart);
    var endM = adParseTimeToMinutes(timeEnd);
    // Եթե ժամային միջակայք սահմանված չէ, գովազդը ցուցադրվում է ցանկացած ժամի
    if(startM === null || endM === null) return true;
    var now = new Date();
    var nowM = now.getHours() * 60 + now.getMinutes();
    if(startM <= endM){
      return nowM >= startM && nowM <= endM;
    }
    // Միջակայքն անցնում է կեսգիշերով (օր. 22:00–06:00)
    return nowM >= startM || nowM <= endM;
  }

  function nextAdIndex(total){
    var idx = 0;
    try{ idx = parseInt(localStorage.getItem('kspasemAdIndex') || '0', 10) || 0; }catch(err){}
    idx = ((idx % total) + total) % total;
    try{ localStorage.setItem('kspasemAdIndex', String((idx + 1) % total)); }catch(err){}
    return idx;
  }

  function normalizeAdLinkUrl(link){
    var url = (link || '').trim();
    if(!url) return '';
    if(!/^https?:\/\//i.test(url)){ url = 'https://' + url; }
    return url;
  }

  function openAdLink(link){
    var url = normalizeAdLinkUrl(link);
    if(!url) return;
    var win = window.open(url, '_blank');
    if(!win){ window.location.href = url; }
  }

  function showAdModal(ad, onClose){
    var overlay = document.getElementById('adModal');
    var img = document.getElementById('adModalImage');
    var closeBtn = document.getElementById('adModalCloseBtn');
    var timerEl = document.getElementById('adModalTimer');
    var closed = false;

    img.src = ad.image;
    img.style.cursor = ad.link ? 'pointer' : 'default';
    var onImgClick = function(){
      openAdLink(ad.link);
    };
    img.addEventListener('click', onImgClick);

    closeBtn.style.display = 'none';
    closeBtn.disabled = true;
    timerEl.style.display = 'flex';
    var secondsLeft = AD_CLOSE_DELAY_SEC;
    timerEl.textContent = secondsLeft;

    overlay.classList.add('active');

    var intervalId = setInterval(function(){
      secondsLeft -= 1;
      if(secondsLeft <= 0){
        clearInterval(intervalId);
        timerEl.style.display = 'none';
        closeBtn.style.display = 'flex';
        closeBtn.disabled = false;
      } else {
        timerEl.textContent = secondsLeft;
      }
    }, 1000);

    function closeAd(){
      if(closed || closeBtn.disabled) return;
      closed = true;
      clearInterval(intervalId);
      overlay.classList.remove('active');
      img.removeEventListener('click', onImgClick);
      closeBtn.removeEventListener('click', closeAd);
      onClose();
    }

    closeBtn.addEventListener('click', closeAd);
  }

  function maybeShowAd(next){
    // Պրեմիում օգտատերերին գովազդ ընդհանրապես չենք ցույց տալիս
    if(isPremium()){ next(); return; }
    if(!db){ next(); return; }
    var settled = false;
    var finish = function(fn){
      if(settled) return;
      settled = true;
      fn();
    };
    var timeoutId = setTimeout(function(){ finish(next); }, AD_FETCH_TIMEOUT_MS);

    db.collection('appConfig').doc('ads').get().then(function(doc){
      clearTimeout(timeoutId);
      if(settled) return;
      if(!doc.exists){ finish(next); return; }
      var data = doc.data() || {};
      var ads = Array.isArray(data.ads) ? data.ads.filter(function(a){ return a && a.image; }) : [];
      if(!data.active || ads.length === 0 || !isWithinAdWindow(data.timeStart, data.timeEnd)){
        finish(next);
        return;
      }
      var idx = nextAdIndex(ads.length);
      finish(function(){ showAdModal(ads[idx], next); });
    }).catch(function(){
      clearTimeout(timeoutId);
      finish(next);
    });
  }

  function onWindowLoad(fn){ if(document.readyState === 'complete') fn(); else window.addEventListener('load', fn); }
  onWindowLoad(function(){
    setTimeout(function(){
      var splash = document.getElementById('splash');
      var onboardingSeen = false;
      try{ onboardingSeen = localStorage.getItem('kspasemOnboardingSeen') === '1'; }catch(err){}

      function hideSplashAndShowOnboarding(){
        splash.style.transition = 'opacity 0.5s ease';
        splash.style.opacity = '0';
        setTimeout(function(){ splash.style.display = 'none'; }, 500);
        document.getElementById('onboardingScreen').classList.add('active');
      }

      function hideSplashAndProceed(){
        splash.style.transition = 'opacity 0.5s ease';
        splash.style.opacity = '0';
        setTimeout(function(){ splash.style.display = 'none'; }, 500);
        // Onboarding is being skipped entirely for a returning user. The very
        // first slide still ships with a hardcoded 'active' class in the raw
        // HTML (so it displays correctly the first time onboarding is shown).
        // That class sets pointer-events:auto, which silently overrides the
        // parent's pointer-events:none and blocks every tap on the whole app
        // forever if it's never cleared. Clear it and hide the container now.
        var onboardingScreenEl = document.getElementById('onboardingScreen');
        document.querySelectorAll('.onb-slide').forEach(function(slide){
          slide.classList.remove('active');
        });
        onboardingScreenEl.classList.remove('active');
        onboardingScreenEl.style.display = 'none';
        proceedAfterOnboarding();
      }

      if(!onboardingSeen){
        // Ամենասկզբից մուտք գործող (առաջին անգամ) օգտատերերին գովազդ ՉԵՆՔ
        // ցույց տալիս. նրանք նախ պիտի տեսնեն "Բարի գալուստ" onboarding-ը,
        // գովազդը կցուցադրվի միայն դրանից հետո (տես onbNextBtn handler-ը)
        hideSplashAndShowOnboarding();
      } else {
        // Վերադարձող օգտատերերի համար, բեռնման պատուհանից (splash) հետո
        // ցուցադրվում է գովազդի պատուհանը (եթե ադմինի կողմից միացված է և
        // ընթացիկ ժամը թույլատրված միջակայքում է). splash-ը մնում է էկրանին
        // մինչև գովազդը փակվի, որ տակի բովանդակությունը կայծկլտալով
        // չերևա գովազդի բեռնվելուց առաջ։
        maybeShowAd(hideSplashAndProceed);
      }
    }, 2600);
  });

  var onbSlides = document.querySelectorAll('.onb-slide');
  var onbDots = document.getElementById('onbDots');
  var onbNextBtn = document.getElementById('onbNextBtn');
  var onbIndex = 0;

  onbSlides.forEach(function(slide, i){
    var dot = document.createElement('div');
    dot.className = 'onb-dot' + (i === 0 ? ' active' : '');
    onbDots.appendChild(dot);
  });

  function updateOnbSlide(){
    onbSlides.forEach(function(slide, i){
      slide.classList.toggle('active', i === onbIndex);
    });
    var dots = onbDots.querySelectorAll('.onb-dot');
    dots.forEach(function(dot, i){
      dot.classList.toggle('active', i === onbIndex);
    });
    onbNextBtn.textContent = (onbIndex === onbSlides.length - 1) ? 'Գրանցվել' : 'Շարունակել';
  }

  onbNextBtn.addEventListener('click', function(){
    if(onbIndex < onbSlides.length - 1){
      onbIndex++;
      updateOnbSlide();
    } else {
      if(onbNextBtn.dataset.busy === '1') return;
      onbNextBtn.dataset.busy = '1';
      try{ localStorage.setItem('kspasemOnboardingSeen', '1'); }catch(err){}
      var onboardingScreenEl = document.getElementById('onboardingScreen');
      // Onboarding-ը մնում է էկրանին մինչև գրանցման պատուհանը պատրաստ լինի,
      // որ գլխավոր նկարը ընդհանրապես չերևա։ Գովազդը (եթե կա) բացվում է
      // onboarding-ի վրայից (z-index 95), հետո՝ գրանցման պատուհանը։
      maybeShowAd(function(){
        var setupEl = document.getElementById('setup');
        // Գրանցման պատուհանը ակնթարթորեն դրվում է onboarding-ի տակ
        setupEl.style.transition = 'none';
        proceedAfterOnboarding();
        void setupEl.offsetWidth;
        setTimeout(function(){ setupEl.style.transition = ''; }, 60);
        // հետո onboarding-ը սահուն մարում է՝ բացելով արդեն պատրաստ պատուհանը
        onboardingScreenEl.classList.remove('active');
        // Also clear 'active' from every slide immediately: a slide left with
        // .active (pointer-events:auto) would override the parent's
        // pointer-events:none and silently block all taps on the app forever.
        onbSlides.forEach(function(slide){ slide.classList.remove('active'); });
        setTimeout(function(){ onboardingScreenEl.style.display = 'none'; }, 450);
      });
    }
  });

  var nameInput = document.getElementById('soldierName');
  var startInput = document.getElementById('startDate');
  var returnInput = document.getElementById('returnDate');
  var continueBtn = document.getElementById('continueBtn');
  var startPlaceholder = document.getElementById('startPlaceholder');
  var returnPlaceholder = document.getElementById('returnPlaceholder');
  var startValue = document.getElementById('startValue');
  var returnValue = document.getElementById('returnValue');
  var startDisplay = document.getElementById('startDisplay');
  var returnDisplay = document.getElementById('returnDisplay');

  var monthsHy = ['հունվարի','փետրվարի','մարտի','ապրիլի','մայիսի','հունիսի','հուլիսի','օգոստոսի','սեպտեմբերի','հոկտեմբերի','նոյեմբերի','դեկտեմբերի'];

  function formatDateHy(dateStr){
    var d = parseLocalDate(dateStr);
    return d.getDate() + ' ' + monthsHy[d.getMonth()] + ' ' + d.getFullYear();
  }

  function updateDisplay(input, placeholder, valueEl){
    if(input.value){
      placeholder.classList.add('hidden');
      valueEl.textContent = formatDateHy(input.value);
    } else {
      placeholder.classList.remove('hidden');
      valueEl.textContent = '';
    }
  }

  function openPicker(input){
    if(input.showPicker){
      try{ input.showPicker(); } catch(e){ input.focus(); }
    } else {
      input.focus();
      input.click();
    }
  }

  startDisplay.addEventListener('click', function(){ openPicker(startInput); });
  returnDisplay.addEventListener('click', function(){ openPicker(returnInput); });

  updateDisplay(startInput, startPlaceholder, startValue);
  updateDisplay(returnInput, returnPlaceholder, returnValue);

  function checkValid(){
    continueBtn.disabled = !(nameInput.value.trim() && startInput.value && returnInput.value);
  }

  startInput.addEventListener('change', function(){
    if(startInput.value){
      var d = parseLocalDate(startInput.value);
      d.setMonth(d.getMonth() + 18);
      var yyyy = d.getFullYear();
      var mm = String(d.getMonth()+1).padStart(2,'0');
      var dd = String(d.getDate()).padStart(2,'0');
      returnInput.value = yyyy + '-' + mm + '-' + dd;
    }
    updateDisplay(startInput, startPlaceholder, startValue);
    updateDisplay(returnInput, returnPlaceholder, returnValue);
    checkValid();
  });

  nameInput.addEventListener('input', checkValid);
  returnInput.addEventListener('change', function(){
    updateDisplay(returnInput, returnPlaceholder, returnValue);
    checkValid();
  });

  continueBtn.addEventListener('click', function(){
    if(continueBtn.disabled) return;

    document.getElementById('cdNameText').textContent = nameInput.value.trim();
    // If the entered start date is already in the past, every medal that
    // would already be unlocked (100/200/300 days, etc.) must NOT all pop up
    // as separate celebration screens back-to-back on the very first run —
    // just silently mark them as seen this one time.
    suppressCelebrationsOnce = true;
    refreshCountdownCard();

    try{
      localStorage.setItem('kspasemSetupData', JSON.stringify({
        name: nameInput.value.trim(),
        startDate: startInput.value,
        returnDate: returnInput.value
      }));
    }catch(err){}

    var setup = document.getElementById('setup');
    var countdown = document.getElementById('countdown');
    setup.style.opacity = '0';
    setup.style.pointerEvents = 'none';
    countdown.classList.add('active');
    document.getElementById('mainDock').classList.add('visible');
  });
  var settingsScreen = document.getElementById('settingsScreen');
  var dockSettings = document.getElementById('dockSettings');
  var dockHome = document.getElementById('dockHome');
  var changePhotoBtn = document.getElementById('changePhotoBtn');
  var photoInput = document.getElementById('photoInput');
  var countdownEl = document.getElementById('countdown');

  var celebratedMilestones = [];
  try{ celebratedMilestones = JSON.parse(localStorage.getItem('kspasemCelebratedMilestones') || '[]'); }catch(err){}
  function saveCelebratedMilestones(){
    try{ localStorage.setItem('kspasemCelebratedMilestones', JSON.stringify(celebratedMilestones)); }catch(err){}
  }
  var suppressCelebrationsOnce = false;

  var dayCelebrateOverlay = document.getElementById('dayCelebrateOverlay');
  var dcLine1 = document.getElementById('dcLine1');
  var dcLine2 = document.getElementById('dcLine2');
  var dcLine3 = document.getElementById('dcLine3');
  var dcSub = document.getElementById('dcSub');
  var dcBtnLabel = document.getElementById('dcBtnLabel');
  var dcCloseBtn = document.getElementById('dcCloseBtn');
  var dcIconWrap = document.getElementById('dcIconWrap');
  var DC_CALENDAR_ICON = dcIconWrap.innerHTML;
  var celebrationQueue = [];
  var celebrationShowing = false;

  function medalIconSvg(color){
    return '<svg viewBox="0 0 64 64" fill="none">' +
      '<circle cx="32" cy="26" r="20" fill="' + color + '" stroke="rgba(0,0,0,0.15)" stroke-width="1.5"/>' +
      '<circle cx="32" cy="26" r="14" fill="rgba(255,255,255,0.22)"/>' +
      '<path d="M32 17l3.4 7 7.6 1.1-5.5 5.3 1.3 7.6L32 34.5l-6.8 3.5 1.3-7.6-5.5-5.3 7.6-1.1L32 17z" fill="#fff" opacity="0.92"/>' +
      '<path d="M22 40 15 58l9-3.5L28 60l7-16" fill="' + color + '"/>' +
      '<path d="M42 40 49 58l-9-3.5L36 60l-7-16" fill="' + color + '"/>' +
      '</svg>';
  }

  function showCelebrationOverlay(opts){
    celebrationQueue.push({
      line1: opts.line1 || 'Դու ապրեցիր',
      line2: opts.line2 || 'ՄԵԿ ՕՐ',
      line3: opts.line3 || 'քո զինվորին սպասելով ♥',
      sub: opts.sub || 'Շարունակիր նույն սիրով.<br>Ամեն օր մեզ ավելի մոտեցնում է հանդիպմանը ♥',
      btnLabel: opts.btnLabel || 'Փակել',
      iconHtml: opts.iconHtml || null
    });
    runCelebrationQueue();
  }

  function runCelebrationQueue(){
    if(celebrationShowing || !celebrationQueue.length) return;
    var next = celebrationQueue.shift();
    celebrationShowing = true;
    dcLine1.textContent = next.line1;
    dcLine2.textContent = next.line2;
    dcLine3.innerHTML = next.line3;
    dcSub.innerHTML = next.sub;
    dcBtnLabel.textContent = next.btnLabel;
    dcIconWrap.innerHTML = next.iconHtml || DC_CALENDAR_ICON;
    dcIconWrap.style.animation = 'none';
    void dcIconWrap.offsetWidth;
    dcIconWrap.style.animation = '';
    // dc-bg/dc-bg-shade այլևս չեն օգտագործվում. overlay-ի ֆոնը թափանցիկ է,
    // ուստի հենց իրական գլխավոր էջն է երևում հետևից (dock, medal-ներ,
    // և ընթացիկ ֆոնի նկարը՝ լինի default, լինի օգտատիրոջ փոխած)
    dayCelebrateOverlay.classList.add('active');
  }

  function closeCelebrationOverlay(){
    dayCelebrateOverlay.classList.remove('active');
    celebrationShowing = false;
    setTimeout(runCelebrationQueue, 450);
  }

  dcCloseBtn.addEventListener('click', closeCelebrationOverlay);

  function getMilestones(totalDays){
    return [
      { key:'m1', days: Math.min(30, totalDays), icon:'🌱', label:'Առաջին ամիս' },
      { key:'m2', days: Math.min(100, totalDays), icon:'💯', label:'100-րդ օր' },
      { key:'m3', days: Math.min(180, totalDays), icon:'☀️', label:'6 ամիս' },
      { key:'m4', days: Math.min(365, totalDays), icon:'🎉', label:'1 տարի' },
      { key:'m5', days: Math.max(totalDays - 100, 0), icon:'⭐', label:'Վերջին 100 օրը' },
      { key:'m6', days: Math.max(totalDays - 30, 0), icon:'🔥', label:'Վերջին 30 օրը' },
      { key:'m7', days: Math.max(totalDays - 10, 0), icon:'❤️', label:'Վերջին 10 օրը' },
      { key:'m8', days: totalDays, icon:'🏡', label:'Վերադարձ' }
    ];
  }

  function showMilestoneToast(text){
    var toast = document.getElementById('milestoneToast');
    toast.textContent = text;
    toast.classList.add('show');
    setTimeout(function(){ toast.classList.remove('show'); }, 3200);
  }

  var QUOTES = [
    'Ամեն անցնող օրը քեզ մոտեցնում է տուն։ 🚗♥️',
    'Հեռավորությունը չափում է ոչ թե սերը, այլ համբերությունը։ 🫀💫',
    'Յուրաքանչյուր մայրամուտ մեկ քայլ մոտ է հանդիպմանը։ ✨💖',
    'Սերը չի հոգնում սպասելուց, այն սովորում է հուսալ։ 🥹♥️',
    'Քո սիրտը նրա տան ամենահուսալի կողմնացույցն է։ 💘✨',
    'Ամեն առավոտ նոր հնարավորություն է՝ մոտենալու երազանքիդ։ 😇💚',
    'Սպասումը ցավ չէ, այն սիրո լուռ արտահայտություն է։ 🥺🫶🏼',
    'Ճանապարհը երկար է, բայց ուղղությունը՝ հստակ։ 🪖💫',
    'Հեռվում սիրտը ավելի բարձր է բաբախում։ 🫀💋',
    'Յուրաքանչյուր օր, որ անցնում է, մի քայլ է դեպի տուն։ 🚗🎉',
    'Համբերությունը սիրո ամենագեղեցիկ լեզուն է։ 🫶🏼💖',
    'Երբ դժվար է, հիշիր՝ ինչու ես սպասում։ 🥹💚',
    'Նրա քայլերը ամեն օր մի քիչ ավելի մոտ են քեզ։ 🪖🩵',
    'Սերը հեռավորության մեջ չի փոքրանում, այն խորանում է։ ♥️✨',
    'Դու ամեն օր ինչ-որ մեկի ուժն ես, նույնիսկ երբ դա չես զգում։ 🪖💖',
    'Զինվորի սիրտը միշտ գիտի՝ ուր է իր տունը։ 🪖🚗',
    'Յուրաքանչյուր նամակ, ամեն մտածում՝ կամուրջ է ձեր միջև։ 💘💋',
    'Սպասելը սեր անելու ամենադժվար, բայց ամենաազնիվ ձևն է։ 🥺♥️',
    'Քո հավատարմությունը նրա ամենամեծ պատվանդանն է դաշտում։ 🪖💚',
    'Ամեն գիշեր, որ անցնում է, մի քիչ ավելի մոտեցնում է վերադարձին։ ✨🩵',
    'Նա գիտի, որ ինչ-որ մեկը սպասում է իրեն՝ և դա ուժ է տալիս։ ✝️🫶🏼',
    'Սերը հեռվում չի մարում, այն դառնում է լուռ, հաստատուն կրակ։ 💘✨',
    'Ամեն օր, որ դիմանում ես, ապացույց է, թե որքան ուժեղ ես։ 🪖💫',
    'Հայրենիքի պահապանը՝ քո սրտի ամենամեծ հպարտությունն է։ 🪖♥️',
    'Ձեր պատմությունը հենց հիմա գրվում է, օր առ օր, սպասումով ու հավատով։ 💖✨'
  ];

  function setDailyQuote(){
    var now = new Date();
    var start = new Date(now.getFullYear(), 0, 0);
    var dayOfYear = Math.floor((now - start) / 86400000);
    var _q = QUOTES[dayOfYear % QUOTES.length];
    try{
      var _sd = JSON.parse(localStorage.getItem('kspasemSetupData') || '{}');
      var _t = new Date(); var _r = _sd.returnDate ? parseLocalDate(_sd.returnDate) : null;
      if(_r && _t.getFullYear() === _r.getFullYear() && _t.getMonth() === _r.getMonth() && _t.getDate() === _r.getDate()){
        var RET = ['Ահա և եկավ այն օրը՝ վերջապես տուն ես վերադառնում։ Բարի վերադարձ, հերոս 🪖♥️','Սպասումն ավարտվեց։ Այսօր գրկախառնվում ենք ամենաամուր 🫶🏼💖','Հպարտ ենք քեզնով, զինվոր։ Բարի վերադարձ տուն 🚗🎉','Այս օրվան սպասեցինք օր ու գիշեր։ Բարի գալուստ տուն 🥹💚'];
        _q = RET[_t.getFullYear() % RET.length];
      }
    }catch(err){}
    document.getElementById('dailyQuote').textContent = _q;
  }
  setDailyQuote();

  // dhmsMode: 'remaining' (մնացել է, մինչև վերադարձը) կամ 'elapsed' (անցել է, սկզբից ի վեր)
  var dhmsMode = 'remaining';

  function computeDhmsParts(fromDate, toDate){
    if(toDate < fromDate) toDate = fromDate;

    // Ամսվա/տարվա ճշգրիտ (օրացուցային) տարբերություն, ոչ թե մոտավոր
    // 30-օրյա ամիս / 365-օրյա տարի բաժանում, որը կարող էր սխալ արդյունք
    // տալ (օր. 1 տարի 6 ամսվա փոխարեն ցույց տալ 1 տարի 5 ամիս)
    var years = toDate.getFullYear() - fromDate.getFullYear();
    var months = toDate.getMonth() - fromDate.getMonth();
    var days = toDate.getDate() - fromDate.getDate();

    if(days < 0){
      months -= 1;
      var prevMonthLastDay = new Date(toDate.getFullYear(), toDate.getMonth(), 0).getDate();
      days += prevMonthLastDay;
    }
    if(months < 0){
      years -= 1;
      months += 12;
    }

    var totalSeconds = Math.floor((toDate.getTime() - fromDate.getTime()) / 1000);
    var hours = Math.floor((totalSeconds % 86400) / 3600);
    var minutes = Math.floor((totalSeconds % 3600) / 60);
    var seconds = totalSeconds % 60;
    return {years:years, months:months, days:days, hours:hours, minutes:minutes, seconds:seconds};
  }

  function fillDhmsPage(suffix, parts, monthLabel){
    var yEl = document.getElementById('dhmsYears' + suffix);
    var moEl = document.getElementById('dhmsMonths' + suffix);
    var dEl = document.getElementById('dhmsDays' + suffix);
    var hEl = document.getElementById('dhmsHours' + suffix);
    var mEl = document.getElementById('dhmsMinutes' + suffix);
    var sEl = document.getElementById('dhmsSeconds' + suffix);
    if(!yEl || !moEl || !dEl || !hEl || !mEl || !sEl) return;
    yEl.textContent = parts.years;
    var _ml = moEl.parentNode.querySelector('.dhms-lbl'); if(_ml) _ml.textContent = monthLabel || 'ամիս';
    moEl.textContent = parts.months;
    dEl.textContent = parts.days;
    hEl.textContent = (parts.hours < 10 ? '0' : '') + parts.hours;
    mEl.textContent = (parts.minutes < 10 ? '0' : '') + parts.minutes;
    sEl.textContent = (parts.seconds < 10 ? '0' : '') + parts.seconds;
  }

  function updateDHMS(){
    if(!returnInput.value) return;
    var rd = parseLocalDate(returnInput.value);
    rd.setHours(0,0,0,0);
    var now = new Date();

    var _r = adaptDhmsParts(computeDhmsParts(now, rd), now, rd); fillDhmsPage('Remaining', _r.parts, _r.label);

    if(startInput.value){
      var sd = parseLocalDate(startInput.value);
      sd.setHours(0,0,0,0);
      var _e = adaptDhmsParts(computeDhmsParts(sd, now), sd, now); fillDhmsPage('Elapsed', _e.parts, _e.label);
    }
  }
  setInterval(updateDHMS, 1000);

  // Unit view: tap the counter to cycle full -> months -> weeks -> days -> full
  var dhmsUnit = 'full';
  var dhmsUnits = ['full','months','weeks','days'];

  // Re-express the parts for the chosen view: the biggest units drop out of the row
  function adaptDhmsParts(parts, fromDate, toDate){
    if(dhmsUnit === 'full') return {parts:parts, label:'ամիս'};
    var to = toDate < fromDate ? fromDate : toDate;
    var totalDays = Math.floor((to.getTime() - fromDate.getTime()) / 86400000);
    var p = {years:0, months:parts.months, days:parts.days, hours:parts.hours, minutes:parts.minutes, seconds:parts.seconds};
    var label = 'ամիս';
    if(dhmsUnit === 'months'){
      p.months = parts.years * 12 + parts.months;
    } else if(dhmsUnit === 'weeks'){
      p.months = Math.floor(totalDays / 7);
      p.days = totalDays % 7;
      label = 'շաբաթ';
    } else {
      p.days = totalDays;
    }
    return {parts:p, label:label};
  }

  function cycleDhmsUnit(){
    var i = dhmsUnits.indexOf(dhmsUnit);
    dhmsUnit = dhmsUnits[(i + 1) % dhmsUnits.length];
    if(dhmsViewportEl) dhmsViewportEl.setAttribute('data-unit', dhmsUnit);
    updateDHMS();
  }

  // Ամեն 5 վայրկյանը մեկ ինքնաբերաբար սահում ենք մնացած/անցած ժամանակի
  // էջերի միջև (կարուսել). օգտատերը կարող է նաև ձեռքով հպել կամ սահեցնել
  // (swipe)՝ անմիջապես անցնելու մյուս էջին.
  var dhmsTrackEl = document.getElementById('dhmsTrack');
  var dhmsDotEls = document.querySelectorAll('.dhms-dot');

  function setDhmsMode(mode){
    dhmsMode = mode;
    if(dhmsTrackEl) dhmsTrackEl.classList.toggle('show-elapsed', mode === 'elapsed');
    dhmsDotEls.forEach(function(dot){
      dot.classList.toggle('active', dot.getAttribute('data-mode') === mode);
    });
  }

  function toggleDhmsMode(){
    setDhmsMode(dhmsMode === 'remaining' ? 'elapsed' : 'remaining');
  }
  var dhmsAutoTimer = setInterval(toggleDhmsMode, 5000);

  var dhmsViewportEl = document.getElementById('dhmsViewport');
  if(dhmsViewportEl){
    dhmsViewportEl.addEventListener('click', function(e){
      e.stopPropagation();
      clearInterval(dhmsAutoTimer);
      cycleDhmsUnit();
    });

    // Աջ/ձախ սահեցնելով (swipe) նույնպես կարելի է փոխել ցուցադրվող ռեժիմը
    var dhmsTouchStartX = 0;
    var dhmsTouchStartY = 0;
    var dhmsSwiped = false;
    dhmsViewportEl.addEventListener('touchstart', function(e){
      if(!e.touches || !e.touches.length) return;
      dhmsTouchStartX = e.touches[0].clientX;
      dhmsTouchStartY = e.touches[0].clientY;
      dhmsSwiped = false;
    }, {passive:true});
    dhmsViewportEl.addEventListener('touchmove', function(e){
      if(dhmsSwiped || !e.touches || !e.touches.length) return;
      var dx = e.touches[0].clientX - dhmsTouchStartX;
      var dy = e.touches[0].clientY - dhmsTouchStartY;
      if(Math.abs(dx) > 24 && Math.abs(dx) > Math.abs(dy)){
        dhmsSwiped = true;
        if(dx < 0){
          setDhmsMode('elapsed');
        } else {
          setDhmsMode('remaining');
        }
      }
    }, {passive:true});
  }

  dhmsDotEls.forEach(function(dot){
    dot.addEventListener('click', function(e){
      e.stopPropagation();
      setDhmsMode(dot.getAttribute('data-mode'));
    });
  });

  // Աչքի (privacy) կոճակը հեռացված է. հին պահված վիճակը մաքրվում է
  try{ localStorage.removeItem('kspasemPrivacyMode'); }catch(err){}

  function refreshCountdownCard(){
    var rd = parseLocalDate(returnInput.value);
    var today = new Date();
    today.setHours(0,0,0,0);
    rd.setHours(0,0,0,0);

    if(!startInput.value || !returnInput.value) return;

    var sd = parseLocalDate(startInput.value);
    sd.setHours(0,0,0,0);

    var totalDays = Math.max(1, Math.round((rd - sd) / 86400000));
    var passedDays = Math.max(0, Math.min(totalDays, Math.round((today - sd) / 86400000)));
    var remainingDays = totalDays - passedDays;
    var percent = Math.min(100, Math.max(0, (passedDays / totalDays) * 100));
    var percentDetailed = percent.toFixed(6).replace('.', ',');

    document.getElementById('percentLeft').textContent = percentDetailed + '%';
    document.getElementById('progressBarFill').style.width = percent + '%';
    document.getElementById('statPassedLabel').textContent = passedDays + ' օր անցել է';
    document.getElementById('statRemainingLabel').textContent = remainingDays + ' օր մնացել է';

    updateDHMS();

    var milestones = getMilestones(totalDays);
    milestones.forEach(function(m){
      if(passedDays === m.days && m.days > 0 && celebratedMilestones.indexOf(m.key) === -1){
        celebratedMilestones.push(m.key);
        saveCelebratedMilestones();
        if(!suppressCelebrationsOnce){
          showCelebrationOverlay({
            line1: 'Հասար',
            line2: m.label.toUpperCase(),
            line3: m.icon + ' ևս մեկ քայլ առաջ ես ♥',
            sub: 'Շարունակիր նույն սիրով.<br>Ամեն օր մեզ ավելի մոտեցնում է հանդիպմանը ♥',
            btnLabel: 'Փակել',
            iconHtml: medalIconSvg('#e0b23e')
          });
          launchConfettiBurst();
        }
      }
    });

    renderAchievements(passedDays, remainingDays);
    checkDailyCelebration(passedDays);
    checkDischargeDayCelebration(passedDays, totalDays);
    suppressCelebrationsOnce = false;
  }

  // Զորացրման օրվա հատուկ էֆեկտ — միայն Պրեմիում օգտատերերի համար, մեկ անգամ
  // յուրաքանչյուր զորացրման ամսաթվի համար (եթե ամսաթիվը փոխվի, նորից կաշխատի)
  function checkDischargeDayCelebration(passedDays, totalDays){
    if(!isPremium()) return;
    if(passedDays < totalDays) return;
    var key = returnInput.value;
    var seen = null;
    try{ seen = localStorage.getItem('kspasemDischargeCelebrated'); }catch(err){}
    if(seen === key) return;
    try{ localStorage.setItem('kspasemDischargeCelebrated', key); }catch(err){}
    if(suppressCelebrationsOnce) return;

    showCelebrationOverlay({
      line1: 'Այսօր',
      line2: 'ԶՈՐԱՑՐՄԱՆ ՕՐՆ Է',
      line3: 'Նա վերադառնում է տուն <span class="dc-heart">🎉</span>',
      sub: 'Բոլոր սպասած օրերն այս պահի համար էին ♥',
      btnLabel: 'Փառք Աստծո',
      iconHtml: '🎊'
    });
    launchConfettiBurst();
  }

  function launchConfettiBurst(){
    var colors = ['#e8b84b','#8bb96e','#ffffff','#c9932c','#6fb7d1'];
    var container = document.createElement('div');
    container.style.cssText = 'position:fixed;inset:0;z-index:95;pointer-events:none;overflow:hidden;';
    document.body.appendChild(container);
    for(var i=0; i<50; i++){
      var piece = document.createElement('div');
      var size = 6 + Math.random() * 6;
      var left = Math.random() * 100;
      var duration = 2.4 + Math.random() * 1.8;
      var delay = Math.random() * 0.6;
      var color = colors[Math.floor(Math.random() * colors.length)];
      piece.style.cssText =
        'position:absolute; top:-20px; left:' + left + 'vw; width:' + size + 'px; height:' + (size * 1.4) + 'px;' +
        'background:' + color + '; opacity:0.9; border-radius:2px;' +
        'animation:confettiFall ' + duration + 's ease-in ' + delay + 's forwards;';
      container.appendChild(piece);
    }
    setTimeout(function(){ container.remove(); }, 4600);
  }

  function getAllGoals(totalDays){
    return [
      { key:'g7', days: Math.min(7, totalDays), label:'Առաջին շաբաթ', sub:'7 օր ծառայություն' },
      { key:'g14', days: Math.min(14, totalDays), label:'2 շաբաթ', sub:'14 օր ծառայություն' },
      { key:'g30', days: Math.min(30, totalDays), label:'Առաջին ամիս', sub:'30 օր ծառայություն' },
      { key:'g50', days: Math.min(50, totalDays), label:'50-րդ օր', sub:'50 օր ծառայություն' },
      { key:'g100', days: Math.min(100, totalDays), label:'100-րդ օր', sub:'100 օր ծառայություն' },
      { key:'g150', days: Math.min(150, totalDays), label:'150-րդ օր', sub:'150 օր ծառայություն' },
      { key:'g180', days: Math.min(180, totalDays), label:'6 ամիս', sub:'180 օր ծառայություն' },
      { key:'g200', days: Math.min(200, totalDays), label:'200-րդ օր', sub:'200 օր ծառայություն' },
      { key:'g250', days: Math.min(250, totalDays), label:'250-րդ օր', sub:'250 օր ծառայություն' },
      { key:'g300', days: Math.min(300, totalDays), label:'300-րդ օր', sub:'300 օր ծառայություն' },
      { key:'g365', days: Math.min(365, totalDays), label:'1 տարի', sub:'365 օր ծառայություն' },
      { key:'gHalf', days: Math.floor(totalDays/2), label:'Կես ճանապարհ', sub:'Ծառայության 50%-ը' },
      { key:'gL150', special:'last150', days: Math.max(totalDays - 150, 0), label:'Վերջին 150 օրը', sub:'150 օր մնաց վերադարձին' },
      { key:'gL100', special:'last100', days: Math.max(totalDays - 100, 0), label:'Վերջին 100 օրը', sub:'100 օր մնաց վերադարձին' },
      { key:'gL60', special:'last60', days: Math.max(totalDays - 60, 0), label:'Վերջին 60 օրը', sub:'60 օր մնաց վերադարձին' },
      { key:'gL30', special:'last30', days: Math.max(totalDays - 30, 0), label:'Վերջին 30 օրը', sub:'30 օր մնաց վերադարձին' },
      { key:'gL14', special:'last14', days: Math.max(totalDays - 14, 0), label:'Վերջին 2 շաբաթը', sub:'14 օր մնաց վերադարձին' },
      { key:'gL7', special:'last7', days: Math.max(totalDays - 7, 0), label:'Վերջին շաբաթը', sub:'7 օր մնաց վերադարձին' },
      { key:'gL1', special:'last1', days: Math.max(totalDays - 1, 0), label:'Վերջին օրը', sub:'1 օր մնաց վերադարձին' },
      { key:'gReturn', days: totalDays, label:'Վերադարձ', sub:'Ծառայության ավարտ' }
    ];
  }

  function renderGoalsList(passedDays, totalDays){
    var list = document.getElementById('goalsList');
    list.innerHTML = '';
    getAllGoals(totalDays).forEach(function(g, idx){
      var unlocked = passedDays >= g.days;
      var row = document.createElement('div');
      row.className = 'goal-row anim-in' + (unlocked ? '' : ' locked');
      row.style.animationDelay = (idx * 0.04) + 's';
      var shieldColor = unlocked ? '#8bb96e' : 'rgba(0,0,0,0.3)';
      row.innerHTML =
        '<div class="goal-shield" style="color:' + shieldColor + '">' + SHIELD_SVG + '</div>' +
        '<div class="goal-text"><div class="goal-label">' + g.label + '</div><div class="goal-sub">' + g.sub + '</div></div>' +
        '<div class="goal-check ' + (unlocked ? 'unlocked' : 'locked') + '">' +
        (unlocked
          ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12l6 6L20 6"/></svg>'
          : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="10.5" width="14" height="9.5" rx="2"/><path d="M8 10.5V7a4 4 0 0 1 8 0v3.5"/></svg>'
        ) +
        '</div>';
      list.appendChild(row);
    });
  }

  function checkDailyCelebration(passedDays){
    var todayKey = localDayKey();
    var lastSeen = null;
    try{ lastSeen = localStorage.getItem('kspasemLastSeen'); }catch(err){}
    if(lastSeen && lastSeen !== todayKey){
      var quoteText = document.getElementById('dailyQuote') ? document.getElementById('dailyQuote').textContent : '';
      showCelebrationOverlay({
        line1: 'Դու ապրեցիր',
        line2: 'ՄԵԿ ՕՐ',
        line3: 'քո զինվորին սպասելով <span class="dc-heart">♥</span>',
        sub: 'Շարունակիր նույն սիրով.<br>' + quoteText + ' <span class="dc-heart">♥</span>',
        btnLabel: 'Փակել'
      });
      var homeHeader = document.querySelector('.home-header');
      if(homeHeader){
        homeHeader.style.animation = 'none';
        void homeHeader.offsetWidth;
        homeHeader.style.animation = 'dayPulse 0.9s ease';
      }
    }
    try{ localStorage.setItem('kspasemLastSeen', todayKey); }catch(err){}
  }

  var SHIELD_SVG = '<img src="assets/images/achievement.png" alt="" draggable="false">';

  function renderAchievements(passedDays, remainingDays){
    var defs = [
      { key:'d100', days: 100, label: '100 օր' },
      { key:'d200', days: 200, label: '200 օր' },
      { key:'d300', days: 300, label: '300 օր' },
      { key:'dLast30', special: 'last30', label: 'Վերջին 30 օր' }
    ];
    var rawSeenBadges = null;
    try{ rawSeenBadges = localStorage.getItem('kspasemSeenBadges'); }catch(err){}
    var isFirstEverBaseline = (rawSeenBadges === null);
    var seenBadges = [];
    try{ seenBadges = JSON.parse(rawSeenBadges || '[]'); }catch(err){}

    var grid = document.getElementById('achGrid');
    if(grid) grid.innerHTML = '';
    defs.forEach(function(d, idx){
      var unlocked = d.special === 'last30'
        ? (remainingDays <= 30 && remainingDays >= 0)
        : passedDays >= d.days;

      var isNew = unlocked && seenBadges.indexOf(d.key) === -1;
      var shieldColor = unlocked ? (d.days === 100 ? '#c4703b' : d.days === 200 ? '#c7c7c7' : d.days === 300 ? '#e0b23e' : '#8bb96e') : 'rgba(0,0,0,0.3)';
      if(isNew){
        seenBadges.push(d.key);
        if(!suppressCelebrationsOnce && !isFirstEverBaseline){
          showCelebrationOverlay({
            line1: 'Դու ձեռք բերեցիր',
            line2: d.label,
            line3: 'մեդալը',
            sub: 'Շնորհավո՜ր, ևս մեկ քայլ առաջ ես <span class="dc-heart">♥</span>',
            btnLabel: 'Փակել',
            iconHtml: medalIconSvg(shieldColor)
          });
        }
      }

      var badge = document.createElement('div');
      badge.className = 'ach-badge anim-in' + (unlocked ? '' : ' locked');
      badge.style.animationDelay = (idx * 0.06) + 's';
      if(isNew){ badge.style.animation = 'badgePop 0.6s ease'; }

      badge.innerHTML =
        '<div class="ach-shield" style="color:' + shieldColor + '">' + SHIELD_SVG + '</div>' +
        '<div class="ach-days">' + d.label + '</div>' +
        '<div class="ach-status ' + (unlocked ? 'unlocked' : 'locked') + '">' +
        (unlocked
          ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12l6 6L20 6"/></svg>'
          : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="10.5" width="14" height="9.5" rx="2"/><path d="M8 10.5V7a4 4 0 0 1 8 0v3.5"/></svg>'
        ) +
        '</div>';
      if(grid) grid.appendChild(badge);
    });

    try{ localStorage.setItem('kspasemSeenBadges', JSON.stringify(seenBadges)); }catch(err){}
  }

  function setActiveDock(activeBtn){
    var allDockBtns = document.querySelectorAll('.dock-btn');
    for(var i=0; i<allDockBtns.length; i++){
      allDockBtns[i].classList.remove('active');
    }
    activeBtn.classList.add('active');
  }

  dockSettings.addEventListener('click', function(){
    calendarScreen.classList.remove('active');
    timeSettingsScreen.classList.remove('active');
    document.getElementById('goalsScreen').classList.remove('active');
    document.getElementById('aboutScreen').classList.remove('active');
    document.getElementById('memoriesScreen').classList.remove('active');
    document.getElementById('myProgressScreen').classList.remove('active');
    settingsScreen.classList.add('active');
    countdownEl.classList.add('behind-settings');
    setActiveDock(dockSettings);
  });

  function closeSettings(){
    settingsScreen.classList.remove('active');
    timeSettingsScreen.classList.remove('active');
    calendarScreen.classList.remove('active');
    document.getElementById('goalsScreen').classList.remove('active');
    document.getElementById('aboutScreen').classList.remove('active');
    document.getElementById('memoriesScreen').classList.remove('active');
    document.getElementById('myProgressScreen').classList.remove('active');
    countdownEl.classList.remove('behind-settings');
    setActiveDock(dockHome);
  }
  dockHome.addEventListener('click', closeSettings);

  var calendarScreen = document.getElementById('calendarScreen');
  var dockCalendar = document.getElementById('dockCalendar');
  var calDays = document.getElementById('calDays');

  function renderCalendar(){
    calDays.innerHTML = '';
    if(!startInput.value || !returnInput.value) return;

    var sd = parseLocalDate(startInput.value);
    sd.setHours(0,0,0,0);
    var rd = parseLocalDate(returnInput.value);
    rd.setHours(0,0,0,0);
    var today = new Date();
    today.setHours(0,0,0,0);

    var totalDays = Math.max(1, Math.round((rd - sd) / 86400000));
    var passedDays = Math.max(0, Math.min(totalDays, Math.round((today - sd) / 86400000)));

    var medalDays = [100, 200, 300, totalDays - 30].filter(function(md){
      return md >= 1 && md <= totalDays;
    });

    var todayCell = null;
    for(var d=1; d<=totalDays; d++){
      var cell = document.createElement('div');
      cell.className = 'cal-day';
      cell.textContent = d;
      if(d < passedDays + 1) cell.classList.add('passed');
      if(d === 1) cell.classList.add('start-day');
      if(d === totalDays) cell.classList.add('return-day');
      if(medalDays.indexOf(d) !== -1) cell.classList.add('medal-day');
      if(d === passedDays + 1){
        cell.classList.add('today');
        todayCell = cell;
      }
      var cellKey = localDayKey(new Date(sd.getFullYear(), sd.getMonth(), sd.getDate() + d - 1));
      cell.dataset.dayNum = d;
      cell.dataset.dayKey = cellKey;
      applyCellMark(cell, getSpecialDays()[cellKey]);
      calDays.appendChild(cell);
    }

    if(todayCell){
      setTimeout(function(){
        todayCell.scrollIntoView({ block:'center' });
      }, 50);
    }

    var sinceStart = Math.round((today - sd) / 86400000);
    document.getElementById('calServiceDay').textContent = (sinceStart >= 0 ? (sinceStart + 1) : 0) + '-րդ օր';
    document.getElementById('calStartInfo').textContent = sinceStart >= 0 ? (sinceStart + ' օր առաջ') : ((-sinceStart) + ' օր հետո');

    var untilReturn = Math.max(0, Math.round((rd - today) / 86400000));
    document.getElementById('calReturnInfo').textContent = untilReturn + ' օր հետո';
  }

  /* ===== Հատուկ օրեր (օրացույցի ներքևի պատուհան) ===== */
  var specialCache = {};
  try{ specialCache = JSON.parse(localStorage.getItem('kspasemSpecialDays') || '{}') || {}; }catch(err){ specialCache = {}; }
  var specialDB = null;
  function getSpecialDays(){ return specialCache; }
  function openSpecialDB(cb){
    if(specialDB) return cb(specialDB);
    try{
      var rq = indexedDB.open('kspasemSpecialDB', 1);
      rq.onupgradeneeded = function(){ rq.result.createObjectStore('kv'); };
      rq.onsuccess = function(){ specialDB = rq.result; cb(specialDB); };
      rq.onerror = function(){ cb(null); };
    }catch(err){ cb(null); }
  }
  function saveSpecialDays(obj, done){
    specialCache = obj;
    openSpecialDB(function(db){
      if(db){
        try{
          var tx = db.transaction('kv', 'readwrite');
          tx.objectStore('kv').put(JSON.stringify(obj), 'all');
          tx.oncomplete = function(){
            try{ localStorage.removeItem('kspasemSpecialDays'); }catch(err){}
            if(done) done(true);
          };
          tx.onerror = tx.onabort = function(){ if(done) done(false); };
          return;
        }catch(err){}
      }
      try{ localStorage.setItem('kspasemSpecialDays', JSON.stringify(obj)); if(done) done(true); }
      catch(err){ if(done) done(false); }
    });
  }
  openSpecialDB(function(db){
    if(!db) return;
    try{
      var g = db.transaction('kv', 'readonly').objectStore('kv').get('all');
      g.onsuccess = function(){
        if(g.result){
          try{
            var stored = JSON.parse(g.result) || {};
            for(var k in stored){ if(!specialCache[k]) specialCache[k] = stored[k]; }
          }catch(err){}
          try{ refreshCalendarMarks(); }catch(err){}
        }
      };
    }catch(err){}
  });

  var daySheet = document.getElementById('daySheet');
  var daySheetBackdrop = document.getElementById('daySheetBackdrop');
  var daySheetGrab = document.getElementById('daySheetGrab');
  var daySheetName = document.getElementById('daySheetName');
  var daySheetNote = document.getElementById('daySheetNote');
  var daySheetDelete = document.getElementById('daySheetDelete');
  var daySheetSave = document.getElementById('daySheetSave');
  var activeDayKey = null;

  var pendingPhoto = null;
  var daySheetPhotoImg = document.getElementById('daySheetPhotoImg');
  var daySheetPhotoAdd = document.getElementById('daySheetPhotoAdd');
  var daySheetPhotoDel = document.getElementById('daySheetPhotoDel');
  var daySheetPhotoText = document.getElementById('daySheetPhotoText');
  var daySheetFile = document.getElementById('daySheetFile');
  var daySheetPhotoBox = document.getElementById('daySheetPhoto');

  function applyCellMark(cell, saved){
    cell.classList.toggle('special-day', !!saved);
    if(saved && saved.photo){
      cell.classList.add('has-photo');
      cell.style.setProperty('background-image', 'linear-gradient(rgba(0,0,0,0.18), rgba(0,0,0,0.38)), url("' + saved.photo + '")', 'important');
      cell.style.setProperty('background-size', 'cover', 'important');
      cell.style.setProperty('background-position', 'center', 'important');
      cell.style.setProperty('background-color', 'transparent', 'important');
    }else{
      cell.classList.remove('has-photo');
      cell.style.removeProperty('background-image');
      cell.style.removeProperty('background-size');
      cell.style.removeProperty('background-position');
      cell.style.removeProperty('background-color');
    }
  }
  var daySheetNumEl = document.getElementById('daySheetNum');
  function showPendingPhoto(){
    if(pendingPhoto){
      daySheetNumEl.classList.add('has-photo');
      daySheetNumEl.style.backgroundImage = 'linear-gradient(rgba(0,0,0,0.15), rgba(0,0,0,0.4)), url("' + pendingPhoto + '")';
    }else{
      daySheetNumEl.classList.remove('has-photo');
      daySheetNumEl.style.backgroundImage = '';
    }
    if(pendingPhoto){
      daySheetPhotoImg.src = pendingPhoto;
      daySheetPhotoImg.style.display = '';
      daySheetPhotoDel.style.display = '';
      daySheetPhotoBox.classList.add('has');
      daySheetPhotoText.textContent = 'Փոխել նկարը';
    }else{
      daySheetPhotoImg.removeAttribute('src');
      daySheetPhotoImg.style.display = 'none';
      daySheetPhotoDel.style.display = 'none';
      daySheetPhotoBox.classList.remove('has');
      daySheetPhotoText.textContent = 'Ավելացնել նկար';
    }
  }
  daySheetPhotoAdd.addEventListener('click', function(){ kspOpenPicker('photos', daySheetFile); });
  daySheetPhotoDel.addEventListener('click', function(){ pendingPhoto = null; showPendingPhoto(); });
  daySheetFile.addEventListener('change', function(){
    var f = daySheetFile.files && daySheetFile.files[0];
    if(!f) return;
    kspResizeImage(f, 480, 0.78, function(d){
      try{ daySheetFile.value = ''; }catch(e){}
      if(!d){ kspToastMsg('Չհաջողվեց բացել նկարը'); return; }
      pendingPhoto = d;
      showPendingPhoto();
    });
  });

  function openDaySheet(cell){
    activeDayKey = cell.dataset.dayKey;
    var saved = getSpecialDays()[activeDayKey];
    document.getElementById('daySheetNum').textContent = cell.dataset.dayNum;
    document.getElementById('daySheetDate').textContent = formatDateHy(activeDayKey);
    daySheetName.value = saved ? (saved.name || '') : '';
    daySheetNote.value = saved ? (saved.note || '') : '';
    daySheetDelete.style.display = saved ? '' : 'none';
    daySheetSave.querySelector('path').setAttribute('d', saved ? 'M5 12.5l4.5 4.5L19 7.5' : 'M12 5v14M5 12h14');
    daySheetSave.setAttribute('aria-label', saved ? 'Պահպանել' : 'Ավելացնել');
    pendingPhoto = saved && saved.photo ? saved.photo : null;
    showPendingPhoto();
    daySheetBackdrop.style.opacity = '';
    daySheet.style.transition = '';
    daySheet.style.transform = '';
    daySheet.classList.add('open');
    daySheetBackdrop.classList.add('open');
    daySheet.setAttribute('aria-hidden', 'false');
  }
  function closeDaySheet(){
    daySheet.style.transition = '';
    daySheet.style.transform = '';
    daySheetBackdrop.style.transition = '';
    daySheetBackdrop.style.opacity = '';
    daySheet.classList.remove('open');
    daySheetBackdrop.classList.remove('open');
    daySheet.setAttribute('aria-hidden', 'true');
    if(document.activeElement && document.activeElement.blur) document.activeElement.blur();
    activeDayKey = null;
  }
  function refreshCalendarMarks(){
    var cells = calDays.querySelectorAll('.cal-day');
    var all = getSpecialDays();
    for(var i=0;i<cells.length;i++){
      applyCellMark(cells[i], all[cells[i].dataset.dayKey]);
    }
  }

  calDays.addEventListener('click', function(e){
    var cell = e.target.closest('.cal-day');
    if(cell) openDaySheet(cell);
  });
  daySheetBackdrop.addEventListener('click', closeDaySheet);
  document.getElementById('daySheetClose').addEventListener('click', closeDaySheet);
  daySheetSave.addEventListener('click', function(){
    if(!activeDayKey) return;
    var name = daySheetName.value.trim();
    var note = daySheetNote.value.trim();
    var all = getSpecialDays();
    if(!name && !note) name = 'Հատուկ օր';
    all[activeDayKey] = { name: name, note: note, photo: pendingPhoto || '' };
    saveSpecialDays(all, function(ok){
      if(!ok) alert('Չհաջողվեց պահպանել։ Փորձիր ավելի փոքր նկար։');
    });
    if(getPartnerCode() && coupleOk()) proposeSpecial(activeDayKey, all[activeDayKey]);
    refreshCalendarMarks();
    closeDaySheet();
  });
  daySheetDelete.addEventListener('click', function(){
    if(!activeDayKey) return;
    var all = getSpecialDays();
    delete all[activeDayKey];
    saveSpecialDays(all);
    if(getPartnerCode() && coupleOk()) proposeSpecial(activeDayKey, null);
    refreshCalendarMarks();
    closeDaySheet();
  });

  /* քաշելով ներքև՝ փակվում է */
  (function(){
    var startY = 0, dy = 0, dragging = false, startT = 0;
    function onDown(e){
      dragging = true;
      startY = e.clientY;
      dy = 0;
      startT = Date.now();
      daySheet.style.transition = 'none';
      daySheetBackdrop.style.transition = 'none';
      try{ daySheetGrab.setPointerCapture(e.pointerId); }catch(err){}
    }
    function onMove(e){
      if(!dragging) return;
      dy = Math.max(0, e.clientY - startY);
      daySheet.style.transform = 'translateY(' + dy + 'px)';
      daySheetBackdrop.style.transition = 'none';
      daySheetBackdrop.style.opacity = String(Math.max(0, 1 - dy / 320));
    }
    function onUp(){
      if(!dragging) return;
      dragging = false;
      var fast = dy > 40 && (Date.now() - startT) < 250;
      if(dy > 110 || fast){
        closeDaySheet();
      }else{
        daySheet.style.transition = 'transform 0.45s cubic-bezier(.32,.72,0,1)';
        daySheet.style.transform = '';
        daySheetBackdrop.style.transition = '';
        daySheetBackdrop.style.opacity = '';
      }
    }
    daySheetGrab.addEventListener('pointerdown', onDown);
    daySheetGrab.addEventListener('pointermove', onMove);
    daySheetGrab.addEventListener('pointerup', onUp);
    daySheetGrab.addEventListener('pointercancel', onUp);
  })();

  dockCalendar.addEventListener('click', function(){
    settingsScreen.classList.remove('active');
    timeSettingsScreen.classList.remove('active');
    document.getElementById('goalsScreen').classList.remove('active');
    document.getElementById('aboutScreen').classList.remove('active');
    document.getElementById('memoriesScreen').classList.remove('active');
    document.getElementById('myProgressScreen').classList.remove('active');
    closeDaySheet();
    renderCalendar();
    calendarScreen.classList.add('active');
    countdownEl.classList.add('behind-settings');
    setActiveDock(dockCalendar);
  });

  var timeSettingsScreen = document.getElementById('timeSettingsScreen');
  var tsStartRow = document.getElementById('tsStartRow');
  var tsReturnRow = document.getElementById('tsReturnRow');
  var tsStartDate = document.getElementById('tsStartDate');
  var tsReturnDate = document.getElementById('tsReturnDate');
  var tsStartValue = document.getElementById('tsStartValue');
  var tsReturnValue = document.getElementById('tsReturnValue');
  var tsConfirm = document.getElementById('tsConfirm');
  var tsSaveBtn = document.getElementById('tsSaveBtn');
  var tsNameRow = document.getElementById('tsNameRow');
  var tsNameInput = document.getElementById('tsNameInput');

  function getNameChangeCount(){
    var n = 0;
    try{ n = parseInt(localStorage.getItem('kspasemNameChangeCount') || '0', 10) || 0; }catch(err){}
    return n;
  }
  var NAME_HINT_FREE = 'Կարող ես փոխել 1 անգամ։';
  var NAME_HINT_LOCKED = 'Անվան փոփոխությունն արդեն օգտագործել ես։';
  function updateNameHint(){
    var h = document.getElementById('tsNameHint');
    if(!h) return;
    var locked = !isPremium() && getNameChangeCount() >= 1;
    h.textContent = locked ? NAME_HINT_LOCKED : NAME_HINT_FREE;
    h.classList.toggle('locked', locked);
  }
  function bumpNameChangeCount(){
    try{ localStorage.setItem('kspasemNameChangeCount', String(getNameChangeCount() + 1)); }catch(err){}
  }

  var nameSheetBackdrop = document.getElementById('nameSheetBackdrop');
  var nameSheetGrab = document.getElementById('nameSheetGrab');

  function openNameSheet(){
    tsStartDate.value = startInput.value;
    tsReturnDate.value = returnInput.value;
    tsStartValue.textContent = startInput.value ? formatDateHy(startInput.value) : '—';
    tsReturnValue.textContent = returnInput.value ? formatDateHy(returnInput.value) : '—';
    tsNameInput.value = nameInput.value.trim();
    tsNameInput.readOnly = true;
    updateNameHint();
    tsConfirm.classList.remove('show');
    timeSettingsScreen.style.transition = '';
    timeSettingsScreen.style.transform = '';
    timeSettingsScreen.classList.add('active');
    nameSheetBackdrop.classList.add('open');
  }
  function closeNameSheet(){
    timeSettingsScreen.style.transition = '';
    timeSettingsScreen.style.transform = '';
    nameSheetBackdrop.style.transition = '';
    nameSheetBackdrop.style.opacity = '';
    timeSettingsScreen.classList.remove('active');
    nameSheetBackdrop.classList.remove('open');
    if(document.activeElement && document.activeElement.blur) document.activeElement.blur();
  }
  document.getElementById('cdNameText').addEventListener('click', openNameSheet);
  nameSheetBackdrop.addEventListener('click', closeNameSheet);

  /* քաշելով ներքև՝ փակվում է */
  (function(){
    var startY = 0, dy = 0, dragging = false, startT = 0;
    nameSheetGrab.addEventListener('pointerdown', function(e){
      dragging = true; startY = e.clientY; dy = 0; startT = Date.now();
      timeSettingsScreen.style.transition = 'none';
      nameSheetBackdrop.style.transition = 'none';
      try{ nameSheetGrab.setPointerCapture(e.pointerId); }catch(err){}
    });
    nameSheetGrab.addEventListener('pointermove', function(e){
      if(!dragging) return;
      dy = Math.max(0, e.clientY - startY);
      timeSettingsScreen.style.transform = 'translate3d(0,' + dy + 'px,0)';
      nameSheetBackdrop.style.opacity = String(Math.max(0, 1 - dy / 320));
    });
    function up(){
      if(!dragging) return;
      dragging = false;
      var fast = dy > 40 && (Date.now() - startT) < 250;
      if(dy > 110 || fast){ closeNameSheet(); }
      else{
        timeSettingsScreen.style.transition = 'transform 0.45s cubic-bezier(.32,.72,0,1)';
        timeSettingsScreen.style.transform = '';
        nameSheetBackdrop.style.transition = '';
        nameSheetBackdrop.style.opacity = '';
      }
    }
    nameSheetGrab.addEventListener('pointerup', up);
    nameSheetGrab.addEventListener('pointercancel', up);
  })();

  tsNameRow.addEventListener('click', function(){
    if(!tsNameInput.readOnly) return;
    if(!isPremium() && getNameChangeCount() >= 1){
      updateNameHint();
      return;
    }
    tsNameInput.blur();
    tsNameInput.removeAttribute('readonly');
    tsNameInput.readOnly = false;
    tsNameInput.focus();
    try{ tsNameInput.setSelectionRange(tsNameInput.value.length, tsNameInput.value.length); }catch(err){}
  });

  function commitNameInline(){
    var v = (tsNameInput.value || '').trim();
    var old = nameInput.value.trim();
    tsNameInput.readOnly = true;
    if(!v || v === old){ tsNameInput.value = old; return; }
    if(!isPremium() && getNameChangeCount() >= 1){
      tsNameInput.value = old;
      updateNameHint();
      return;
    }
    nameInput.value = v;
    document.getElementById('cdNameText').textContent = v;
    try{
      var saved = JSON.parse(localStorage.getItem('kspasemSetupData') || '{}');
      saved.name = v;
      localStorage.setItem('kspasemSetupData', JSON.stringify(saved));
    }catch(err){}
    bumpNameChangeCount();
    updateNameHint();
    if(getPartnerCode() && coupleOk()) proposeName(v);
  }
  tsNameInput.addEventListener('focus', function(){
    if(!isPremium() && getNameChangeCount() >= 1){
      tsNameInput.readOnly = true;
      tsNameInput.blur();
    }
  });
  tsNameInput.addEventListener('blur', function(){ tsNameInput.readOnly = true; });
  tsNameInput.addEventListener('keydown', function(e){
    if(e.key === 'Enter'){ e.preventDefault(); tsNameInput.blur(); }
  });

  tsStartRow.addEventListener('click', function(){ openPicker(tsStartDate); });
  tsReturnRow.addEventListener('click', function(){ openPicker(tsReturnDate); });

  tsStartDate.addEventListener('change', function(){
    if(tsStartDate.value){
      var d = parseLocalDate(tsStartDate.value);
      d.setMonth(d.getMonth() + 18);
      var yyyy = d.getFullYear();
      var mm = String(d.getMonth()+1).padStart(2,'0');
      var dd = String(d.getDate()).padStart(2,'0');
      tsReturnDate.value = yyyy + '-' + mm + '-' + dd;
    }
    tsStartValue.textContent = tsStartDate.value ? formatDateHy(tsStartDate.value) : '—';
    tsReturnValue.textContent = tsReturnDate.value ? formatDateHy(tsReturnDate.value) : '—';
    tsConfirm.classList.remove('show');
  });

  tsReturnDate.addEventListener('change', function(){
    tsReturnValue.textContent = tsReturnDate.value ? formatDateHy(tsReturnDate.value) : '—';
    tsConfirm.classList.remove('show');
  });

  document.getElementById('tsCloseBtn').addEventListener('click', closeNameSheet);

  tsSaveBtn.addEventListener('click', function(){
    commitNameInline();
    if(!tsStartDate.value || !tsReturnDate.value) return;
    closeNameSheet();
    startInput.value = tsStartDate.value;
    returnInput.value = tsReturnDate.value;
    updateDisplay(startInput, startPlaceholder, startValue);
    updateDisplay(returnInput, returnPlaceholder, returnValue);
    // Editing dates is a manual correction, not organic day-by-day progress —
    // don't flood the screen with every medal that's suddenly unlocked.
    suppressCelebrationsOnce = true;
    refreshCountdownCard();
    tsConfirm.classList.add('show');

    try{
      var saved = JSON.parse(localStorage.getItem('kspasemSetupData') || '{}');
      saved.startDate = startInput.value;
      saved.returnDate = returnInput.value;
      localStorage.setItem('kspasemSetupData', JSON.stringify(saved));
    }catch(err){}

    // Premium ժամկետը միշտ հաշվարկվում է ընթացիկ վերադարձի ամսաթվից,
    // ուստի ամսաթիվը փոխելուց հետո պետք է թարմացնել UI-ն ու couple-ի հետ սինքրոնացնել
    updatePremiumUI();
    pushCoupleDates();
  });

  changePhotoBtn.addEventListener('click', function(){
    kspOpenPicker('photos', photoInput);
  });

  var photoDB = null;
  try{
    var photoDBRequest = indexedDB.open('kspasemPhotoDB', 1);
    photoDBRequest.onupgradeneeded = function(e){
      e.target.result.createObjectStore('photo');
    };
    photoDBRequest.onsuccess = function(e){
      photoDB = e.target.result;
      loadSavedPhoto();
    };
    photoDBRequest.onerror = function(){ photoReady(); };
  }catch(err){ photoReady(); }

  function photoReady(){ try{ document.documentElement.classList.remove('photo-pending'); }catch(e){} }
  setTimeout(photoReady, 2500);

  function applyBackgroundPhoto(url){
    photoReady();
    try{ document.documentElement.style.setProperty('--bg-photo', 'url("' + url + '")'); }catch(e){}
    countdownEl.style.backgroundImage =
      'linear-gradient(180deg, rgba(3,16,10,0.55) 0%, rgba(3,16,10,0.35) 45%, rgba(3,16,10,0.75) 100%), url(' + url + ')';
    settingsScreen.style.backgroundImage =
      'linear-gradient(180deg, rgba(3,16,10,0.6) 0%, rgba(3,16,10,0.45) 45%, rgba(3,16,10,0.8) 100%), url(' + url + ')';
    document.getElementById('calendarScreen').style.backgroundImage =
      'linear-gradient(180deg, rgba(3,16,10,0.6) 0%, rgba(3,16,10,0.45) 45%, rgba(3,16,10,0.8) 100%), url(' + url + ')';
    document.getElementById('goalsScreen').style.backgroundImage =
      'linear-gradient(180deg, rgba(3,16,10,0.6) 0%, rgba(3,16,10,0.45) 45%, rgba(3,16,10,0.8) 100%), url(' + url + ')';
    document.getElementById('aboutScreen').style.backgroundImage =
      'linear-gradient(180deg, rgba(3,16,10,0.6) 0%, rgba(3,16,10,0.45) 45%, rgba(3,16,10,0.8) 100%), url(' + url + ')';
    document.getElementById('memoriesScreen').style.backgroundImage =
      'linear-gradient(180deg, rgba(3,16,10,0.65) 0%, rgba(3,16,10,0.5) 45%, rgba(3,16,10,0.85) 100%), url(' + url + ')';
    document.getElementById('myProgressScreen').style.backgroundImage =
      'linear-gradient(180deg, rgba(3,16,10,0.6) 0%, rgba(3,16,10,0.45) 45%, rgba(3,16,10,0.8) 100%), url(' + url + ')';
    document.getElementById('photoSquircle').style.backgroundImage = 'url(' + url + ')';
    var haEl = document.getElementById('homeAvatar'); if(haEl) haEl.style.backgroundImage = 'url(' + url + ')';
    var dcBgEl = document.getElementById('dcBg');
    if(dcBgEl) dcBgEl.style.backgroundImage = 'url(' + url + ')';
    blendBrowserBars(url);
  }

  // Բրաուզերի վերևի/ներքևի գոտիների գույնը համապատասխանեցնում ենք նկարի եզրերին,
  // որպեսզի նկարը «շարունակվի» status bar-ի ու ներքևի գոտու տակ
  function blendBrowserBars(url){
    try{
      var img = new Image();
      img.onload = function(){
        try{
          var W = 40, H = 86, c = document.createElement('canvas');
          c.width = W; c.height = H;
          var g = c.getContext('2d');
          var sc = Math.max(W / img.width, H / img.height);
          var dw = img.width * sc, dh = img.height * sc;
          g.drawImage(img, (W - dw) / 2, (H - dh) / 2, dw, dh);
          function avg(y0, y1, a){
            var d = g.getImageData(0, y0, W, y1 - y0).data, r = 0, gr = 0, b = 0, n = d.length / 4;
            for(var i = 0; i < d.length; i += 4){ r += d[i]; gr += d[i+1]; b += d[i+2]; }
            r /= n; gr /= n; b /= n;
            // նույն մուգ շերտը, որը դրված է ֆոնի վրա (rgb 3,16,10)
            return [Math.round(r*(1-a)+3*a), Math.round(gr*(1-a)+16*a), Math.round(b*(1-a)+10*a)];
          }
          var top = avg(0, 6, 0.55), bot = avg(H - 6, H, 0.75);
          var tc = 'rgb(' + top.join(',') + ')', bc = 'rgb(' + bot.join(',') + ')';
          var m = document.querySelector('meta[name="theme-color"]');
          if(m) m.setAttribute('content', tc);
          var de = document.documentElement;
          de.style.setProperty('--edge-top', tc);
          de.style.setProperty('--edge-bot', bc);
          de.style.setProperty('background-color', bc, 'important');
          de.style.backgroundImage = 'linear-gradient(180deg,' + tc + ' 0%,' + bc + ' 100%)';
        }catch(e){}
      };
      img.src = url;
    }catch(e){}
  }

  function loadSavedPhoto(){
    if(!photoDB){ photoReady(); blendBrowserBars('assets/images/background.jpg'); return; }
    var tx = photoDB.transaction('photo', 'readonly');
    var req = tx.objectStore('photo').get('bgPhoto');
    req.onerror = function(){ photoReady(); blendBrowserBars('assets/images/background.jpg'); };
    req.onsuccess = function(){
      if(!req.result){ photoReady(); blendBrowserBars('assets/images/background.jpg'); return; }
      // Հին տարբերակներում պահվում էր Blob, նոր տարբերակում՝ dataURL string
      if(typeof req.result === 'string'){
        applyBackgroundPhoto(req.result);
      } else {
        try{ applyBackgroundPhoto(URL.createObjectURL(req.result)); }catch(err){}
      }
    };
  }

  function setNewBackground(dataUrl){
    applyBackgroundPhoto(dataUrl);
    if(photoDB){
      try{
        var tx = photoDB.transaction('photo', 'readwrite');
        tx.objectStore('photo').put(dataUrl, 'bgPhoto');
        tx.onerror = function(){ kspToastMsg('Նկարը չպահպանվեց'); };
      }catch(err){}
    }
    // Couple Sync. — եթե կապակցված ենք, ֆոնի փոփոխությունը որպես
    // առաջարկ ենք ուղարկում զույգին, որ ինքն էլ որոշի՝ ընդունել թե ոչ
    if(typeof getPartnerCode === 'function' && getPartnerCode() && coupleOk()){
      var b = dataUrlToBlob(dataUrl);
      if(b) compressImageFile(b, function(compressedDataUrl){
        if(compressedDataUrl && typeof proposeBg === 'function') proposeBg(compressedDataUrl);
      });
    }
  }

  photoInput.addEventListener('change', function(){
    var file = photoInput.files && photoInput.files[0];
    if(!file) return;
    // Նկարը փոքրացնում ենք (առավելագույնը 1600px) նախքան ցուցադրելն ու պահելը
    kspResizeImage(file, 1600, 0.85, function(dataUrl){
      try{ photoInput.value = ''; }catch(e){}
      if(!dataUrl){ kspToastMsg('Չհաջողվեց բացել նկարը, փորձիր ուրիշ նկար'); return; }
      setNewBackground(dataUrl);
    });
  });

  var favSongBtn = document.getElementById('favSongBtn');
  var favSongInput = document.getElementById('favSongInput');
  var favSongStatus = document.getElementById('favSongStatus');
  var bgMusic = document.getElementById('bgMusic');

  bgMusic.addEventListener('error', function(){
    favSongStatus.textContent = 'Ձևաչափը չի աջակցվում';
  });

  var songDB = null;
  try{
    var songDBRequest = indexedDB.open('kspasemSongDB', 1);
    songDBRequest.onupgradeneeded = function(e){
      e.target.result.createObjectStore('songs');
    };
    songDBRequest.onsuccess = function(e){
      songDB = e.target.result;
      loadSavedSong();
    };
    songDBRequest.onerror = function(){
      favSongStatus.textContent = 'Ընտրել';
    };
  }catch(err){}

  favSongBtn.addEventListener('click', function(){
    kspOpenPicker('files', favSongInput);
  });

  favSongInput.addEventListener('change', function(){
    var file = favSongInput.files && favSongInput.files[0];
    if(!file) return;

    var reader = new FileReader();
    reader.onload = function(){
      var dataUrl = reader.result;
      bgMusic.src = dataUrl;
      bgMusic.play().catch(function(){});
      favSongStatus.textContent = file.name;
      muteSongToggle.classList.remove('on');
      try{ localStorage.removeItem('kspasemSongMuted'); }catch(err){}

      if(songDB){
        try{
          var tx = songDB.transaction('songs', 'readwrite');
          tx.objectStore('songs').put({ dataUrl:dataUrl, name:file.name }, 'favSong');
        }catch(err){}
      }

      // Couple Sync. — ինքը երգի ֆայլը (audio) currently հնարավոր չէ
      // սինքրոնացնել առանց Firebase Storage-ի, ուստի զույգին միայն
      // ծանուցում ենք ուղարկում, թե ինչ երգ դրվեց
      if(typeof getPartnerCode === 'function' && getPartnerCode() && coupleOk() && typeof proposeSong === 'function'){
        proposeSong(dataUrl, file.name);
      }
    };
    reader.readAsDataURL(file);
  });

  function loadSavedSong(){
    if(!songDB) return;
    var tx = songDB.transaction('songs', 'readonly');
    var req = tx.objectStore('songs').get('favSong');
    req.onsuccess = function(){
      var record = req.result;
      if(!record) return;
      // Հին տարբերակներում պահվում էր Blob, նոր տարբերակում՝ dataURL string
      var url = record.dataUrl || (function(){
        try{ return URL.createObjectURL(record.blob); }catch(err){ return null; }
      })();
      if(!url) return;
      bgMusic.src = url;
      favSongStatus.textContent = record.name || 'Ընտրված է';

      var muted = false;
      try{ muted = localStorage.getItem('kspasemSongMuted') === '1'; }catch(err){}
      if(muted){
        muteSongToggle.classList.add('on');
        return;
      }

      var tryPlay = function(){ bgMusic.play().catch(function(){}); };
      tryPlay();
      document.addEventListener('touchstart', tryPlay, { once:true });
      document.addEventListener('click', tryPlay, { once:true });
    };
  }

  var muteSongToggle = document.getElementById('muteSongToggle');
  muteSongToggle.addEventListener('click', function(){
    var nowMuted = !muteSongToggle.classList.contains('on');
    muteSongToggle.classList.toggle('on');
    try{ localStorage.setItem('kspasemSongMuted', nowMuted ? '1' : '0'); }catch(err){}
    if(nowMuted){
      bgMusic.pause();
    } else if(bgMusic.src){
      bgMusic.play().catch(function(){});
    }
  });

  var deleteSongBtn = document.getElementById('deleteSongBtn');
  deleteSongBtn.addEventListener('click', function(){
    bgMusic.pause();
    bgMusic.removeAttribute('src');
    bgMusic.load();
    favSongStatus.textContent = 'Ընտրել';
    muteSongToggle.classList.remove('on');
    try{ localStorage.removeItem('kspasemSongMuted'); }catch(err){}
    if(songDB){
      var tx = songDB.transaction('songs', 'readwrite');
      tx.objectStore('songs').delete('favSong');
    }
  });

  var goalsScreen = document.getElementById('goalsScreen');
  var goalsPreview = document.getElementById('goalsPreview');
  var goalsBackBtn = document.getElementById('goalsBackBtn');

  function openGoalsScreen(){
    if(!startInput.value || !returnInput.value) return;
    var sd = parseLocalDate(startInput.value); sd.setHours(0,0,0,0);
    var rd = parseLocalDate(returnInput.value); rd.setHours(0,0,0,0);
    var today = new Date(); today.setHours(0,0,0,0);
    var totalDays = Math.max(1, Math.round((rd - sd) / 86400000));
    var passedDays = Math.max(0, Math.min(totalDays, Math.round((today - sd) / 86400000)));
    renderGoalsList(passedDays, totalDays);
    goalsScreen.classList.add('active');
  }

  goalsPreview.addEventListener('click', openGoalsScreen);

  goalsBackBtn.addEventListener('click', function(){
    goalsScreen.classList.remove('active'); // վերադառնում է «Իմ առաջընթացը»
  });

  var aboutScreen = document.getElementById('aboutScreen');
  var aboutBtn = document.getElementById('aboutBtn');
  var aboutBackBtn = document.getElementById('aboutBackBtn');

  aboutBtn.addEventListener('click', function(){
    settingsScreen.classList.remove('active');
    aboutScreen.classList.add('active');
    document.getElementById('mainDock').classList.remove('visible');
  });

  aboutBackBtn.addEventListener('click', function(){
    aboutScreen.classList.remove('active');
    settingsScreen.classList.add('active');
    document.getElementById('mainDock').classList.add('visible');
  });

  document.getElementById('instagramBtn').addEventListener('click', function(){
    window.location.href = 'https://www.instagram.com/kspasem.app?jplx=eXp5aHljcmNka2ow&utm_source=qr';
  });
  document.getElementById('telegramBtn').addEventListener('click', function(){
    window.location.href = 'https://t.me/+RqyU1AOzK-ViNjli';
  });

  /* ===== Premium ===== */
  var PREMIUM_CONTACT_URL = 'https://t.me/+RqyU1AOzK-ViNjli';
  var PREMIUM_GRACE_DAYS = 2;

  function getDeviceCode(){
    var code = null;
    try{ code = localStorage.getItem('kspasemDeviceCode'); }catch(err){}
    if(!code){
      code = (Math.random().toString(36).slice(2,6) + Math.random().toString(36).slice(2,4)).toUpperCase();
      try{ localStorage.setItem('kspasemDeviceCode', code); }catch(err){}
    }
    return code;
  }

  // "Granted" = ինչ-որ պահի ակտիվացվել է սերվերում (Firestore-ից եկած դրոշ)
  function isPremiumGranted(){
    try{ return localStorage.getItem('kspasemPremium') === '1'; }catch(err){ return false; }
  }

  function setPremiumCache(val){
    try{ localStorage.setItem('kspasemPremium', val ? '1' : '0'); }catch(err){}
  }

  // Ժամկետը միշտ հաշվարկվում է ընթացիկ վերադարձի ամսաթվից (+2 օր) —
  // ոչ թե ֆիքսված ամսաթվից, ուստի եթե զորացրման օրը փոխվի, պրեմիումը
  // ինքնաբերաբար հարմարվում է նոր ամսաթվին։
  function getPremiumExpiry(){
    if(!returnInput.value) return null;
    var d = parseLocalDate(returnInput.value);
    d.setHours(0,0,0,0);
    d.setDate(d.getDate() + PREMIUM_GRACE_DAYS);
    return d;
  }

  // Effective ստատուսը՝ իրական օգտագործման համար ամբողջ app-ում
  // Couple Sync-ը հասանելի է, եթե զույգերից գոնե մեկը Պրեմիում է (կապակցվելիս դա գրանցվում է տեղում)
  function coupleOk(){
    if(isPremium()) return true;
    try{ return localStorage.getItem('kspasemCouplePremium') === '1'; }catch(err){ return false; }
  }
  function isPremium(){
    if(!isPremiumGranted()) return false;
    var expiry = getPremiumExpiry();
    if(!expiry) return true; // ամսաթիվը դեռ նշված չէ, ժամկետը հաշվարկել հնարավոր չէ
    var today = new Date(); today.setHours(0,0,0,0);
    return today <= expiry;
  }

  var FREE_MEM_DAILY = 5;
  function getMemToday(){
    var key = localDayKey(new Date()), n = 0;
    try{ var o = JSON.parse(localStorage.getItem('kspasemMemDaily') || '{}'); if(o.day === key) n = o.n || 0; }catch(err){}
    return { day:key, n:n };
  }
  function bumpMemToday(){
    var t = getMemToday();
    try{ localStorage.setItem('kspasemMemDaily', JSON.stringify({ day:t.day, n:t.n + 1 })); }catch(err){}
    updateMemLimitNote();
  }
  function updateMemLimitNote(){
    var el = document.getElementById('memInfoLimit');
    if(!el) return;
    var left = Math.max(0, FREE_MEM_DAILY - getMemToday().n);
    var freeTxt = '⚠️ Առանց պրեմիումի օրական կարող ես ավելացնել միայն ' + FREE_MEM_DAILY + ' հիշողություն (նկար, ձայն, նամակ կամ տեսանյութ)։' + (isPremium() ? '' : ' Այսօր մնացել է՝ ' + left + '։');
    var premTxt = '✨ Պրեմիումով օրական կարող ես ավելացնել անսահմանափակ քանակությամբ։';
    el.textContent = '';
    [freeTxt, premTxt].forEach(function(t, idx){
      var d = document.createElement('div');
      d.textContent = t;
      if(idx) d.style.marginTop = '6px';
      el.appendChild(d);
    });
  }

  function isBadgeVisible(){
    try{ return localStorage.getItem('kspasemBadgeHidden') !== '1'; }catch(err){ return true; }
  }
  function updateBadgeToggleUI(){
    var wrap = document.getElementById('tsBadgeWrap');
    var tg = document.getElementById('badgeToggle');
    if(wrap) wrap.style.display = isPremium() ? 'flex' : 'none';
    if(tg) tg.classList.toggle('on', isBadgeVisible());
  }
  (function(){
    var row = document.getElementById('tsBadgeRow');
    if(!row) return;
    row.addEventListener('click', function(ev){
      ev.stopPropagation();
      try{ localStorage.setItem('kspasemBadgeHidden', isBadgeVisible() ? '1' : '0'); }catch(err){}
      updateBadgeToggleUI();
      updatePremiumUI();
    });
  })();

  var CHECK_ICON_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="#8bb96e" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" style="width:14px;height:14px;vertical-align:-2px;"><path d="M4 12l6 6L20 6"/></svg>';

  function updatePremiumUI(){
    var granted = isPremiumGranted();
    var active = isPremium();
    var statusLabel = document.getElementById('premiumStatusLabel');
    var headerStatus = document.getElementById('premiumHeaderStatus');
    if(statusLabel) statusLabel.innerHTML = active ? ('Ակտիվ ' + CHECK_ICON_SVG) : (granted ? 'Ժամկետանց' : 'Ակտիվացնել');
    if(headerStatus) headerStatus.innerHTML = active ? ('Պրեմիում ակտիվ է ' + CHECK_ICON_SVG) : (granted ? 'Ժամկետը լրացել է' : 'Պրեմիում ակտիվ չէ');
    var codeEl = document.getElementById('premiumDeviceCode');
    if(codeEl) codeEl.textContent = getDeviceCode();
    if(codeEl && !codeEl.__copyBound){
      codeEl.__copyBound = true;
      var hint = document.getElementById('codeCopiedHint'), hideT = null, offT = null;
      codeEl.addEventListener('click', function(){
        var code = getDeviceCode();
        function fallback(){
          try{
            var ta = document.createElement('textarea');
            ta.value = code; ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0;';
            document.body.appendChild(ta); ta.focus(); ta.select();
            document.execCommand('copy'); document.body.removeChild(ta);
          }catch(e){}
        }
        try{
          if(navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(code).catch(fallback);
          else fallback();
        }catch(e){ fallback(); }
        if(!hint) return;
        clearTimeout(hideT);
        hint.style.opacity = '1';                                   // կամաց հայտնվում է
        hideT = setTimeout(function(){ hint.style.opacity = '0'; }, 1800);   // հետո կամաց կորչում է
      });
    }

    var expiryRow = document.getElementById('premiumExpiryRow');
    var expiryDateEl = document.getElementById('premiumExpiryDate');
    var expiry = getPremiumExpiry();
    if(expiryRow && expiryDateEl){
      if(granted && expiry){
        expiryDateEl.textContent = formatDateHy(localDayKey(expiry));
        expiryRow.style.display = 'flex';
      } else {
        expiryRow.style.display = 'none';
      }
    }

    var badge = document.getElementById('premiumBadgeIcon');
    if(badge) badge.style.display = (active && isBadgeVisible()) ? 'inline' : 'none';
    updateBadgeToggleUI();
    updateMemLimitNote();

    if(typeof updateCoupleSyncUI === 'function') updateCoupleSyncUI();
    // Պրեմիումը կամ կապը կարող է ուշ գալ. այդ պահին միացնում ենք լսողները
    if(coupleReady) ensureCoupleListeners();
  }

  function celebratePremiumUnlock(){
    var alreadyNotified = false;
    try{ alreadyNotified = localStorage.getItem('kspasemPremiumNotified') === '1'; }catch(err){}
    if(alreadyNotified) return;
    try{ localStorage.setItem('kspasemPremiumNotified', '1'); }catch(err){}
    if(typeof addNotification === 'function') addNotification('premium', 'Պրեմիումը ակտիվացավ 👑');
    showPremiumWelcome();
  }

  // Եթե պրեմիումը ստացվել է ապը փակ ժամանակ, բացելիս ցույց ենք տալիս հատուկ շնորհավորանք։
  // Սպասում ենք, մինչև PIN/onboarding էկրանները փակվեն։
  function showPremiumWelcome(){
    var box = document.getElementById('premiumWelcome');
    if(!box || box.__pending) return;
    box.__pending = true;
    function blocked(){
      var lk = document.getElementById('appLockScreen'), ob = document.getElementById('onboardingScreen');
      return (lk && lk.classList.contains('active')) || (ob && ob.classList.contains('active'));
    }
    (function wait(){
      if(blocked()){ setTimeout(wait, 500); return; }
      box.style.display = 'flex';
      void box.offsetWidth;
      box.style.opacity = '1';
      launchConfettiBurst();
      var b = document.getElementById('premiumWelcomeBtn');
      b.onclick = function(){
        box.style.opacity = '0';
        setTimeout(function(){ box.style.display = 'none'; box.__pending = false; }, 400);
      };
    })();
  }

  function checkPremiumStatus(showToast, onDone){
    if(!db){
      if(showToast) showMilestoneToast('Կապ չկա սերվերի հետ');
      if(onDone) onDone();
      return;
    }
    var wasNotified = false;
    try{ wasNotified = localStorage.getItem('kspasemPremiumNotified') === '1'; }catch(err){}
    db.collection('users').doc(getDeviceCode()).get().then(function(doc){
      var active = !!(doc.exists && doc.data() && doc.data().premium === true);
      setPremiumCache(active);
      updatePremiumUI();
      if(active){
        celebratePremiumUnlock();
      }
      if(showToast && !(active && !wasNotified)){
        showMilestoneToast(active ? '✨ Պրեմիումը ակտիվ է' : 'Պրեմիում դեռ չի հաստատվել');
      }
      if(onDone) onDone();
    }).catch(function(err){
      console.error('checkPremiumStatus error', err);
      if(showToast) showMilestoneToast('Չհաջողվեց ստուգել, փորձիր նորից');
      if(onDone) onDone();
    });
  }

  function watchPremiumStatus(){
    if(!db) return;
    db.collection('users').doc(getDeviceCode()).onSnapshot(function(doc){
      var active = !!(doc.exists && doc.data() && doc.data().premium === true);
      setPremiumCache(active);
      updatePremiumUI();
      if(active){
        // celebratePremiumUnlock ինքն է ստուգում՝ արդեն ցուցադրվա՞ծ է, այնպես որ
        // անվտանգ է կանչել ամեն snapshot-ի ժամանակ. կրկնություն երբեք չի լինի
        celebratePremiumUnlock();
      }
    }, function(err){
      console.error('premium listener error', err);
    });
  }

  updatePremiumUI();
  // Կենդանի (real-time) լսում. եթե admin-ը միացնի պրեմիումը մինչ ապպը
  // բաց է, օգտատերը միանգամից ծանուցում կստանա, առանց ձեռքով ստուգելու
  watchPremiumStatus();

  // Հետք ամեն սարքի բացման համար, որ admin-ը կարողանա տեսնել քանի հոգի
  // օգտագործում է ապպը (միայն կոդ + վերջին այցի ամսաթիվ, ոչ մի անձնական տվյալ)
  if(db){
    db.collection('users').doc(getDeviceCode()).set({
      lastSeen: new Date().toISOString()
    }, { merge: true }).catch(function(){});
  }

  document.getElementById('premiumBtn').addEventListener('click', function(){
    settingsScreen.classList.remove('active');
    document.getElementById('premiumScreen').classList.add('active');
    document.getElementById('mainDock').classList.remove('visible');
    updatePremiumUI();
  });

  document.getElementById('premiumBackBtn').addEventListener('click', function(){
    document.getElementById('premiumScreen').classList.remove('active');
    settingsScreen.classList.add('active');
    document.getElementById('mainDock').classList.add('visible');
  });

  document.getElementById('premiumRecheckBtn').addEventListener('click', function(){
    var btn = this;
    var originalText = btn.textContent;
    btn.textContent = 'Ստուգում է...';
    btn.disabled = true;
    checkPremiumStatus(true, function(){
      btn.textContent = originalText;
      btn.disabled = false;
    });
  });

  document.getElementById('premiumTelegramBtn').addEventListener('click', function(){
    window.location.href = PREMIUM_CONTACT_URL;
  });

  /* ===== Couple Sync (Premium) ===== */
  var coupleLinkedBox = document.getElementById('coupleLinkedBox');
  var coupleLinkForm = document.getElementById('coupleLinkForm');
  var coupleIncomingBox = document.getElementById('coupleIncomingBox');
  var coupleIncomingFrom = document.getElementById('coupleIncomingFrom');
  var couplePendingBox = document.getElementById('couplePendingBox');
  var couplePartnerCodeInput = document.getElementById('couplePartnerCodeInput');
  var coupleLinkBtn = document.getElementById('coupleLinkBtn');
  var coupleUnlinkBtn = document.getElementById('coupleUnlinkBtn');
  var coupleAcceptBtn = document.getElementById('coupleAcceptBtn');
  var coupleDeclineBtn = document.getElementById('coupleDeclineBtn');
  var couplePendingCancelBtn = document.getElementById('couplePendingCancelBtn');
  var coupleUnsub = null;
  var coupleIncomingUnsub = null;
  var couplePendingUnsub = null;
  var coupleListenId = null;
  var coupleReady = false;
  var coupleRequest = null;   // դեռ չպատասխանված մուտքային հայտը

  // Գլխավոր էկրանը բացվա՞ծ է (splash, PIN և onboarding էկրաններից հետո)
  function homeReady(){
    var sp = document.getElementById('splash'), lk = document.getElementById('appLockScreen'), ob = document.getElementById('onboardingScreen'), dk = document.getElementById('mainDock');
    if(sp && sp.style.display !== 'none' && getComputedStyle(sp).display !== 'none') return false;
    if(lk && lk.classList.contains('active')) return false;
    if(ob && ob.classList.contains('active')) return false;
    return !!(dk && dk.classList.contains('visible'));
  }
  function whenHomeReady(cb){ (function w(){ if(homeReady()) cb(); else setTimeout(w, 600); })(); }

  // Couple Sync-ի բոլոր կարճ հաղորդագրությունները (toast) ցույց են տրվում միայն այն ժամանակ,
  // երբ գլխավոր էկրանը արդեն բացվել է (ոչ splash-ի, PIN-ի կամ onboarding-ի վրա),
  // ու հերթով՝ իրար վրա չընկնելու համար
  var toastQueue = [], toastBusy = false;
  function coupleToast(text){
    if(toastQueue.indexOf(text) === -1) toastQueue.push(text);
    runToastQueue();
  }
  function runToastQueue(){
    if(toastBusy || !toastQueue.length) return;
    toastBusy = true;
    whenHomeReady(function(){
      var t = toastQueue.shift();
      if(t) showMilestoneToast(t);
      setTimeout(function(){ toastBusy = false; runToastQueue(); }, 3500);
    });
  }
  function systemNotify(title, text, tag){
    whenHomeReady(function(){ try{ window.__kspSystemNotify && window.__kspSystemNotify(title, text, tag); }catch(e){} });
  }
  // Ապպը բացվելիս (գլխավոր էկրանից հետո) ցույց ենք տալիս դեռ չպատասխանված նամակները
  var lastAutoOpenKey = '';
  // Ծանուցումների էկրանը ինքնուրույն չի բացվում. օգտատերը բացում է զանգակով
  function maybeOpenNotifs(){}

  function refreshOpenNotifList(){
    if(notifModal.classList.contains('active')) renderNotifList();
  }

  function ensureCoupleListeners(){
    if(!db) return;
    if(getPartnerCode()){
      if(coupleOk()) startCoupleListener();
      return;
    }
    // Մուտքային հայտերը լսում ենք միշտ (նաև առանց Պրեմիումի և երբ մեր հայտն է սպասման մեջ)
    if(!coupleIncomingUnsub) watchIncomingRequests();
    if(getPendingTarget() && !couplePendingUnsub) watchPendingRequest(getPendingTarget());
  }

  function getPartnerCode(){
    try{ return localStorage.getItem('kspasemPartnerCode') || ''; }catch(err){ return ''; }
  }
  function setPartnerCode(code){
    try{
      if(code) localStorage.setItem('kspasemPartnerCode', code);
      else { localStorage.removeItem('kspasemPartnerCode'); localStorage.removeItem('kspasemCouplePremium'); }
    }catch(err){}
  }
  function getPendingTarget(){
    try{ return localStorage.getItem('kspasemPendingLinkTarget') || ''; }catch(err){ return ''; }
  }
  function setPendingTarget(code){
    try{
      if(code) localStorage.setItem('kspasemPendingLinkTarget', code);
      else localStorage.removeItem('kspasemPendingLinkTarget');
    }catch(err){}
  }
  function getCoupleId(){
    var mine = getDeviceCode(), partner = getPartnerCode();
    if(!partner) return null;
    return [mine, partner].sort().join('_');
  }

  function updateCoupleSyncUI(){
    var linked = !!getPartnerCode();
    var pending = !!getPendingTarget() && !linked;
    var coupleLinkedIndicator = document.getElementById('coupleLinkedIndicator');
    if(coupleLinkedBox) coupleLinkedBox.style.display = linked ? 'flex' : 'none';
    if(couplePendingBox) couplePendingBox.style.display = pending ? 'flex' : 'none';
    var incoming = !linked && coupleIncomingBox && coupleIncomingBox.style.display === 'flex';
    if(coupleLinkForm) coupleLinkForm.style.display = (linked || pending || incoming) ? 'none' : 'block';
    if(coupleLinkedIndicator) coupleLinkedIndicator.style.display = linked ? 'flex' : 'none';
  }

  function startCoupleListener(){
    var coupleId = getCoupleId();
    if(!db || !coupleId || !coupleOk()) return;
    if(coupleUnsub && coupleListenId === coupleId) return;
    if(coupleUnsub){ coupleUnsub(); coupleUnsub = null; }
    coupleListenId = coupleId;
    var docUnsub = db.collection('couples').doc(coupleId).onSnapshot(function(doc){
      if(!doc.exists) return;
      var data = doc.data();

      // Զույգը մյուս կողմից անջատել է Couple Sync-ը՝ մենք էլ ենք
      // ինքնաբերաբար անջատվում ու ջնջում կապակցված ժամանակահատվածի
      // հիշողությունները, որ երկու կողմում էլ նույն արդյունքը լինի
      if(data.disconnectedAt && data.disconnectedBy && data.disconnectedBy !== getDeviceCode()){
        if(coupleUnsub){ coupleUnsub(); coupleUnsub = null; }
        var cutoff = data.connectedAt || (function(){ try{ return localStorage.getItem('kspasemCoupleConnectedAt'); }catch(e){ return null; } })();
        if(cutoff) wipeMemoriesSince(cutoff);
        setPartnerCode('');
        try{ localStorage.removeItem('kspasemCoupleConnectedAt'); }catch(err){}
        restorePreLink();
        updatePremiumUI();
        updateCoupleSyncUI();
        watchIncomingRequests();
        addNotification('premium', data.disconnectedBy + ' կոդով օգտատերը չեղարկել է կապակցումը։', 'Կապակցումը չեղարկվեց', data.disconnectedAt);
        coupleToast('Զույգդ անջատեց Couple Sync-ը');
        return;
      }

      if(data.base && data.base.fromCode !== getDeviceCode()){
        applyBase(data.base);
      } else {
        var changed = (data.startDate && data.startDate !== startInput.value) || (data.returnDate && data.returnDate !== returnInput.value);
        if(changed){
          applyDates(data.startDate, data.returnDate);
          var lastDatesNotif = ''; try{ lastDatesNotif = localStorage.getItem('kspasemLastDatesNotif') || ''; }catch(e){}
          if(data.updatedBy && data.updatedBy !== getDeviceCode() && (data.updatedAt || '') !== lastDatesNotif){
            try{ localStorage.setItem('kspasemLastDatesNotif', data.updatedAt || ''); }catch(e){}
            addNotification('premium', 'Նոր ամսաթվերը արդեն կիրառված են քո ապպում։', '📆 Զույգդ փոխել է ամսաթվերը', data.updatedAt);
          }
        }
      }
    }, syncErr);

    var notesUnsub = db.collection('couples').doc(coupleId).collection('notes').orderBy('date','desc').limit(30)
      .onSnapshot(function(snap){
        // Արդեն տեսած գրառումների ցանկ՝ որ ապպը բացելիս հին գրառումների համար նորից ծանուցում չերևա
        var seenNotes = null, firstRun = false;
        try{
          var raw = localStorage.getItem('kspasemSeenNotes');
          if(raw === null){ firstRun = true; seenNotes = []; } else seenNotes = JSON.parse(raw) || [];
        }catch(err){ seenNotes = []; }
        function markSeen(id){
          if(seenNotes.indexOf(id) === -1) seenNotes.push(id);
        }
        snap.docChanges().forEach(function(change){
          if(change.type !== 'added') return;
          var n = change.doc.data();
          var alreadySeen = firstRun || seenNotes.indexOf(change.doc.id) !== -1;
          if(alreadySeen){ markSeen(change.doc.id); return; } // արդեն մշակված գրառում՝ ապպը նորից բացելիս չենք կրկնում
          if(n.fromCode === getDeviceCode()){ markSeen(change.doc.id); return; } // սեփական գրառումը արդեն IndexedDB-ում է
          if(!memDB) return; // բազան դեռ պատրաստ չէ՝ չենք նշում որպես տեսած, որ հաջորդ անգամ ավելանա
          markSeen(change.doc.id);
          var t = n.memType || 'letter';
          // Նկարը/ձայնը պահում ենք dataURL-ով՝ ինչպես տեղական հիշողություններում
          var stored = (t === 'photo' || t === 'voice') ? (n.photoData || null) : null;
          if((t === 'photo' || t === 'voice') && !stored) return;
          try{
            var tx = memDB.transaction('entries', 'readwrite');
            tx.objectStore('entries').add({
              type: t,
              caption: n.caption || '',
              text: n.text || '',
              blob: stored,
              date: n.date || new Date().toISOString()
            });
          }catch(err){ return; }
          var counts = {};
          try{ counts = JSON.parse(localStorage.getItem('kspasemMemCounts') || '{}'); }catch(err){}
          counts[t] = (counts[t] || 0) + 1;
          try{ localStorage.setItem('kspasemMemCounts', JSON.stringify(counts)); }catch(err){}
          var countEl = document.getElementById(memCountIds[t]);
          if(countEl) countEl.textContent = counts[t];
          coupleToast(t === 'photo' ? '📷 Նոր նկար զույգիցդ' : (t === 'voice' ? '🎙️ Նոր ձայնագրություն զույգիցդ' : '💌 Նոր գրառում զույգիցդ'));
        });
        try{ localStorage.setItem('kspasemSeenNotes', JSON.stringify(seenNotes.slice(-200))); }catch(err){}
      }, syncErr);
    var cutoff0 = null; try{ cutoff0 = localStorage.getItem('kspasemCoupleConnectedAt'); }catch(e){}
    var propUnsub = db.collection('couples').doc(coupleId).collection('proposals').onSnapshot(function(snap){
      snap.docChanges().forEach(function(ch){
        if(ch.type === 'removed') return;
        var p = ch.doc.data();
        if(!p || p.fromCode === getDeviceCode() || p.status !== 'pending') return;
        if(cutoff0 && p.createdAt < cutoff0) return;
        handleProposal(ch.doc.id, p);
      });
    }, syncErr);
    coupleUnsub = function(){ docUnsub(); notesUnsub(); propUnsub(); };
  }

  // Ջնջում ենք memDB-ից cutoff ամսաթվից հետո ավելացված բոլոր հիշողությունները
  // (անկախ նրանից՝ ով է ավելացրել)՝ Couple Sync-ը անջատելիս
  function wipeMemoriesSince(cutoffISO){
    if(!memDB || !cutoffISO) return;
    var cutoffTime = new Date(cutoffISO).getTime();
    if(isNaN(cutoffTime)) return;
    var tx = memDB.transaction('entries', 'readwrite');
    var store = tx.objectStore('entries');
    var req = store.getAll();
    req.onsuccess = function(){
      var counts = {};
      try{ counts = JSON.parse(localStorage.getItem('kspasemMemCounts') || '{}'); }catch(err){}
      (req.result || []).forEach(function(rec){
        var t = rec.date ? new Date(rec.date).getTime() : 0;
        if(t >= cutoffTime){
          store.delete(rec.id);
          if(counts[rec.type]) counts[rec.type] = Math.max(0, counts[rec.type] - 1);
        }
      });
      try{ localStorage.setItem('kspasemMemCounts', JSON.stringify(counts)); }catch(err){}
      Object.keys(memCountIds).forEach(function(t){
        var el = document.getElementById(memCountIds[t]);
        if(el) el.textContent = counts[t] || 0;
      });
    };
  }

  var bgProposalModal = null;
  var pendingBgProposalUrl = null;
  function showBgProposalModal(dataUrl){
    pendingBgProposalUrl = dataUrl;
    bgProposalModal = document.getElementById('bgProposalModal');
    if(bgProposalModal) bgProposalModal.classList.add('active');
  }

  var bgProposalYesBtn = document.getElementById('bgProposalYesBtn');
  var bgProposalNoBtn = document.getElementById('bgProposalNoBtn');
  if(bgProposalYesBtn){
    bgProposalYesBtn.addEventListener('click', function(){
      if(pendingBgProposalUrl){
        applyBackgroundPhoto(pendingBgProposalUrl);
        var blob = dataUrlToBlob(pendingBgProposalUrl);
        if(photoDB && blob){
          var tx = photoDB.transaction('photo', 'readwrite');
          tx.objectStore('photo').put(blob, 'bgPhoto');
        }
      }
      pendingBgProposalUrl = null;
      if(bgProposalModal) bgProposalModal.classList.remove('active');
    });
  }
  if(bgProposalNoBtn){
    bgProposalNoBtn.addEventListener('click', function(){
      pendingBgProposalUrl = null;
      if(bgProposalModal) bgProposalModal.classList.remove('active');
    });
  }

  /* ===== Couple Sync՝ ամբողջական համաժամացում ===== */
  var CHUNK = 600000, SONG_MAX = 9000000;
  var lastSyncErrAt = 0;
  function syncErr(e){
    var m = (e && (e.code || e.message)) || 'սխալ';
    try{ console.error('sync error', e); }catch(x){}
    // Նույն սխալը մի քանի հարցումից միանգամից չենք կրկնում
    if(Date.now() - lastSyncErrAt < 20000) return;
    lastSyncErrAt = Date.now();
    coupleToast('⚠️ Համաժամացման սխալ՝ ' + m);
  }
  function coupleRef(){ var id = getCoupleId(); return (db && id) ? db.collection('couples').doc(id) : null; }

  // Մեծ տվյալները (նկար, երգ) կտրում ենք կտորների՝ Firestore-ի 1ՄԲ սահմանաչափի համար
  function writeMedia(key, str){
    var ref = coupleRef(); if(!ref) return Promise.reject();
    var parts = Math.max(1, Math.ceil(str.length / CHUNK)), jobs = [];
    for(var i = 0; i < parts; i++){
      jobs.push(ref.collection('blobs').doc(key + '_' + i).set({ d: str.slice(i * CHUNK, (i + 1) * CHUNK) }));
    }
    return Promise.all(jobs).then(function(){ return parts; });
  }
  function readMedia(key, parts){
    var ref = coupleRef(); if(!ref) return Promise.reject();
    var jobs = [];
    for(var i = 0; i < parts; i++) jobs.push(ref.collection('blobs').doc(key + '_' + i).get());
    return Promise.all(jobs).then(function(docs){
      return docs.map(function(d){ if(!d.exists) throw new Error('missing'); return d.data().d; }).join('');
    });
  }
  function deleteMedia(key, parts){
    var ref = coupleRef(); if(!ref) return;
    for(var i = 0; i < parts; i++) ref.collection('blobs').doc(key + '_' + i).delete().catch(function(){});
  }

  function pushEvent(title, body){
    var ref = coupleRef(); if(!ref || !coupleOk()) return;
    ref.set({ lastEvent: { id: 'e' + Date.now(), fromCode: getDeviceCode(), title: title, body: body, at: Date.now() } }, { merge: true }).catch(function(){});
  }

  // --- Տվյալների կիրառում (երբեք ետ չեն ուղարկվում զույգին) ---
  function persistSetup(patch){
    try{
      var saved = JSON.parse(localStorage.getItem('kspasemSetupData') || '{}');
      for(var k in patch) saved[k] = patch[k];
      localStorage.setItem('kspasemSetupData', JSON.stringify(saved));
    }catch(err){}
  }
  function applyDates(startDate, returnDate){
    if(startDate) startInput.value = startDate;
    if(returnDate) returnInput.value = returnDate;
    updateDisplay(startInput, startPlaceholder, startValue);
    updateDisplay(returnInput, returnPlaceholder, returnValue);
    suppressCelebrationsOnce = true;
    refreshCountdownCard();
    persistSetup({ startDate: startInput.value, returnDate: returnInput.value });
    updatePremiumUI();
  }
  function applyName(v){
    if(!v) return;
    nameInput.value = v;
    var el = document.getElementById('cdNameText'); if(el) el.textContent = v;
    if(tsNameInput) tsNameInput.value = v;
    persistSetup({ name: v });
  }
  function applyBg(dataUrl){
    applyBackgroundPhoto(dataUrl);
    if(photoDB){ try{ photoDB.transaction('photo', 'readwrite').objectStore('photo').put(dataUrl, 'bgPhoto'); }catch(err){} }
  }
  function applySong(dataUrl, name){
    bgMusic.src = dataUrl;
    bgMusic.play().catch(function(){});
    favSongStatus.textContent = name || 'Ընտրված է';
    muteSongToggle.classList.remove('on');
    try{ localStorage.removeItem('kspasemSongMuted'); }catch(err){}
    if(songDB){ try{ songDB.transaction('songs', 'readwrite').objectStore('songs').put({ dataUrl: dataUrl, name: name || 'երգ' }, 'favSong'); }catch(err){} }
  }
  function applySpecialOne(key, entry){
    var all = getSpecialDays();
    if(entry) all[key] = entry; else delete all[key];
    saveSpecialDays(all);
    refreshCalendarMarks();
  }

  // --- Սկզբնական համաժամացում. հայտն ուղարկողի ամբողջ տվյալները դառնում են երկուսինը ---
  function readLocalBg(cb){
    if(!photoDB) return cb(null);
    try{
      var rq = photoDB.transaction('photo', 'readonly').objectStore('photo').get('bgPhoto');
      rq.onerror = function(){ cb(null); };
      rq.onsuccess = function(){
        var v = rq.result;
        if(!v) return cb(null);
        if(typeof v === 'string') return cb(v);
        var fr = new FileReader(); fr.onload = function(){ cb(fr.result); }; fr.onerror = function(){ cb(null); }; fr.readAsDataURL(v);
      };
    }catch(err){ cb(null); }
  }
  function readLocalSong(cb){
    if(!songDB) return cb(null);
    try{
      var rq = songDB.transaction('songs', 'readonly').objectStore('songs').get('favSong');
      rq.onerror = function(){ cb(null); };
      rq.onsuccess = function(){ var r = rq.result; cb(r && r.dataUrl ? r : null); };
    }catch(err){ cb(null); }
  }

  /* ===== Մինչ կապակցման տվյալները. չեղարկելիս երկուսի մոտ էլ վերադառնում են ===== */
  function idbPut(dbh, store, key, val){ try{ dbh.transaction(store, 'readwrite').objectStore(store).put(val, key); }catch(e){} }
  function idbDel(dbh, store, key){ try{ dbh.transaction(store, 'readwrite').objectStore(store).delete(key); }catch(e){} }
  function idbGet(dbh, store, key, cb){
    if(!dbh) return cb(null);
    try{
      var rq = dbh.transaction(store, 'readonly').objectStore(store).get(key);
      rq.onsuccess = function(){ cb(rq.result || null); };
      rq.onerror = function(){ cb(null); };
    }catch(e){ cb(null); }
  }
  function takePreLinkSnapshot(cb){
    var exists = false; try{ exists = !!localStorage.getItem('kspasemPreLink'); }catch(e){}
    if(exists) return cb();
    var fin = false; function done(){ if(fin) return; fin = true; cb(); }
    setTimeout(done, 4000);
    var snap = { name: nameInput.value.trim(), startDate: startInput.value, returnDate: returnInput.value, bg: false, song: false, special: false, songName: '' };
    var sp = JSON.stringify(getSpecialDays() || {});
    if(sp.length > 2){ snap.special = true; if(photoDB) idbPut(photoDB, 'photo', 'preLinkSpecial', sp); }
    readLocalBg(function(bg){
      if(bg){ snap.bg = true; if(photoDB) idbPut(photoDB, 'photo', 'preLinkBg', bg); }
      readLocalSong(function(sg){
        if(sg){ snap.song = true; snap.songName = sg.name || ''; if(songDB) idbPut(songDB, 'songs', 'preLinkSong', sg); }
        // Հիշողությունները պահում ենք կողքին ու զրոյացնում. կապակցվածի մոտ սկսվում է դատարկից
        backupAndClearMemories(snap, function(){
          try{ localStorage.setItem('kspasemPreLink', JSON.stringify(snap)); }catch(e){}
          done();
        });
      });
    });
  }
  function backupAndClearMemories(snap, cb){
    if(!memDB || !photoDB) return cb();
    try{
      var rq = memDB.transaction('entries', 'readonly').objectStore('entries').getAll();
      rq.onerror = function(){ cb(); };
      rq.onsuccess = function(){
        var arr = rq.result || [];
        var counts = '{}'; try{ counts = localStorage.getItem('kspasemMemCounts') || '{}'; }catch(e){}
        var wtx;
        try{ wtx = photoDB.transaction('photo', 'readwrite'); wtx.objectStore('photo').put(arr, 'preLinkMemories'); }
        catch(e){ return cb(); }
        wtx.onerror = function(){ cb(); };
        wtx.onabort = function(){ cb(); };
        wtx.oncomplete = function(){
          snap.mem = true; snap.memCounts = counts;
          try{
            var ctx = memDB.transaction('entries', 'readwrite');
            ctx.objectStore('entries').clear();
            ctx.oncomplete = function(){
              try{ localStorage.setItem('kspasemMemCounts', '{}'); }catch(e){}
              try{ loadMemCounts(); }catch(e){}
              cb();
            };
            ctx.onerror = function(){ cb(); };
          }catch(e){ cb(); }
        };
      };
    }catch(e){ cb(); }
  }
  function restoreMemories(snap){
    if(!snap || !snap.mem || !memDB) return;
    idbGet(photoDB, 'photo', 'preLinkMemories', function(arr){
      arr = arr || [];
      try{
        var tx = memDB.transaction('entries', 'readwrite');
        var st = tx.objectStore('entries');
        st.clear();
        arr.forEach(function(rec){ st.put(rec); });
        tx.oncomplete = function(){
          try{ localStorage.setItem('kspasemMemCounts', snap.memCounts || '{}'); }catch(e){}
          try{ loadMemCounts(); }catch(e){}
          if(photoDB) idbDel(photoDB, 'photo', 'preLinkMemories');
        };
      }catch(e){}
    });
  }
  function restorePreLink(){
    var snap = null; try{ snap = JSON.parse(localStorage.getItem('kspasemPreLink') || 'null'); }catch(e){}
    if(!snap) return;
    try{ localStorage.removeItem('kspasemPreLink'); }catch(e){}
    try{ localStorage.removeItem('kspasemBaseApplied'); }catch(e){}
    applyName(snap.name);
    applyDates(snap.startDate, snap.returnDate);
    restoreMemories(snap);
    idbGet(photoDB, 'photo', 'preLinkSpecial', function(sp){
      var obj = {}; if(snap.special && sp){ try{ obj = JSON.parse(sp) || {}; }catch(e){} }
      saveSpecialDays(obj); refreshCalendarMarks();
      if(photoDB) idbDel(photoDB, 'photo', 'preLinkSpecial');
    });
    idbGet(photoDB, 'photo', 'preLinkBg', function(bg){
      if(snap.bg && bg){ applyBg(bg); }
      else {
        // Սկզբում նկար չի եղել. ջնջում ենք զույգի նկարը և վերադառնում ենք սկզբնականին
        readLocalBg(function(cur){
          if(cur && photoDB){ idbDel(photoDB, 'photo', 'bgPhoto'); setTimeout(function(){ try{ location.reload(); }catch(e){} }, 900); }
        });
      }
      if(photoDB) idbDel(photoDB, 'photo', 'preLinkBg');
    });
    idbGet(songDB, 'songs', 'preLinkSong', function(sg){
      if(snap.song && sg && sg.dataUrl){ applySong(sg.dataUrl, sg.name || snap.songName); }
      else { readLocalSong(function(cur){ if(cur && deleteSongBtn) deleteSongBtn.click(); }); }
      if(songDB) idbDel(songDB, 'songs', 'preLinkSong');
    });
    coupleToast('↩️ Տվյալները վերադարձան մինչ կապակցման վիճակին');
  }

  function pushBase(){
    var ref = coupleRef(); if(!ref || !coupleOk()) return;
    var ts = Date.now(), base = { fromCode: getDeviceCode(), createdAt: new Date(ts).toISOString(),
      name: nameInput.value.trim(), startDate: startInput.value, returnDate: returnInput.value, bg: null, song: null, special: null };
    var jobs = [];
    var sp = JSON.stringify(getSpecialDays() || {});
    if(sp.length > 2){ jobs.push(writeMedia('bsp' + ts, sp).then(function(n){ base.special = { key: 'bsp' + ts, parts: n }; })); }
    jobs.push(new Promise(function(res){
      readLocalBg(function(bg){
        if(!bg) return res();
        writeMedia('bbg' + ts, bg).then(function(n){ base.bg = { key: 'bbg' + ts, parts: n }; }).catch(function(){}).then(res);
      });
    }));
    jobs.push(new Promise(function(res){
      readLocalSong(function(s){
        if(!s || s.dataUrl.length > SONG_MAX) return res();
        writeMedia('bsg' + ts, s.dataUrl).then(function(n){ base.song = { key: 'bsg' + ts, parts: n, name: s.name || 'երգ' }; }).catch(function(){}).then(res);
      });
    }));
    Promise.all(jobs.map(function(p){ return p.catch(syncErr); })).then(function(){
      return ref.set({ startDate: base.startDate, returnDate: base.returnDate, updatedAt: base.createdAt, updatedBy: getDeviceCode(), base: base }, { merge: true })
        .then(function(){ coupleToast('✅ Տվյալները ուղարկվեցին զույգիդ'); });
    }).catch(syncErr);
  }
  function applyBase(base){
    var seen = null;
    try{ seen = localStorage.getItem('kspasemBaseApplied'); }catch(err){}
    if(seen === base.createdAt) return;
    try{ localStorage.setItem('kspasemBaseApplied', base.createdAt); }catch(err){}
    applyName(base.name);
    applyDates(base.startDate, base.returnDate);
    var jobs = [];
    if(base.special) jobs.push(readMedia(base.special.key, base.special.parts).then(function(s){
      var obj = JSON.parse(s); saveSpecialDays(obj); refreshCalendarMarks();
    }));
    if(base.bg) jobs.push(readMedia(base.bg.key, base.bg.parts).then(applyBg));
    if(base.song) jobs.push(readMedia(base.song.key, base.song.parts).then(function(s){ applySong(s, base.song.name); }));
    Promise.all(jobs.map(function(p){ return p.catch(function(){}); })).then(function(){
      addNotification('premium', 'Զույգիդ տվյալները (նկար, երգ, օրեր, հատուկ օրեր) համաժամացվեցին քո հեռախոսի հետ։', '💞 Համաժամացում');
      coupleToast('💞 Տվյալները համաժամացվեցին');
    });
  }

  // --- Առաջարկներ. փոփոխությունը ուղարկվում է զույգին՝ ընդունելու կամ մերժելու համար ---
  function sendProposal(pid, doc, title, body){
    var ref = coupleRef(); if(!ref || !coupleOk() || !getPartnerCode()) return Promise.resolve();
    doc.fromCode = getDeviceCode(); doc.createdAt = new Date().toISOString(); doc.status = 'pending';
    return ref.collection('proposals').doc(pid).set(doc).then(function(){ pushEvent(title, body); }).catch(syncErr);
  }
  function proposeBg(dataUrl){
    var prev = null; try{ prev = localStorage.getItem('kspasemLastBgProp'); }catch(e){}
    var pid = 'bg_' + Date.now();
    try{ localStorage.setItem('kspasemLastBgProp', pid); }catch(e){}
    var ref = coupleRef(); if(ref && prev) ref.collection('proposals').doc(prev).delete().catch(function(){});
    sendProposal(pid, { kind: 'bg', dataUrl: dataUrl }, '🖼 Զույգդ փոխել է գլխավոր նկարը', 'Ուզու՞մ ես դու էլ փոխել։ Բացիր ծանուցումները։');
  }
  function proposeSong(dataUrl, name){
    var ref = coupleRef(); if(!ref || !coupleOk()) return;
    var prev = null; try{ prev = JSON.parse(localStorage.getItem('kspasemLastSongProp') || 'null'); }catch(e){}
    if(prev){ ref.collection('proposals').doc(prev.pid).delete().catch(function(){}); deleteMedia(prev.pid, prev.parts); }
    var pid = 'song_' + Date.now();
    var title = '🎵 Զույգդ երգ է դրել', body = '«' + name + '»։ Ուզու՞մ ես դու էլ դնել։';
    if(dataUrl.length > SONG_MAX){
      try{ localStorage.removeItem('kspasemLastSongProp'); }catch(e){}
      return sendProposal(pid, { kind: 'song', name: name, parts: 0 }, title, '«' + name + '»։ Ֆայլը չափազանց մեծ է փոխանցելու համար։');
    }
    writeMedia(pid, dataUrl).then(function(n){
      try{ localStorage.setItem('kspasemLastSongProp', JSON.stringify({ pid: pid, parts: n })); }catch(e){}
      return sendProposal(pid, { kind: 'song', name: name, parts: n }, title, body);
    }).catch(syncErr);
  }
  function proposeName(v){
    sendProposal('name', { kind: 'name', value: v }, '✏️ Զույգդ փոխել է զինվորի անունը', '«' + v + '»։ Ուզու՞մ ես դու էլ փոխել։');
  }
  function proposeSpecial(key, entry){
    var t = entry ? '📅 Զույգդ հատուկ օր է ավելացրել' : '📅 Զույգդ հատուկ օր է ջնջել';
    sendProposal('sp_' + key, { kind: 'special', key: key, entry: entry || null }, t, formatDateHy(key) + (entry && entry.name ? ' · ' + entry.name : '') + '։ Ուզու՞մ ես դու էլ կիրառել։');
  }

  function makeThumb(dataUrl, cb){
    var b = dataUrlToBlob(dataUrl);
    if(!b) return cb('');
    kspResizeImage(b, 140, 0.6, function(t){ cb(t || ''); });
  }
  function proposalSeen(){ try{ return JSON.parse(localStorage.getItem('kspasemPropSeen') || '{}'); }catch(e){ return {}; } }
  function handleProposal(pid, p){
    var seen = proposalSeen();
    if(seen[pid] === p.createdAt) return;
    seen[pid] = p.createdAt;
    try{ localStorage.setItem('kspasemPropSeen', JSON.stringify(seen)); }catch(e){}
    var title, text, thumbSrc = '';
    if(p.kind === 'bg'){ title = '🖼 Զույգդ փոխել է գլխավոր նկարը'; text = 'Ուզու՞մ ես դու էլ փոխել։'; thumbSrc = p.dataUrl; }
    else if(p.kind === 'song'){ title = '🎵 Զույգդ երգ է դրել'; text = '«' + (p.name || 'երգ') + '»' + (p.parts ? '։ Ուզու՞մ ես դու էլ դնել։' : '։ Ֆայլը չափազանց մեծ է փոխանցելու համար։'); }
    else if(p.kind === 'name'){ title = '✏️ Զույգդ փոխել է զինվորի անունը'; text = '«' + p.value + '»։ Ուզու՞մ ես դու էլ փոխել։'; }
    else if(p.kind === 'special'){
      title = p.entry ? '📅 Զույգդ հատուկ օր է ավելացրել' : '📅 Զույգդ հատուկ օր է ջնջել';
      text = formatDateHy(p.key) + (p.entry && p.entry.name ? ' · ' + p.entry.name : '') + '։ Ուզու՞մ ես դու էլ կիրառել։';
      thumbSrc = p.entry && p.entry.photo || '';
    } else return;
    function add(thumb){
      addNotification('proposal', text, title, p.createdAt, { pid: pid, kind: p.kind, thumb: thumb || '', status: (p.kind === 'song' && !p.parts) ? 'info' : 'pending' });
      coupleToast(title);
      refreshOpenNotifList();
      maybeOpenNotifs();
    }
    if(thumbSrc) makeThumb(thumbSrc, add); else add('');
  }

  function setNotifStatus(pid, date, status){
    var arr = getNotifications();
    arr.forEach(function(n){ if(n.pid === pid && n.date === date) n.status = status; });
    saveNotifications(arr);
  }
  function applyProposalDoc(n, done){
    var ref = coupleRef(); if(!ref) return done(false);
    ref.collection('proposals').doc(n.pid).get().then(function(doc){
      if(!doc.exists){ coupleToast('Առաջարկը այլևս հասանելի չէ'); return done(false); }
      var p = doc.data();
      if(p.kind === 'bg') applyBg(p.dataUrl);
      else if(p.kind === 'name') applyName(p.value);
      else if(p.kind === 'special') applySpecialOne(p.key, p.entry);
      else if(p.kind === 'song'){
        return readMedia(n.pid, p.parts).then(function(s){ applySong(s, p.name); done(true); });
      }
      done(true);
    }).catch(function(){ coupleToast('Չհաջողվեց, փորձիր նորից'); done(false); });
  }

  var previewAudio = null;
  var PLAY_SVG = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5.2v13.6c0 .8.9 1.3 1.6.8l10.4-6.8c.6-.4.6-1.3 0-1.7L9.6 4.4C8.9 3.9 8 4.4 8 5.2z"/></svg>';
  var PAUSE_SVG = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6.2" y="5" width="4.1" height="14" rx="1.4"/><rect x="13.7" y="5" width="4.1" height="14" rx="1.4"/></svg>';
  function setPlayState(btn, st){
    if(!btn) return;
    btn.classList.toggle('playing', st === 'pause');
    btn.classList.toggle('loading', st === 'loading');
    btn.innerHTML = st === 'pause' ? PAUSE_SVG : (st === 'loading' ? '<span class="np-spin"></span>' : PLAY_SVG);
  }
  // Կանգնեցնում է նախադիտվող երգը և վերսկսում հիմնական երգը, եթե այն նվագում էր
  function stopPreview(){
    if(!previewAudio) return;
    var a = previewAudio; previewAudio = null;
    try{ a.pause(); }catch(e){}
    setPlayState(a.__btn, 'play');
    if(a.__resume){ try{ bgMusic.play().catch(function(){}); }catch(e){} }
  }
  function openImageViewer(src){
    var v = document.createElement('div');
    v.style.cssText = 'position:fixed; inset:0; z-index:400; background:rgba(0,0,0,0.92); display:flex; align-items:center; justify-content:center;';
    v.innerHTML = '<img style="max-width:100%; max-height:100%; object-fit:contain; border-radius:6px;">' +
      '<button type="button" class="mem-lightbox-close ts-icon-btn" aria-label="Փակել"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button>';
    v.firstChild.src = src;
    v.addEventListener('click', function(){ v.remove(); });
    document.body.appendChild(v);
  }
  function previewProposal(n, btn){
    var ref = coupleRef(); if(!ref) return;
    if(n.kind === 'song'){
      if(previewAudio && previewAudio.__btn === btn && !previewAudio.paused){ stopPreview(); return; }
      stopPreview();
      setPlayState(btn, 'loading');
      ref.collection('proposals').doc(n.pid).get().then(function(doc){
        if(!doc.exists || !doc.data().parts){ setPlayState(btn, 'play'); return coupleToast('Երգը հասանելի չէ'); }
        return readMedia(n.pid, doc.data().parts).then(function(s){
          stopPreview();
          var wasBg = !bgMusic.paused;
          if(wasBg) bgMusic.pause();
          previewAudio = new Audio(s); previewAudio.__btn = btn; previewAudio.__resume = wasBg;
          previewAudio.onended = function(){ stopPreview(); };
          previewAudio.play().then(function(){ setPlayState(btn, 'pause'); }).catch(function(){ stopPreview(); });
        });
      }).catch(function(){ setPlayState(btn, 'play'); showMilestoneToast('Չհաջողվեց բացել'); });
      return;
    }
    ref.collection('proposals').doc(n.pid).get().then(function(doc){
      var p = doc.exists ? doc.data() : null;
      var src = p ? (p.dataUrl || (p.entry && p.entry.photo)) : '';
      openImageViewer(src || n.thumb);
    }).catch(function(){ if(n.thumb) openImageViewer(n.thumb); });
  }

  var suppressDatesEvent = false;
  function pushCoupleDates(){
    var coupleId = getCoupleId();
    if(!db || !coupleId || !coupleOk()) return;
    var payload = { startDate: startInput.value, returnDate: returnInput.value, updatedAt: new Date().toISOString(), updatedBy: getDeviceCode() };
    db.collection('couples').doc(coupleId).set(payload, { merge: true }).then(function(){
      if(!suppressDatesEvent) pushEvent('📆 Զույգդ փոխել է ամսաթվերը', 'Նոր ամսաթվերը արդեն կիրառված են քո ապպում։');
    }).catch(function(){});
  }

  // Տեքստային հիշողություն (նամակ/գրառում) կամ նկար ավելացնելիս՝ push անել
  // couple-ի subcollection-ը։ photoData-ն (եթե կա) սեղմված base64 նկար է։
  function pushCoupleNote(type, caption, text, photoData){
    var coupleId = getCoupleId();
    if(!db || !coupleId || !coupleOk()) return;
    var payload = {
      memType: type,
      caption: caption || '',
      text: text || '',
      fromCode: getDeviceCode(),
      date: new Date().toISOString()
    };
    if(photoData) payload.photoData = photoData;
    db.collection('couples').doc(coupleId).collection('notes').add(payload).catch(function(){});
  }

  // Նկարը սեղմում ենք canvas-ով, որ base64-ը տեղավորվի Firestore-ի փաստաթղթի
  // սահմանաչափի (1ՄԲ) մեջ։ callback(dataUrl) կանչվում է, dataUrl=null եթե
  // չհաջողվեց բավարար չափով սեղմել։
  function compressImageFile(file, callback){
    var q = 0.72, tries = 0;
    kspResizeImage(file, 1280, q, function(dataUrl){
      if(!dataUrl){ callback(null); return; }
      // Firestore-ի սահմանաչափի համար՝ եթե մեծ է, նորից սեղմում ենք ավելի փոքր
      if(dataUrl.length <= 700000){ callback(dataUrl); return; }
      kspResizeImage(file, 960, 0.55, function(d2){
        if(d2 && d2.length <= 700000){ callback(d2); return; }
        kspResizeImage(file, 720, 0.45, function(d3){ callback(d3 && d3.length <= 700000 ? d3 : null); });
      });
    });
  }

  function dataUrlToBlob(dataUrl){
    try{
      var parts = dataUrl.split(',');
      var mimeMatch = parts[0].match(/:(.*?);/);
      var mime = mimeMatch ? mimeMatch[1] : 'image/jpeg';
      var bin = atob(parts[1]);
      var arr = new Uint8Array(bin.length);
      for(var i=0;i<bin.length;i++) arr[i] = bin.charCodeAt(i);
      return new Blob([arr], { type: mime });
    }catch(err){ return null; }
  }

  /* --- Հայտի ուղարկում/հաստատում/մերժում --- */

  function finalizeLink(partnerCode, isSender){
    setPartnerCode(partnerCode);
    setPendingTarget('');
    if(coupleIncomingUnsub){ coupleIncomingUnsub(); coupleIncomingUnsub = null; }
    if(couplePendingUnsub){ couplePendingUnsub(); couplePendingUnsub = null; }
    var coupleId = getCoupleId();
    if(!(db && coupleId)) return;
    // 1) պահում ենք կապակցումից առաջվա տվյալները, 2) պարզում ենք՝ զույգերից մեկը Պրեմիում է
    takePreLinkSnapshot(function(){
      function proceed(pp){
        try{ localStorage.setItem('kspasemCouplePremium', (isPremium() || pp) ? '1' : '0'); }catch(e){}
        linkContinue();
      }
      if(isPremium()) return proceed(false);
      db.collection('users').doc(partnerCode).get().then(function(d){
        proceed(!!(d.exists && d.data().premium === true));
      }).catch(function(){ proceed(true); });
    });
    function linkContinue(){
      db.collection('couples').doc(coupleId).get().then(function(doc){
        var stale = !!(doc.exists && doc.data().disconnectedAt);
        var existingConnectedAt = doc.exists && !stale ? doc.data().connectedAt : null;
        if(stale){
          db.collection('couples').doc(coupleId).set({ disconnectedAt: null, disconnectedBy: null }, { merge:true }).catch(function(){});
        }
        // Հայտն ուղարկողի ամբողջ տվյալները դառնում են երկուսինը. ուղարկողը հրապարակում է,
        // ընդունողը ստանում ու կիրառում է startCoupleListener-ով (applyBase)
        if(isSender) pushBase();
        var connectedAt = existingConnectedAt || new Date().toISOString();
        try{ localStorage.setItem('kspasemCoupleConnectedAt', connectedAt); }catch(err){}
        if(!existingConnectedAt){
          db.collection('couples').doc(coupleId).set({ connectedAt: connectedAt }, { merge:true }).catch(function(){});
        }
        startCoupleListener();
        updatePremiumUI();
        updateCoupleSyncUI();
        coupleToast('💞 Կապակցված ես');
      });
    }
  }

  // Սպասում ենք, որ B-ն հաստատի/մերժի մեր հայտը (A-ի կողմից)
  function watchPendingRequest(targetCode){
    if(couplePendingUnsub){ couplePendingUnsub(); couplePendingUnsub = null; }
    if(!db) return;
    couplePendingUnsub = db.collection('linkRequests').doc(targetCode).onSnapshot(function(doc){
      if(!doc.exists) return;
      var data = doc.data();
      if(data.fromCode !== getDeviceCode()) return;
      if(data.status === 'accepted'){
        finalizeLink(targetCode, true);
      } else if(data.status === 'declined'){
        setPendingTarget('');
        if(couplePendingUnsub){ couplePendingUnsub(); couplePendingUnsub = null; }
        updateCoupleSyncUI();
        coupleToast('Հայտը մերժվեց');
      }
    });
  }

  // Սպասում ենք մեզ եկող հայտերին (B-ի կողմից)
  function watchIncomingRequests(){
    if(coupleIncomingUnsub){ coupleIncomingUnsub(); coupleIncomingUnsub = null; }
    if(!db || getPartnerCode()) return;
    coupleIncomingUnsub = db.collection('linkRequests').doc(getDeviceCode()).onSnapshot(function(doc){
      if(!doc.exists || doc.data().status !== 'pending'){
        coupleRequest = null;
        if(coupleIncomingBox) coupleIncomingBox.style.display = 'none';
        updateCoupleSyncUI();
        var d = doc.exists ? doc.data() : null;
        if(d && d.status === 'cancelled'){
          var told = null;
          try{ told = localStorage.getItem('kspasemLastLinkCancelSeen'); }catch(err){}
          if(d.cancelledAt !== told){
            try{ localStorage.setItem('kspasemLastLinkCancelSeen', d.cancelledAt); }catch(err){}
            addNotification('premium', d.fromCode + ' կոդով օգտատերը չեղարկել է կապակցման հայտը։', 'Հայտը չեղարկվեց', d.cancelledAt);
            coupleToast('Կապակցման հայտը չեղարկվեց');
          }
        }
        refreshOpenNotifList();
        return;
      }
      var data = doc.data();
      coupleRequest = data;
      if(coupleIncomingFrom) coupleIncomingFrom.textContent = data.fromCode;
      if(coupleIncomingBox) coupleIncomingBox.style.display = 'flex';
      if(coupleLinkForm) coupleLinkForm.style.display = 'none';
      // Ծանուցում ամեն նոր հայտի համար՝ մեկ անգամ
      var seen = null;
      try{ seen = localStorage.getItem('kspasemLastLinkRequestSeen'); }catch(err){}
      if(data.date !== seen){
        try{ localStorage.setItem('kspasemLastLinkRequestSeen', data.date); }catch(err){}
        addNotification('linkRequest', data.fromCode + ' կոդով օգտատերը ուզում է կապակցվել քեզ հետ։', '💌 Կապակցման նամակ', data.date);
        coupleToast('💌 Կապակցվելու նոր հայտ ունես');
      }
      refreshOpenNotifList();
      maybeOpenNotifs();
    }, function(err){
      console.error('link request listener error', err);
      coupleIncomingUnsub = null;
    });
  }

  if(coupleLinkBtn){
    coupleLinkBtn.addEventListener('click', function(){
      var code = (couplePartnerCodeInput.value || '').trim().toUpperCase();
      if(!code){ return; }
      if(code === getDeviceCode()){
        coupleToast('Չես կարող կապակցվել քո սեփական կոդով');
        return;
      }
      if(!db){ coupleToast('Կապ չկա սերվերի հետ'); return; }
      function send(){
        db.collection('linkRequests').doc(code).set({
          fromCode: getDeviceCode(),
          fromPremium: isPremium(),
          status: 'pending',
          date: new Date().toISOString()
        }).then(function(){
          setPendingTarget(code);
          updateCoupleSyncUI();
          watchPendingRequest(code);
          coupleToast('Հայտն ուղարկվեց');
        }).catch(function(){
          coupleToast('Չհաջողվեց ուղարկել, փորձիր նորից');
        });
      }
      // Բավական է, որ զույգերից մեկը Պրեմիում լինի
      if(isPremium()){ send(); return; }
      db.collection('users').doc(code).get().then(function(doc){
        var d = doc.exists ? doc.data() : null;
        if(d && d.premium === true) send();
        else coupleToast('🔒 Կապակցվելու համար զույգերից գոնե մեկը պետք է ունենա Պրեմիում');
      }).catch(function(){ coupleToast('Չհաջողվեց ստուգել, փորձիր նորից'); });
    });
  }

  if(couplePendingCancelBtn){
    couplePendingCancelBtn.addEventListener('click', function(){
      var target = getPendingTarget();
      if(db && target){
        var ref = db.collection('linkRequests').doc(target);
        ref.get().then(function(doc){
          var d = doc.exists ? doc.data() : null;
          if(!d || d.fromCode !== getDeviceCode() || d.status !== 'pending') return;
          return ref.set({ status: 'cancelled', cancelledAt: new Date().toISOString() }, { merge: true });
        }).catch(function(){});
      }
      setPendingTarget('');
      if(couplePendingUnsub){ couplePendingUnsub(); couplePendingUnsub = null; }
      updateCoupleSyncUI();
    });
  }

  if(coupleAcceptBtn){
    coupleAcceptBtn.addEventListener('click', function(){
      var fromCode = coupleIncomingFrom ? coupleIncomingFrom.textContent : '';
      if(!fromCode || !db) return;
      db.collection('linkRequests').doc(getDeviceCode()).set({ status: 'accepted' }, { merge: true }).then(function(){
        if(coupleIncomingBox) coupleIncomingBox.style.display = 'none';
        finalizeLink(fromCode, false);
      });
    });
  }

  if(coupleDeclineBtn){
    coupleDeclineBtn.addEventListener('click', function(){
      if(!db) return;
      db.collection('linkRequests').doc(getDeviceCode()).set({ status: 'declined' }, { merge: true }).then(function(){
        if(coupleIncomingBox) coupleIncomingBox.style.display = 'none';
        if(coupleLinkForm) coupleLinkForm.style.display = 'block';
      });
    });
  }

  if(coupleUnlinkBtn){
    coupleUnlinkBtn.addEventListener('click', function(){
      var modal = document.getElementById('coupleUnlinkModal');
      if(modal) modal.classList.add('active');
    });
  }

  var coupleResyncBtn = document.getElementById('coupleResyncBtn');
  if(coupleResyncBtn){
    coupleResyncBtn.addEventListener('click', function(){
      if(!getPartnerCode() || !coupleOk()) return;
      if(!window.confirm('Քո տվյալները (գլխավոր նկար, երգ, օրեր, հատուկ օրեր, անուն) կուղարկվեն զույգիդ և կփոխարինեն նրա տվյալները։ Շարունակե՞լ։')) return;
      pushBase();
      coupleToast('💞 Տվյալները ուղարկվում են զույգիդ…');
    });
  }

  var coupleUnlinkNoBtn = document.getElementById('coupleUnlinkNoBtn');
  var coupleUnlinkYesBtn = document.getElementById('coupleUnlinkYesBtn');
  if(coupleUnlinkNoBtn){
    coupleUnlinkNoBtn.addEventListener('click', function(){
      var modal = document.getElementById('coupleUnlinkModal');
      if(modal) modal.classList.remove('active');
    });
  }
  if(coupleUnlinkYesBtn){
    coupleUnlinkYesBtn.addEventListener('click', function(){
      var modal = document.getElementById('coupleUnlinkModal');
      if(modal) modal.classList.remove('active');
      var coupleId = getCoupleId();
      var cutoff = null;
      try{ cutoff = localStorage.getItem('kspasemCoupleConnectedAt'); }catch(err){}
      if(db && coupleId){
        db.collection('couples').doc(coupleId).set({
          disconnectedAt: new Date().toISOString(),
          disconnectedBy: getDeviceCode()
        }, { merge:true }).catch(function(){});
      }
      if(cutoff) wipeMemoriesSince(cutoff);
      setPartnerCode('');
      try{ localStorage.removeItem('kspasemCoupleConnectedAt'); }catch(err){}
      restorePreLink();
      if(coupleUnsub){ coupleUnsub(); coupleUnsub = null; }
      updatePremiumUI();
      updateCoupleSyncUI();
      watchIncomingRequests();
      coupleToast('Couple Sync-ը անջատված է');
    });
  }

  // Հետաձգում ենք մինչև isPremium()-ը հասանելի դառնա (checkPremiumStatus-ից հետո)
  var startedWithoutDb = !db;
  setTimeout(function(){
    coupleReady = true;
    updateCoupleSyncUI();
    ensureCoupleListeners();
    // Դանդաղ ինտերնետ. Firebase-ը կարող է բեռնվել ապպից հետո
    if(startedWithoutDb && window.__kspDbReady){
      window.__kspDbReady.then(function(d){
        if(!d) return;
        watchPremiumStatus();
        ensureCoupleListeners();
      });
    }
  }, 800);

  var memoriesScreen = document.getElementById('memoriesScreen');
  var dockMemories = document.getElementById('dockMemories');
  var memAddBtn = document.getElementById('memAddBtn');
  var memModal = document.getElementById('memModal');
  var memTypeGrid = document.getElementById('memTypeGrid');
  var memConfirmBtn = document.getElementById('memConfirmBtn');
  var memCancelBtn = document.getElementById('memCancelBtn');
  var memFileField = document.getElementById('memFileField');
  var memFileInput = document.getElementById('memFileInput');
  var memFilePickBtn = document.getElementById('memFilePickBtn');
  var memFileName = document.getElementById('memFileName');
  var memTextField = document.getElementById('memTextField');
  var memCaptionField = document.getElementById('memCaptionField');
  var MEM_MAX_FILES = 5;
  var memSelectedType = null;
  var memSelectedFiles = [];

  var memCountIds = { photo:'memCountPhoto', voice:'memCountVoice', letter:'memCountLetter', video:'memCountVideo', note:'memCountNote' };
  var memFileTypes = { photo:'image/*', voice:'audio/*', video:'video/*' };
  var memIsTextType = { letter:true, note:true };

  var memDB = null;
  try{
    var memDBRequest = indexedDB.open('kspasemMemoriesDB', 1);
    memDBRequest.onupgradeneeded = function(e){
      e.target.result.createObjectStore('entries', { keyPath:'id', autoIncrement:true });
    };
    memDBRequest.onsuccess = function(e){ memDB = e.target.result; };
    memDBRequest.onerror = function(){};
  }catch(err){}

  function loadMemCounts(){
    var counts = {};
    try{ counts = JSON.parse(localStorage.getItem('kspasemMemCounts') || '{}'); }catch(err){}
    Object.keys(memCountIds).forEach(function(type){
      document.getElementById(memCountIds[type]).textContent = counts[type] || 0;
    });
  }
  loadMemCounts();

  function isCapsuleUnlocked(){
    if(!returnInput.value) return false;
    var rd = parseLocalDate(returnInput.value); rd.setHours(0,0,0,0);
    var today = new Date(); today.setHours(0,0,0,0);
    return today >= rd;
  }

  function updateCapsuleLockUI(){
    var caption = document.querySelector('.mem-caption');
    if(!caption) return;
    var mdv = document.getElementById('memDateValue');
    if(mdv) mdv.textContent = returnInput.value ? formatDateHy(returnInput.value) : '—';
    var lockIconOpen = '<svg viewBox="0 0 24 24" fill="none" stroke="#8bb96e" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="width:15px;height:15px;vertical-align:-2px;"><rect x="4.5" y="10.5" width="15" height="10" rx="2.5"/><path d="M8 10.5V7a4 4 0 0 1 7-2.6"/></svg>';
    var lockIconClosed = '<svg viewBox="0 0 24 24" fill="none" stroke="#e8b84b" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="width:15px;height:15px;vertical-align:-2px;"><rect x="4.5" y="10.5" width="15" height="10" rx="2.5"/><path d="M8 10.5V7a4 4 0 0 1 8 0v3.5"/></svg>';
    if(typeof memAddBtn !== 'undefined' && memAddBtn) memAddBtn.style.display = isCapsuleUnlocked() ? 'none' : '';
    if(isCapsuleUnlocked()){
      caption.innerHTML = lockIconOpen + ' Կապսուլան բաց է<br>կարող ես տեսնել քո հիշողությունները';
    } else if(returnInput.value){
      var rd = parseLocalDate(returnInput.value); rd.setHours(0,0,0,0);
      var today = new Date(); today.setHours(0,0,0,0);
      var daysLeft = Math.round((rd - today) / 86400000);
      caption.innerHTML = lockIconClosed + ' Կապսուլան փակ է<br>կբացվի ' + formatDateHy(returnInput.value) + ' (' + daysLeft + ' օր հետո)';
    } else {
      caption.innerHTML = 'Քո հիշողությունները<br>պահվում են ապահով';
    }
  }

  var memEntryFromSettings = false;

  function openMemoriesScreen(fromSettings){
    memEntryFromSettings = !!fromSettings;
    settingsScreen.classList.remove('active');
    timeSettingsScreen.classList.remove('active');
    calendarScreen.classList.remove('active');
    document.getElementById('goalsScreen').classList.remove('active');
    document.getElementById('aboutScreen').classList.remove('active');
    document.getElementById('myProgressScreen').classList.remove('active');
    memoriesScreen.classList.add('active');
    countdownEl.classList.add('behind-settings');
    if(!fromSettings) setActiveDock(dockMemories);
    updateCapsuleLockUI();
    updateMemLimitNote();
    document.getElementById('mainDock').classList.add('visible');
    document.querySelectorAll('.mem-row').forEach(function(row, idx){
      row.classList.remove('anim-in');
      void row.offsetWidth;
      row.style.animationDelay = (idx * 0.05) + 's';
      row.classList.add('anim-in');
    });
  }

  dockMemories.addEventListener('click', function(){
    openMemoriesScreen(false);
  });

  memAddBtn.addEventListener('click', function(){
    if(isCapsuleUnlocked()) return;
    memTypeGrid.style.display = '';
    var _t = memModal.querySelector('.mem-modal-title'); if(_t) _t.textContent = 'Ի՞նչ ես ուզում ավելացնել';
    memSelectedType = null;
    memSelectedFiles = [];
    var btns = memTypeGrid.querySelectorAll('.mem-type-btn');
    for(var i=0; i<btns.length; i++){ btns[i].classList.remove('selected'); }
    memFileField.style.display = 'none';
    memTextField.style.display = 'none';
    memCaptionField.style.display = 'none';
    memTextField.value = '';
    memCaptionField.value = '';
    memFileName.textContent = '';
    memModal.classList.add('active');
  });

  memTypeGrid.addEventListener('click', function(e){
    var btn = e.target.closest('.mem-type-btn');
    if(!btn) return;
    var all = memTypeGrid.querySelectorAll('.mem-type-btn');
    for(var i=0; i<all.length; i++){ all[i].classList.remove('selected'); }
    btn.classList.add('selected');
    memSelectedType = btn.getAttribute('data-type');
    memSelectedFiles = [];
    memFileName.textContent = '';

    if(memIsTextType[memSelectedType]){
      memFileField.style.display = 'none';
      memTextField.style.display = 'block';
    } else {
      memTextField.style.display = 'none';
      memFileField.style.display = 'block';
      memFileInput.accept = memFileTypes[memSelectedType] || '*/*';
    }
    memCaptionField.style.display = 'block';
  });

  memFilePickBtn.addEventListener('click', function(){
    kspOpenPicker('photos', memFileInput);
  });

  memFileInput.addEventListener('change', function(){
    var files = memFileInput.files ? Array.prototype.slice.call(memFileInput.files) : [];
    if(!files.length) return;
    if(files.length > MEM_MAX_FILES){
      showMilestoneToast('Մեկ անգամից կարելի է ընտրել առավելագույնը ' + MEM_MAX_FILES + ' ֆայլ');
      files = files.slice(0, MEM_MAX_FILES);
    }
    memSelectedFiles = files;
    memFileName.textContent = files.length === 1 ? files[0].name : (files.length + ' ֆայլ ընտրված');
  });

  memConfirmBtn.addEventListener('click', function(){
    if(!memSelectedType) return;
    var isText = memIsTextType[memSelectedType];
    if(isText && !memTextField.value.trim()) return;
    if(!isText && memSelectedFiles.length === 0) return;

    var filesToAdd = isText ? [null] : memSelectedFiles;
    var addCount = filesToAdd.length;

    if(!isPremium() && (getMemToday().n + addCount) > FREE_MEM_DAILY){
      memModal.classList.remove('active');
      var leftNow = Math.max(0, FREE_MEM_DAILY - getMemToday().n);
      showMilestoneToast('🔒 Օրական սահմանը ' + FREE_MEM_DAILY + ' է (մնացել է ' + leftNow + ') — բացիր Պրեմիում');
      return;
    }

    var caption = memCaptionField.value.trim();
    var counts = {};
    try{ counts = JSON.parse(localStorage.getItem('kspasemMemCounts') || '{}'); }catch(err){}

    // photo/voice ֆայլերը վերածում ենք base64 dataURL-ի (հուսալի է Android
    // APK/WebView-ում), video-ն մնում է Blob (կարող է շատ մեծ լինել)
    function storeMemFile(file, done){
      if(!file){ done(file); return; }
      if(memSelectedType === 'photo'){
        // Նկարը փոքրացնում ենք՝ հիշողությունը չվերջանա ու ծրագիրը չփակվի
        kspResizeImage(file, 1600, 0.85, function(dataUrl){
          if(dataUrl){ done(dataUrl); }
          else { kspToastMsg('Նկարը չհաջողվեց բացել'); done(null); }
        });
        return;
      }
      if(memSelectedType === 'voice'){
        var reader = new FileReader();
        reader.onload = function(){ done(reader.result); };
        reader.onerror = function(){ done(file); };
        reader.readAsDataURL(file);
        return;
      }
      done(file);
    }

    filesToAdd.forEach(function(file){
      storeMemFile(file, function(storedBlobOrDataUrl){
        if(!isText && storedBlobOrDataUrl == null) return;
        var record = {
          type: memSelectedType,
          caption: caption,
          text: isText ? memTextField.value.trim() : null,
          blob: isText ? null : storedBlobOrDataUrl,
          date: new Date().toISOString()
        };

        if(memDB){
          try{
            var tx = memDB.transaction('entries', 'readwrite');
            tx.objectStore('entries').add(record);
            tx.onerror = function(){ kspToastMsg('Չհաջողվեց պահպանել'); };
          }catch(err){ kspToastMsg('Չհաջողվեց պահպանել'); }
        }

        // Couple Sync. — տեքստային գրառումները ուղարկվում են անմիջապես։ Նկարները
        // սեղմվում են (base64) և ուղարկվում են Firestore-ի փաստաթղթի սահմանաչափի
        // տակ։ Ձայն/վիդեո ֆայլերը դեռ չեն սինքրոնացվում, քանի որ շատ մեծ են
        // Firestore-ի համար (անհրաժեշտ կլինի Firebase Storage)։
        if(getPartnerCode() && coupleOk()){
          if(isText){
            pushCoupleNote(memSelectedType, record.caption, record.text);
          } else if(memSelectedType === 'photo' && file){
            compressImageFile(file, function(dataUrl){
              if(dataUrl){
                pushCoupleNote('photo', record.caption, null, dataUrl);
              } else {
                showMilestoneToast('Նկարը շատ մեծ է, զույգիդ չուղարկվեց');
              }
            });
          } else if(memSelectedType === 'voice' && typeof storedBlobOrDataUrl === 'string'){
            if(storedBlobOrDataUrl.length <= 700000){
              pushCoupleNote('voice', record.caption, null, storedBlobOrDataUrl);
            } else {
              showMilestoneToast('Ձայնագրությունը շատ մեծ է, զույգիդ չուղարկվեց');
            }
          } else if(memSelectedType === 'video'){
            showMilestoneToast('Տեսանյութերը դեռ չեն ուղարկվում զույգիդ (շատ մեծ են)');
          }
        }

        bumpMemToday();
        counts[memSelectedType] = (counts[memSelectedType] || 0) + 1;
        try{ localStorage.setItem('kspasemMemCounts', JSON.stringify(counts)); }catch(err){}
        document.getElementById(memCountIds[memSelectedType]).textContent = counts[memSelectedType];
      });
    });

    memModal.classList.remove('active');
  });

  memCancelBtn.addEventListener('click', function(){
    memModal.classList.remove('active');
  });

  /* Հիշողության պատուհան՝ ինչպես «Տվյալների փոփոխություն»-ը. հետնաշերտին սեղմելով կամ ներքև քաշելով փակվում է */
  function wireMemSheet(memModal){
    var card = memModal.querySelector('.mem-modal-card');
    var startY = 0, dy = 0, dragging = false, startT = 0;
    memModal.addEventListener('click', function(e){
      if(e.target === memModal) memModal.classList.remove('active');
    });
    memModal.addEventListener('pointerdown', function(e){
      if(!e.target.closest || !e.target.closest('.mem-modal-grab')) return;
      dragging = true; startY = e.clientY; dy = 0; startT = Date.now();
      card.style.setProperty('transition', 'none', 'important');
      try{ memModal.setPointerCapture(e.pointerId); }catch(err){}
    });
    memModal.addEventListener('pointermove', function(e){
      if(!dragging) return;
      dy = Math.max(0, e.clientY - startY);
      card.style.setProperty('transform', 'translate3d(0,' + dy + 'px,0)', 'important');
    });
    function up(){
      if(!dragging) return;
      dragging = false;
      card.style.removeProperty('transition');
      card.style.removeProperty('transform');
      var v = dy / Math.max(1, Date.now() - startT);
      if(dy > 90 || v > 0.5) memModal.classList.remove('active');
      dy = 0;
    }
    memModal.addEventListener('pointerup', up);
    memModal.addEventListener('pointercancel', up);
  }
  var memViewModal = document.getElementById('memViewModal');
  var memViewTitle = document.getElementById('memViewTitle');
  var memViewSub = document.getElementById('memViewSub');
  var memViewBody = document.getElementById('memViewBody');
  wireMemSheet(memModal);
  wireMemSheet(memViewModal);
  document.getElementById('memViewCloseBtn').addEventListener('click', function(){
    memViewModal.classList.remove('active');
  });

  /* Նկարի վրա սեղմելիս՝ մեծանում է */
  var memLightbox = document.getElementById('memLightbox');
  var memLightboxImg = document.getElementById('memLightboxImg');
  function closeMemLightbox(){
    memLightbox.classList.remove('open');
    setTimeout(function(){ if(!memLightbox.classList.contains('open')) memLightboxImg.removeAttribute('src'); }, 300);
  }
  memViewBody.addEventListener('click', function(e){
    var img = e.target.closest ? e.target.closest('.mem-view-item img') : null;
    if(!img) return;
    memLightboxImg.src = img.src;
    memLightbox.classList.add('open');
  });
  memLightbox.addEventListener('click', closeMemLightbox);
  /* հատուկ օրվա նկարը՝ սեղմելուց մեծանում է */
  var specialDayImg = document.getElementById('daySheetPhotoImg');
  specialDayImg.style.cursor = 'zoom-in';
  specialDayImg.addEventListener('click', function(){
    if(!specialDayImg.getAttribute('src')) return;
    memLightboxImg.src = specialDayImg.src;
    memLightbox.classList.add('open');
  });

  var memTypeTitles = { photo:'Ավելացնել լուսանկար', voice:'Ավելացնել ձայնագրություն', letter:'Ավելացնել նամակ', video:'Ավելացնել տեսանյութ', note:'Ավելացնել գրառում' };
  document.querySelectorAll('.mem-row').forEach(function(row){
    row.style.cursor = 'pointer';
    row.addEventListener('click', function(){
      var countEl = row.querySelector('.mem-row-count');
      var type = Object.keys(memCountIds).find(function(t){ return memCountIds[t] === countEl.id; });
      if(!type) return;
      // Կապսուլան բաց է՝ ցույց ենք տալիս ավելացրածները՝ ըստ օրերի
      if(isCapsuleUnlocked()){ openMemoryViewer(type); return; }
      // Open the add dialog locked to this category only
      memAddBtn.click();
      var typeBtn = memTypeGrid.querySelector('.mem-type-btn[data-type="' + type + '"]');
      if(typeBtn) typeBtn.click();
      memTypeGrid.style.display = 'none';
      var ttl = memModal.querySelector('.mem-modal-title');
      if(ttl) ttl.textContent = memTypeTitles[type] || 'Ավելացնել';
    });
  });

  var memTypeWord = { photo:'նկար', voice:'ձայնագրություն', letter:'նամակ', video:'տեսանյութ', note:'գրառում' };
  var memTypeHead = { photo:'Լուսանկարներ', voice:'Ձայնագրություններ', letter:'Նամակներ', video:'Տեսանյութեր', note:'Գրառումներ' };
  function memEsc(t){
    return String(t == null ? '' : t).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  }
  function memLocalDay(iso){
    var d = new Date(iso);
    if(isNaN(d.getTime())) return '';
    return d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0');
  }
  function memRenderItem(it){
    var cap = it.caption ? '<div style="font-weight:600;margin:2px 2px 6px;">' + memEsc(it.caption) + '</div>' : '';
    if(it.text){
      return '<div class="mem-view-item">' + cap + '<div style="color:rgba(255,255,255,0.85);white-space:pre-wrap;word-break:break-word;">' + memEsc(it.text) + '</div></div>';
    }
    var url;
    if(typeof it.blob === 'string'){ url = it.blob; }
    else { try{ url = URL.createObjectURL(it.blob); }catch(err){ url = null; } }
    if(!url){
      return '<div class="mem-view-item">' + cap + '<div style="color:rgba(255,255,255,0.6);font-size:12.5px;">Ֆայլը հասանելի չէ</div></div>';
    }
    var media = it.type === 'photo'
      ? '<img src="' + url + '" alt="">'
      : it.type === 'video'
      ? '<video src="' + url + '" controls playsinline></video>'
      : '<audio src="' + url + '" controls></audio>';
    return '<div class="mem-view-item">' + media + cap + '</div>';
  }

  function openMemoryViewer(type){
    if(!memDB) return;
    var req = memDB.transaction('entries', 'readonly').objectStore('entries').getAll();
    req.onsuccess = function(){
      var items = (req.result || []).filter(function(r){ return r.type === type; });
      if(!items.length){
        showMilestoneToast('Այս կատեգորիայում դեռ ոչինչ չկա');
        return;
      }
      items.sort(function(a, b){ return String(a.date || '').localeCompare(String(b.date || '')); });
      var groups = [], byDay = {};
      items.forEach(function(it){
        var k = it.date ? memLocalDay(it.date) : '';
        if(!byDay[k]){ byDay[k] = { day:k, items:[] }; groups.push(byDay[k]); }
        byDay[k].items.push(it);
      });
      var word = memTypeWord[type] || '';
      memViewTitle.textContent = memTypeHead[type] || 'Հիշողություններ';
      memViewSub.textContent = 'Ընդամենը՝ ' + items.length + ' ' + word;
      memViewBody.innerHTML = groups.map(function(g){
        return '<div class="mem-view-group">' +
          '<div class="mem-view-day"><span>' + (g.day ? formatDateHy(g.day) : '—') + '</span>' +
          '<span class="mem-view-count">' + g.items.length + ' ' + word + '</span></div>' +
          '<div class="mem-view-items' + (type === 'photo' ? ' grid' : '') + '">' + g.items.map(memRenderItem).join('') + '</div>' +
        '</div>';
      }).join('');
      memViewBody.scrollTop = 0;
      memViewModal.classList.add('active');
    };
  }

  var myProgressScreen = document.getElementById('myProgressScreen');
  var progressCardBtn = document.getElementById('progressCardBtn');
  var mpBackBtn = document.getElementById('mpBackBtn');
  var MP_RING_C = 2 * Math.PI * 71;
  var weekdayLabels = ['Երկ','Երք','Չրք','Հնգ','Ուր','Շբթ','Կիր'];

  progressCardBtn.addEventListener('click', function(){
    if(!startInput.value || !returnInput.value) return;
    var sd = parseLocalDate(startInput.value); sd.setHours(0,0,0,0);
    var rd = parseLocalDate(returnInput.value); rd.setHours(0,0,0,0);
    var today = new Date(); today.setHours(0,0,0,0);
    var totalDays = Math.max(1, Math.round((rd - sd) / 86400000));
    var passedDays = Math.max(0, Math.min(totalDays, Math.round((today - sd) / 86400000)));
    var remainingDays = totalDays - passedDays;
    var percent = Math.min(100, Math.max(0, (passedDays / totalDays) * 100));

    document.getElementById('mpRingPercent').textContent = percent.toFixed(4).replace('.', ',') + '%';
    document.getElementById('mpSumPassed').textContent = passedDays + ' օր անցել է';
    document.getElementById('mpSumRemaining').textContent = remainingDays + ' օր մնացել է';
    document.getElementById('mpBarFill').style.width = percent + '%';
    document.getElementById('mpRingFill').style.strokeDashoffset = MP_RING_C - (MP_RING_C * percent / 100);
    document.getElementById('mpPassed').textContent = passedDays + ' օր';
    document.getElementById('mpRemaining').textContent = remainingDays + ' օր';
    document.getElementById('mpTotal').textContent = totalDays + ' օր';
    function _mo(f, t){ return (t.getFullYear()-f.getFullYear())*12 + (t.getMonth()-f.getMonth()) - (t.getDate() < f.getDate() ? 1 : 0); }
    function _fill(pre, mo, d){ document.getElementById('mp'+pre+'Y').textContent = Math.floor(mo/12); document.getElementById('mp'+pre+'M').textContent = mo % 12; document.getElementById('mp'+pre+'W').textContent = Math.floor(d/7); document.getElementById('mp'+pre+'D').textContent = d; }
    var _pe = new Date(sd.getTime() + passedDays*86400000); _pe.setHours(0,0,0,0);
    _fill('P', Math.max(0,_mo(sd, today)), passedDays);
    _fill('R', Math.max(0,_mo(today, rd)), remainingDays);

    var todayWeekday = (today.getDay() + 6) % 7; // Monday = 0
    var monday = new Date(today);
    monday.setDate(today.getDate() - todayWeekday);

    var thisWeekCount = 0;
    var chart = document.getElementById('mpChart');
    chart.innerHTML = '';
    var mIdx = 0, curMonth = -1, nextEnd = null;
    var ms = new Date(sd);
    while(ms < rd && mIdx < 60){
      var me = new Date(sd.getFullYear(), sd.getMonth() + mIdx + 1, sd.getDate()); me.setHours(0,0,0,0);
      if(me > rd) me = new Date(rd);
      var f = Math.min(100, Math.max(0, (today - ms) / (me - ms) * 100));
      var isCur = today >= ms && today < me;
      if(isCur){ curMonth = mIdx + 1; nextEnd = me; }
      var tile = document.createElement('div');
      tile.className = 'mp-month' + (isCur ? ' is-current' : '') + (f >= 100 ? ' is-done' : '');
      tile.innerHTML = '<div class="mp-month-fill" style="height:' + f + '%"></div><span>' + (mIdx + 1) + '</span>';
      chart.appendChild(tile);
      ms = me; mIdx++;
    }
    var smart = document.getElementById('mpSmart');
    var lines = [];
    if(curMonth > 0){
      var left = Math.round((nextEnd - today) / 86400000);
      lines.push('Հիմա ' + curMonth + '-րդ ամիսն է՝ ավարտին ' + left + ' օր');
    }
    var nextGoal = [100,200,300,400,500,600,700,800].filter(function(d){ return d > passedDays && d < totalDays; })[0];
    if(nextGoal) lines.push('Հաջորդ նպատակը՝ ' + nextGoal + ' օր (' + (nextGoal - passedDays) + ' օրից)');
    var avgPerMonth = 30.4375;
    lines.push('Ընդհանուր՝ ' + totalDays + ' օր ≈ ' + (totalDays / avgPerMonth).toFixed(1).replace('.', ',') + ' ամիս');
    smart.innerHTML = lines.map(function(l){ return '<div>' + l + '</div>'; }).join('');
    document.getElementById('mpThisWeek').textContent = '';


    myProgressScreen.classList.add('active');
    countdownEl.classList.add('behind-settings');
    document.getElementById('mainDock').classList.remove('visible');
  });

  mpBackBtn.addEventListener('click', function(){
    goalsScreen.classList.remove('active');
    myProgressScreen.classList.remove('active');
    countdownEl.classList.remove('behind-settings');
    setActiveDock(dockHome);
    document.getElementById('mainDock').classList.add('visible');
  });

  var lockToggle = document.getElementById('lockToggle');

  /* ===== App Lock (PIN + Face ID/Touch ID) ===== */
  var appLockScreen = document.getElementById('appLockScreen');
  var lockDotsWrap = document.getElementById('lockDots');
  var lockDots = lockDotsWrap.children;
  var lockTitleEl = document.getElementById('lockTitle');
  var lockErrorEl = document.getElementById('lockError');
  var lockFaceIdBtn = document.getElementById('lockFaceIdBtn');
  var lockKeypad = document.getElementById('lockKeypad');
  var lockBackBtn = document.getElementById('lockBackBtn');
  var lockInput = '';
  var lockMode = 'unlock'; // 'unlock' | 'setup-new' | 'setup-confirm'
  var lockNewPinTemp = '';
  var lockSetupDoneCb = null;
  var lockWebAuthnSupported = false;

  function sha256Hex(str){
    var enc = new TextEncoder().encode(str);
    return crypto.subtle.digest('SHA-256', enc).then(function(buf){
      return Array.prototype.map.call(new Uint8Array(buf), function(b){ return ('0' + b.toString(16)).slice(-2); }).join('');
    });
  }
  function getStoredPinHash(){
    try{ return localStorage.getItem('kspasemPinHash'); }catch(err){ return null; }
  }
  function setStoredPinHash(hash){
    try{ localStorage.setItem('kspasemPinHash', hash); }catch(err){}
  }
  function clearStoredPinHash(){
    try{ localStorage.removeItem('kspasemPinHash'); localStorage.removeItem('kspasemWebAuthnId'); }catch(err){}
  }
  function isLockEnabled(){
    try{ return localStorage.getItem('kspasemLockEnabled') === '1'; }catch(err){ return false; }
  }

  function updateLockDots(){
    for(var i = 0; i < lockDots.length; i++){
      lockDots[i].className = i < lockInput.length ? 'filled' : '';
    }
  }
  function resetLockInput(){
    lockInput = '';
    updateLockDots();
  }
  function shakeDots(msg){
    lockDotsWrap.classList.remove('shake');
    void lockDotsWrap.offsetWidth;
    lockDotsWrap.classList.add('shake');
    lockErrorEl.textContent = msg || 'Սխալ կոդ';
    resetLockInput();
  }
  function unlockApp(){
    lockErrorEl.textContent = '';
    appLockScreen.classList.remove('active');
  }

  function handleLockKey(k){
    if(k === 'back'){
      lockInput = lockInput.slice(0, -1);
      updateLockDots();
      return;
    }
    if(k === 'face'){
      tryFaceUnlock();
      return;
    }
    if(lockInput.length >= 4) return;
    lockInput += k;
    updateLockDots();
    if(lockInput.length === 4){
      setTimeout(processLockInput, 120);
    }
  }

  function processLockInput(){
    if(lockMode === 'unlock'){
      sha256Hex(lockInput).then(function(hash){
        if(hash === getStoredPinHash()){
          unlockApp();
        } else {
          shakeDots('Սխալ PIN, փորձիր նորից');
        }
      });
    } else if(lockMode === 'setup-new'){
      lockNewPinTemp = lockInput;
      lockMode = 'setup-confirm';
      lockTitleEl.textContent = 'Կրկնիր PIN կոդը';
      resetLockInput();
    } else if(lockMode === 'setup-confirm'){
      if(lockInput === lockNewPinTemp){
        sha256Hex(lockInput).then(function(hash){
          setStoredPinHash(hash);
          finishLockSetup();
        });
      } else {
        lockMode = 'setup-new';
        lockTitleEl.textContent = 'Ստեղծիր PIN կոդ';
        shakeDots('Կոդերը չեն համընկնում, փորձիր նորից');
      }
    }
  }

  lockKeypad.addEventListener('click', function(e){
    var btn = e.target.closest('button');
    if(!btn) return;
    handleLockKey(btn.getAttribute('data-k'));
  });

  function beginPinSetup(onDone){
    lockMode = 'setup-new';
    lockNewPinTemp = '';
    lockTitleEl.textContent = 'Ստեղծիր PIN կոդ';
    lockErrorEl.textContent = '';
    resetLockInput();
    lockFaceIdBtn.style.visibility = 'hidden';
    lockBackBtn.style.display = 'flex';
    appLockScreen.classList.add('active');
    lockSetupDoneCb = onDone;
  }

  function cancelPinSetup(){
    appLockScreen.classList.remove('active');
    lockMode = 'unlock';
    resetLockInput();
    lockErrorEl.textContent = '';
    lockSetupDoneCb = null;
  }

  if(lockBackBtn){
    lockBackBtn.addEventListener('click', cancelPinSetup);
  }

  function finishLockSetup(){
    appLockScreen.classList.remove('active');
    lockMode = 'unlock';
    lockBackBtn.style.display = 'none';
    registerFaceId();
    if(lockSetupDoneCb){ lockSetupDoneCb(); lockSetupDoneCb = null; }
  }

  function showUnlockScreen(){
    lockMode = 'unlock';
    lockTitleEl.textContent = 'Մուտքագրիր PIN կոդը';
    lockErrorEl.textContent = '';
    resetLockInput();
    lockFaceIdBtn.style.visibility = lockWebAuthnSupported && getWebAuthnId() ? 'visible' : 'hidden';
    lockBackBtn.style.display = 'none';
    appLockScreen.classList.add('active');
    if(lockWebAuthnSupported && getWebAuthnId()){
      setTimeout(tryFaceUnlock, 350);
    }
  }

  /* Face ID / Touch ID (WebAuthn platform authenticator) — կամընտիր, հենվում ենք
     PIN-ի վրա որպես հիմնական մեթոդ, քանի որ ոչ բոլոր սարքերն ու բրաուզերներն
     են աջակցում platform authenticator-ը */
  function getWebAuthnId(){
    try{ return localStorage.getItem('kspasemWebAuthnId'); }catch(err){ return null; }
  }
  function b64urlToBuf(s){
    s = s.replace(/-/g, '+').replace(/_/g, '/');
    while(s.length % 4) s += '=';
    var bin = atob(s);
    var buf = new Uint8Array(bin.length);
    for(var i=0;i<bin.length;i++) buf[i] = bin.charCodeAt(i);
    return buf;
  }
  function bufToB64url(buf){
    var bin = '';
    var arr = new Uint8Array(buf);
    for(var i=0;i<arr.length;i++) bin += String.fromCharCode(arr[i]);
    return btoa(bin).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
  }

  if(window.PublicKeyCredential && PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable){
    PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable().then(function(available){
      lockWebAuthnSupported = !!available;
    }).catch(function(){ lockWebAuthnSupported = false; });
  }

  function registerFaceId(){
    if(!lockWebAuthnSupported || !window.PublicKeyCredential) return;
    var challenge = crypto.getRandomValues(new Uint8Array(32));
    var userId = crypto.getRandomValues(new Uint8Array(16));
    navigator.credentials.create({
      publicKey: {
        challenge: challenge,
        rp: { name: 'Kspasem' },
        user: { id: userId, name: 'kspasem-user', displayName: 'Kspasem' },
        pubKeyCredParams: [{ type:'public-key', alg:-7 }, { type:'public-key', alg:-257 }],
        authenticatorSelection: { authenticatorAttachment:'platform', userVerification:'required' },
        timeout: 60000
      }
    }).then(function(cred){
      try{ localStorage.setItem('kspasemWebAuthnId', bufToB64url(cred.rawId)); }catch(err){}
    }).catch(function(){ /* Օգտատերը մերժեց կամ սարքը չի աջակցում — PIN-ը մնում է հիմնական մեթոդ */ });
  }

  function tryFaceUnlock(){
    var credId = getWebAuthnId();
    if(!credId || !window.PublicKeyCredential) return;
    var challenge = crypto.getRandomValues(new Uint8Array(32));
    navigator.credentials.get({
      publicKey: {
        challenge: challenge,
        allowCredentials: [{ id: b64urlToBuf(credId), type:'public-key' }],
        userVerification:'required',
        timeout: 60000
      }
    }).then(function(){
      unlockApp();
    }).catch(function(){ /* չեղարկվեց, մնում է PIN-ը */ });
  }

  lockFaceIdBtn.addEventListener('click', tryFaceUnlock);

  lockToggle.addEventListener('click', function(){
    var turningOn = !lockToggle.classList.contains('on');
    if(turningOn){
      beginPinSetup(function(){
        lockToggle.classList.add('on');
        try{ localStorage.setItem('kspasemLockEnabled', '1'); }catch(err){}
      });
    } else {
      lockToggle.classList.remove('on');
      clearStoredPinHash();
      try{ localStorage.setItem('kspasemLockEnabled', '0'); }catch(err){}
    }
  });

  try{
    if(isLockEnabled() && getStoredPinHash()){
      lockToggle.classList.add('on');
      showUnlockScreen();
    }
  }catch(err){}

  /* ===== Reset all data ===== */
  var resetDataBtn = document.getElementById('resetDataBtn');
  var resetModal = document.getElementById('resetModal');
  var resetYesBtn = document.getElementById('resetYesBtn');
  var resetNoBtn = document.getElementById('resetNoBtn');

  /* ===== Ծանուցումների զանգակ ===== */
  var notifBell = document.getElementById('notifBell');
  var notifDot = document.getElementById('notifDot');
  var notifModal = document.getElementById('notifModal');
  var notifCloseBtn = document.getElementById('notifCloseBtn');
  var notifList = document.getElementById('notifList');

  function getNotifications(){
    var arr = [];
    try{ arr = JSON.parse(localStorage.getItem('kspasemNotifications') || '[]'); }catch(err){}
    // Ամեն 7 օրը մեկ նախորդ ծանուցումները ջնջվում են
    var limit = Date.now() - 7*24*60*60*1000;
    var fresh = arr.filter(function(n){ var t = new Date(n.date).getTime(); return !isNaN(t) && t >= limit; });
    if(fresh.length !== arr.length){
      try{ localStorage.setItem('kspasemNotifications', JSON.stringify(fresh)); }catch(err){}
    }
    return fresh;
  }
  function saveNotifications(arr){
    try{ localStorage.setItem('kspasemNotifications', JSON.stringify(arr.slice(0, 30))); }catch(err){}
  }
  function addNotification(type, text, title, dateIso, extra){
    var arr = getNotifications();
    if(type === 'admin' && arr.some(function(n){ return n.type === 'admin' && n.text === text && (n.title || '') === (title || ''); })) return;
    var item = { type: type, text: text, title: title || '', date: dateIso || new Date().toISOString(), read: false };
    if(extra) for(var k in extra) item[k] = extra[k];
    arr.unshift(item);
    if(type === 'linkRequest' || type === 'proposal' || type === 'premium') systemNotify(title || 'Կսպասեմ', text, 'kspasem-' + type);
    arr.sort(function(a, b){ return new Date(b.date) - new Date(a.date); });
    saveNotifications(arr);
    updateNotifDot();
  }
  window.__kspAddNotification = addNotification;
  function escapeNotifHtml(s){
    var d = document.createElement('div');
    d.textContent = s || '';
    return d.innerHTML;
  }
  function updateNotifDot(){
    var hasUnread = getNotifications().some(function(n){ return !n.read; });
    notifDot.style.display = hasUnread ? 'block' : 'none';
  }
  function renderNotifList(){
    var arr = getNotifications();
    notifList.innerHTML = '';
    if(arr.length === 0){
      notifList.innerHTML = '<div style="color:rgba(0,0,0,0.45); font-size:13px; text-align:center; padding:20px 0;">Դեռ ծանուցումներ չկան</div>';
      return;
    }
    arr.forEach(function(n){
      var row = document.createElement('div');
      row.style.cssText = 'display:flex; gap:14px; align-items:flex-start; background:transparent; border:none; border-bottom:1px solid rgba(15,23,42,0.08); border-radius:0; padding:14px 4px;';
      var d = new Date(n.date);
      var titleHtml = n.title ? '<div style="color:#1e293b; font-size:13.5px; font-weight:800; line-height:1.35; margin-bottom:2px;">' + escapeNotifHtml(n.title) + '</div>' : '';
      row.innerHTML =
        '<div style="width:40px; height:40px; flex-shrink:0; border-radius:12px; background:transparent; border:none; display:flex; align-items:center; justify-content:center;"><img src="assets/images/day-celebrate-icon.png" style="width:28px; height:28px; border-radius:7px; object-fit:cover;"></div>' +
        '<div style="flex:1; min-width:0;">' +
          titleHtml +
          '<div style="color:#475569; font-size:12px; font-weight:400; line-height:1.4;">' + escapeNotifHtml(n.text) + '</div>' +
          '<div style="color:#94a3b8; font-size:10.5px; margin-top:4px;">' + d.toLocaleString('hy-AM') + '</div>' +
        '</div>';
      // Առաջարկ զույգից. նկար/երգ ձախ կողմում (սեղմելիս բացվում է), կոճակներ՝ ներքևում
      if(n.type === 'proposal'){
        if(n.kind !== 'song' && n.thumb){
          var tb = document.createElement('div');
          tb.style.cssText = 'width:56px; height:56px; flex-shrink:0; border-radius:12px; cursor:pointer; background:url("' + n.thumb + '") center/cover; border:1px solid rgba(0,0,0,0.15);';
          tb.addEventListener('click', function(){ previewProposal(n, tb); });
          row.appendChild(tb);
        }
        var box = row.children[1];
        if(n.kind === 'song' && n.status !== 'info'){
          var pw = document.createElement('div');
          pw.style.cssText = 'display:flex; justify-content:center; margin:12px 0 4px;';
          var pb = document.createElement('button');
          pb.type = 'button'; pb.className = 'np-play';
          setPlayState(pb, 'play');
          pb.addEventListener('click', function(){ previewProposal(n, pb); });
          pw.appendChild(pb); box.appendChild(pw);
        }
        if(n.status === 'pending'){
          var act = document.createElement('div');
          act.style.cssText = 'display:flex; gap:8px; margin-top:8px;';
          [['Փոխել', '#3f7d4e', true], ['Չփոխել', '#d9604f', false]].forEach(function(a){
            var b = document.createElement('button');
            b.type = 'button'; b.textContent = a[0];
            b.style.cssText = 'flex:1; padding:9px; border:none; border-radius:11px; font-family:inherit; font-size:12.5px; font-weight:700; color:#fff; cursor:pointer; background:' + a[1] + ';';
            b.addEventListener('click', function(){
              if(!a[2]){ setNotifStatus(n.pid, n.date, 'declined'); renderNotifList(); return; }
              b.disabled = true; b.textContent = '…';
              stopPreview();
              applyProposalDoc(n, function(ok){
                if(ok){ setNotifStatus(n.pid, n.date, 'accepted'); showMilestoneToast('✅ Փոխվեց'); }
                renderNotifList();
              });
            });
            act.appendChild(b);
          });
          box.appendChild(act);
        } else if(n.status === 'accepted' || n.status === 'declined'){
          var st = document.createElement('div');
          st.style.cssText = 'color:rgba(0,0,0,0.55); font-size:11.5px; margin-top:4px;';
          st.textContent = n.status === 'accepted' ? 'Փոխված է ✓' : 'Չփոխվեց';
          box.appendChild(st);
        }
      }
      // Դեռ ակտուալ կապակցման նամակ՝ հաստատելու/մերժելու կոճակներով
      if(n.type === 'linkRequest' && coupleRequest && coupleRequest.date === n.date && !getPartnerCode()){
        var actions = document.createElement('div');
        actions.style.cssText = 'display:flex; gap:8px; margin-top:8px;';
        [['Հաստատել', coupleAcceptBtn, '#3f7d4e'], ['Մերժել', coupleDeclineBtn, '#d9604f']].forEach(function(a){
          var b = document.createElement('button');
          b.type = 'button';
          b.textContent = a[0];
          b.style.cssText = 'flex:1; padding:9px; border:none; border-radius:11px; font-family:inherit; font-size:12.5px; font-weight:700; color:#fff; cursor:pointer; background:' + a[2] + ';';
          b.addEventListener('click', function(){
            var needPremium = false;
            notifModal.classList.remove('active');
            if(needPremium) document.getElementById('premiumBtn').click();
            a[1].click();
          });
          actions.appendChild(b);
        });
        row.lastElementChild.appendChild(actions);
      }
      notifList.appendChild(row);
    });
  }

  notifList.addEventListener('scroll', function(){ notifModal.classList.toggle('scrolled', notifList.scrollTop > 6); });
  notifBell.addEventListener('click', function(){
    renderNotifList();
    notifModal.classList.remove('scrolled'); notifList.scrollTop = 0;
    notifModal.classList.add('active');
    var arr = getNotifications();
    arr.forEach(function(n){ n.read = true; });
    saveNotifications(arr);
    updateNotifDot();
  });
  var memInfoModal = document.getElementById('memInfoModal');
  document.getElementById('memInfoBtn').addEventListener('click', function(){ updateMemLimitNote(); memInfoModal.classList.add('active'); });
  document.getElementById('memInfoCloseBtn').addEventListener('click', function(){ memInfoModal.classList.remove('active'); });
  memInfoModal.addEventListener('click', function(e){ if(e.target === memInfoModal) memInfoModal.classList.remove('active'); });

  notifCloseBtn.addEventListener('click', function(){
    stopPreview();
    notifModal.classList.remove('active');
  });
  updateNotifDot();

  /* ===== Broadcast (admin-ից ուղարկվող ընդհանուր հաղորդագրություն) ===== */
  // Ապպն առաջին անգամ բացվելիս գրանցում ենք ներբեռնման/առաջին բացման
  // ամսաթիվը. սա է թույլ տալիս ադմինի ծանուցումը ցույց տալ միայն նրանց, ովքեր
  // արդեն ունեին ապպը ուղարկման պահին, ոչ թե նոր ներբեռնողներին
  function getInstallDate(){
    var d = null;
    try{ d = localStorage.getItem('kspasemInstallDate'); }catch(err){}
    if(!d){
      d = new Date().toISOString();
      try{ localStorage.setItem('kspasemInstallDate', d); }catch(err){}
    }
    return d;
  }

  function checkBroadcast(){
    if(!db) return;
    db.collection('appConfig').doc('broadcast').get().then(function(doc){
      if(!doc.exists) return;
      var data = doc.data();
      if(!data.active || !data.text) return;
      // Եթե օգտատերն ապպը ներբեռնել է այս ծանուցումն արդեն ուղարկվելուց հետո,
      // նրան չենք ցույց տալիս. հաջորդ ծանուցումը (updatedAt ավելի ուշ) արդեն
      // կանցնի, քանի որ նրա install ամսաթիվն այդ պահին արդեն ավելի հին կլինի
      var installDate = getInstallDate();
      if(data.updatedAt && (Date.now() - new Date(data.updatedAt).getTime()) > 7*24*60*60*1000) return;
      if(data.updatedAt && installDate && installDate > data.updatedAt) return;
      var seenKey = null;
      try{ seenKey = localStorage.getItem('kspasemBroadcastSeen'); }catch(err){}
      var currentKey = (data.updatedAt || '') + '|' + (data.title || '') + '|' + data.text;
      if(seenKey === currentKey) return;
      try{ localStorage.setItem('kspasemBroadcastSeen', currentKey); }catch(err){}
      addNotification('admin', data.text, data.title);
    }).catch(function(){});
  }

  getInstallDate();
  checkBroadcast();
  setInterval(function(){ updateNotifDot(); }, 3600000);

  resetDataBtn.addEventListener('click', function(){
    resetModal.classList.add('active');
  });

  resetNoBtn.addEventListener('click', function(){
    resetModal.classList.remove('active');
  });

  function deleteIndexedDB(name){
    return new Promise(function(resolve){
      try{
        var req = indexedDB.deleteDatabase(name);
        req.onsuccess = function(){ resolve(); };
        req.onerror = function(){ resolve(); };
        req.onblocked = function(){ resolve(); };
      }catch(err){ resolve(); }
    });
  }

  resetYesBtn.addEventListener('click', function(){
    resetYesBtn.disabled = true;
    resetYesBtn.textContent = '...';

    // Զրոյացնելիս կապակցումն էլ է կտրվում. զույգին նշում ենք «անջատված» մինչև տվյալների ջնջումը
    var resetDisconnect = Promise.resolve();
    try{
      var rcId = getCoupleId();
      if(db && rcId){
        if(coupleUnsub){ coupleUnsub(); coupleUnsub = null; }
        resetDisconnect = Promise.race([
          db.collection('couples').doc(rcId).set({ disconnectedAt: new Date().toISOString(), disconnectedBy: getDeviceCode() }, { merge:true }),
          new Promise(function(r){ setTimeout(r, 3000); })
        ]).catch(function(){});
      }
    }catch(err){}

    // Clear all localStorage keys used by the app
    try{
      localStorage.removeItem('kspasemSetupData');
      localStorage.removeItem('kspasemLastSeen');
      localStorage.removeItem('kspasemSeenBadges');
      localStorage.removeItem('kspasemCelebratedMilestones');
      localStorage.removeItem('kspasemLocation');
      localStorage.removeItem('kspasemMyLocation');
      localStorage.removeItem('kspasemLockEnabled');
      localStorage.removeItem('kspasemPinHash');
      localStorage.removeItem('kspasemWebAuthnId');
      localStorage.removeItem('kspasemSongMuted');
      localStorage.removeItem('kspasemMemCounts');
      localStorage.removeItem('kspasemDischargeCelebrated');
      // Նշում. Premium/device/couple կոդերը (kspasemPremium, kspasemDeviceCode,
      // kspasemPartnerCode) դիտավորյալ չեն մաքրվում reset-ի ժամանակ, քանի որ
      // դրանք կապված են վճարած լիցենզիային, ոչ թե հաշվարկի տվյալներին
    }catch(err){}

    // Stop and clear music
    try{
      bgMusic.pause();
      bgMusic.removeAttribute('src');
      bgMusic.load();
    }catch(err){}

    // Close any open IndexedDB connections first, otherwise deleteDatabase
    // gets blocked and never actually removes the stored photo/song/memories
    try{ if(photoDB){ photoDB.close(); photoDB = null; } }catch(err){}
    try{ if(songDB){ songDB.close(); songDB = null; } }catch(err){}
    try{ if(memDB){ memDB.close(); memDB = null; } }catch(err){}
    try{ if(typeof specialDB !== 'undefined' && specialDB){ specialDB.close(); specialDB = null; } }catch(err){}

    // Delete IndexedDB stores (photo, song, memories) and only reload once
    // all three deletions have actually completed
    // Wipe every remaining app key (except license/couple codes) and session data
    try{
      var keep = {kspasemOnboardingSeen:1};
      Object.keys(localStorage).forEach(function(k){
        if(k.indexOf('kspasem') === 0 && !keep[k]) localStorage.removeItem(k);
      });
      sessionStorage.clear();
    }catch(err){}
    try{ document.documentElement.style.removeProperty('--bg-photo'); }catch(err){}

    // Empty every object store first (works even if deleteDatabase is blocked), then delete
    function wipeIndexedDB(name){
      return new Promise(function(resolve){
        var done = false;
        function finish(){ if(!done){ done = true; resolve(); } }
        setTimeout(finish, 2500);
        try{
          var req = indexedDB.open(name);
          req.onerror = finish;
          req.onsuccess = function(){
            var db = req.result;
            try{
              var names = Array.prototype.slice.call(db.objectStoreNames);
              if(!names.length){ db.close(); return finish(); }
              var tx = db.transaction(names, 'readwrite');
              names.forEach(function(n){ tx.objectStore(n).clear(); });
              tx.oncomplete = function(){ db.close(); finish(); };
              tx.onerror = tx.onabort = function(){ db.close(); finish(); };
            }catch(e){ try{ db.close(); }catch(_){} finish(); }
          };
        }catch(err){ finish(); }
      });
    }

    Promise.all(['kspasemPhotoDB','kspasemSongDB','kspasemMemoriesDB','kspasemSpecialDB'].map(function(n){
      return wipeIndexedDB(n).then(function(){ return deleteIndexedDB(n); });
    }).concat([resetDisconnect])).then(function(){
      resetModal.classList.remove('active');
      window.location.reload();
    });
  });

// ==========================================================================
// Տեքստի copy/cut/context-menu արգելափակում (input/textarea դաշտերից բացի)
// ==========================================================================
(function(){
  function isEditable(el){
    if(!el) return false;
    var tag = el.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || el.isContentEditable;
  }

  ['copy','cut','contextmenu'].forEach(function(evtName){
    document.addEventListener(evtName, function(e){
      if(isEditable(e.target)) return;
      e.preventDefault();
    }, {capture:true});
  });

  document.addEventListener('selectstart', function(e){
    if(isEditable(e.target)) return;
    e.preventDefault();
  }, {capture:true});

  document.addEventListener('dragstart', function(e){
    if(isEditable(e.target)) return;
    e.preventDefault();
  }, {capture:true});
})();

/* ===== Full Screen ===== */
(function(){
  var de = document.documentElement;
  var req = de.requestFullscreen || de.webkitRequestFullscreen;
  if(!req) return; // iOS Safari-ում կաշխատի «Add to Home Screen» (PWA) եղանակով
  function goFull(){
    document.removeEventListener('click', goFull, true);
    document.removeEventListener('touchend', goFull, true);
    if(!document.fullscreenElement && !document.webkitFullscreenElement){
      try{ var p = req.call(de, { navigationUI:'hide' }); if(p && p.catch) p.catch(function(){}); }catch(e){}
    }
  }
  document.addEventListener('click', goFull, true);
  document.addEventListener('touchend', goFull, true);
})();


/* ===== Zoom արգելափակում (pinch / double-tap) ===== */
(function(){
  ['gesturestart','gesturechange','gestureend'].forEach(function(n){
    document.addEventListener(n, function(e){ e.preventDefault(); }, {passive:false});
  });
  document.addEventListener('touchmove', function(e){
    if(e.touches && e.touches.length > 1) e.preventDefault();
  }, {passive:false});
  var lastTap = 0;
  document.addEventListener('touchend', function(e){
    var now = Date.now();
    if(now - lastTap < 320){
      var t = e.target;
      if(!(t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA'))) e.preventDefault();
    }
    lastTap = now;
  }, {passive:false});
})();


// ==========================================================================
// Ծանուցումներ՝ նվաճումներ, հատուկ օրեր, բարի լույս / բարի գիշեր
// APK-ում ամեն ինչ պլանավորվում է հենց հեռախոսի ներսում (LocalNotifications),
// ուստի ծանուցումը գալիս է հեռախոսի էկրանին առանց ինտերնետի, նույնիսկ երբ
// հավելվածը փակ է, իսկ հեռախոսը՝ կողպված։
// ==========================================================================
(function(){
  var MORNING = ['Բարի լույս ☀️ Քո զինվորն այսօր էլ ծառայում է հպարտությամբ, իսկ դու սպասում ես սիրով։ Երկուսդ էլ ուժեղ եք 💚',
    'Բարի լույս 🌅 Նոր օրը նշանակում է՝ ևս մեկ օր մոտ հանդիպմանը։ Թող այսօր սիրտդ հանգիստ լինի 🤍',
    'Բարի լույս 🪖 Նա հիմա քո մասին է մտածում, ինչպես դու՝ նրա։ Հեռավորությունը սերը չի պակասեցնում ♥️',
    'Բարի լույս ✨ Եթե այսօր սպասելը ծանր է թվում, հիշիր՝ դու միայնակ չես, և քո սերը նրա համար հենարան է 🪖',
    'Բարի լույս 🌤️ Թող Աստված այսօր էլ պահի քո զինվորին, իսկ դու օրդ ապրիր հանգիստ սրտով ✝️',
    'Բարի լույս 💚 Ծառայությունը ժամանակավոր է, իսկ ձեր սերը մնալու է։ Մի օր էլ ավելի մոտ ես նրա վերադարձին',
    'Բարի լույս 🕊️ Թող նրա օրը լինի խաղաղ, իսկ քոնը՝ թեթև ու լուսավոր։ Դու շատ լավ ես դիմանում 🤍',
    'Բարի լույս 😇 Դժվար պահերին էլ դու անում ես ամենագեղեցիկ բանը՝ սպասում ես։ Նա դա զգում է նույնիսկ հեռվից 🫶🏼',
    'Բարի լույս 🌿 Քեզ թույլ է տրված հոգնել ու կարոտել, և դրանով հանդերձ ուժեղ մնալ։ Քո զինվորը կվերադառնա 🪖',
    'Բարի լույս ☕ Այսօրվա փոքրիկ նպատակդ՝ ժպտալ, խորը շնչել և հիշել, որ նա տուն է գալու 💛',
    'Բարի լույս 🌄 Բանակի օրերը դանդաղ են թվում, բայց անցնում են։ Ամեն առավոտ հաշվիչի թիվը փոքրանում է 🗓️',
    'Բարի լույս 🤍 Եթե այսօր նրա ձայնը չլսես, իմացիր՝ նա քո և ձեր ապագայի համար է դիմանում',
    'Բարի լույս 🌸 Թող նրա պահակը լինի հանգիստ, ճանապարհը՝ անվտանգ, իսկ քո սիրտը՝ խաղաղ 🪖',
    'Բարի լույս 💖 Դու նրա համար ամենամեծ աջակցությունն ես։ Հպարտացիր քեզնով, հիանալի ես դիմանում'];
  var NIGHT = ['Բարի գիշեր 🌙 Եվս մեկ օր անցավ, և քո զինվորը մի քայլ ավելի մոտ է տանը։ Հանգիստ քնիր 🤍',
    'Բարի գիշեր ✨ Նույն աստղերն են նայում և՛ քեզ, և՛ նրան։ Դուք մեկ երկնքի տակ եք 🪖',
    'Բարի գիշեր 😇 Այսօր դու էլ ծառայեցիր՝ համբերությամբ ու սիրով։ Արժանի ես հանգստի 💤',
    'Բարի գիշեր 🥺 Եթե կարոտն այսօր ծանր էր, թող գիշերը մեղմացնի այն։ Նա վերադառնալու է 💚',
    'Բարի գիշեր 🕊️ Թող Աստված գիշերը պահի քո զինվորին, իսկ քեզ պարգևի խաղաղ քուն ✝️',
    'Բարի գիշեր 🌌 Բանակի գիշերները երկար են, բայց նրա մտքերում դու ես, և դա նրան տաքացնում է 🪖♥️',
    'Բարի գիշեր 💫 Հաշվիչի թիվն այսօր նորից փոքրացավ։ Դու ամեն օր հաղթում ես սպասումի դժվարությանը 🏆',
    'Բարի գիշեր 🤍 Ինչ այսօր ծանր էր, թող մնա այս օրվա հետ։ Վաղը նոր օր է և նոր հույս',
    'Բարի գիշեր 🌙 Դու միայնակ չես։ Քո մտքերը հասնում են նրան, իսկ նրա մտքերը՝ քեզ 🫶🏼',
    'Բարի գիշեր ⭐ Թող երազներում հանդիպեք, իսկ առավոտյան արթնանաս նրա վերադարձին մեկ օր ավելի մոտ 🪖',
    'Բարի գիշեր 😴 Եթե հոգնած ես, նշանակում է՝ շատ ես դիմացել։ Հանգստացիր, նա հպարտ է քեզնով 💖',
    'Բարի գիշեր 🪖 Ծառայությունը կավարտվի, և նա կկանգնի քո դռան առաջ։ Այդ օրը գալու է 🏡',
    'Բարի գիշեր 🌠 Թող քնդ լինի խորը, իսկ սիրտդ՝ լի հույսով։ Հանդիպման օրը ավելի մոտ է, քան երեկ 💚',
    'Բարի գիշեր 🕯️ Քո սպասումը նրա ամենամեծ ուժն է ծառայության մեջ։ Հանգիստ քնիր 🤍'];

  var EVENT_HOUR = 9;          // նվաճումների և տոների ծանուցման ժամը
  var GREET_DAYS = 40;         // քանի օրվա բարի լույս / բարի գիշեր է պլանավորվում առաջ
  var CH_EVENTS = 'kspasem-events';
  var CH_GREET = 'kspasem-greetings';
  var NOTIF_ICON = 'ic_stat_icon';

  function noop(){}
  function getLN(){ return window.Capacitor && Capacitor.Plugins && Capacitor.Plugins.LocalNotifications; }
  function isNativeApp(){ return !!getLN(); }
  function getPlatform(){ try{ return window.Capacitor && Capacitor.getPlatform ? Capacitor.getPlatform() : 'web'; }catch(e){ return 'web'; } }
  function dayKey(d){ return d.getFullYear() + '-' + (d.getMonth()+1) + '-' + d.getDate(); }
  function pick(a, d){ return a[Math.floor(d.getTime()/86400000) % a.length]; }

  // ----- AI-ով գեներացված տեքստեր (բարի լույս / բարի գիշեր) -----
  // Օրը մեկ անգամ, ինտերնետի առկայության դեպքում, AI-ից խնդրվում են նոր տեքստեր՝ բանակում
  // ծառայող զինվորի մասին, սպասողին մխիթարող։ Արդյունքը պահվում է, ուստի օֆլայն էլ աշխատում է։
  // Եթե AI-ը հասանելի չէ, օգտագործվում են վերևի պատրաստի տեքստերը։
  var AI_KEY = 'kspasemAiTexts';
  function aiCfg(){ return (typeof KSPASEM_AI !== 'undefined' && KSPASEM_AI && KSPASEM_AI.apiKey) ? KSPASEM_AI : null; }
  function loadAi(){ try{ return JSON.parse(localStorage.getItem(AI_KEY) || 'null'); }catch(e){ return null; } }
  function texts(kind){
    var ai = loadAi(), a = ai && ai[kind];
    return (a && a.length >= 5) ? a : (kind === 'morning' ? MORNING : NIGHT);
  }
  function validAi(t, kind){
    if(typeof t !== 'string') return false;
    t = t.trim();
    if(t.length < 30 || t.length > 240) return false;
    if(t.indexOf(kind === 'morning' ? 'Բարի լույս' : 'Բարի գիշեր') !== 0) return false;
    var arm = (t.match(/[\u0531-\u0587]/g) || []).length, lat = (t.match(/[A-Za-z]/g) || []).length;
    return arm >= 20 && lat <= 3;       // պետք է հայերեն լինի
  }
  var AI_PROMPT =
    'You write short notification messages in natural Eastern Armenian for a phone app called Kspasem. ' +
    'The reader is a person (girlfriend, wife, mother, sister or friend) who is waiting for a loved one serving in the army. ' +
    'Every message must be about the soldier serving in the army and must comfort and encourage the person who waits: ' +
    'patience, hope, pride, calm for the heart, the days passing, the soldier returning home safe. ' +
    'Vary the themes and the wording a lot. Address the reader as "դու". ' +
    'Each message: 1-2 sentences, at most 160 characters, 1-3 fitting emojis, warm and sincere, ' +
    'no names, no hashtags, no quotation marks, no numbering. ' +
    'Morning messages must start with "Բարի լույս" and night messages must start with "Բարի գիշեր". ' +
    'Return ONLY JSON of the form {"morning":[14 strings],"night":[14 strings]}.';
  var aiBusy = false;
  function refreshAi(){
    var cfg = aiCfg();
    if(!cfg || aiBusy || navigator.onLine === false) return;
    var ai = loadAi(), today = dayKey(new Date());
    if(ai && ai.day === today) return;                     // այսօրվա տեքստերն արդեն կան
    aiBusy = true;
    var ctl = ('AbortController' in window) ? new AbortController() : null;
    var timer = setTimeout(function(){ try{ ctl && ctl.abort(); }catch(e){} }, 25000);
    fetch(cfg.endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + cfg.apiKey },
      body: JSON.stringify({
        model: cfg.model, temperature: 0.95, max_tokens: 3500,
        response_format: { type: 'json_object' },
        messages: [{ role: 'system', content: AI_PROMPT }, { role: 'user', content: 'Generate today\'s set. Seed: ' + today + '-' + Math.random().toString(36).slice(2, 8) }]
      }),
      signal: ctl ? ctl.signal : undefined
    }).then(function(r){ if(!r.ok) throw new Error('http ' + r.status); return r.json(); })
    .then(function(j){
      var data = JSON.parse(j.choices[0].message.content);
      var m = (data.morning || []).filter(function(t){ return validAi(t, 'morning'); }).map(function(t){ return t.trim(); });
      var n = (data.night || []).filter(function(t){ return validAi(t, 'night'); }).map(function(t){ return t.trim(); });
      if(m.length >= 5 && n.length >= 5){
        try{ localStorage.setItem(AI_KEY, JSON.stringify({ day: today, morning: m, night: n })); }catch(e){}
        schedule(true);                                    // նոր տեքստերով վերապլանավորում
      }
    }).catch(noop).then(function(){ clearTimeout(timer); aiBusy = false; });
  }

  function getSetup(){
    try{
      var s = JSON.parse(localStorage.getItem('kspasemSetupData') || 'null');
      if(s && s.startDate && s.returnDate) return s;
    }catch(e){}
    return null;
  }
  // Նույն կերպ, ինչ հավելվածի հաշվարկում (refreshCountdownCard), որ օրերը համընկնեն
  function dateOnly(s){ var d = parseLocalDate(s); d.setHours(0,0,0,0); return d; }
  function atHour(base, plusDays, h){
    var d = new Date(base.getTime()); d.setDate(d.getDate() + plusDays); d.setHours(h, 0, 0, 0); return d;
  }

  // ----- Նվաճումներ (պետք է համընկնեն «Նպատակներ» և «Մեդալներ» բաժինների հետ) -----
  function achievementEvents(sd, total){
    var byDay = {};
    function put(days, key, title, body){
      if(days > 0 && days <= total) byDay[days] = { key: key, title: title, body: body };   // ավելի ուշ ավելացվածը գերակա է
    }
    function passed(label, days){
      return '«' + label + '» ✔ Քո զինվորն արդեն ' + days + ' օր է ծառայում, իսկ դու նույնքան օր հավատարմորեն սպասում ես ♥';
    }
    [[7,'Առաջին շաբաթ'],[14,'2 շաբաթ'],[30,'Առաջին ամիս'],[50,'50-րդ օր'],[150,'150-րդ օր'],
     [180,'6 ամիս'],[250,'250-րդ օր'],[365,'1 տարի']].forEach(function(g){
      put(g[0], 'g' + g[0], '🎖 Նոր նվաճում', passed(g[1], g[0]));
    });
    // 100 / 200 / 300 օրվա մեդալներ
    [100,200,300].forEach(function(n){
      put(n, 'd' + n, '🏅 Նոր մեդալ', 'Ստացար «' + n + ' օր» մեդալը 🏅 ' + n + ' օր քո զինվորը ծառայում է, իսկ դու դիմանում ես ♥');
    });
    put(Math.floor(total/2), 'gHalf', '🎉 Կես ճանապարհ', 'Ծառայության կեսն անցավ 🪖 Ամենադժվար հատվածը հետևում է, մնացածն էլ կանցնի ♥');
    [[150,'Վերջին 150 օրը'],[100,'Վերջին 100 օրը'],[60,'Վերջին 60 օրը'],[14,'Վերջին 2 շաբաթը'],[7,'Վերջին շաբաթը']].forEach(function(g){
      put(total - g[0], 'gL' + g[0], '⭐ ' + g[1], g[1] + ' սկսվեց. ' + g[0] + ' օր հետո քո զինվորը տանն է 🏡 Մի քիչ էլ համբերիր ♥');
    });
    put(total - 30, 'dLast30', '🏅 Նոր մեդալ', 'Ստացար «Վերջին 30 օր» մեդալը 🏅 30 օր հետո քո զինվորը տանն է 🏡 ♥');
    put(total - 1, 'gL1', '🔥 Վերջին օրը', 'Վաղը քո զինվորը տանն է 🏡 Սա սպասման վերջին գիշերն է ♥');
    put(total, 'gReturn', '🎊 Զորացրման օրն է', 'Այսօր քո զինվորը վերադառնում է տուն 🏡 Բոլոր սպասած օրերն այս պահի համար էին ♥');

    return Object.keys(byDay).map(function(k){
      var e = byDay[k], days = +k;
      return { key: e.key, type: 'badge', title: e.title, body: e.body, at: atHour(sd, days, EVENT_HOUR) };
    });
  }

  // ----- Հատուկ օրեր (տոներ) -----
  function easterSunday(y){          // Գրիգորյան Զատիկ (Հայ առաքելական եկեղեցին նույն օրն է տոնում)
    var a=y%19, b=Math.floor(y/100), c=y%100, d=Math.floor(b/4), e=b%4, f=Math.floor((b+8)/25),
        g=Math.floor((b-f+1)/3), h=(19*a+b-d-g+15)%30, i=Math.floor(c/4), k=c%4,
        l=(32+2*e+2*i-h-k)%7, m=Math.floor((a+11*h+22*l)/451),
        mo=Math.floor((h+l-7*m+114)/31), da=((h+l-7*m+114)%31)+1;
    return { m: mo, d: da };
  }
  var HOLIDAYS = [
    { m:1,  d:1,  title:'🎄 Շնորհավոր Նոր տարի', body:'Թող այս տարին քո զինվորին տուն բերի, իսկ դու սպասես ժպիտով ♥' },
    { m:1,  d:6,  title:'✨ Շնորհավոր Սուրբ Ծնունդ', body:'Քրիստոս ծնաւ եւ յայտնեցաւ ✝️ Թող Աստված պահի քո զինվորին ու քեզ 🪖' },
    { m:1,  d:28, title:'🪖 Բանակի օր', body:'Շնորհավոր Բանակի օր 🪖 Այսօր հպարտ ենք բոլոր զինվորներով, այդ թվում՝ քոնով։ Դու էլ նրա թիկունքն ես 💚' },
    { m:3,  d:8,  title:'🌷 8 Մարտ', body:'Շնորհավոր կանանց օրը։ Քո համբերությունն ու հավատարմությունը քո զինվորի համար մեծ ուժ են ♥' },
    { m:4,  d:7,  title:'🌸 Մայրության և գեղեցկության օր', body:'Շնորհավոր տոնդ։ Մայրերի աղոթքները պահում են մեր զինվորներին, իսկ քոնը՝ քո զինվորին ♥' },
    { m:5,  d:9,  title:'🎖 Հաղթանակի և Խաղաղության օր', body:'Շնորհավոր տոնը։ Թող խաղաղություն լինի, և քո զինվորը անվնաս տուն վերադառնա 💚' },
    { m:9,  d:21, title:'🇦🇲 Անկախության օր', body:'Շնորհավոր Անկախության օր 🇦🇲 Նա այսօր էլ պահում է մեր երկրի խաղաղությունը, իսկ դու՝ նրա սպասումը ♥' }
  ];
  function holidayEvents(sd, rd){
    var out = [], y;
    for(y = sd.getFullYear(); y <= rd.getFullYear(); y++){
      var list = HOLIDAYS.slice(), es = easterSunday(y);
      list.push({ m: es.m, d: es.d, title:'🥚 Շնորհավոր Զատիկ', body:'Քրիստոս յարեաւ ի մեռելոց ✝️ Թող Աստված պահի քո զինվորին և բերի տուն ♥' });
      list.forEach(function(h){
        var when = new Date(y, h.m - 1, h.d, EVENT_HOUR, 0, 0, 0);
        var dayStart = new Date(y, h.m - 1, h.d, 0, 0, 0, 0);
        if(dayStart.getTime() < sd.getTime() || dayStart.getTime() > rd.getTime()) return;   // միայն ծառայության ընթացքում
        out.push({ key: 'h' + h.m + '-' + h.d + '-' + y, type: 'holiday', title: h.title, body: h.body, at: when });
      });
    }
    return out;
  }

  function buildEvents(){
    var s = getSetup(); if(!s) return [];
    var sd = dateOnly(s.startDate), rd = dateOnly(s.returnDate);
    if(isNaN(sd) || isNaN(rd) || rd <= sd) return [];
    var total = Math.max(1, Math.round((rd - sd) / 86400000));
    return achievementEvents(sd, total).concat(holidayEvents(sd, rd)).sort(function(a, b){ return a.at - b.at; });
  }

  // ----- Ծանուցումների պատմություն (զանգակ) -----
  function getLog(){ try{ return JSON.parse(localStorage.getItem('kspasemEventLog') || '[]'); }catch(e){ return []; } }
  function logEvent(ev){
    var id = ev.key + '@' + dayKey(ev.at), log = getLog();
    if(log.indexOf(id) !== -1) return false;
    log.push(id);
    try{ localStorage.setItem('kspasemEventLog', JSON.stringify(log.slice(-300))); }catch(e){}
    try{ window.__kspAddNotification && window.__kspAddNotification(ev.type, ev.body, ev.title, ev.at.toISOString()); }catch(e){}
    return true;
  }
  function getBaseline(){
    var b = null;
    try{ b = parseInt(localStorage.getItem('kspasemEventBaseline') || '', 10); }catch(e){}
    if(!b){
      b = Date.now();
      try{ localStorage.setItem('kspasemEventBaseline', String(b)); }catch(e){}
    }
    return b;
  }
  // Արդեն եկած (անցած) նվաճումներն ու տոները ավելացնում ենք զանգակի ցանկում.
  // վեբ տարբերակում դրանք նաև ցույց ենք տալիս որպես ծանուցում
  function syncPastEvents(){
    if(!getSetup()) return;
    var base = getBaseline(), now = Date.now();
    buildEvents().forEach(function(ev){
      var t = ev.at.getTime();
      if(t > now || t <= base) return;
      if(logEvent(ev) && !isNativeApp() && now - t < 24*3600*1000) webNotify(ev.title, ev.body, 'kspasem-' + ev.key);
    });
  }

  // Զույգի/կապակցման ծանուցումները հեռախոսի էկրանին՝ ինչպես «Բարի լույս»-ը
  window.__kspSystemNotify = function(title, text, tag){
    var LN = getLN();
    if(LN){
      LN.schedule({ notifications: [{ id: 300000 + Math.floor(Math.random() * 90000), title: title, body: text, largeBody: text,
        channelId: CH_PUSH, smallIcon: NOTIF_ICON, iconColor: '#7fb069', autoCancel: true }] }).catch(noop);
    } else webNotify(title, text, tag);
  };
  function webNotify(title, text, tag){
    try{
      if(!(window.Notification && Notification.permission === 'granted')) return;
      if(navigator.serviceWorker && navigator.serviceWorker.controller){
        navigator.serviceWorker.controller.postMessage({ title: title, body: text, tag: tag });
      } else {
        new Notification(title, { body: text, icon: 'assets/icons/icon-192.png', tag: tag });
      }
    }catch(e){}
  }

  // ----- APK: պլանավորում հեռախոսի ներսում -----
  var chain = Promise.resolve();
  var lastSig = null;

  function buildNativeList(){
    var list = [], now = Date.now(), n = 0;
    buildEvents().forEach(function(ev){
      if(ev.at.getTime() <= now) return;
      list.push({
        id: 1000 + (n++),
        title: ev.title, body: ev.body, largeBody: ev.body,
        schedule: { at: ev.at, allowWhileIdle: true },
        channelId: CH_EVENTS, smallIcon: NOTIF_ICON, iconColor: '#7fb069', autoCancel: true,
        extra: { key: ev.key, type: ev.type, at: ev.at.toISOString(), title: ev.title }
      });
    });
    for(var i = 0; i < GREET_DAYS; i++){
      [[10,'morning'],[23,'night']].forEach(function(x, k){
        var d = atHour(new Date(), i, x[0]);
        if(d.getTime() <= now) return;
        var m = x[1] === 'morning', body = pick(texts(x[1]), d);
        list.push({
          id: 100000 + i*2 + k,
          title: m ? 'Բարի լույս' : 'Բարի գիշեր', body: body, largeBody: body,
          schedule: { at: d, allowWhileIdle: true },
          channelId: CH_GREET, smallIcon: NOTIF_ICON, iconColor: '#7fb069', autoCancel: true
        });
      });
    }
    // iPhone-ը պահում է առավելագույնը 64 պլանավորված ծանուցում. ավելինը լուռ դեն է նետում,
    // ուստի վերցնում ենք ամենամոտ 60-ը (ամեն բացելիս ցանկը թարմացվում է)
    if(getPlatform() === 'ios'){
      list.sort(function(a, b){ return a.schedule.at - b.schedule.at; });
      list = list.slice(0, 60);
    }
    return list;
  }

  function scheduleAll(LN){
    return Promise.resolve()
      .then(function(){ return LN.createChannel({ id: CH_EVENTS, name: 'Նվաճումներ և հատուկ օրեր', description: 'Մեդալներ, նպատակներ, տոներ', importance: 5, visibility: 1, vibration: true, lights: true, lightColor: '#7fb069' }); }).catch(noop)
      .then(function(){ return LN.createChannel({ id: CH_GREET, name: 'Բարի լույս և բարի գիշեր', description: 'Օրվա ողջույններ', importance: 4, visibility: 1, vibration: true }); }).catch(noop)
      .then(function(){ return LN.getPending(); })
      .then(function(p){
        var ids = (p && p.notifications || []).map(function(x){ return { id: x.id }; });
        return ids.length ? LN.cancel({ notifications: ids }) : null;
      }).catch(noop)
      .then(function(){
        return scheduleSafe(LN, buildNativeList());
      }).catch(noop);
  }

  // Մեկ վատ ծանուցման պատճառով ամբողջ ցանկը չի ձախողվում. 20-ական խմբերով,
  // իսկ խումբը ձախողվելու դեպքում՝ մեկ-մեկ
  function scheduleSafe(LN, list){
    var chunks = [];
    for(var i = 0; i < list.length; i += 20) chunks.push(list.slice(i, i + 20));
    return chunks.reduce(function(p, c){
      return p.then(function(){ return LN.schedule({ notifications: c }); }).catch(function(){
        return c.reduce(function(q, one){
          return q.then(function(){ return LN.schedule({ notifications: [one] }); }).catch(noop);
        }, Promise.resolve());
      });
    }, Promise.resolve());
  }

  // Android 12+՝ «Զարթուցիչներ և հիշեցումներ» թույլտվություն. առանց դրա ծանուցումները
  // ժամանակին չեն գալիս (Doze-ը հետաձգում է, մինչև հավելվածը բացվի)
  var exactState = null;
  function refreshExact(){
    var LN = getLN(); if(!LN || !LN.checkExactNotificationSetting) return;
    LN.checkExactNotificationSetting().then(function(r){
      var st = r && r.exact_alarm;
      if(!st || st === exactState) return;
      var first = exactState === null;
      exactState = st;
      if(!first) schedule(true);     // թույլտվությունը փոխվեց. նորից պլանավորում ենք ճշգրիտ ժամերով
    }).catch(noop);
  }
  function ensureReliable(){
    var LN = getLN(); if(!LN) return Promise.resolve();
    return LN.checkPermissions().then(function(r){
      if(!(r && r.display === 'granted')) return;
      if(getPlatform() !== 'android') return;     // զարթուցիչի և մարտկոցի կարգավորումները միայն Android-ում են
      var p = Promise.resolve();
      if(LN.checkExactNotificationSetting){
        p = LN.checkExactNotificationSetting().then(function(x){
          if(!x || x.exact_alarm === 'granted') return;
          var last = 0; try{ last = +(localStorage.getItem('kspasemExactAsked') || 0); }catch(e){}
          if(Date.now() - last < 3*86400000) return;
          try{ localStorage.setItem('kspasemExactAsked', String(Date.now())); }catch(e){}
          if(window.confirm('Որպեսզի ծանուցումները գան ճիշտ ժամին, թույլատրիր «Զարթուցիչներ և հիշեցումներ»։ Բացե՞մ կարգավորումները։')){
            return LN.changeExactNotificationSetting();
          }
        }).catch(noop);
      }
      return p.then(function(){
        var done = null; try{ done = localStorage.getItem('kspasemPowerTip'); }catch(e){}
        if(done) return;
        try{ localStorage.setItem('kspasemPowerTip', '1'); }catch(e){}
        setTimeout(function(){
          try{ window.alert('Խորհուրդ. եթե ծանուցումները ուշանում են կամ չեն գալիս, հեռախոսի Settings → Apps → Կսպասեմ → Battery բաժնում ընտրիր «Unrestricted» (առանց սահմանափակման) և թույլատրիր Autostart-ը, եթե կա։'); }catch(e){}
        }, 1500);
      });
    }).catch(noop);
  }

  // ----- Վեբ/PWA (iPhone Home Screen)՝ push սերվերից -----
  // Փակ վեբ հավելվածը ինքնուրույն ծանուցում ցույց տալ չի կարող, ուստի պլանավորված ծանուցումների
  // ցանկը + push բաժանորդագրությունը պահում ենք Firestore-ում, իսկ սերվերը (push-server/) ուղարկում է
  // ճիշտ ժամին։
  var lastWebSig = null;
  function pushVapid(){ return (typeof KSPASEM_PUSH !== 'undefined' && KSPASEM_PUSH && KSPASEM_PUSH.vapidPublicKey) || ''; }
  function b64ToBytes(b){
    var pad = '='.repeat((4 - b.length % 4) % 4), raw = atob((b + pad).replace(/-/g, '+').replace(/_/g, '/'));
    var out = new Uint8Array(raw.length); for(var i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i); return out;
  }
  function webDeviceCode(){
    var c = null; try{ c = localStorage.getItem('kspasemDeviceCode'); }catch(e){}
    if(!c){
      c = (Math.random().toString(36).slice(2,6) + Math.random().toString(36).slice(2,4)).toUpperCase();
      try{ localStorage.setItem('kspasemDeviceCode', c); }catch(e){}
    }
    return c;
  }
  function buildPushItems(){
    var items = [], now = Date.now();
    buildEvents().forEach(function(ev){
      var t = ev.at.getTime(); if(t <= now) return;
      items.push({ id: ev.key + '@' + dayKey(ev.at), at: t, title: ev.title, body: ev.body, tag: 'kspasem-' + ev.key });
    });
    for(var i = 0; i < GREET_DAYS; i++){
      [[10,'morning'],[23,'night']].forEach(function(x){
        var d = atHour(new Date(), i, x[0]); if(d.getTime() <= now) return;
        items.push({ id: x[1] + '@' + dayKey(d), at: d.getTime(),
          title: x[1] === 'morning' ? 'Բարի լույս' : 'Բարի գիշեր', body: pick(texts(x[1]), d), tag: 'kspasem-' + x[1] });
      });
    }
    items.sort(function(a, b){ return a.at - b.at; });
    return items.slice(0, 150);
  }
  function webPushSync(force){
    if(isNativeApp() || !pushVapid()) return;
    if(!('serviceWorker' in navigator) || !('PushManager' in window)) return;
    if(!(window.Notification && Notification.permission === 'granted')) return;
    var st = getSetup(); if(!st) return;
    var sig = st.startDate + '|' + st.returnDate + '|' + dayKey(new Date());
    if(!force && sig === lastWebSig) return;
    navigator.serviceWorker.ready.then(function(reg){
      return reg.pushManager.getSubscription().then(function(sub){
        return sub || reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(pushVapid()) });
      });
    }).then(function(sub){
      return (window.__kspDbReady || Promise.resolve(null)).then(function(d){
        if(!d) return;
        return d.collection('pushSubs').doc(webDeviceCode()).set({
          sub: JSON.parse(JSON.stringify(sub)), items: buildPushItems(), updatedAt: Date.now()
        }, { merge: true }).then(function(){ lastWebSig = sig; });
      });
    }).catch(noop);
  }

  // force=true՝ փոխելու դեպքում (թույլտվություն, ամսաթվի փոփոխություն)
  function schedule(force){
    var LN = getLN(); if(!LN){ webPushSync(!!force); return; }
    var s = getSetup();
    var sig = (s ? s.startDate + '|' + s.returnDate : '-') + '|' + dayKey(new Date());
    if(!force && sig === lastSig) return;
    chain = chain.then(function(){
      return LN.checkPermissions().then(function(r){
        if(r && r.display === 'granted'){ lastSig = sig; return scheduleAll(LN); }
      });
    }).catch(noop);
  }

  // ----- Push (FCM)՝ Firebase Console-ից ուղարկված ծանուցումները գալիս են հեռախոսի էկրանին -----
  // ակնթարթորեն, նույնիսկ երբ հավելվածը փակ է։ Պահանջում է google-services.json (տես հրահանգը)։
  var CH_PUSH = 'kspasem-push';
  var pushReady = false;
  function getPN(){ return window.Capacitor && Capacitor.Plugins && Capacitor.Plugins.PushNotifications; }

  function handlePush(n, foreground){
    if(!n) return;
    var d = n.data || {};
    var title = n.title || d.title || 'Կսպասեմ';
    var body = n.body || d.body || '';
    if(!body) return;
    try{ window.__kspAddNotification && window.__kspAddNotification('admin', body, title); }catch(e){}
    // Հավելվածը բաց է. համակարգը ինքը չի ցույց տալիս, ուստի ցույց ենք տալիս մենք
    if(foreground){
      var LN = getLN();
      if(LN) LN.schedule({ notifications: [{
        id: 200000 + Math.floor(Math.random() * 90000),
        title: title, body: body, largeBody: body,
        channelId: CH_PUSH, smallIcon: NOTIF_ICON, iconColor: '#7fb069', autoCancel: true
      }] }).catch(noop);
    }
  }

  function setupPush(){
    var PN = getPN(), LN = getLN();
    if(!PN || !LN || pushReady) return;
    LN.checkPermissions().then(function(r){
      if(!(r && r.display === 'granted')) return;
      pushReady = true;
      try{
        PN.addListener('registrationError', noop);
        // FCM թոկենը պահում ենք, որ սերվերը կարողանա զույգի ծանուցումները ուղարկել փակ ապպին
        PN.addListener('registration', function(t){
          (window.__kspDbReady || Promise.resolve(null)).then(function(d){
            if(d && t && t.value) d.collection('fcmTokens').doc(webDeviceCode()).set({ token: t.value, updatedAt: Date.now() }, { merge: true }).catch(noop);
          });
        });
        PN.addListener('pushNotificationReceived', function(n){ handlePush(n, true); });
        PN.addListener('pushNotificationActionPerformed', function(a){ handlePush(a && a.notification, false); });
      }catch(e){}
      return Promise.resolve(PN.createChannel ? PN.createChannel({
        id: CH_PUSH, name: 'Կսպասեմ ծանուցումներ', description: 'Ադմինի հաղորդագրություններ',
        importance: 5, visibility: 1, vibration: true, lights: true, lightColor: '#7fb069'
      }) : null).catch(noop).then(function(){ return PN.register(); });
    }).catch(noop);
  }

  function askPermission(){
    try{
      if(window.Notification){
        if(Notification.permission === 'default'){
          Promise.resolve(Notification.requestPermission()).then(function(){ webPushSync(true); }).catch(noop);
        } else webPushSync(true);
      }
    }catch(e){}
    var LN = getLN(); if(!LN) return;
    LN.checkPermissions().then(function(r){
      if(r && r.display === 'granted') return;
      return LN.requestPermissions().then(function(){ schedule(true); setupPush(); });
    }).then(ensureReliable).catch(noop);
  }

  // ----- Հավելվածի ներսում բարի լույս / բարի գիշեր (զանգակի ցանկի համար) -----
  function checkGreetings(){
    var now = new Date(), h = now.getHours(), key = dayKey(now);
    // Նոր գրանցվածի մոտ այսօրվա արդեն անցած ողջույնները չեն ցուցադրվում. գալիս են միայն իրենց ժամին
    if(!getSetup()) return;
    try{
      if(!localStorage.getItem('kspasemGreetInit')){
        localStorage.setItem('kspasemGreetInit', '1');
        var existing = localStorage.getItem('kspasemGreetMorning') || localStorage.getItem('kspasemGreetNight');
        if(!existing){
          if(h >= 10) localStorage.setItem('kspasemGreetMorning', key);
          if(h >= 23) localStorage.setItem('kspasemGreetNight', key);
          return;
        }
      }
    }catch(e){}
    function deliver(kind){
      var m = kind === 'morning', text = pick(texts(kind), now), title = m ? 'Բարի լույս' : 'Բարի գիշեր';
      try{ window.__kspAddNotification && window.__kspAddNotification('greeting', text, title); }catch(e){}
      if(!isNativeApp()) webNotify(title, text, 'kspasem-' + kind);   // APK-ում համակարգային ծանուցումն արդեն եկել է
    }
    try{
      if(h >= 10 && h < 23 && localStorage.getItem('kspasemGreetMorning') !== key){
        localStorage.setItem('kspasemGreetMorning', key); deliver('morning');
      }
      if(h >= 23 && localStorage.getItem('kspasemGreetNight') !== key){
        localStorage.setItem('kspasemGreetNight', key); deliver('night');
      }
    }catch(e){}
  }

  function tick(){
    refreshAi();
    syncPastEvents();
    checkGreetings();
    refreshExact();
    schedule(false);
  }

  // Ծանուցումը հավելվածը բաց ժամանակ եկավ՝ ավելացնում ենք զանգակի ցանկում
  try{
    var LN0 = getLN();
    if(LN0 && LN0.addListener){
      LN0.addListener('localNotificationReceived', function(n){
        var x = n && n.extra; if(!x || !x.key) return;
        logEvent({ key: x.key, type: x.type || 'badge', title: x.title || n.title, body: n.body, at: new Date(x.at) });
      });
    }
  }catch(e){}

  tick();
  setupPush();
  setInterval(tick, 30000);
  window.addEventListener('online', function(){ refreshAi(); });
  document.addEventListener('visibilitychange', function(){ if(!document.hidden) tick(); });

  // Թույլտվությունը խնդրում ենք առաջին հպման ժամանակ
  var asked = false;
  function onFirstTap(){
    if(asked) return; asked = true;
    document.removeEventListener('click', onFirstTap, true);
    document.removeEventListener('touchend', onFirstTap, true);
    askPermission();
  }
  if(isNativeApp()){
    asked = true;                       // APK-ում հարցնում ենք անմիջապես բացվելիս, առանց հպման սպասելու
    setTimeout(askPermission, 800);
  } else {
    document.addEventListener('click', onFirstTap, true);
    document.addEventListener('touchend', onFirstTap, true);
  }

  // Վեբ տարբերակ (PWA)՝ service worker՝ օֆլայն աշխատելու և ծանուցումների համար
  if(!isNativeApp() && 'serviceWorker' in navigator && /^https?:$/.test(location.protocol)){
    navigator.serviceWorker.register('sw.js').catch(noop);
  }
})();