# Helmet price tracker

Двічі на день перевіряє ціну Scorpion EXO-Tech 2 / II Carbon (розмір M) у європейських магазинах,
пише в Telegram про нову найнижчу ціну (без доставки) і щотижня надсилає звіт.
Працює на GitHub Actions, історія показується на GitHub Pages.

## Запуск (один раз)

1. **Бот.** У Telegram напишіть @BotFather команду `/newbot` і збережіть токен.
2. **Chat ID.** Напишіть своєму боту будь-яке повідомлення, відкрийте
   `https://api.telegram.org/bot<ТОКЕН>/getUpdates` і візьміть `message.chat.id`.
3. **Репозиторій.** Створіть публічний репозиторій і в цій папці виконайте:

       git init -b main && git add . && git commit -m "feat: price tracker"
       git remote add origin https://github.com/<user>/helmet-price-tracker.git
       git push -u origin main

4. **Секрети.** Settings → Secrets and variables → Actions:
   `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`. Не записуйте їх у файли.
5. **Сторінка.** Settings → Pages → Deploy from a branch → `main`, папка `/docs`.
6. **Перший запуск.** Actions → track-prices → Run workflow. У логах видно, які магазини відповіли.

## eBay (необов'язково, для вживаних)

Зареєструйтесь на developer.ebay.com, отримайте Production ключі та додайте секрети
`EBAY_CLIENT_ID` і `EBAY_CLIENT_SECRET`.

## Додати магазин

Додайте рядок у `shops.json` з посиланням на сторінку товару.

## Локально

    npm ci && npm test
    DRY_RUN=1 npm run track

## Обмеження

- Промокоди та клубні знижки не враховуються.
- Якщо магазин не віддає наявність по розмірах, у повідомленні буде «перевірте на сайті».
- Деякі сайти блокують запити з GitHub: вони видно в розділі «Не вдалося перевірити».
