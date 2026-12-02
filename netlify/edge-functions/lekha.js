/* =========================================================================
   আদ দাওয়াহ — লেখার নিজস্ব পাতা: /lekha/<id>

   প্রতিটি লেখার আলাদা ঠিকানা, যাতে গুগল প্রতিটি লেখা আলাদা পাতা হিসেবে চেনে।
   index.html নিয়ে তার ভেতরে লেখার শিরোনাম, বিবরণ, canonical, ফেসবুক প্রিভিউ,
   Article তথ্য (JSON-LD) আর পুরো লেখাটি বসিয়ে পাঠানো হয়।
   বাকি কাজ (বুকমার্ক, শেয়ার ইত্যাদি) আগের মতো app.js করে।
   ========================================================================= */
import { loadContent, pageHTML, notFoundHTML } from '../lib/seo.js';

export default async (request, context) => {
  if (request.method !== 'GET' && request.method !== 'HEAD') return context.next();

  const url = new URL(request.url);
  const m = url.pathname.match(/^\/lekha\/([^/]+)(?:\/q(\d+))?(\/?)$/);
  if (!m) return context.next();

  // শেষে "/" থাকলে ছাড়া ঠিকানায় পাঠাই — একই লেখার দুটো ঠিকানা যেন না হয়
  if (m[3]) return Response.redirect(`${url.origin}${url.pathname.replace(/\/+$/, '')}${url.search}`, 301);

  const id = decodeURIComponent(m[1]);
  const page = await context.next();   // netlify.toml-এর rewrite → index.html
  if (!page.ok) return page;

  let data;
  try { data = await loadContent(url.origin); }
  catch (e) { console.error('কনটেন্ট লোড ব্যর্থ:', e); return page; }   // সাধারণ index.html-ই দেখাক

  const html = await page.text();
  const a = data.articles.find(x => x.id === id);
  const headers = new Headers(page.headers);
  headers.set('content-type', 'text/html; charset=utf-8');
  headers.set('cache-control', 'public, max-age=0, must-revalidate');
  headers.delete('content-length');
  headers.delete('etag');

  // লেখা না পেলে সাধারণ হোমপেজ দেখাই, তবে গুগলকে বলে দিই এটা ইনডেক্স না করতে।
  // (status 404 দিলে Netlify নিজের ৪০৪ পাতায় চলে যায়, তাই 200 + noindex)
  if (!a){
    headers.set('x-robots-tag', 'noindex');
    return new Response(notFoundHTML(html), { status: 200, headers });
  }
  return new Response(pageHTML(html, a, data), { status: 200, headers });
};

export const config = { path: '/lekha/*' };
