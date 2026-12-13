# OQVELLA ডেপ্লয় গাইড (Vercel বা Netlify)

## ১. ডেটাবেস (একবার)
1. neon.com-এ ফ্রি অ্যাকাউন্ট খুলে প্রজেক্ট বানান, রিজিয়ন Singapore।
2. SQL Editor-এ `database.sql` ফাইলের পুরো লেখা পেস্ট করে Run দিন।
3. Connect বাটন থেকে **pooled** connection string কপি করুন। এটাই `DATABASE_URL`।

## ২. GitHub
github.com-এ একটা **Private** repository বানিয়ে জিপের ভেতরের সব ফাইল আপলোড করুন। `.env` ফাইল কখনো আপলোড করবেন না।

## ৩. Environment Variables
| নাম | কী দেবেন |
|---|---|
| `DATABASE_URL` | Neon থেকে কপি করা লিংক |
| `ADMIN_EMAILS` | আপনার ইমেইল |
| `ADMIN_PASSWORD` | কমপক্ষে ১২ অক্ষর, অন্য কোথাও ব্যবহার করেননি এমন |
| `SESSION_SECRET` | কমপক্ষে ৩২টি এলোমেলো অক্ষর ও সংখ্যা |
| `CRON_SECRET` | আরেকটা আলাদা এলোমেলো লেখা, ৩২ অক্ষরের |
| `APP_URL` | সাইটের ঠিকানা, যেমন https://oqvella.vercel.app |

`ADMIN_PASSWORD`-এর বদলে কোনো কিছু কোডে লিখবেন না।

## ৪ক. Vercel
Add New → Project → GitHub repo Import → Environment Variables বসান → Deploy।
মনে রাখবেন: Vercel-এর ফ্রি (Hobby) প্ল্যান বাণিজ্যিক সাইটের জন্য নয়।

## ৪খ. Netlify
Add new project → Import from GitHub → Environment variables বসান → Deploy।

সেটিংস `vercel.json` ও `netlify.toml` ফাইলে দেওয়া আছে, হাতে কিছু বদলাতে হবে না।
Variable বদলালে আবার Deploy দিতে হবে।

## ৫. পরীক্ষা
`/admin`-এ লগইন করুন → Settings-এ Contact Email দিন → একটা প্রোডাক্ট Published করুন → Buy Now চাপুন → Dashboard-এ ক্লিক গোনা হয়েছে কিনা দেখুন।

## জেনে রাখুন
- ৫ বার ভুল পাসওয়ার্ড দিলে ১৫ মিনিট লগইন বন্ধ থাকে।
- পাসওয়ার্ড বদলালে সব পুরনো লগইন বাতিল হয়।
- AliExpress API key যোগ করলে দৈনিক দাম আপডেট চালু হবে। key ছাড়া কিছু বদলায় না।
- About, Privacy, Terms পেজের লেখা সাধারণ খসড়া, আইনি পরামর্শ নয়। পড়ে নিন।

## নিজের কম্পিউটারে
`.env.example` থেকে `.env` বানিয়ে: `npm install` তারপর `npm run dev`
