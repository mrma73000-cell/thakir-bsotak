'use strict';

/* ============================================================
   Thakir Bsotak — ذاكر بصوتك
   Web Speech API controller, bilingual UI, credits & Pro logic,
   flashcards, Anki CSV export, localStorage history.
   ============================================================ */

// Single configurable price constant
var PRO_PRICE_EGP = 79;
var PRO_DAYS = 30;

// Credit constants
var FREE_CREDITS = 5;

// Storage keys
var LS = {
  theme: 'tb_theme',
  lang: 'tb_lang',
  transcript: 'tb_transcript',
  speechLang: 'tb_speech_lang',
  user: 'tb_user',
  history: 'tb_history'
};

/* ---------------- Bilingual dictionary ---------------- */

var T = {
  en: {
    brandSub: 'Study with your voice',
    trialBadge: 'Free Trial: {n}/5 left',
    trialEmpty: 'Free Trial: 0/5 left',
    proActive: 'Pro Active (expires {date})',
    proExpired: 'Pro Expired',
    record: 'Start Recording',
    stop: 'Pause/Stop',
    recording: 'Recording...',
    clear: 'Clear',
    ready: 'Ready to record',
    listening: 'Listening... speak now',
    paused: 'Paused — recording stopped',
    stoppedReset: 'Ready to record',
    unsupported: 'Speech recognition is not supported in this browser. Please use Chrome or Edge on desktop/Android, or type your notes instead.',
    noSpeech: 'No speech detected. Please try again.',
    micError: 'Microphone access was blocked. Allow microphone permission and try again.',
    transcriptEmpty: 'Please record or type some content first.',
    emptyResult: 'No result yet. Choose a generation mode above.',
    generating: 'Generating... please wait',
    creditsLeft: '{n} credits left',
    outOfCredits: 'You have used all 5 free trial sessions.',
    proExpiredMsg: 'Your 30-day Pro subscription has expired.',
    upgradeTitle: 'Upgrade to Thakir Bsotak Pro',
    payPending: 'Request received. We will activate your Pro subscription shortly after verifying the payment.',
    payError: 'Could not send the request. Please try again.',
    fillRequired: 'Please fill all required fields.',
    copied: 'Copied to clipboard',
    savedHistory: 'Saved to history',
    csvDone: 'Anki CSV downloaded',
    noFlashcards: 'No flashcards to export.',
    historyEmpty: 'No saved sessions yet.',
    resultNotes: 'Structured Notes',
    resultQA: 'Exam Q&A',
    resultCards: 'Flashcards',
    resultFeynman: 'Feynman Gap Detector',
    netError: 'Generation failed. Check your connection and try again.',
    confirmClear: 'Clear the transcript?',
    delete: 'Delete',
    confirmDelete: 'Delete this session?',
    front: 'Question',
    back: 'Answer',
    searchPlaceholder: 'Search / بحث'
  },
  ar: {
    brandSub: 'ذاكر بصوتك',
    trialBadge: 'التجربة المجانية: متبقي {n}/5',
    trialEmpty: 'التجربة المجانية: 0/5',
    proActive: 'Pro مفعّل (ينتهي {date})',
    proExpired: 'انتهى اشتراك Pro',
    record: 'ابدأ التسجيل',
    stop: 'إيقاف',
    recording: 'جارٍ التسجيل...',
    clear: 'مسح',
    ready: 'جاهز للتسجيل',
    listening: 'أتحدث الآن... سجّل شرحك',
    paused: 'تم إيقاف التسجيل',
    stoppedReset: 'جاهز للتسجيل',
    unsupported: 'التعرف على الصوت غير مدعوم في هذا المتصفح. استخدم Chrome أو Edge على الكمبيوتر أو أندرويد، أو اكتب ملاحظاتك يدويًا.',
    noSpeech: 'لم يتم اكتشاف صوت. حاول مرة أخرى.',
    micError: 'تم حظر الوصول للمايكروفون. اسمح بالوصول وحاول مرة أخرى.',
    transcriptEmpty: 'من فضلك سجّل أو اكتب محتوى أولًا.',
    emptyResult: 'لا توجد نتيجة بعد. اختر نوع التوليد أعلاه.',
    generating: 'جارٍ التوليد... انتظر قليلًا',
    creditsLeft: 'متبقي {n} رصيد',
    outOfCredits: 'لقد استخدمت كل جلسات التجربة المجانية الخمس.',
    proExpiredMsg: 'انتهى اشتراكك لمدة ٣٠ يوم في Thakir Bsotak Pro.',
    upgradeTitle: 'ترقية إلى Thakir Bsotak Pro',
    payPending: 'تم إرسال طلبك. سيتم تفعيل اشتراك Pro بعد التحقق من الدفع.',
    payError: 'تعذر إرسال الطلب. حاول مرة أخرى.',
    fillRequired: 'من فضلك املأ كل الحقول المطلوبة.',
    copied: 'تم النسخ',
    savedHistory: 'تم الحفظ في السجل',
    csvDone: 'تم تنزيل ملف Anki CSV',
    noFlashcards: 'لا توجد فلاش كاردز للتنزيل.',
    historyEmpty: 'لا توجد جلسات محفوظة بعد.',
    resultNotes: 'ملاحظات منظمة',
    resultQA: 'أسئلة امتحان',
    resultCards: 'فلاش كاردز',
    resultFeynman: 'كاشف الفجوات (فاينمان)',
    netError: 'فشل التوليد. تحقق من الاتصال وحاول مرة أخرى.',
    confirmClear: 'مسح النص؟',
    delete: 'حذف',
    confirmDelete: 'حذف هذه الجلسة؟',
    front: 'السؤال',
    back: 'الإجابة',
    searchPlaceholder: 'بحث'
  }
};

/* ---------------- State helpers (localStorage-based, Supabase-ready) ----------------
   The user object mirrors the planned Supabase table:
   { email, free_credits, is_pro, pro_expires_at }
   Swap these two functions with DB reads/writes in V2.
------------------------------------------------------------------------------------ */

function getUser() {
  try {
    var raw = localStorage.getItem(LS.user);
    if (raw) {
      var u = JSON.parse(raw);
      if (typeof u.free_credits === 'number') return u;
    }
  } catch (e) { /* corrupted state: reset */ }
  var fresh = { email: null, free_credits: FREE_CREDITS, is_pro: false, pro_expires_at: null };
  localStorage.setItem(LS.user, JSON.stringify(fresh));
  return fresh;
}

function saveUser(u) {
  localStorage.setItem(LS.user, JSON.stringify(u));
}

function isProActive(u) {
  return !!(u && u.is_pro && u.pro_expires_at && new Date() < new Date(u.pro_expires_at));
}

function canGenerate(u) {
  return isProActive(u) || u.free_credits > 0;
}

function consumeCredit() {
  var u = getUser();
  if (isProActive(u)) return u; // Pro users have unlimited generations
  u.free_credits = Math.max(0, u.free_credits - 1);
  saveUser(u);
  return u;
}

/* ---------------- i18n ---------------- */

var uiLang = localStorage.getItem(LS.lang) || 'en';
function t(key, vars) {
  var s = (T[uiLang] && T[uiLang][key]) || T.en[key] || key;
  if (vars) {
    Object.keys(vars).forEach(function (k) {
      s = s.replace('{' + k + '}', vars[k]);
    });
  }
  return s;
}

function applyLang() {
  var html = document.documentElement;
  if (uiLang === 'ar') {
    html.lang = 'ar';
    html.dir = 'rtl';
  } else {
    html.lang = 'en';
    html.dir = 'ltr';
  }
  document.querySelectorAll('[data-ar][data-en]').forEach(function (el) {
    el.textContent = uiLang === 'ar' ? el.getAttribute('data-ar') : el.getAttribute('data-en');
  });
  document.getElementById('btn-lang').textContent = uiLang === 'ar' ? 'EN' : 'ع';
  var search = document.getElementById('history-search');
  if (search) search.placeholder = t('searchPlaceholder');
  renderCreditBadge();
}

/* ---------------- Theme ---------------- */

function applyTheme(theme) {
  document.documentElement.classList.toggle('dark', theme === 'dark');
  document.getElementById('btn-theme').textContent = theme === 'dark' ? '☀️' : '🌙';
  localStorage.setItem(LS.theme, theme);
}

/* ---------------- Credit badge ---------------- */

function renderCreditBadge() {
  var u = getUser();
  var badge = document.getElementById('credit-badge');
  badge.classList.remove('pro', 'expired');
  if (isProActive(u)) {
    badge.classList.add('pro');
    var d = new Date(u.pro_expires_at);
    var dateStr = d.toISOString().slice(0, 10);
    badge.textContent = t('proActive', { date: dateStr });
  } else if (u.is_pro && u.pro_expires_at && new Date() >= new Date(u.pro_expires_at)) {
    badge.classList.add('expired');
    badge.textContent = t('proExpired');
  } else {
    badge.textContent = u.free_credits > 0
      ? t('trialBadge', { n: u.free_credits })
      : t('trialEmpty');
  }
}

/* ---------------- Web Speech API ---------------- */

var recognition = null;
var isRecording = false;
var finalTranscript = '';
var speechLang = localStorage.getItem(LS.speechLang) || 'ar-EG';

var SR = window.SpeechRecognition || window.webkitSpeechRecognition;

function initRecognition() {
  var r = new SR();
  r.continuous = true;
  r.interimResults = true;
  r.maxAlternatives = 1;
  // For "mixed" mode we keep the recognition locale as Egyptian Arabic,
  // which handles code-switched English technical terms best.
  r.lang = speechLang === 'en-US' ? 'en-US' : 'ar-EG';

  r.onresult = function (e) {
    var interim = '';
    for (var i = e.resultIndex; i < e.results.length; i++) {
      var res = e.results[i];
      if (res.isFinal) {
        finalTranscript += res[0].transcript.trim() + ' ';
      } else {
        interim += res[0].transcript;
      }
    }
    var ta = document.getElementById('transcript');
    ta.value = (finalTranscript + interim).trimStart();
    saveTranscript(ta.value);
    var inter = document.getElementById('interim');
    if (interim) {
      inter.hidden = false;
      inter.textContent = interim;
    } else {
      inter.hidden = true;
    }
  };

  r.onerror = function (e) {
    var msg = e.error === 'not-allowed' || e.error === 'service-not-allowed'
      ? t('micError')
      : e.error === 'no-speech' ? t('noSpeech') : t('netError');
    setStatus(msg, true);
    stopRecording(true);
  };

  r.onend = function () {
    if (isRecording) {
      // Chrome auto-stops after silence; restart to keep continuous capture
      try { r.start(); } catch (err) { isRecording = false; syncRecordUI(); }
    } else {
      syncRecordUI();
    }
  };

  return r;
}

function startRecording() {
  if (!SR) {
    setStatus(t('unsupported'), true);
    return;
  }
  finalTranscript = document.getElementById('transcript').value;
  if (!recognition) recognition = initRecognition();
  else recognition.lang = speechLang === 'en-US' ? 'en-US' : 'ar-EG';
  try { recognition.start(); } catch (e) { /* already started */ }
  isRecording = true;
  syncRecordUI();
  setStatus(t('listening'));
}

function stopRecording(silent) {
  isRecording = false;
  if (recognition) {
    try { recognition.stop(); } catch (e) { /* ignore */ }
  }
  syncRecordUI();
  if (!silent) setStatus(t('paused'));
}

function syncRecordUI() {
  var btn = document.getElementById('btn-record');
  var label = document.getElementById('record-label');
  var stopBtn = document.getElementById('btn-stop');
  btn.classList.toggle('recording', isRecording);
  label.textContent = isRecording ? t('recording') : t('record');
  stopBtn.disabled = !isRecording;
}

function saveTranscript(val) {
  localStorage.setItem(LS.transcript, val);
}

function setStatus(msg, isError) {
  var el = document.getElementById('recording-status');
  el.textContent = msg;
  el.style.color = isError ? 'var(--danger)' : '';
}

/* ---------------- API calls ---------------- */

function generate(mode) {
  var transcript = document.getElementById('transcript').value.trim();
  if (!transcript) {
    showToast(t('transcriptEmpty'), true);
    return;
  }
  var u = getUser();
  if (!canGenerate(u)) {
    openUpgradeModal();
    return;
  }

  setModeButtons(true);
  renderResult(mode, '<p class="muted">' + escapeHtml(t('generating')) + '</p>', null);
  document.getElementById('result-card').scrollIntoView({ behavior: 'smooth', block: 'nearest' });

  var langInstruction;
  if (speechLang === 'en-US') langInstruction = 'The transcript is in English. Respond in English.';
  else if (speechLang === 'mixed') langInstruction = 'The transcript mixes Egyptian Arabic and English. Respond in the same mixed style: keep all English technical/scientific terms in English exactly as spoken, connect them with Egyptian Arabic prose.';
  else langInstruction = 'The transcript is in Egyptian Arabic. Respond in Modern Standard Arabic (فصحى) while keeping any English technical/scientific terms in English.';

  fetch('/api/generate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ mode: mode, transcript: transcript, langInstruction: langInstruction })
  })
    .then(function (res) {
      if (!res.ok) return res.json().catch(function () { return {}; }).then(function (body) {
        throw new Error(body.error || 'HTTP ' + res.status);
      });
      return res.json();
    })
    .then(function (data) {
      consumeCredit();
      renderCreditBadge();
      var flashcards = null;
      if (mode === 'flashcards') {
        flashcards = data.flashcards;
        document.getElementById('btn-download-csv').hidden = !flashcards || !flashcards.length;
      } else {
        document.getElementById('btn-download-csv').hidden = true;
      }
      renderResult(mode, data.html, flashcards);
    })
    .catch(function (err) {
      console.error(err);
      renderResult(mode, '<p class="upgrade-reason">' + escapeHtml(t('netError')) + '</p>', null);
    })
    .finally(function () {
      setModeButtons(false);
    });
}

function setModeButtons(disabled) {
  document.querySelectorAll('.mode-btn').forEach(function (b) { b.disabled = disabled; });
}

/* ---------------- Result rendering ---------------- */

var currentMode = null;
var currentFlashcards = null;
var currentTitle = '';

function renderResult(mode, html, flashcards) {
  currentMode = mode;
  currentFlashcards = flashcards || null;
  currentTitle = t('result' + mode.charAt(0).toUpperCase() + mode.slice(1));

  document.getElementById('result-card').hidden = false;
  document.getElementById('result-title').textContent = currentTitle;

  var body = document.getElementById('result-body');
  body.innerHTML = html;

  if (mode === 'flashcards' && currentFlashcards) renderFlashcards(body, currentFlashcards);
}

function renderFlashcards(container, cards) {
  var grid = document.createElement('div');
  grid.className = 'flashcards-grid';
  cards.forEach(function (c) {
    var card = document.createElement('button');
    card.type = 'button';
    card.className = 'flashcard';
    card.innerHTML =
      '<span class="fc-label"></span><span class="fc-text"></span>';
    card.querySelector('.fc-label').textContent = t('front');
    card.querySelector('.fc-text').textContent = c.front;
    var flipped = false;
    card.addEventListener('click', function () {
      flipped = !flipped;
      card.querySelector('.fc-label').textContent = flipped ? t('back') : t('front');
      card.querySelector('.fc-text').textContent = flipped ? c.back : c.front;
    });
    grid.appendChild(card);
  });
  container.appendChild(grid);
}

/* ---------------- Anki CSV export ---------------- */

function ankiCsv(cards) {
  return cards
    .map(function (c) {
      return [c.front, c.back].map(function (v) {
        return '"' + String(v || '').replace(/"/g, '""') + '"';
      }).join(';');
    })
    .join('\n');
}

function downloadCsv(cards, filename) {
  if (!cards || !cards.length) {
    showToast(t('noFlashcards'), true);
    return;
  }
  var blob = new Blob(['\ufeff' + ankiCsv(cards)], { type: 'text/csv;charset=utf-8' });
  var a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  URL.revokeObjectURL(a.href);
  showToast(t('csvDone'));
}

/* ---------------- History ---------------- */

function getHistory() {
  try { return JSON.parse(localStorage.getItem(LS.history)) || []; }
  catch (e) { return []; }
}

function saveSession() {
  if (!currentMode || currentFlashcards === undefined) return;
  var html = document.getElementById('result-body').innerHTML;
  if (!html || !document.getElementById('result-title').textContent) return;
  var item = {
    id: 'tb_' + Date.now(),
    title: currentTitle,
    mode: currentMode,
    timestamp: new Date().toISOString(),
    transcript: document.getElementById('transcript').value,
    html: html,
    flashcards: currentFlashcards
  };
  var h = getHistory();
  h.unshift(item);
  localStorage.setItem(LS.history, JSON.stringify(h.slice(0, 100)));
  showToast(t('savedHistory'));
}

function renderHistory() {
  var list = document.getElementById('history-list');
  var q = (document.getElementById('history-search').value || '').toLowerCase();
  var h = getHistory().filter(function (item) {
    return !q ||
      (item.title || '').toLowerCase().indexOf(q) !== -1 ||
      (item.transcript || '').toLowerCase().indexOf(q) !== -1;
  });
  list.innerHTML = '';
  if (!h.length) {
    list.innerHTML = '<p class="empty-note">' + escapeHtml(t('historyEmpty')) + '</p>';
    return;
  }
  h.forEach(function (item) {
    var d = document.createElement('div');
    d.className = 'history-item';
    var dt = new Date(item.timestamp);
    d.innerHTML =
      '<div class="hi-title"></div>' +
      '<div class="hi-meta"></div>';
    d.querySelector('.hi-title').textContent = item.title;
    d.querySelector('.hi-meta').textContent =
      dt.toLocaleString(uiLang === 'ar' ? 'ar-EG' : 'en-US') + ' — ' + item.mode;
    d.addEventListener('click', function () { openSession(item); });
    d.addEventListener('contextmenu', function (ev) {
      ev.preventDefault();
      if (confirm(t('confirmDelete'))) {
        var all = getHistory().filter(function (x) { return x.id !== item.id; });
        localStorage.setItem(LS.history, JSON.stringify(all));
        renderHistory();
      }
    });
    list.appendChild(d);
  });
}

function openSession(item) {
  document.getElementById('session-title').textContent = item.title;
  var body = document.getElementById('session-body');
  body.innerHTML = item.html;
  var csvBtn = document.getElementById('btn-download-session-csv');
  csvBtn.hidden = !(item.flashcards && item.flashcards.length);
  csvBtn.onclick = function () { downloadCsv(item.flashcards, 'thakir-anki-' + item.id + '.csv'); };
  openModal('modal-session');
}

/* ---------------- Upgrade modal ---------------- */

function openUpgradeModal() {
  var u = getUser();
  var reason = document.getElementById('upgrade-reason');
  if (u.is_pro && u.pro_expires_at && new Date() >= new Date(u.pro_expires_at)) {
    reason.textContent = t('proExpiredMsg');
  } else {
    reason.textContent = t('outOfCredits');
  }
  openModal('modal-upgrade');
}

function openModal(id) {
  closeAllModals();
  document.getElementById(id).hidden = false;
}

function closeAllModals() {
  document.querySelectorAll('.modal-backdrop').forEach(function (m) {
    m.hidden = true;
  });
}

/* ---------------- Payment form (logs a pending activation request) ---------------- */

function submitPaymentRequest(e) {
  e.preventDefault();
  var form = e.target;
  if (!form.checkValidity()) {
    document.getElementById('payment-status').textContent = t('fillRequired');
    return;
  }
  var data = {
    email: form.email.value.trim(),
    method: form.method.value,
    sender: form.sender.value.trim(),
    notes: form.notes.value.trim(),
    price: PRO_PRICE_EGP,
    days: PRO_DAYS,
    status: 'pending',
    created_at: new Date().toISOString()
  };
  // V1: queue locally. V2: POST to a Supabase edge function instead.
  try {
    var q = JSON.parse(localStorage.getItem('tb_payment_requests') || '[]');
    q.push(data);
    localStorage.setItem('tb_payment_requests', JSON.stringify(q));
    document.getElementById('payment-status').textContent = t('payPending');
    form.reset();
  } catch (err) {
    document.getElementById('payment-status').textContent = t('payError');
  }
}

/* ---------------- Toast ---------------- */

var toastTimer = null;
function showToast(msg, isError) {
  var el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.toggle('error', !!isError);
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(function () { el.hidden = true; }, 2600);
}

function escapeHtml(s) {
  return String(s || '').replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  });
}

/* ---------------- Wire up ---------------- */

document.addEventListener('DOMContentLoaded', function () {
  applyTheme(localStorage.getItem(LS.theme) || 'light');
  applyLang();

  // Restore transcript
  var ta = document.getElementById('transcript');
  ta.value = localStorage.getItem(LS.transcript) || '';
  ta.addEventListener('input', function () { saveTranscript(ta.value); });

  // Header
  document.getElementById('btn-theme').addEventListener('click', function () {
    var dark = !document.documentElement.classList.contains('dark');
    applyTheme(dark ? 'dark' : 'light');
  });
  document.getElementById('btn-lang').addEventListener('click', function () {
    uiLang = uiLang === 'ar' ? 'en' : 'ar';
    localStorage.setItem(LS.lang, uiLang);
    applyLang();
  });

  // Speech language selector
  document.querySelectorAll('.lang-btn').forEach(function (b) {
    b.classList.toggle('active', b.getAttribute('data-lang') === speechLang);
    b.addEventListener('click', function () {
      speechLang = b.getAttribute('data-lang');
      localStorage.setItem(LS.speechLang, speechLang);
      document.querySelectorAll('.lang-btn').forEach(function (x) {
        x.classList.toggle('active', x === b);
      });
      if (isRecording) { stopRecording(); startRecording(); }
    });
  });

  // Recorder
  document.getElementById('btn-record').addEventListener('click', function () {
    if (isRecording) stopRecording();
    else startRecording();
  });
  document.getElementById('btn-stop').addEventListener('click', function () { stopRecording(); });
  document.getElementById('btn-clear').addEventListener('click', function () {
    if (confirm(t('confirmClear'))) {
      ta.value = '';
      finalTranscript = '';
      saveTranscript('');
      document.getElementById('interim').hidden = true;
      setStatus(t('ready'));
    }
  });

  // Mode buttons
  document.querySelectorAll('.mode-btn').forEach(function (b) {
    b.addEventListener('click', function () { generate(b.getAttribute('data-mode')); });
  });

  // Result actions
  document.getElementById('btn-close-result').addEventListener('click', function () {
    document.getElementById('result-card').hidden = true;
  });
  document.getElementById('btn-download-csv').addEventListener('click', function () {
    downloadCsv(currentFlashcards, 'thakir-bsotak-anki.csv');
  });
  document.getElementById('btn-save-session').addEventListener('click', saveSession);

  // History
  document.getElementById('btn-history').addEventListener('click', function () {
    renderHistory();
    openModal('modal-history');
  });

  // Escape closes the active modal
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') closeAllModals();
  });
  document.getElementById('history-search').addEventListener('input', renderHistory);

  // Upgrade modal
  document.querySelectorAll('#modal-upgrade .modal-close').forEach(function (b) {
    b.addEventListener('click', closeAllModals);
  });
  document.querySelectorAll('#modal-history .modal-close').forEach(function (b) {
    b.addEventListener('click', closeAllModals);
  });
  document.querySelectorAll('#modal-session .modal-close').forEach(function (b) {
    b.addEventListener('click', closeAllModals);
  });
  document.getElementById('payment-form').addEventListener('submit', submitPaymentRequest);

  // Copy buttons
  document.querySelectorAll('[data-copy]').forEach(function (b) {
    b.addEventListener('click', function () {
      var val = b.getAttribute('data-copy');
      if (navigator.clipboard) navigator.clipboard.writeText(val);
      showToast(t('copied'));
    });
  });

  // Close modals on backdrop click
  document.querySelectorAll('.modal-backdrop').forEach(function (bd) {
    bd.addEventListener('click', function (e) {
      if (e.target === bd) closeAllModals();
    });
  });

  renderCreditBadge();
  setStatus(t('ready'));
});
