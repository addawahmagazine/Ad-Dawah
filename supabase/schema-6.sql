/* =========================================================================
   আদ দাওয়াহ — supabase/schema-6.sql
   Keep-alive: প্রজেক্ট যেন pause না হয়

   ফ্রি প্ল্যানে কিছুদিন কোনো কার্যকলাপ না থাকলে Supabase প্রজেক্ট pause
   করে দেয়। আগে শুধু একটা টেবিল পড়া হতো — তাতে কাজ হয়নি (নভেম্বর ২০২৬-এ
   প্রজেক্ট pause হয়ে গিয়েছিল)। এখন প্রতিদিন ডাটাবেসে একটা ছোট লেখা হয়।

   keep_alive() ফাংশনটি এক সারির একটা টেবিলে শুধু সময় হালনাগাদ করে।
   এর বাইরে কিছু লেখা বা পড়ার অনুমতি দেয় না।

   ডাকে দুই জায়গা থেকে:
     • GitHub Actions  (.github/workflows/keep-alive.yml)
     • Netlify scheduled function (netlify/functions/keep-alive.js) —
       ব্যর্থ হলে টেলিগ্রাম গ্রুপে সতর্কবার্তা পাঠায়
   ========================================================================= */

create table if not exists public.keep_alive (
  id        smallint primary key default 1 check (id = 1),
  pinged_at timestamptz not null default now(),
  pings     bigint not null default 0
);

alter table public.keep_alive enable row level security;

create or replace function public.keep_alive()
returns timestamptz
language plpgsql
security definer
set search_path = public
as $$
declare
  t timestamptz;
begin
  insert into public.keep_alive (id, pinged_at, pings)
  values (1, now(), 1)
  on conflict (id)
  do update set pinged_at = now(), pings = public.keep_alive.pings + 1
  returning pinged_at into t;
  return t;
end;
$$;

grant execute on function public.keep_alive() to anon, authenticated;
