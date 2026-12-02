/* =========================================================================
   আদ দাওয়াহ — sitemap.xml

   প্রতিবার নতুন করে তৈরি হয়: হোমপেজ আর সব লেখার ঠিকানা।
   প্যানেলে নতুন লেখা দিলে deploy ছাড়াই এখানে চলে আসে।
   কোনো কারণে কনটেন্ট না পেলে সাইটের পুরনো sitemap.xml ফাইলটি যায়।
   ========================================================================= */
import { loadContent, sitemapXML } from '../lib/seo.js';

export default async (request, context) => {
  try{
    const data = await loadContent(new URL(request.url).origin);
    return new Response(sitemapXML(data), {
      headers: {
        'content-type': 'application/xml; charset=utf-8',
        'cache-control': 'public, max-age=0, must-revalidate',
      },
    });
  }catch(e){
    console.error('sitemap তৈরি ব্যর্থ:', e);
    return context.next();
  }
};

export const config = { path: '/sitemap.xml' };
