<div dir="rtl">

# תשתית: frontend, backend, מסד נתונים וסביבות

בשלב הזה FRESHLOOP עוברת מאפליקציה שרצה רק בדפדפן לאפליקציה עם שרת ומסד נתונים. יש לה שתי סביבות נפרדות: **production** למשתמשים, ו-**dev** לפיתוח ולבדיקות.

## 1. המבנה

```
freshloop/
├── frontend/   האפליקציה (HTML, CSS, JavaScript) + שרת סטטי קטן
├── backend/    שרת API ב-Node.js שמתחבר למסד הנתונים
└── db/         schema.sql: הטבלאות של מסד הנתונים
```

- **frontend**: האפליקציה עצמה. `server.js` מגיש את הקבצים, ובנוסף את `/config.js`, שאומר לאפליקציה לאיזה backend לפנות בסביבה שלה. אם פותחים את האפליקציה בלי שרת (למשל עם `python3 -m http.server`), היא ממשיכה לעבוד כמו קודם, עם הנתונים בדפדפן.
- **backend**: שרת API. כרגע יש בו נקודה אחת, `GET /api/health`, שמחזירה:
  - באיזו סביבה השרת רץ,
  - מאיזה commit הוא נבנה,
  - האם מסד הנתונים עונה והאם כל 5 הטבלאות קיימות.
- **db**: מסד נתונים Postgres ב-**Neon**, עם 5 טבלאות: `users`, `items`, `receipts`, `history`, `notifications`. הטבלאות שומרות את אותם נתונים שהאפליקציה שומרת היום בדפדפן, ובודקות את אותם כללים של המוצר. למשל:
  - כמות לא יכולה להיות שלילית.
  - לתאריך תפוגה חייב להיות מקור.
  - מוצרים לא נמחקים אוטומטית כשעבר התאריך.

## 2. ארבע סביבות

| | production | dev |
|---|---|---|
| ענף ב-GitHub | `main` | `dev` |
| ענף ב-Neon | `production` | `dev` (נוצר מ-production) |
| שירות frontend ב-Railway | ✓ | ✓ |
| שירות backend ב-Railway | ✓ | ✓ |

כל סביבה מחוברת רק לחלקים שלה:

- ה-frontend של dev פונה רק ל-backend של dev.
- ה-backend של dev מתחבר רק לענף `dev` ב-Neon.
- ה-backend מקבל בקשות מדפדפן רק מה-frontend של אותה סביבה (CORS עם `FRONTEND_URL`, אף פעם לא `*`).

כך שום דבר שנבדק ב-dev לא נוגע בנתונים של production.

## 3. איך עובדים עם הענפים

1. כל פיצ'ר חדש נפתח בענף משלו, שיוצא מ-`dev` (למשל `feature/backend`).
2. מסיימים, מריצים את כל הבדיקות, ופותחים **Pull Request ל-`dev`**.
3. אחרי המיזוג, Railway מעלה את הגרסה החדשה לסביבת dev. בודקים שם שהכול עובד: `/api/health` מחזיר `"status":"ok"`, ובמסך הפרופיל כתוב "השרת ומסד הנתונים מחוברים".
4. כשסביבת dev תקינה, פותחים **Pull Request נפרד מ-`dev` ל-`main`**, ו-Railway מעלה את הגרסה ל-production.

## 4. מה כבר נעשה

- [x] ענף `dev` ב-GitHub, לצד `main`.
- [x] פרויקט `freshloop` ב-Neon (בחשבון שלי), עם הענפים `production` ו-`dev`. הטבלאות נוצרו מ-`db/schema.sql` דרך ה-SQL Editor.
- [x] פיצול הקוד ל-`frontend/` ול-`backend/`.
- [x] backend עם `/api/health`, בדיקת מסד הנתונים ו-CORS לסביבה אחת בלבד.
- [x] במסך הפרופיל מופיעה הסביבה ומצב השרת.
- [x] קובצי הגדרות ל-Railway (`railway.json` בכל תיקייה) וקובצי `.env.example`.
- [x] בדיקות אוטומטיות (ראו סעיף 6).
- [x] **העלאה ל-Railway** (20.12.2026): פרויקט `grand-victory` עם שתי סביבות, ושני שירותים בכל אחת. כל הסביבות פועלות, ו-`/api/health` מחזיר `status: ok` ומסד נתונים מחובר עם כל 5 הטבלאות.

### הכתובות

| | production | dev |
|---|---|---|
| frontend | https://frontend-production-4f04aae1.up.railway.app | https://fronted-dev.up.railway.app |
| backend | https://backend-prod-production-fe9bea02.up.railway.app | https://backend-dev-9c1dc569.up.railway.app |
| בדיקת שרת | [`/api/health`](https://backend-prod-production-fe9bea02.up.railway.app/api/health) | [`/api/health`](https://backend-dev-9c1dc569.up.railway.app/api/health) |
| ענף ב-GitHub | `main` | `dev` |
| ענף ב-Neon | `production` | `dev` |

> ב-Railway שירות שייך לכל הפרויקט, ולכן אי אפשר ליצור שני שירותים באותו שם. השירות של ה-backend נקרא `backend` בסביבת dev ו-`backend-prod` בסביבת production. ההגדרות שלהם זהות, חוץ מהענף ומהמשתנים.

## 5. הגדרת Railway (כך הוגדר)

1. נכנסים ל-railway.com עם חשבון GitHub ‏(`malkaazaiza-stack`) ‏← **New Project** ← **Deploy from GitHub repo** ← `freshloop`.
2. יוצרים **שני שירותים** מאותו מאגר:
   - `backend`: ב-**Settings ← Root Directory** כותבים `backend`.
   - `frontend`: ב-**Settings ← Root Directory** כותבים `frontend`.
3. בכל שירות, ב-**Settings ← Networking**, לוחצים **Generate Domain**.
4. בפרויקט יש סביבת `production`. מוסיפים סביבה בשם `dev`: ‏**Environments ← New Environment**.
5. בכל סביבה מגדירים לכל שירות מאיזה ענף ב-GitHub הוא נבנה (**Settings ← Source ← Branch**):
   - ב-production: ‏`main`.
   - ב-dev: ‏`dev`.
6. משתנים (**Variables**) לכל שירות בכל סביבה:

| שירות | משתנה | ערך |
|---|---|---|
| backend | `APP_ENV` | `production` / `dev` |
| backend | `DATABASE_URL` | ה-connection string של הענף המתאים ב-Neon (**Connect** במסך הענף) |
| backend | `FRONTEND_URL` | הכתובת של ה-frontend **באותה סביבה** |
| backend | `OPENAI_API_KEY` | מפתח של OpenAI, לעוזר ה-AI (ראו [assistant.md](assistant.md)) |
| frontend | `APP_ENV` | `production` / `dev` |
| frontend | `API_URL` | הכתובת של ה-backend **באותה סביבה** |

> ⚠️ ה-connection string הוא כמו סיסמה. מדביקים אותו רק ב-Variables של Railway. לא שולחים אותו בצ'אט ולא שומרים אותו בקובץ במאגר. בקובץ `.gitignore` מוגדר שקובצי `.env` לא נכנסים ל-Git.

**בעיות שהיו בהגדרה ואיך פתרנו אותן:**
- **"Railpack failed to prepare the build":** ב-Root Directory נכתב שם תיקייה עם שגיאת כתיב. השם צריך להיות בדיוק `frontend` או `backend`.
- **משתנה שהשם שלו כולל את הערך:** כשמדביקים שורה בצורה `DATABASE_URL=postgresql://...` בשדה של השם, נוצר משתנה עם שם שגוי. הפתרון הוא להדביק את השורה ב-**Raw Editor**.
- **`&channel_binding=require`:** מוחקים את החלק הזה מסוף ה-connection string שמקבלים מ-Neon.

Railway בודק את `/api/health` אחרי כל העלאה (`healthcheckPath` ב-`backend/railway.json`). אם מסד הנתונים לא מחובר או שחסרה טבלה, הבדיקה נכשלת והגרסה החדשה לא עולה.

## 6. בדיקות

| איפה | איך מריצים | מה נבדק |
|---|---|---|
| `backend/test/` | `cd backend && npm test` | **8 בדיקות**: health תקין, טבלאות חסרות, אין מסד נתונים, הודעות שגיאה של מסד הנתונים לא נחשפות, CORS רק ל-frontend של אותה סביבה |
| `frontend/tests/server.test.js` | `cd frontend && npm test` | **5 בדיקות**: `config.js`, אי אפשר לצאת מהתיקייה עם `../`, קבצים פרטיים (`server.js`, `.env`, `.git`) לא מוגשים |
| `frontend/tests/` | פותחים `/tests/` בדפדפן | **65 בדיקות**, כולל 4 חדשות למצב השרת |

בנוסף בדקתי את כל השרשרת על Postgres אמיתי עם הטבלאות מ-`schema.sql`:

- frontend ← backend ← מסד נתונים: במסך הפרופיל הופיע "סביבה: dev · השרת ומסד הנתונים מחוברים".
- כשמחקתי טבלה, `/api/health` החזיר 503 וציין איזו טבלה חסרה.
- בקשה מכתובת אחרת לא קיבלה הרשאת CORS.
- axe: ‏0 בעיות נגישות ב-12 מסכים.

## 7. החלטות

- **שרת בלי framework**: גם ה-frontend וגם ה-backend משתמשים רק ב-`node:http` של Node. התלות היחידה היא `pg`, החיבור ל-Postgres. פחות תלויות אומר פחות דברים שיכולים להישבר ופחות סיכוני אבטחה.
- **`/config.js` בזמן ריצה**: אותם קבצים בדיוק רצים ב-dev וב-production. רק המשתנים ב-Railway משתנים, ואין שלב build.
- **ה-backend עוד לא שומר מוצרים**: הנתונים עדיין נשמרים בדפדפן. כדי להעביר אותם לשרת צריך קודם הרשמה והתחברות בצד השרת (סיסמאות מוצפנות ב-bcrypt), וזה השלב הבא.

</div>
