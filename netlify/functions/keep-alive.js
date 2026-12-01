/* =========================================================================
   আদ দাওয়াহ — Supabase keep-alive + সতর্কবার্তা (Netlify scheduled function)

   প্রতিদিন একবার নিজে থেকেই চলে (সময় netlify.toml-এ দেওয়া)।
     • Supabase-এর keep_alive() ফাংশন ডাকে — ডাটাবেসে ছোট একটা লেখা হয়,
       যাতে ফ্রি প্ল্যানের প্রজেক্ট pause না হয়।
     • ব্যর্থ হলে টেলিগ্রাম নোটিফিকেশন গ্রুপে সতর্কবার্তা পাঠায়।
       (সাধারণত এর মানে প্রজেক্ট pause হয়ে গেছে — Supabase ড্যাশবোর্ডে
       গিয়ে "Resume project" চাপতে হবে।)

   টেলিগ্রামের টোকেন ও চ্যাট আইডি আগের মতোই Netlify-র Environment
   variables (TG_BOT_TOKEN, TG_CHAT_ID) থেকে নেয় — নতুন কিছু বসাতে হবে না।
   ডাটাবেসের দিকটা supabase/schema-6.sql-এ।
   ========================================================================= */

// সাইটের assets/config.js-এর মতোই — এগুলো পাবলিক, গোপন কিছু নয়
const SUPA_URL = 'https://ozuhrensodudjrhqeibu.supabase.co';
const SUPA_KEY = 'sb_publishable_TOUBjDgHz5-DtS3CZE7TzA_99FEJPSD';

async function sendTelegram(text) {
  const token  = process.env.TG_BOT_TOKEN;
  const chatId = process.env.TG_CHAT_ID;
  if (!token || !chatId) {
    console.error('TG_BOT_TOKEN বা TG_CHAT_ID বসানো নেই — সতর্কবার্তা পাঠানো গেল না');
    return;
  }
  const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      chat_id: chatId,
      text,
      parse_mode: 'HTML',
      disable_web_page_preview: true,
    }),
  });
  if (!res.ok) console.error('টেলিগ্রাম:', res.status, await res.text());
}

async function ping() {
  // একবার ব্যর্থ হলে একটু থেমে আবার চেষ্টা — ক্ষণিকের নেটওয়ার্ক সমস্যায় যেন ভুল সতর্কবার্তা না যায়
  let lastError = '';
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const res = await fetch(`${SUPA_URL}/rest/v1/rpc/keep_alive`, {
        method: 'POST',
        headers: { apikey: SUPA_KEY, 'Content-Type': 'application/json' },
        body: '{}',
      });
      if (res.ok) return { ok: true, detail: await res.text() };
      lastError = `HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`;
    } catch (err) {
      lastError = String(err && err.cause ? `${err.message} (${err.cause.code || err.cause})` : err);
    }
    if (attempt === 1) await new Promise(r => setTimeout(r, 5000));
  }
  return { ok: false, detail: lastError };
}

exports.handler = async () => {
  const result = await ping();

  if (result.ok) {
    console.log('Supabase সক্রিয় আছে:', result.detail);
    return { statusCode: 200, body: 'ok' };
  }

  console.error('Supabase সাড়া দিচ্ছে না:', result.detail);
  await sendTelegram([
    '<b>⚠️ সতর্কতা: Supabase সাড়া দিচ্ছে না</b>',
    '',
    'সাইটের লগইন, প্রশ্ন ও পরিসংখ্যান হয়তো কাজ করছে না।',
    'সম্ভবত প্রজেক্ট pause হয়ে গেছে।',
    '',
    'করণীয়: supabase.com → Ad Dawah প্রজেক্ট → <b>Resume project</b>',
    '',
    `ত্রুটি: ${result.detail.replace(/</g, '&lt;')}`,
  ].join('\n'));

  return { statusCode: 200, body: 'alerted' };
};
