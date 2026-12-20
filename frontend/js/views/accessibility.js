// Accessibility statement (Israeli Equal Rights for Persons with Disabilities regulations,
// Israeli Standard 5568 / WCAG AA). Reachable signed in or signed out.
import { icon } from '../icons.js';
import { esc } from '../ui.js';
import { t, getLang } from '../i18n.js';
import { formatDate } from '../dates.js';
import { openA11yMenu } from '../a11y.js';
import { A11Y_CONTACT, A11Y_LAST_UPDATED } from '../config/accessibility.js';

const TEXT = {
  he: {
    intro:
      'FRESHLOOP מאמינה שכל אחד ואחת צריכים להיות מסוגלים לנהל את המזון בבית בקלות. השקענו מאמץ כדי שהאפליקציה תהיה נוחה לשימוש גם לאנשים עם מוגבלות.',
    levelTitle: 'רמת הנגישות',
    level:
      'האפליקציה הותאמה לפי תקן ישראלי 5568, המבוסס על הנחיות WCAG ברמה AA. זו גרסה ראשונה (MVP) של פרויקט אקדמי, והבדיקה נעשתה בכלי בדיקה אוטומטי (axe) ובבדיקה ידנית עם מקלדת.',
    doneTitle: 'מה נעשה באפליקציה',
    done: [
      'ניגודיות צבעים של 4.5:1 לפחות לטקסט, ו-3:1 לגבולות של שדות.',
      'לכל כפתור יש שם שקורא מסך מקריא, גם לכפתורים שיש בהם רק אייקון.',
      'אפשר להשתמש בכל האפליקציה עם מקלדת, כולל קישור "דילוג לתוכן הראשי". בחלונות קופצים הפוקוס נשאר בתוך החלון וחוזר למקום הקודם כשסוגרים אותו.',
      'במעבר בין מסכים, הפוקוס עובר לכותרת של המסך החדש.',
      'הודעות ושינויים בסטטוס מוקראים לקוראי מסך.',
      'תפריט נגישות: הגדלת טקסט, ניגודיות גבוהה, הדגשת קישורים ועצירת אנימציות.',
      'האנימציות נעצרות גם כשבמכשיר מופעלת ההגדרה "הפחתת תנועה".',
      'מידע לא מועבר רק באמצעות צבע: לכל סטטוס של מוצר יש גם טקסט.',
    ],
    limitsTitle: 'מגבלות ידועות',
    limits: [
      'זיהוי הטקסט מתמונה של קבלה (OCR) לא תמיד מדויק. אפשר תמיד לתקן את הפרטים או להוסיף מוצר ידנית.',
      'עדיין לא בדקנו את האפליקציה עם משתמשים עם מוגבלות, ולא בדקנו אותה עד הסוף עם VoiceOver ו-TalkBack.',
    ],
    contactTitle: 'פנייה בנושא נגישות',
    contact: 'נתקלתם בבעיית נגישות? נשמח לשמוע ולתקן. רכזת הנגישות:',
    missing: 'פרטי ההתקשרות יתווספו לפני הפרסום.',
    updated: 'עדכון אחרון של ההצהרה:',
  },
  en: {
    intro:
      'FRESHLOOP believes everyone should be able to manage the food at home easily. We have worked to make the app comfortable to use for people with disabilities too.',
    levelTitle: 'Accessibility level',
    level:
      'The app was adapted to Israeli Standard 5568, which is based on the WCAG guidelines at level AA. This is the first version (MVP) of an academic project. It was checked with an automated tool (axe) and by hand with a keyboard.',
    doneTitle: 'What we did',
    done: [
      'Colour contrast of at least 4.5:1 for text and 3:1 for form borders.',
      'Every button has a name that screen readers read out, including icon-only buttons.',
      'The whole app works with a keyboard, including a "Skip to main content" link. In pop-up sheets focus stays inside the sheet and returns to where it was when it closes.',
      'When you move to another screen, focus moves to its title.',
      'Messages and status changes are read out to screen readers.',
      'Accessibility menu: larger text, high contrast, highlighted links and no animations.',
      'Animations also stop when the device\'s "reduce motion" setting is on.',
      'Information is never shown by colour alone: every product status also has text.',
    ],
    limitsTitle: 'Known limitations',
    limits: [
      'Reading text from a receipt photo (OCR) is not always accurate. You can always fix the details or add a product by hand.',
      'We have not yet tested the app with users with disabilities, or fully with VoiceOver and TalkBack.',
    ],
    contactTitle: 'Contact us about accessibility',
    contact: 'Found an accessibility problem? We would like to hear about it and fix it. Accessibility coordinator:',
    missing: 'Contact details will be added before the app is published.',
    updated: 'Statement last updated:',
  },
};

const list = (items) => `<ul class="statement-list">${items.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`;

export function render(el) {
  const lang = getLang();
  const s = TEXT[lang] || TEXT.en;
  const c = A11Y_CONTACT;
  const contactLines = [
    `<li>${esc(c.name[lang] || c.name.en)}</li>`,
    c.email ? `<li><a class="text-link" href="mailto:${esc(c.email)}" dir="ltr">${esc(c.email)}</a></li>` : '',
    c.phone ? `<li><a class="text-link" href="tel:${esc(c.phone)}" dir="ltr">${esc(c.phone)}</a></li>` : '',
    !c.email && !c.phone ? `<li class="muted">${esc(s.missing)}</li>` : '',
  ].join('');

  el.innerHTML = `
    <header class="page-head"><div><h1>${esc(t('a11y.statement.title'))}</h1></div></header>
    <article class="card statement">
      <p>${esc(s.intro)}</p>
      <h2>${esc(s.levelTitle)}</h2>
      <p>${esc(s.level)}</p>
      <h2>${esc(s.doneTitle)}</h2>
      ${list(s.done)}
      <h2>${esc(s.limitsTitle)}</h2>
      ${list(s.limits)}
      <h2>${esc(s.contactTitle)}</h2>
      <p>${esc(s.contact)}</p>
      <ul class="statement-list">${contactLines}</ul>
      <p class="muted small">${esc(s.updated)} ${esc(formatDate(A11Y_LAST_UPDATED, lang))}</p>
    </article>
    <button type="button" class="btn btn-secondary btn-block" data-act="menu">${icon('a11y')}${esc(t('a11y.menu'))}</button>
    <a class="btn btn-ghost btn-block" href="#/home">${esc(t('a11y.back'))}</a>`;

  el.querySelector('[data-act="menu"]').addEventListener('click', openA11yMenu);
}
