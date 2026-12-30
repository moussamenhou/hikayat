# حكايات · Hikayat

تعلّم الألمانية بقصص B1 حقيقية. موقع ثابت (HTML/CSS/JS بلا بناء) كيتنشر مباشرة على GitHub Pages.

## واش فيه

- **6 قصص** من الحياة الحقيقية فألمانيا، كل قصة **5 فصول**: أول نهار خدمة، البحث على دار، الطبيب، الإدارة، التكوين فالتمريض، والجيران.
- كل فصل: نص ألماني بمستوى B1، ترجمة عربية لكل فقرة، صوت (Web Speech API) لكل جملة، مفردات، نقطة لغوية، و3 أسئلة فهم.
- امتحان فآخر كل قصة (8 أسئلة).
- قاموس شخصي، وتقدّم كيتسجّل فـ localStorage.

## التشغيل محلياً

```bash
python3 -m http.server 8000
# http://localhost:8000
```

ما كاينش build ولا dependencies. أي سيرفر ثابت كيخدم.

## النشر

كل الملفات كتبدا من جذر الريبو: `index.html` فوق، ومعاه `assets/` و`data/`.

```bash
git add .
git commit -m "Hikayat"
git push origin main
```
من بعد: Settings → Pages → Source: `main` / root.

## البنية

```
index.html                 الواجهة (RTL عربية)
assets/css/style.css       كل التصميم
assets/js/app.js           الراوتر، القارئ، الصوت، التمارين، التقدّم
assets/fonts/              خطوط مستضافة محلياً (Newsreader, Alexandria, Plex Arabic, Noto Naskh)
data/stories.json          فهرس القصص
data/s1..s6.json           القصص
manifest.webmanifest + sw.js  باش يتثبّت على الهاتف ويخدم بلا إنترنت
```

## زيادة قصة جديدة

زيد ملف `data/s7.json` بنفس شكل الملفات اللي كاينين (chapters → paragraphs[de, ar], vocab, grammar, questions + test)، ومن بعد زيد سطر فـ `data/stories.json`.

## ملاحظة على الصوت

الصوت كيجي من الجهاز (`speechSynthesis`) بلا سيرفر. إلا ما كانش صوت ألماني مثبّت فالهاتف، الموقع كيقول ليك والقراءة كتبقى عادية.
